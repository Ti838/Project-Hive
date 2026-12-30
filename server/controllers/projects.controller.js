// Projects: discovery, creation, lifecycle, soft deletion, likes and bookmarks.

import { supabaseAdmin } from '../config/supabase.js';
import { canView, capabilitiesOf, LISTED_STATUSES, OPEN_TO_APPLICANTS } from '../authz/projects.js';
import { cacheService } from '../services/cache.service.js';
import { scoreMatch } from '../services/matching.service.js';
import { notifyMany } from '../services/notification.service.js';
import { clearProjectCache, memberIds, track } from '../services/projectEvents.js';
import { canTransition, nextStatuses } from '../services/projectLifecycle.js';
import { invalidatePublicStats } from '../services/stats.service.js';
import { HttpError, h, isUuid, paging, searchTerm, unwrap } from '../utils/http.js';
import { EXPERIENCE_LEVELS, PROJECT_CATEGORIES, toColumns } from '../validation/projects.js';
import { uploadBase64ToStorage } from './users.shared.js';

const OWNER = 'owner:owner_id(id, first_name, last_name, avatar, avatar_color, university)';
const LIST_FIELDS = `*, ${OWNER}, university:university_id(id, name, country), project_members(user_id, role)`;

const isOpen = (p) => p.looking_for_members && OPEN_TO_APPLICANTS.includes(p.status)
  && (!p.application_deadline || p.application_deadline >= new Date().toISOString().slice(0, 10));

/** Adds the viewer's relationship to each project, keeping the like aliases older clients read. */
async function present(projects, user) {
  let liked = new Set();
  let saved = new Set();
  if (isUuid(user?.id) && projects.length) {
    const ids = projects.map((p) => p.id);
    const mine = async (table) => new Set(unwrap(await supabaseAdmin.from(table).select('project_id').eq('user_id', user.id).in('project_id', ids)).map((r) => r.project_id));
    [liked, saved] = await Promise.all([mine('project_likes'), mine('saved_projects')]);
  }
  return projects.map(({ project_members: members = [], ...p }) => {
    const likes = p.likes || 0;
    const isLiked = liked.has(p.id);
    const count = members.filter((m) => m.role !== 'mentor').length;
    return {
      ...p,
      likes, likes_count: likes, upvote_count: likes, upvotes: likes,
      isLiked, is_liked: isLiked, isUpvoted: isLiked, is_upvoted: isLiked,
      is_saved: saved.has(p.id),
      member_count: count,
      open_seats: Math.max(0, p.max_members - count),
      is_open: isOpen(p) && count < p.max_members,
      my_role: members.find((m) => m.user_id === user?.id)?.role || null,
    };
  });
}

/** Restricts a query to projects this viewer may discover. */
function visibleTo(q, user) {
  const base = q.is('deleted_at', null).in('status', LISTED_STATUSES);
  return user?.universityId
    ? base.or(`visibility.eq.public,and(visibility.eq.university,university_id.eq.${user.universityId})`)
    : base.eq('visibility', 'public');
}

export const getOptions = (req, res) => res.json({ categories: PROJECT_CATEGORIES, experienceLevels: EXPERIENCE_LEVELS });

export const submitProject = h(async (req, res) => {
  const { status, thumbnail, ...input } = req.valid.body;
  const image = thumbnail?.startsWith('data:') ? await uploadBase64ToStorage(thumbnail, 'banners', req.user.id, 'project') : thumbnail;
  if (image?.startsWith('data:')) throw new HttpError(503, 'The cover image could not be stored. Try again without it.');

  // Members and counters are created in the same transaction, so a project can never exist without a leader.
  const id = unwrap(await supabaseAdmin.rpc('ph_create_project', {
    p_owner: req.user.id, p_data: { title: input.title, description: input.description, status },
  }));
  const columns = toColumns({ lookingForMembers: status === 'published' || status === 'team_formation', ...input });
  const { data: project, error } = await supabaseAdmin.from('projects')
    .update({ ...columns, thumbnail: image || null, university_id: req.user.universityId || null }).eq('id', id).select(`*, ${OWNER}`).single();
  if (error) {
    await supabaseAdmin.from('projects').delete().eq('id', id);
    throw error;
  }
  req.project = project;
  await track(req, 'project_created', { entityType: 'project', entityId: id, details: { title: project.title } });
  await clearProjectCache();
  await invalidatePublicStats({ section: 'projects', notifyAdmin: true });
  res.status(201).json({ message: 'Project created', project });
});

