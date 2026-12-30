// Central role -> permission policy. Every privileged route names the permission it needs;
// nothing else in the codebase should compare role strings to decide access.
// Team and project leadership are relationships, not platform roles: see authz/projects.js.

const MODERATOR = [
  'admin.access', 'analytics.read', 'users.read', 'users.strike',
  'content.moderate', 'projects.moderate', 'teams.moderate',
];
const ADMIN = [
  ...MODERATOR, 'users.ban', 'users.sessions', 'users.delete', 'users.verify', 'roles.assign',
  'tickets.manage', 'universities.manage', 'announcements.manage', 'system.read', 'system.configure',
  'audit.read', 'ai.read',
];
const SUPER_ADMIN = [...ADMIN, 'roles.assign_staff', 'system.security'];

const POLICY = {
  user: new Set(),
  mentor: new Set(['mentor.access']),
  university_admin: new Set(['institution.access']),
  moderator: new Set(MODERATOR),
  admin: new Set(ADMIN),
  super_admin: new Set(SUPER_ADMIN),
};

const RANK = { user: 0, mentor: 0, university_admin: 0, moderator: 1, admin: 2, super_admin: 3 };
export const ROLES = Object.keys(POLICY);
export const STAFF_ROLES = ['moderator', 'admin', 'super_admin'];

/** The root administrator configured through the environment is always a super admin. */
export function effectiveRole(actor) {
  return actor?.isRoot ? 'super_admin' : (actor?.role || 'user');
}

export const permissionsFor = (role) => [...(POLICY[role] || [])];
export const can = (actor, permission) => Boolean(POLICY[effectiveRole(actor)]?.has(permission));
export const isStaff = (role) => STAFF_ROLES.includes(role);

/** Staff may only act on accounts ranked strictly below them. */
export function outranks(actor, targetRole) {
  return RANK[effectiveRole(actor)] > (RANK[targetRole] ?? 0);
}

export function canAssignRole(actor, currentRole, nextRole) {
  if (!ROLES.includes(nextRole)) return false;
  if (isStaff(currentRole) || isStaff(nextRole)) return can(actor, 'roles.assign_staff');
  return can(actor, 'roles.assign');
}

export function requirePermission(permission) {
  return (req, res, next) => (can(req.user, permission)
    ? next()
    : res.status(403).json({ error: 'You do not have permission to do this.', code: 'PERMISSION_DENIED', permission }));
}
