// University directory, student affiliation and verification, institution management, and admin imports.

import crypto from 'crypto';
import { z } from 'zod';
import { supabaseAdmin } from '../config/supabase.js';
import { LISTED_STATUSES } from '../authz/projects.js';
import { can } from '../authz/permissions.js';
import { forgetAccount } from '../services/account.service.js';
import { emailConfigured, sendUniversityVerificationEmail } from '../services/email.service.js';
import { notify, notifyMany } from '../services/notification.service.js';
import { hashToken } from '../services/session.service.js';
import { normalizeCountry, normalizeDomain, normalizeName, runImport } from '../services/universityImport.service.js';
import { HttpError, h, isUuid, paging, searchTerm, unwrap } from '../utils/http.js';
import { logAdminAction } from './admin.shared.js';

const PUBLIC_FIELDS = 'id, name, short_name, country_code, country, region, city, website, institution_type, ownership, description, status, verification_status, last_verified_at, source:source_id(name, url, license)';
const PERSON = 'id, first_name, last_name, avatar, avatar_color, major';
const optional = (max) => z.string().trim().max(max).nullish().transform((v) => v || null);
const website = z.preprocess((v) => (v === '' ? null : v), z.url({ protocol: /^https?$/ }).max(2000).nullish());

export const submitSchema = z.object({
  name: z.string().trim().min(3).max(255), country: z.string().trim().min(2).max(100), city: optional(120), website,
});
export const universitySchema = z.object({
  name: z.string().trim().min(3).max(255), shortName: optional(50), country: z.string().trim().min(2).max(100), region: optional(120), city: optional(120), website,
  emailDomains: z.array(z.string()).max(10), institutionType: optional(50), ownership: z.enum(['public', 'private']).nullish(), description: optional(5000),
}).partial();
export const departmentSchema = z.object({ name: z.string().trim().min(2).max(200), faculty: optional(200), discipline: optional(120) });
export const programSchema = z.object({ name: z.string().trim().min(2).max(200), degreeLevel: optional(50) });
export const importSchema = z.object({
  format: z.enum(['csv', 'json']), content: z.string().min(2).max(14_000_000),
  source: z.object({ name: z.string().trim().min(2).max(200), url: website, license: z.string().trim().min(2, 'state the licence or permission that allows this import').max(200) }),
});

const dbId = (actor) => (isUuid(actor?.id) ? actor.id : null);
const audit = (req, action, targetId, details) => logAdminAction({ adminId: req.user.id, email: req.user.email, action, targetType: 'university', targetId, details, req });

async function find(id, columns = '*') {
  const row = isUuid(id) && unwrap(await supabaseAdmin.from('universities').select(columns).eq('id', id).maybeSingle());
  if (!row) throw new HttpError(404, 'University not found');
  return row;
}

/** Platform university managers, or an administrator assigned to this specific institution. */
export async function requireInstitutionAdmin(req, res, next) {
  try {
    if (!can(req.user, 'universities.manage')) {
      const assigned = can(req.user, 'institution.access') && isUuid(req.params.id)
        && unwrap(await supabaseAdmin.from('university_admins').select('user_id').eq('university_id', req.params.id).eq('user_id', req.user.id).maybeSingle());
      if (!assigned) throw new HttpError(403, 'You do not manage this institution.', 'PERMISSION_DENIED');
    }
    next();
  } catch (err) {
    next(err);
  }
}

// ── Public directory ────────────────────────────────────────────────────────

