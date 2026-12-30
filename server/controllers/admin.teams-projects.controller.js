// Admin oversight for squads and projects: list, delete, and feature/unfeature.

import { supabaseAdmin } from '../config/supabase.js';
import { ADMIN_ROOM, getIo } from '../services/socket.service.js';
import { notify } from '../services/notification.service.js';
import { isUuid, unwrap } from '../utils/http.js';
import { cacheService } from '../services/cache.service.js';
import { invalidatePublicStats } from '../services/stats.service.js';
import { broadcastAdminUpdate, logAdminAction, sanitizeSearch } from './admin.shared.js';

export async function getTeams(req, res, next) {
  try {
    const limitNum = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 200));
    const offset = req.query.offset !== undefined
      ? Math.max(0, parseInt(req.query.offset, 10) || 0)
      : Math.max(0, parseInt(req.query.skip, 10) || 0);
    const s = sanitizeSearch(req.query.search || '');

    let q = supabaseAdmin
      .from('teams')
      .select('id, name, description, category, is_open, max_size, leader_id, created_at, leader:leader_id(id, first_name, last_name, email), team_members(user_id)', { count: 'exact' });
    if (s) q = q.or(`name.ilike.%${s}%,description.ilike.%${s}%,category.ilike.%${s}%`);

    const { data: teams, error, count } = await q.range(offset, offset + limitNum - 1).order('created_at', { ascending: false });
    if (error) throw error;
    // Normalize for frontend
    const normalized = (teams || []).map(t => ({
      ...t,
      member_count: t.team_members?.length || 0,
      max_members: t.max_size,
      is_closed: !t.is_open,
      status: t.is_open ? 'Active' : 'Closed',
    }));
    res.json({ teams: normalized, total: count || 0 });
  } catch (err) { next(err); }
}

export async function deleteTeam(req, res, next) {
  try {
    const { id } = req.params;
    const { data: team } = await supabaseAdmin.from('teams').select('name').eq('id', id).single();
    const teamName = team ? team.name : id;

    await supabaseAdmin.from('teams').delete().eq('id', id);
    await invalidatePublicStats({ section: 'teams' });

    broadcastAdminUpdate('DELETE_TEAM', teamName, { admin: req.user.email });
    await logAdminAction({
      adminId: req.user.id,
      email: req.user.email,
      action: 'DELETE_TEAM',
      targetType: 'team',
      targetId: id,
      details: { teamName },
      req,
    });
    const io = getIo();
    if (io) io.to(ADMIN_ROOM).emit('admin:reload', { section: 'teams' });

    res.json({ message: 'Team deleted' });
  } catch (err) { next(err); }
}

export async function getProjects(req, res, next) {
  try {
    const limitNum = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 200));
    const offset = req.query.offset !== undefined
      ? Math.max(0, parseInt(req.query.offset, 10) || 0)
      : Math.max(0, parseInt(req.query.skip, 10) || 0);
    const s = sanitizeSearch(req.query.search || '');

    const buildQuery = (columns) => {
      let q = supabaseAdmin.from('projects').select(columns, { count: 'exact' });
      if (s) q = q.or(`title.ilike.%${s}%,description.ilike.%${s}%,category.ilike.%${s}%`);
      return q.range(offset, offset + limitNum - 1).order('created_at', { ascending: false });
    };

    // Try with is_featured first, fall back without if column doesn't exist
    let result = await buildQuery('id, title, description, category, status, visibility, deleted_at, moderation_reason, is_featured, likes, github_url, demo_url, tags, tech_stack, created_at, owner_id, author:users!owner_id(id, first_name, last_name, email)');

    if (result.error && result.error.message?.includes('is_featured')) {
      // Column doesn't exist yet — query without it
      result = await buildQuery('id, title, description, category, status, likes, github_url, demo_url, tags, tech_stack, created_at, owner_id, author:users!owner_id(id, first_name, last_name, email)');
    }
    if (result.error) throw result.error;
    const normalizedProjects = (result.data || []).map((p) => ({
      ...p,
      upvote_count: p.likes ?? p.upvote_count ?? 0,
      upvotes: p.likes ?? p.upvote_count ?? 0,
    }));
    res.json({ projects: normalizedProjects, total: result.count || 0 });
  } catch (err) { next(err); }
}