const SORTS = {
  newest: [['created_at', false]],
  oldest: [['created_at', true]],
  popular: [['likes', false], ['created_at', false]],
  trending: [['likes', false], ['created_at', false]],
  deadline: [['application_deadline', true], ['created_at', false]],
};

export const getProjects = h(async (req, res) => {
  const { query } = req;
  const { limit, skip, to, meta } = paging(query);
  const cacheKey = !req.user && !query.search ? `projects:public:${JSON.stringify(Object.entries(query).sort())}` : null;
  const cached = cacheKey && await cacheService.get(cacheKey);
  if (cached) return res.json(cached);

  let q = visibleTo(supabaseAdmin.from('projects').select(LIST_FIELDS, { count: 'exact' }), req.user);
  const owner = query.owner_id || query.ownerId;
  if (owner) q = q.eq('owner_id', isUuid(owner) ? owner : '00000000-0000-0000-0000-000000000000');
  const term = searchTerm(query.search || query.q);
  if (term) q = q.or(`title.ilike.%${term}%,summary.ilike.%${term}%,description.ilike.%${term}%,category.ilike.%${term}%`);
  if (query.category && !/^all$/i.test(query.category)) q = q.eq('category', String(query.category));
  if (LISTED_STATUSES.includes(query.status)) q = q.eq('status', query.status);
  if (EXPERIENCE_LEVELS.includes(query.experience)) q = q.eq('experience_level', query.experience);
  if (isUuid(query.universityId)) q = q.eq('university_id', query.universityId);
  if (query.featured === 'true') q = q.eq('is_featured', true);
  if (query.open === 'true') q = q.eq('looking_for_members', true).in('status', OPEN_TO_APPLICANTS);
  if (parseInt(query.maxTeamSize, 10) > 0) q = q.lte('max_members', parseInt(query.maxTeamSize, 10));
  const skill = typeof query.skill === 'string' ? query.skill.trim().slice(0, 60) : '';
  if (skill) {
    // JSON containment is exact, so quote the value for both JSON and the PostgREST filter grammar.
    const value = JSON.stringify(JSON.stringify([skill]));
    q = q.or(`required_skills.cs.${value},tech_stack.cs.${value}`);
  }
  for (const [column, ascending] of SORTS[query.sortBy] || SORTS.newest) q = q.order(column, { ascending, nullsFirst: false });

  const { data, error, count } = await q.range(skip, to);
  if (error) throw error;
  const payload = { projects: await present(data, req.user), total: count || 0, pagination: { ...meta(count), limit } };
  if (cacheKey) await cacheService.set(cacheKey, payload, 60);
  return res.json(payload);
});

export const getMyProjects = h(async (req, res) => {
  const rows = unwrap(await supabaseAdmin.from('project_members')
    .select(`role, joined_at, project:project_id(${LIST_FIELDS})`).eq('user_id', req.user.id).order('joined_at', { ascending: false }));
  const trashed = req.query.trashed === 'true';
  const projects = rows.map((r) => r.project).filter((p) => p && Boolean(p.deleted_at) === trashed && (!trashed || p.owner_id === req.user.id));
  res.json({ projects: await present(projects, req.user) });
});

