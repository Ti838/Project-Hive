// University import pipeline: parse -> normalize -> validate -> de-duplicate -> insert with provenance.
// Imported institutions are always "unverified"; verification needs evidence recorded by an administrator.

import { supabaseAdmin } from '../config/supabase.js';
import { HttpError, unwrap } from '../utils/http.js';

export const MAX_ROWS = 20_000;
const BATCH = 500;
const MAX_REPORTED_ERRORS = 200;

const regionNames = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
const COUNTRY_CODES = new Map();
for (let a = 65; a <= 90; a += 1) {
  for (let b = 65; b <= 90; b += 1) {
    const code = String.fromCharCode(a, b);
    const name = regionNames.of(code);
    // Skip user-assigned and deprecated codes, which would otherwise shadow current ones.
    if (name && !/^(X[A-Z]|ZZ|QO|EU|UN|EZ|UK|SU|YU|DD|FX|BU|TP|ZR|AN|CS|NT|DY|HV|NH|RH|VD|YD)$/.test(code)) COUNTRY_CODES.set(name.toLowerCase(), code);
  }
}
const COUNTRY_ALIASES = {
  usa: 'US', 'united states of america': 'US', uk: 'GB', 'great britain': 'GB', 'korea, republic of': 'KR', 'south korea': 'KR',
  "korea, democratic people's republic of": 'KP', 'russian federation': 'RU', 'viet nam': 'VN', 'iran, islamic republic of': 'IR', iran: 'IR',
  'syrian arab republic': 'SY', 'tanzania, united republic of': 'TZ', 'bolivia, plurinational state of': 'BO', 'venezuela, bolivarian republic of': 'VE',
  'moldova, republic of': 'MD', 'palestine, state of': 'PS', palestine: 'PS', "lao people's democratic republic": 'LA', 'brunei darussalam': 'BN',
  'congo, the democratic republic of the': 'CD', congo: 'CG', "côte d'ivoire": 'CI', "cote d'ivoire": 'CI', 'ivory coast': 'CI', macedonia: 'MK',
  'north macedonia': 'MK', 'czech republic': 'CZ', turkey: 'TR', swaziland: 'SZ', myanmar: 'MM', burma: 'MM', 'cape verde': 'CV',
  'hong kong': 'HK', macao: 'MO', macau: 'MO', 'holy see (vatican city state)': 'VA', 'saint kitts and nevis': 'KN', 'trinidad and tobago': 'TT',
};

export function normalizeCountry(country, code) {
  const c = String(code || '').trim().toUpperCase();
  const fromCode = /^[A-Z]{2}$/.test(c) ? regionNames.of(c) : null;
  if (fromCode) return { code: c, name: fromCode };
  const raw = String(country || '').trim().toLowerCase();
  const found = COUNTRY_ALIASES[raw] || COUNTRY_CODES.get(raw) || COUNTRY_CODES.get(raw.replace(/ and /g, ' & '));
  return found ? { code: found, name: regionNames.of(found) } : null;
}

/** Case, accent, punctuation, abbreviation suffix and leading "The" do not make a different institution. */
export function normalizeName(name) {
  return String(name || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/\([^)]*\)\s*$/, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^the /, '').slice(0, 255);
}

export function normalizeDomain(value) {
  const d = String(value || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/@].*$/, '');
  return /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(d) ? d : null;
}

function normalizeUrl(value) {
  try {
    const raw = String(value || '').trim();
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return ['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.') ? url.href.slice(0, 2000) : null;
  } catch {
    return null;
  }
}

