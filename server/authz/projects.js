// Project-level authorization. Leadership and mentoring are memberships on a project, not platform roles.

import { supabaseAdmin } from '../config/supabase.js';
import { HttpError, isUuid, unwrap } from '../utils/http.js';

const CAPABILITIES = {
  //                manage: settings, status, deletion, leadership   lead: people, milestones, planning
  leader:    new Set(['read', 'contribute', 'comment', 'lead', 'manage']),
  co_leader: new Set(['read', 'contribute', 'comment', 'lead']),
  member:    new Set(['read', 'contribute', 'comment']),
  mentor:    new Set(['read', 'comment', 'mentor']),
};

export const capabilitiesOf = (role) => [...(CAPABILITIES[role] || [])];
export const projectCan = (membership, capability) => Boolean(CAPABILITIES[membership?.role]?.has(capability));

/** States in which a project is listed publicly. Ideas stay with their team until published. */
export const LISTED_STATUSES = ['published', 'team_formation', 'active', 'under_review', 'completed', 'paused', 'planning', 'showcase'];
export const OPEN_TO_APPLICANTS = ['published', 'team_formation', 'active', 'planning'];

export function canView(project, membership, user) {
  if (project.deleted_at) return membership?.role === 'leader';
  if (membership) return true;
  if (!LISTED_STATUSES.includes(project.status)) return false;
  if (project.visibility === 'public') return true;
  return project.visibility === 'university' && Boolean(user?.universityId) && user.universityId === project.university_id;
}

export async function getMembership(projectId, userId) {
  if (!isUuid(userId)) return null;
  return unwrap(await supabaseAdmin.from('project_members').select('role, title, joined_at')
    .eq('project_id', projectId).eq('user_id', userId).maybeSingle());
}

/**
 * Loads :projectId (or :id) and the caller's membership. A project the caller may not see is a 404,
 * so its existence is not revealed.
 */
export function loadProject(capability = null) {
  return async (req, res, next) => {
    try {
      const id = req.params.projectId || req.params.id;
      if (!isUuid(id)) throw new HttpError(404, 'Project not found');
      const project = unwrap(await supabaseAdmin.from('projects')
        .select('*, owner:owner_id(id, first_name, last_name, avatar, avatar_color, university), university:university_id(id, name)')
        .eq('id', id).maybeSingle());
      const membership = project && await getMembership(id, req.user?.id);
      let visible = project && canView(project, membership, req.user);
      if (project && !visible && !project.deleted_at && req.user) {
        // Someone invited to a private project may look before deciding.
        visible = unwrap(await supabaseAdmin.from('project_invitations').select('id')
          .eq('project_id', id).eq('invitee_id', req.user.id).eq('status', 'pending')).length > 0;
      }
      if (!visible) throw new HttpError(404, 'Project not found');
      if (capability && !projectCan(membership, capability)) {
        throw new HttpError(403, membership ? 'Your project role does not allow this.' : 'You are not a member of this project.', 'PROJECT_FORBIDDEN');
      }
      if (capability && capability !== 'manage' && project.deleted_at) throw new HttpError(409, 'This project is in the trash. Restore it first.');
      req.project = project;
      req.membership = membership;
      next();
    } catch (err) {
      next(err);
    }
  };
}