export const getRecommendedProjects = h(async (req, res) => {
  const me = unwrap(await supabaseAdmin.from('users').select('skills, interests, major, status, hours_per_week, university_id').eq('id', req.user.id).single());
  const candidates = unwrap(await visibleTo(supabaseAdmin.from('projects').select(LIST_FIELDS), req.user)
    .eq('looking_for_members', true).in('status', OPEN_TO_APPLICANTS).order('created_at', { ascending: false }).limit(200));
  const ranked = candidates
    .filter((p) => isOpen(p) && !p.project_members.some((m) => m.user_id === req.user.id))
    .map((p) => ({ p, match: scoreMatch(me, p) }))
    // Availability and campus alone do not make a project relevant.
    .filter(({ match }) => match.matchedSkills.length || match.reasons.some((r) => r.startsWith('Interested')))
    .sort((a, b) => b.match.score - a.match.score).slice(0, 12);
  const projects = await present(ranked.map((r) => r.p), req.user);
  res.json({ projects: projects.map((p, i) => ({ ...p, match: ranked[i].match })), needsSkills: !(me.skills || []).length });
});

export const getProjectDetail = h(async (req, res) => {
  const { project, membership } = req;
  const [members, pending, invite] = await Promise.all([
    supabaseAdmin.from('project_members').select('user_id, role, title, joined_at, user:user_id(id, first_name, last_name, avatar, avatar_color, university, skills)')
      .eq('project_id', project.id).order('joined_at').then(unwrap),
    req.user ? supabaseAdmin.from('project_applications').select('id, status, created_at').eq('project_id', project.id).eq('user_id', req.user.id)
      .order('created_at', { ascending: false }).limit(1).then(unwrap) : [],
    req.user ? supabaseAdmin.from('project_invitations').select('id, role, message').eq('project_id', project.id).eq('invitee_id', req.user.id).eq('status', 'pending').then(unwrap) : [],
  ]);
  if (!membership && !project.deleted_at) {
    const { error } = await supabaseAdmin.rpc('ph_increment_project_views', { p_project: project.id });
    if (error) console.warn('[Projects] View count failed:', error.message);
  }
  const [view] = await present([{ ...project, project_members: members }], req.user);
  res.json({
    ...view,
    members,
    my_role: membership?.role || null,
    capabilities: capabilitiesOf(membership?.role),
    next_statuses: membership?.role === 'leader' ? nextStatuses(project) : [],
    my_application: pending[0] || null,
    my_invitation: invite[0] || null,
  });
});