export const listUniversities = h(async (req, res) => {
  const { skip, to, meta } = paging(req.query, { fallback: 24 });
  let q = supabaseAdmin.from('universities').select(PUBLIC_FIELDS, { count: 'exact' }).eq('status', 'active');
  const term = searchTerm(req.query.search);
  if (term) q = q.or(`normalized_name.ilike.%${normalizeName(term)}%,name.ilike.%${term}%,short_name.ilike.%${term}%,city.ilike.%${term}%`);
  if (/^[a-z]{2}$/i.test(req.query.country || '')) q = q.eq('country_code', req.query.country.toUpperCase());
  const city = searchTerm(req.query.city);
  if (city) q = q.ilike('city', `%${city}%`);
  if (['public', 'private'].includes(req.query.ownership)) q = q.eq('ownership', req.query.ownership);
  if (req.query.verified === 'true') q = q.eq('verification_status', 'verified');
  const { data, error, count } = await q.order('name').range(skip, to);
  if (error) throw error;
  res.json({ universities: data, pagination: meta(count) });
});

export const listCountries = h(async (req, res) => {
  const countries = unwrap(await supabaseAdmin.rpc('ph_university_countries'));
  res.json({ countries, total: countries.reduce((n, c) => n + Number(c.total), 0) });
});

export const getUniversity = h(async (req, res) => {
  const university = await find(req.params.id, PUBLIC_FIELDS);
  if (university.status !== 'active' && !can(req.user, 'universities.manage')) throw new HttpError(404, 'University not found');
  const [departments, students, projects] = await Promise.all([
    supabaseAdmin.from('departments').select('id, name, faculty, discipline, programs(id, name, degree_level)').eq('university_id', university.id).order('name').then(unwrap),
    supabaseAdmin.from('users').select(PERSON, { count: 'exact' }).eq('university_id', university.id).eq('is_public', true).eq('is_banned', false).order('created_at', { ascending: false }).limit(12),
    supabaseAdmin.from('projects').select('id, title, summary, category, status, likes', { count: 'exact' }).eq('university_id', university.id).eq('visibility', 'public')
      .is('deleted_at', null).in('status', LISTED_STATUSES).order('likes', { ascending: false }).limit(6),
  ]);
  if (students.error) throw students.error;
  if (projects.error) throw projects.error;
  res.json({ university, departments, students: students.data, studentCount: students.count, projects: projects.data, projectCount: projects.count });
});

/** Students may suggest a missing institution. It stays hidden until an administrator approves it. */
export const submitUniversity = h(async (req, res) => {
  const { name, country: rawCountry, city, website: site } = req.valid.body;
  const country = normalizeCountry(rawCountry, rawCountry);
  if (!country) throw new HttpError(400, 'Choose a country from the list.');
  const { count, error: countError } = await supabaseAdmin.from('universities').select('id', { count: 'exact', head: true }).eq('submitted_by', req.user.id).eq('status', 'pending');
  if (countError) throw countError;
  if (count >= 5) throw new HttpError(429, 'You already have five submissions waiting for review.');
  const { data, error } = await supabaseAdmin.from('universities').insert({
    name, normalized_name: normalizeName(name), country_code: country.code, country: country.name, city, website: site || null, submitted_by: req.user.id, status: 'pending',
  }).select('id, name, status').single();
  if (error?.code === '23505') throw new HttpError(409, 'This university is already in the directory or waiting for review.');
  if (error) throw error;
  res.status(201).json({ message: 'Thank you. An administrator will review it.', university: data });
});

// ── Student affiliation ─────────────────────────────────────────────────────

export const setMyUniversity = h(async (req, res) => {
  const { universityId, departmentId = null } = req.body || {};
  const university = await find(universityId, 'id, name, country, status');
  if (university.status !== 'active') throw new HttpError(404, 'University not found');
  let department = null;
  if (departmentId) {
    department = isUuid(departmentId) && unwrap(await supabaseAdmin.from('departments').select('id, name').eq('id', departmentId).eq('university_id', university.id).maybeSingle());
    if (!department) throw new HttpError(400, 'That department does not belong to this university.');
  }
  const me = unwrap(await supabaseAdmin.from('users').select('university_id').eq('id', req.user.id).single());
  const patch = { university_id: university.id, university: university.name, department_id: department?.id || null };
  if (department) patch.department = department.name;
  // Verification belongs to one institution and does not follow a move to another.
  if (me.university_id !== university.id) patch.university_verified_at = null;
  unwrap(await supabaseAdmin.from('users').update(patch).eq('id', req.user.id));
  forgetAccount(req.user.id);
  res.json({ message: `You are now listed at ${university.name}`, university, department });
});