/** RFC 4180 CSV: quoted fields may contain commas, quotes and newlines. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') field += ch;
      else if (src[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (quoted) throw new HttpError(400, 'The CSV has an unclosed quote.');
  row.push(field);
  if (row.some((v) => v.trim())) rows.push(row);
  const headers = (rows.shift() || []).map((name) => name.trim().toLowerCase().replace(/[\s-]+/g, '_'));
  return rows.map((r) => Object.fromEntries(headers.map((name, i) => [name, (r[i] || '').trim()])));
}

export function parseRecords(format, content) {
  if (format === 'csv') return parseCsv(content);
  let data;
  try {
    data = JSON.parse(content);
  } catch {
    throw new HttpError(400, 'The file is not valid JSON.');
  }
  if (!Array.isArray(data)) throw new HttpError(400, 'The JSON must be a list of institutions.');
  return data;
}

const list = (value) => (Array.isArray(value) ? value : String(value || '').split(/[;|]/)).map((v) => String(v).trim()).filter(Boolean);
const pick = (value, max) => (String(value ?? '').trim().slice(0, max) || null);

/** Validates one record. Returns { row } or { error }. Unknown optional values are dropped, never guessed. */
export function toUniversity(record) {
  if (!record || typeof record !== 'object') return { error: 'Not an object' };
  const name = pick(record.name, 255);
  if (!name || name.length < 3) return { error: 'Missing name' };
  const normalized = normalizeName(name);
  if (!normalized) return { error: 'Name has no usable characters' };
  const country = normalizeCountry(record.country, record.country_code || record.alpha_two_code);
  if (!country) return { error: `Unknown country "${record.country || record.country_code || ''}"` };
  const ownership = String(record.ownership || '').toLowerCase();
  return {
    row: {
      name,
      normalized_name: normalized,
      short_name: pick(record.short_name, 50),
      country_code: country.code,
      country: country.name.slice(0, 100),
      region: pick(record.region || record['state-province'] || record.state_province, 120),
      city: pick(record.city, 120),
      website: normalizeUrl(record.website || list(record.web_pages)[0]),
      email_domains: [...new Set(list(record.email_domains || record.domains).map(normalizeDomain).filter(Boolean))].slice(0, 10),
      institution_type: pick(record.institution_type || record.type, 50),
      ownership: ['public', 'private'].includes(ownership) ? ownership : null,
    },
  };
}

export async function runImport({ source, format, content, records, createdBy = null }) {
  const rows = records || parseRecords(format, content);
  if (!rows.length) throw new HttpError(400, 'The file contains no records.');
  if (rows.length > MAX_ROWS) throw new HttpError(413, `Import at most ${MAX_ROWS} records at a time.`);

  const errors = [];
  let failed = 0;
  let duplicates = 0;
  const unique = new Map();
  const reject = (row, name, error) => {
    failed += 1;
    if (errors.length < MAX_REPORTED_ERRORS) errors.push({ row, name: String(name || '').slice(0, 120), error });
  };
  rows.forEach((record, i) => {
    const { row, error } = toUniversity(record);
    if (error) return reject(i + 1, record?.name, error);
    const key = `${row.country_code}:${row.normalized_name}`;
    const existing = unique.get(key);
    if (existing) {
      duplicates += 1;
      existing.email_domains = [...new Set([...existing.email_domains, ...row.email_domains])].slice(0, 10);
    } else unique.set(key, row);
    return undefined;
  });

  const src = unwrap(await supabaseAdmin.from('university_sources')
    .upsert({ name: source.name, url: source.url || null, license: source.license || null }, { onConflict: 'name' }).select('id').single());
  const job = unwrap(await supabaseAdmin.from('university_imports')
    .insert({ source_id: src.id, format, status: 'running', total_rows: rows.length, created_by: createdBy }).select('id').single());

  let inserted = 0;
  const all = [...unique.values()].map((r) => ({ ...r, status: 'active', source_id: src.id, import_id: job.id }));
  try {
    for (let i = 0; i < all.length; i += BATCH) {
      const batch = all.slice(i, i + BATCH);
      // Existing institutions win: an import never overwrites curated or verified data.
      const added = unwrap(await supabaseAdmin.from('universities').upsert(batch, { onConflict: 'normalized_name,country_code', ignoreDuplicates: true }).select('id'));
      inserted += added.length;
      duplicates += batch.length - added.length;
    }
  } catch (err) {
    await supabaseAdmin.from('university_imports').update({ status: 'failed', inserted_rows: inserted, errors: [{ error: 'Database error during import' }] }).eq('id', job.id);
    throw err;
  }
  return unwrap(await supabaseAdmin.from('university_imports')
    .update({ status: 'completed', inserted_rows: inserted, duplicate_rows: duplicates, failed_rows: failed, errors }).eq('id', job.id).select('*').single());
}
