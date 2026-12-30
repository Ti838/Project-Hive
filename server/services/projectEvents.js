// Side effects shared by every project mutation: the activity log and live workspace refresh.

import { supabaseAdmin } from '../config/supabase.js';
import { unwrap } from '../utils/http.js';
import { cacheService } from './cache.service.js';
import { getIo } from './socket.service.js';

/** Records an activity entry and tells open workspaces which section changed. */
export async function track(req, action, { entityType = null, entityId = null, details = {}, section = entityType } = {}) {
  const { error } = await supabaseAdmin.from('project_activity').insert({
    project_id: req.project.id, actor_id: req.user.id, action, entity_type: entityType, entity_id: entityId, details,
  });
  if (error) console.error('[Projects] Activity log failed:', error.message);
  getIo()?.to(`project:${req.project.id}`).emit('project:changed', { projectId: req.project.id, section, actorId: req.user.id });
}

export async function memberIds(projectId, roles = null) {
  let q = supabaseAdmin.from('project_members').select('user_id').eq('project_id', projectId);
  if (roles) q = q.in('role', roles);
  return unwrap(await q).map((m) => m.user_id);
}

export function clearProjectCache() {
  return cacheService.delPattern('projects:*');
}