export const getMyAffiliation = h(async (req, res) => {
  const me = unwrap(await supabaseAdmin.from('users')
    .select('university_verified_at, university:universities!users_university_id_fkey(id, name, country, email_domains), department:departments!users_department_id_fkey(id, name)').eq('id', req.user.id).single());
  const [pending] = unwrap(await supabaseAdmin.from('university_verifications').select('id, method, email, created_at, expires_at').eq('user_id', req.user.id).eq('status', 'pending'));
  const managed = unwrap(await supabaseAdmin.from('university_admins').select('university:university_id(id, name)').eq('user_id', req.user.id));
  res.json({ ...me, pendingVerification: pending || null, emailAvailable: emailConfigured(), manages: managed.map((m) => m.university) });
});

/** Optional verification: by institutional email when the domain is on record, otherwise by manual review. */
export const requestVerification = h(async (req, res) => {
  const me = unwrap(await supabaseAdmin.from('users')
    .select('first_name, university_verified_at, university:universities!users_university_id_fkey(id, name, email_domains)').eq('id', req.user.id).single());
  if (!me.university) throw new HttpError(400, 'Choose your university first.');
  if (me.university_verified_at) throw new HttpError(409, 'You are already verified.');
  const { method = 'email', email, note } = req.body || {};
  const row = { user_id: req.user.id, university_id: me.university.id };
  let token = null;

  if (method === 'email') {
    if (!emailConfigured()) throw new HttpError(503, 'Email verification is not available on this server. Request a manual review instead.');
    const address = String(email || '').trim().toLowerCase();
    const at = address.lastIndexOf('@');
    const domain = at > 0 ? normalizeDomain(address.slice(at + 1)) : null;
    if (!domain || /\s/.test(address)) throw new HttpError(400, 'Enter a valid email address.');
    if (!me.university.email_domains.some((d) => domain === d || domain.endsWith(`.${d}`))) {
      throw new HttpError(400, `That address does not use a domain on record for ${me.university.name}. Request a manual review instead.`, 'DOMAIN_MISMATCH');
    }
    const used = unwrap(await supabaseAdmin.from('university_verifications').select('id').eq('email', address).eq('status', 'verified').neq('user_id', req.user.id));
    if (used.length) throw new HttpError(409, 'That address has already verified another account.');
    token = crypto.randomBytes(32).toString('hex');
    Object.assign(row, { method: 'email', email: address, token_hash: hashToken(token), expires_at: new Date(Date.now() + 86_400_000).toISOString() });
  } else {
    if (typeof note !== 'string' || note.trim().length < 10) throw new HttpError(400, 'Tell the reviewer how your enrolment can be confirmed.');
    Object.assign(row, { method: 'manual', note: note.trim().slice(0, 1000) });
  }
  // A new request replaces the previous pending one.
  unwrap(await supabaseAdmin.from('university_verifications').update({ status: 'expired', resolved_at: new Date().toISOString() }).eq('user_id', req.user.id).eq('status', 'pending'));
  unwrap(await supabaseAdmin.from('university_verifications').insert(row));
  if (token) await sendUniversityVerificationEmail(row.email, me.first_name, me.university.name, token);
  res.status(201).json({ message: token ? 'Check your university inbox for a confirmation link.' : 'Your request was sent for review.' });
});

async function markVerified(verification, reviewerId = null) {
  const now = new Date().toISOString();
  const [claimed] = unwrap(await supabaseAdmin.from('university_verifications')
    .update({ status: 'verified', resolved_at: now, reviewed_by: reviewerId, token_hash: null }).eq('id', verification.id).eq('status', 'pending').select('user_id, university_id'));
  if (!claimed) throw new HttpError(409, 'This request was already handled.');
  const updated = unwrap(await supabaseAdmin.from('users').update({ university_verified_at: now }).eq('id', claimed.user_id).eq('university_id', claimed.university_id).select('id'));
  if (!updated.length) throw new HttpError(409, 'This person has since changed university.');
  await notify({ userId: claimed.user_id, type: 'verification', title: 'University verified', message: 'Your university affiliation is now verified.', link: '/university', eventKey: `university-verified:${verification.id}` });
}

