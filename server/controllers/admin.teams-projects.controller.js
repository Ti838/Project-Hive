// Admin oversight for squads and projects: list, delete, and feature/unfeature.

import { supabaseAdmin } from '../config/supabase.js';
import { getIo } from '../services/socket.service.js';
import { cacheService } from '../services/cache.service.js';
import { invalidatePublicStats } from '../services/stats.service.js';
import { broadcastAdminUpdate, logAdminAction } from './admin.shared.js';

export async function getTeams(req, res, next) {
  try {
    const { skip = 0, limit = 200 } = req.query;
    const { data: teams, error, count } = await supabaseAdmin
      .from('teams')
      .select('id, name, description, category, is_open, max_size, leader_id, created_at, team_members(user_id)', { count: 'exact' })
      .range(+skip, +skip + +limit - 1).order('created_at', { ascending: false });
    if (error) throw error;
    // Normalize for frontend
    const normalized = (teams || []).map(t => ({
      ...t,
      member_count: t.team_members?.length || 0,
      max_members: t.max_size,
      is_closed: !t.is_open,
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
    if (io) io.emit('admin:reload', { section: 'teams' });

    res.json({ message: 'Team deleted' });
  } catch (err) { next(err); }
}

export async function getProjects(req, res, next) {
  try {
    const { skip = 0, limit = 200 } = req.query;
    // Try with is_featured first, fall back without if column doesn't exist
    let result = await supabaseAdmin
      .from('projects')
      .select('id, title, description, category, status, is_featured, created_at, owner_id, author:users!owner_id(id, first_name, last_name, email)', { count: 'exact' })
      .range(+skip, +skip + +limit - 1).order('created_at', { ascending: false });

    if (result.error && result.error.message?.includes('is_featured')) {
      // Column doesn't exist yet — query without it
      result = await supabaseAdmin
        .from('projects')
        .select('id, title, description, category, status, created_at, owner_id, author:users!owner_id(id, first_name, last_name, email)', { count: 'exact' })
        .range(+skip, +skip + +limit - 1).order('created_at', { ascending: false });
    }
    if (result.error) throw result.error;
    res.json({ projects: result.data || [], total: result.count || 0 });
  } catch (err) { next(err); }
}

export async function deleteProject(req, res, next) {
  try {
    const { id } = req.params;
    const { data: project } = await supabaseAdmin.from('projects').select('title').eq('id', id).single();
    const title = project ? project.title : id;

    await supabaseAdmin.from('projects').delete().eq('id', id);
    cacheService.delPattern('projects:*');
    await invalidatePublicStats({ section: 'projects' });

    broadcastAdminUpdate('DELETE_PROJECT', title, { admin: req.user.email });
    await logAdminAction({
      adminId: req.user.id,
      email: req.user.email,
      action: 'DELETE_PROJECT',
      targetType: 'project',
      targetId: id,
      details: { title },
      req,
    });
    const io = getIo();
    if (io) io.emit('admin:reload', { section: 'projects' });

    res.json({ message: 'Project deleted' });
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
    if (io) io.emit('admin:reload', { section: 'projects' });

    res.json({ message: featured ? 'Project featured' : 'Project unfeatured', project: data });
  } catch (err) { next(err); }
}
