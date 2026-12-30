// Project state machine. `planning` and `showcase` are legacy states kept for rows created before it existed.

export const TRANSITIONS = {
  idea: ['published', 'team_formation', 'active', 'cancelled', 'archived'],
  published: ['team_formation', 'active', 'paused', 'cancelled'],
  team_formation: ['published', 'active', 'paused', 'cancelled'],
  active: ['under_review', 'paused', 'cancelled'],
  under_review: ['active', 'completed'],
  completed: ['active', 'archived'],
  paused: ['published', 'team_formation', 'active', 'cancelled'],
  cancelled: ['idea', 'archived'],
  archived: ['idea', 'completed'],
  planning: ['published', 'team_formation', 'active', 'cancelled', 'archived'],
  showcase: ['active', 'completed', 'archived'],
};
export const INITIAL_STATUSES = ['idea', 'published', 'team_formation', 'active'];

export function nextStatuses(project) {
  const allowed = TRANSITIONS[project.status] || [];
  // An archived project can only return to "completed" if it had actually been completed.
  return project.status === 'archived' && !project.completed_at ? allowed.filter((s) => s !== 'completed') : allowed;
}

export const canTransition = (project, next) => nextStatuses(project).includes(next);