export const updateProject = h(async (req, res) => {
  const { thumbnail, ...input } = req.valid.body;
  const patch = toColumns(input);
  if (thumbnail !== undefined) {
    const image = thumbnail?.startsWith('data:') ? await uploadBase64ToStorage(thumbnail, 'banners', req.user.id, 'project') : thumbnail;
    if (image?.startsWith('data:')) throw new HttpError(503, 'The cover image could not be stored. Please try again.');
    patch.thumbnail = image;
  }
  if (patch.max_members !== undefined) {
    const current = (await memberIds(req.project.id, ['leader', 'co_leader', 'member'])).length;
    if (patch.max_members < current) throw new HttpError(409, `The team already has ${current} members.`);
  }
  if (!Object.keys(patch).length) throw new HttpError(400, 'Nothing to update.');
  const project = unwrap(await supabaseAdmin.from('projects').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', req.project.id).select(`*, ${OWNER}`).single());
  await track(req, 'project_updated', { entityType: 'project', entityId: project.id, details: { fields: Object.keys(patch) } });
  await clearProjectCache();
  res.json({ message: 'Project updated', project });
});

export const changeStatus = h(async (req, res) => {
  const { status } = req.valid.body;
  if (!canTransition(req.project, status)) {
    throw new HttpError(409, `A project cannot move from "${req.project.status}" to "${status}".`, 'INVALID_TRANSITION');
  }
  if (status === 'completed') {
    const { count, error } = await supabaseAdmin.from('milestones').select('id', { count: 'exact', head: true }).eq('project_id', req.project.id).neq('status', 'completed');
    if (error) throw error;
    if (count) throw new HttpError(409, `${count} milestone${count === 1 ? ' is' : 's are'} not completed yet.`, 'MILESTONES_OPEN');
  }
  const patch = { status, updated_at: new Date().toISOString() };
  if (status === 'completed') Object.assign(patch, { completed_at: patch.updated_at, looking_for_members: false });
  if (status === 'team_formation') patch.looking_for_members = true;
  // The status filter turns a concurrent change into a conflict instead of a lost update.
  const [project] = unwrap(await supabaseAdmin.from('projects').update(patch).eq('id', req.project.id).eq('status', req.project.status).select('*'));
  if (!project) throw new HttpError(409, 'Someone else just changed the status. Refresh and try again.');
  await track(req, 'status_changed', { entityType: 'project', entityId: project.id, details: { from: req.project.status, to: status } });
  await notifyMany(await memberIds(project.id), {
    actorId: req.user.id, type: 'milestones', title: status === 'completed' ? 'Project completed' : 'Project status changed',
    message: `${project.title} is now ${status.replace('_', ' ')}.`, link: `/projects/${project.id}`, data: { projectId: project.id },
  });
  await clearProjectCache();
  await invalidatePublicStats({ section: 'projects', notifyAdmin: true });
  res.json({ message: 'Status updated', project, next_statuses: nextStatuses(project) });
});

export const deleteProject = h(async (req, res) => {
  if (req.project.deleted_at) throw new HttpError(409, 'This project is already in the trash.');
  unwrap(await supabaseAdmin.from('projects').update({ deleted_at: new Date().toISOString(), deleted_by: req.user.id }).eq('id', req.project.id));
  await track(req, 'project_deleted', { entityType: 'project', entityId: req.project.id });
  await clearProjectCache();
  await invalidatePublicStats({ section: 'projects', notifyAdmin: true });
  res.json({ message: 'Project moved to trash. You can restore it from My projects.' });
});

export const restoreProject = h(async (req, res) => {
  if (!req.project.deleted_at) throw new HttpError(409, 'This project is not in the trash.');
  if (req.project.moderation_reason) throw new HttpError(403, 'This project was removed by a moderator. Contact support to appeal.');
  unwrap(await supabaseAdmin.from('projects').update({ deleted_at: null, deleted_by: null }).eq('id', req.project.id));
  await track(req, 'project_restored', { entityType: 'project', entityId: req.project.id });
  await clearProjectCache();
  await invalidatePublicStats({ section: 'projects', notifyAdmin: true });
  res.json({ message: 'Project restored' });
});

export const likeProject = h(async (req, res) => {
  const [{ liked, likes }] = unwrap(await supabaseAdmin.rpc('ph_toggle_project_like', { p_project: req.project.id, p_user: req.user.id }));
  await clearProjectCache();
  res.json({ message: liked ? 'Project liked' : 'Project unliked', liked, isLiked: liked, isUpvoted: liked, likes, upvotes: likes, upvote_count: likes });
});
export const upvoteProject = likeProject;

export const saveProject = h(async (req, res) => {
  const row = { project_id: req.project.id, user_id: req.user.id };
  const removed = unwrap(await supabaseAdmin.from('saved_projects').delete().match(row).select('id'));
  if (!removed.length) unwrap(await supabaseAdmin.from('saved_projects').upsert(row, { onConflict: 'project_id,user_id', ignoreDuplicates: true }));
  res.json({ saved: !removed.length, message: removed.length ? 'Bookmark removed' : 'Project bookmarked' });
});

export const getSavedProjects = h(async (req, res) => {
  const { skip, to, meta } = paging(req.query);
  const { data, error, count } = await supabaseAdmin.from('saved_projects')
    .select(`project:project_id(${LIST_FIELDS})`, { count: 'exact' }).eq('user_id', req.user.id).order('created_at', { ascending: false }).range(skip, to);
  if (error) throw error;
  // A bookmark does not outlive the right to see the project.
  const visible = [];
  for (const { project } of data) {
    if (project && canView(project, project.project_members.find((m) => m.user_id === req.user.id), req.user)) visible.push(project);
  }
  res.json({ projects: await present(visible, req.user), pagination: meta(count) });
});