export const confirmVerification = h(async (req, res) => {
  const { token } = req.body || {};
  const row = typeof token === 'string' && token
    && unwrap(await supabaseAdmin.from('university_verifications').select('id, expires_at').eq('token_hash', hashToken(token)).eq('status', 'pending').maybeSingle());
  if (!row || new Date(row.expires_at) < new Date()) throw new HttpError(400, 'This confirmation link is invalid or has expired.');
  await markVerified(row);
  res.json({ message: 'Your university affiliation is verified.' });
});

// ── Institution administration (scoped to one university) ───────────────────

export const getInstitutionDashboard = h(async (req, res) => {
  const university = await find(req.params.id);
  const total = async (table, apply = (q) => q) => {
    const { count, error } = await apply(supabaseAdmin.from(table).select('id', { count: 'exact', head: true }).eq('university_id', university.id));
    if (error) throw error;
    return count || 0;
  };
  const [members, verified, projects, completed, pending, recent] = await Promise.all([
    total('users'),
    total('users', (q) => q.not('university_verified_at', 'is', null)),
    total('projects', (q) => q.is('deleted_at', null)),
    total('projects', (q) => q.is('deleted_at', null).eq('status', 'completed')),
    supabaseAdmin.from('university_verifications').select(`id, method, note, created_at, user:users!university_verifications_user_id_fkey(${PERSON}, email)`)
      .eq('university_id', university.id).eq('status', 'pending').eq('method', 'manual').order('created_at').limit(100).then(unwrap),
    supabaseAdmin.from('users').select(`${PERSON}, department, academic_level, university_verified_at, created_at`).eq('university_id', university.id).order('created_at', { ascending: false }).limit(50).then(unwrap),
  ]);
  res.json({ university, stats: { members, verified, projects, completed }, pendingVerifications: pending, members: recent });
});

const toRow = ({ shortName, emailDomains, institutionType, country, ...rest }) => {
  const row = { ...rest };
  if (rest.name) row.normalized_name = normalizeName(rest.name);
  if (shortName !== undefined) row.short_name = shortName;
  if (institutionType !== undefined) row.institution_type = institutionType;
  if (country) {
    const c = normalizeCountry(country, country);
    if (!c) throw new HttpError(400, 'Unknown country.');
    Object.assign(row, { country_code: c.code, country: c.name });
  }
  if (emailDomains) {
    row.email_domains = [...new Set(emailDomains.map((d) => {
      const clean = normalizeDomain(d);
      if (!clean) throw new HttpError(400, `"${d}" is not a valid domain.`);
      return clean;
    }))];
  }
  return row;
};