export async function deleteProject(req, res, next) {
  try {
    const { id } = req.params;
    const { data: project } = await supabaseAdmin.from('projects').select('title').eq('id', id).single();
    const title = project ? project.title : id;

    const reason = String(req.body?.reason || 'Removed by a moderator').slice(0, 500);
    const removed = unwrap(await supabaseAdmin.from('projects')
      .update({ deleted_at: new Date().toISOString(), deleted_by: isUuid(req.user.id) ? req.user.id : null, moderation_reason: reason }).eq('id', id).select('owner_id'));
    if (!removed.length) return res.status(404).json({ error: 'Project not found' });
    await notify({ userId: removed[0].owner_id, type: 'moderation', title: 'Project removed', message: `"${title}" was removed: ${reason}`, link: '/help' });
    cacheService.delPattern('projects:*');
    await invalidatePublicStats({ section: 'projects' });

    broadcastAdminUpdate('DELETE_PROJECT', title, { admin: req.user.email });
    await logAdminAction({
      adminId: req.user.id,
      email: req.user.email,
      action: 'DELETE_PROJECT',
      targetType: 'project',
      targetId: id,
      details: { title, reason },
      req,
    });
    const io = getIo();
    if (io) io.to(ADMIN_ROOM).emit('admin:reload', { section: 'projects' });

    res.json({ message: 'Project removed. It can be restored.' });
  } catch (err) { next(err); }
}

export async function restoreProject(req, res, next) {
  try {
    const [project] = unwrap(await supabaseAdmin.from('projects').update({ deleted_at: null, deleted_by: null, moderation_reason: null })
      .eq('id', req.params.id).not('deleted_at', 'is', null).select('id, title, owner_id'));
    if (!project) return res.status(404).json({ error: 'Project not found in the trash' });
    cacheService.delPattern('projects:*');
    await invalidatePublicStats({ section: 'projects', notifyAdmin: true });
    await logAdminAction({ adminId: req.user.id, email: req.user.email, action: 'RESTORE_PROJECT', targetType: 'project', targetId: project.id, details: { title: project.title }, req });
    await notify({ userId: project.owner_id, type: 'moderation', title: 'Project restored', message: `"${project.title}" is available again.`, link: `/projects/${project.id}` });
    res.json({ message: 'Project restored', project });
  } catch (err) { next(err); }
}

export async function featureProject(req, res, next) {
  try {
    const { featured } = req.body;
    const { data, error } = await supabaseAdmin
      .from('projects').update({ is_featured: Boolean(featured) }).eq('id', req.params.id)
      .select('id,title,is_featured').single();
    if (error) {
      if (error.message?.includes('is_featured')) {
        return res.status(400).json({ error: 'Feature column not yet added. Run schema_update.sql in Supabase.' });
      }
      throw error;
    }

    const title = data ? data.title : req.params.id;
    cacheService.delPattern('projects:*');
    broadcastAdminUpdate(featured ? 'FEATURE_PROJECT' : 'UNFEATURE_PROJECT', title, { admin: req.user.email });
    await logAdminAction({
      adminId: req.user.id,
      email: req.user.email,
      action: featured ? 'FEATURE_PROJECT' : 'UNFEATURE_PROJECT',
      targetType: 'project',
      targetId: req.params.id,
      details: { title, featured: Boolean(featured) },
      req,
    });
    const io = getIo();
    if (io) io.to(ADMIN_ROOM).emit('admin:reload', { section: 'projects' });

    res.json({ message: featured ? 'Project featured' : 'Project unfeatured', project: data });
  } catch (err) { next(err); }
}
