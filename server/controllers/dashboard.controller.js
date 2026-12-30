// Cross-project views: the signed-in user's work, and public portfolios.

import { supabaseAdmin } from '../config/supabase.js';
import { LISTED_STATUSES } from '../authz/projects.js';
import { HttpError, h, isUuid, unwrap } from '../utils/http.js';

export const getMyWork = h(async (req, res) => {
  const memberships = unwrap(await supabaseAdmin.from('project_members')
    .select('role, project:project_id(id, title, status, deadline, deleted_at, category)').eq('user_id', req.user.id));
  const active = memberships.filter((m) => m.project && !m.project.deleted_at);
  const ids = active.map((m) => m.project.id);
  const mentoring = active.filter((m) => m.role === 'mentor').map((m) => m.project.id);
  const now = new Date();
  const horizon = new Date(now.getTime() + 60 * 86_400_000).toISOString();
  const from = new Date(now.getTime() - 86_400_000).toISOString();
  const none = Promise.resolve([]);
  const [tasks, milestones, events, reviews, invites] = await Promise.all([
    ids.length ? supabaseAdmin.from('tasks').select('id, title, status, priority, due_date, project:project_id(id, title)').eq('assigned_to', req.user.id).in('project_id', ids)
      .is('deleted_at', null).neq('status', 'done').order('due_date', { nullsFirst: false }).limit(100).then(unwrap) : none,
    ids.length ? supabaseAdmin.from('milestones').select('id, title, status, due_date, project:project_id(id, title)').in('project_id', ids).neq('status', 'completed')
      .order('due_date', { nullsFirst: false }).limit(50).then(unwrap) : none,
    ids.length ? supabaseAdmin.from('project_events').select('id, title, kind, starts_at, ends_at, location, project:project_id(id, title)').in('project_id', ids)
      .gte('starts_at', from).lte('starts_at', horizon).order('starts_at').limit(100).then(unwrap) : none,
    mentoring.length ? supabaseAdmin.from('milestones').select('id, title, due_date, project:project_id(id, title)').in('project_id', mentoring).eq('status', 'in_review').then(unwrap) : none,
    supabaseAdmin.from('project_invitations').select('id', { count: 'exact', head: true }).eq('invitee_id', req.user.id).eq('status', 'pending'),
  ]);
  if (invites.error) throw invites.error;
  res.json({
    projects: active.map((m) => ({ ...m.project, role: m.role })),
    tasks, milestones, events, reviewRequests: reviews,
    pendingInvitations: invites.count || 0,
  });
});

/** A person's public work. Private profiles, private projects and contact details are never included. */
export const getPublicPortfolio = h(async (req, res) => {
  const { id } = req.params;
  const user = isUuid(id) && unwrap(await supabaseAdmin.from('users')
    .select('id, first_name, last_name, avatar, avatar_color, bio, country, university, major, academic_level, skills, interests, github, linkedin, portfolio, status, is_public, is_banned, university_verified_at')
    .eq('id', id).maybeSingle());
  if (!user || user.is_banned || (!user.is_public && req.user?.id !== id)) throw new HttpError(404, 'This portfolio is not public.');
  const rows = unwrap(await supabaseAdmin.from('project_members')
    .select('role, title, joined_at, project:project_id(id, title, summary, category, status, visibility, tech_stack, thumbnail, demo_url, github_url, completed_at, deleted_at, likes)').eq('user_id', id).order('joined_at', { ascending: false }));
  const projects = rows.filter((r) => r.project && !r.project.deleted_at && r.project.visibility === 'public' && LISTED_STATUSES.includes(r.project.status));
  const ids = projects.map((p) => p.project.id);
  const done = ids.length ? unwrap(await supabaseAdmin.from('tasks').select('project_id').eq('assigned_to', id).eq('status', 'done').is('deleted_at', null).in('project_id', ids)) : [];
  const { is_public: _p, is_banned: _b, university_verified_at: verifiedAt, ...profile } = user;
  res.json({
    profile: { ...profile, universityVerified: Boolean(verifiedAt) },
    projects: projects.map(({ project: { deleted_at: _d, visibility: _v, ...project }, role, title }) => ({
      ...project, role, contribution: title, completedTasks: done.filter((t) => t.project_id === project.id).length,
    })),
  });
});