export const updateUniversity = h(async (req, res) => {
  const patch = toRow(req.valid.body);
  if (!can(req.user, 'universities.manage')) {
    // Name, country and email domains decide identity and verification, so institutions cannot edit their own.
    for (const key of ['name', 'normalized_name', 'country', 'country_code', 'email_domains', 'ownership']) delete patch[key];
  }
  if (!Object.keys(patch).length) throw new HttpError(400, 'Nothing you are allowed to change was provided.');
  const university = unwrap(await supabaseAdmin.from('universities').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', req.params.id).select('*').maybeSingle());
  if (!university) throw new HttpError(404, 'University not found');
  await audit(req, 'UPDATE_UNIVERSITY', university.id, { fields: Object.keys(patch) });
  res.json({ university });
});

export const createDepartment = h(async (req, res) => {
  const department = unwrap(await supabaseAdmin.from('departments').insert({ ...req.valid.body, university_id: req.params.id }).select('*').single());
  await audit(req, 'CREATE_DEPARTMENT', req.params.id, { name: department.name });
  res.status(201).json({ department: { ...department, programs: [] } });
});

export const deleteDepartment = h(async (req, res) => {
  const rows = isUuid(req.params.departmentId) ? unwrap(await supabaseAdmin.from('departments').delete().eq('id', req.params.departmentId).eq('university_id', req.params.id).select('name')) : [];
  if (!rows.length) throw new HttpError(404, 'Department not found');
  await audit(req, 'DELETE_DEPARTMENT', req.params.id, { name: rows[0].name });
  res.json({ message: 'Department deleted' });
});

export const createProgram = h(async (req, res) => {
  const { id, departmentId } = req.params;
  const department = isUuid(departmentId) && unwrap(await supabaseAdmin.from('departments').select('id').eq('id', departmentId).eq('university_id', id).maybeSingle());
  if (!department) throw new HttpError(404, 'Department not found');
  const { name, degreeLevel } = req.valid.body;
  const program = unwrap(await supabaseAdmin.from('programs').insert({ department_id: departmentId, name, degree_level: degreeLevel }).select('*').single());
  res.status(201).json({ program });
});

export const reviewVerification = h(async (req, res) => {
  const { id, verificationId, decision } = req.params;
  if (!['approve', 'reject'].includes(decision)) throw new HttpError(404, 'Not found');
  const row = isUuid(verificationId) && unwrap(await supabaseAdmin.from('university_verifications').select('id, user_id').eq('id', verificationId).eq('university_id', id).eq('status', 'pending').maybeSingle());
  if (!row) throw new HttpError(404, 'Request not found or already handled');
  if (row.user_id === req.user.id) throw new HttpError(403, 'You cannot review your own request.');
  if (decision === 'approve') await markVerified(row, dbId(req.user));
  else {
    unwrap(await supabaseAdmin.from('university_verifications').update({ status: 'rejected', reviewed_by: dbId(req.user), resolved_at: new Date().toISOString() }).eq('id', row.id));
    await notify({ userId: row.user_id, type: 'verification', title: 'Verification not approved', message: 'Your university could not confirm your enrolment.', link: '/university', eventKey: `university-rejected:${row.id}` });
  }
  await audit(req, `${decision.toUpperCase()}_STUDENT_VERIFICATION`, id, { verificationId });
  res.json({ message: decision === 'approve' ? 'Student verified' : 'Request rejected' });
});

// ── Platform administration ─────────────────────────────────────────────────

export const adminListUniversities = h(async (req, res) => {
  const { skip, to, meta } = paging(req.query, { fallback: 50 });
  let q = supabaseAdmin.from('universities').select(`*, source:source_id(name), submitter:users!universities_submitted_by_fkey(id, first_name, last_name, email)`, { count: 'exact' });
  if (['pending', 'active', 'rejected', 'inactive'].includes(req.query.status)) q = q.eq('status', req.query.status);
  const term = searchTerm(req.query.search);
  if (term) q = q.or(`name.ilike.%${term}%,country.ilike.%${term}%,city.ilike.%${term}%`);
  const { data, error, count } = await q.order('created_at', { ascending: false }).order('name').range(skip, to);
  if (error) throw error;
  res.json({ universities: data, pagination: meta(count) });
});

export const adminCreateUniversity = h(async (req, res) => {
  const { name, country } = req.valid.body;
  if (!name || !country) throw new HttpError(400, 'Name and country are required.');
  const university = unwrap(await supabaseAdmin.from('universities').insert({ ...toRow(req.valid.body), status: 'active' }).select('*').single());
  await audit(req, 'CREATE_UNIVERSITY', university.id, { name });
  res.status(201).json({ university });
});

/** Moves an institution between states. Verifying requires evidence, which the database also enforces. */
export const adminSetStatus = h(async (req, res) => {
  const { action, evidence, reason } = req.body || {};
  const university = await find(req.params.id);
  const now = new Date().toISOString();
  let patch;
  if (action === 'approve') patch = { status: 'active', rejection_reason: null };
  else if (action === 'reject') patch = { status: 'rejected', rejection_reason: String(reason || '').slice(0, 500) || null };
  else if (action === 'deactivate') patch = { status: 'inactive' };
  else if (action === 'verify') {
    if (typeof evidence !== 'string' || evidence.trim().length < 10) throw new HttpError(400, 'Record the evidence, such as a link to the national authority listing.');
    patch = { verification_status: 'verified', verification_evidence: evidence.trim().slice(0, 2000), verified_by: dbId(req.user), last_verified_at: now };
  } else if (action === 'unverify') patch = { verification_status: 'unverified' };
  else throw new HttpError(400, 'Unknown action.');
  const updated = unwrap(await supabaseAdmin.from('universities').update({ ...patch, updated_at: now }).eq('id', university.id).select('*').single());
  await audit(req, `${action.toUpperCase()}_UNIVERSITY`, university.id, { name: university.name, evidence, reason });
  if (university.submitted_by && ['approve', 'reject'].includes(action)) {
    await notify({
      userId: university.submitted_by, type: 'system', title: action === 'approve' ? 'University added' : 'University not added',
      message: action === 'approve' ? `${university.name} is now in the directory.` : `${university.name} was not added.${patch.rejection_reason ? ` ${patch.rejection_reason}` : ''}`, link: '/universities',
    });
  }
  res.json({ university: updated });
});

export const setInstitutionAdmin = h(async (req, res) => {
  const university = await find(req.params.id, 'id, name');
  const email = String(req.body?.email || '').trim().toLowerCase();
  const user = email && unwrap(await supabaseAdmin.from('users').select('id, role').eq('email', email).maybeSingle());
  if (!user) throw new HttpError(404, 'No account uses that email.');
  if (user.role !== 'university_admin') throw new HttpError(409, 'Give this account the "University admin" role first.');
  if (req.body.remove === true) unwrap(await supabaseAdmin.from('university_admins').delete().eq('university_id', university.id).eq('user_id', user.id));
  else unwrap(await supabaseAdmin.from('university_admins').upsert({ university_id: university.id, user_id: user.id, granted_by: dbId(req.user) }, { ignoreDuplicates: true, onConflict: 'university_id,user_id' }));
  await audit(req, req.body.remove ? 'REVOKE_INSTITUTION_ADMIN' : 'GRANT_INSTITUTION_ADMIN', university.id, { email });
  await notifyMany([user.id], { type: 'system', title: 'Institution access changed', message: `Your access to manage ${university.name} was ${req.body.remove ? 'removed' : 'granted'}.`, link: '/institution' });
  res.json({ message: req.body.remove ? 'Access removed' : `${email} can now manage ${university.name}` });
});

export const importUniversities = h(async (req, res) => {
  const result = await runImport({ ...req.valid.body, createdBy: dbId(req.user) });
  await audit(req, 'IMPORT_UNIVERSITIES', result.id, { source: req.valid.body.source.name, inserted: result.inserted_rows, duplicates: result.duplicate_rows, failed: result.failed_rows });
  res.status(201).json({ import: result });
});

export const listImports = h(async (req, res) => {
  res.json({ imports: unwrap(await supabaseAdmin.from('university_imports').select('*, source:source_id(name, url, license)').order('created_at', { ascending: false }).limit(50)) });
});

export const rollbackImport = h(async (req, res) => {
  if (!isUuid(req.params.importId)) throw new HttpError(404, 'Import not found');
  const [{ removed, kept }] = unwrap(await supabaseAdmin.rpc('ph_rollback_university_import', { p_import: req.params.importId }));
  await audit(req, 'ROLLBACK_UNIVERSITY_IMPORT', req.params.importId, { removed, kept });
  res.json({ message: `Removed ${removed} institutions.${kept ? ` Kept ${kept} that are verified or in use.` : ''}`, removed, kept });
});
