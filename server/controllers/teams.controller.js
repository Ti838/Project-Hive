// Domain controllers are kept separate; this module preserves existing imports.
export {
  createTeam,
  getTeams,
  getTeamDetail,
  updateTeam,
  getMyTeams,
  deleteTeam,
} from './teams.crud.controller.js';
export {
  postJoinRequest,
  acceptJoinRequest,
  rejectJoinRequest,
  getTeamRequests,
  leaveTeam,
  kickMember,
  addMember,
  transferLeadership,
} from './teams.membership.controller.js';
