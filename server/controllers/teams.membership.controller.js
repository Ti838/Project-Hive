// Team membership: join requests, approval, removal, and leadership transfer.
// Roster changes run in database functions that lock the team, so capacity cannot be exceeded by concurrent requests.

import { supabaseAdmin } from '../config/supabase.js';
import { isBlockedBetween } from '../authz/rooms.js';
import { notify } from '../services/notification.service.js';
import { evictFromRoom } from '../services/socket.service.js';
import { HttpError, h, isUuid, unwrap } from '../utils/http.js';
import { isTeamLeader } from './teams.shared.js';

async function requireLeader(req, teamId, message) {
  if (!isUuid(teamId)) throw new HttpError(404, 'Team not found');
  if (!(await isTeamLeader(teamId, req.user.id))) throw new HttpError(403, message);
}

const teamName = async (id) => unwrap(await supabaseAdmin.from('teams').select('name').eq('id', id).maybeSingle())?.name || 'the team';

export const postJoinRequest = h(async (req, res) => {
  const { teamId } = req.params;
  const userId = req.user.id;
  const team = isUuid(teamId) && unwrap(await supabaseAdmin.from('teams').select('id, name, leader_id, is_open, category, type').eq('id', teamId).maybeSingle());
  if (!team) throw new HttpError(404, 'Team not found');
  const member = unwrap(await supabaseAdmin.from('team_members').select('id').eq('team_id', teamId).eq('user_id', userId).maybeSingle());
  if (member) throw new HttpError(400, 'Already a member');
  if (await isBlockedBetween(userId, team.leader_id)) throw new HttpError(403, 'You cannot join this team.');

  if (team.is_open && (team.type === 'community' || team.category?.startsWith('community:'))) {
    unwrap(await supabaseAdmin.rpc('ph_add_team_member', { p_team: teamId, p_user: userId }));
    return res.status(201).json({ message: 'Joined community successfully', joined: true });
  }

  const message = typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
  const existing = unwrap(await supabaseAdmin.from('join_requests').select('id, status').eq('team_id', teamId).eq('user_id', userId).maybeSingle());
  if (existing?.status === 'pending') throw new HttpError(400, 'Join request already pending');
  // One row per person and team: asking again after a rejection, or after leaving, reopens it.
  const joinRequest = unwrap(await supabaseAdmin.from('join_requests')
    .upsert({ team_id: teamId, user_id: userId, message, status: 'pending', created_at: new Date().toISOString() }, { onConflict: 'team_id,user_id' }).select('*').single());
  const applicant = unwrap(await supabaseAdmin.from('users').select('first_name, last_name').eq('id', userId).single());
  await notify({
    userId: team.leader_id, actorId: userId, type: 'invitations', title: 'New join request',
    message: `${applicant.first_name} ${applicant.last_name} requested to join ${team.name}`, link: `/teams/${teamId}`, data: { teamId, userId },
  });
  return res.status(201).json({ message: 'Join request submitted', joinRequest });
});

const resolve = (accept) => h(async (req, res) => {
  const { teamId, requestId } = req.params;
  await requireLeader(req, teamId, `Only team leader can ${accept ? 'accept' : 'reject'}`);
  if (!isUuid(requestId)) throw new HttpError(404, 'Join request not found');
  const userId = unwrap(await supabaseAdmin.rpc('ph_resolve_team_request', { p_team: teamId, p_request: requestId, p_accept: accept }));
  await notify({
    userId, actorId: req.user.id, type: 'invitations', title: accept ? 'Join request accepted' : 'Join request declined',
    message: accept ? `You were accepted to join ${await teamName(teamId)}` : `Your request to join ${await teamName(teamId)} was declined`,
    link: accept ? `/teams/${teamId}` : '/teams', data: { teamId },
  });
  res.json({ message: accept ? 'Join request accepted' : 'Join request rejected' });
});
export const acceptJoinRequest = resolve(true);
export const rejectJoinRequest = resolve(false);

export const getTeamRequests = h(async (req, res) => {
  await requireLeader(req, req.params.teamId, 'Only team leader can view requests');
  const requests = unwrap(await supabaseAdmin.from('join_requests')
    .select('*, users(id, first_name, last_name, avatar, avatar_color, university, skills)')
    .eq('team_id', req.params.teamId).eq('status', 'pending').order('created_at', { ascending: false }));
  // Spreading an array into the client's response wrapper would lose it, so return an object.
  res.json({ requests: requests.map((r) => ({ ...r, user: r.users })) });
});

async function removeFromTeam(teamId, userId) {
  unwrap(await supabaseAdmin.from('team_members').delete().eq('team_id', teamId).eq('user_id', userId));
  evictFromRoom(userId, teamId);
  const user = unwrap(await supabaseAdmin.from('users').select('teams_joined').eq('id', userId).maybeSingle());
  if (user) unwrap(await supabaseAdmin.from('users').update({ teams_joined: Math.max(0, (user.teams_joined || 1) - 1) }).eq('id', userId));
}

export const leaveTeam = h(async (req, res) => {
  const { id: teamId } = req.params;
  const member = isUuid(teamId) && unwrap(await supabaseAdmin.from('team_members').select('role').eq('team_id', teamId).eq('user_id', req.user.id).maybeSingle());
  if (!member) throw new HttpError(404, 'You are not a member of this team');
  if (member.role === 'leader') throw new HttpError(400, 'Team leader cannot leave. Transfer leadership or delete the team first.');
  await removeFromTeam(teamId, req.user.id);
  res.json({ ok: true, message: 'You have left the team' });
});

export const kickMember = h(async (req, res) => {
  const { id: teamId, memberId } = req.params;
  if (memberId === req.user.id) throw new HttpError(400, 'Leader cannot kick themselves');
  await requireLeader(req, teamId, 'Only team leader can kick members');
  const target = isUuid(memberId) && unwrap(await supabaseAdmin.from('team_members').select('role').eq('team_id', teamId).eq('user_id', memberId).maybeSingle());
  if (!target) throw new HttpError(404, 'User is not a member of this team');
  await removeFromTeam(teamId, memberId);
  await notify({ userId: memberId, actorId: req.user.id, type: 'team', title: 'Removed from team', message: `You have been removed from ${await teamName(teamId)}`, data: { teamId } });
  res.json({ ok: true, message: 'Member removed from team' });
});

/** Leaders can add people they already know; anyone else has to ask to join. */
export const addMember = h(async (req, res) => {
  const { id: teamId } = req.params;
  const { userId } = req.body || {};
  if (!isUuid(userId)) throw new HttpError(400, 'User ID is required');
  await requireLeader(req, teamId, 'Only team leader can add members directly');
  const [friend, request] = await Promise.all([
    supabaseAdmin.from('friends').select('id').eq('user_id', req.user.id).eq('friend_id', userId).maybeSingle().then(unwrap),
    supabaseAdmin.from('join_requests').select('id').eq('team_id', teamId).eq('user_id', userId).eq('status', 'pending').maybeSingle().then(unwrap),
  ]);
  if (!friend && !request) throw new HttpError(403, 'You can only add friends or people who asked to join.');
  unwrap(await supabaseAdmin.rpc('ph_add_team_member', { p_team: teamId, p_user: userId }));
  if (request) unwrap(await supabaseAdmin.from('join_requests').update({ status: 'accepted' }).eq('id', request.id));
  await notify({ userId, actorId: req.user.id, type: 'team', title: 'Added to team', message: `You have been added to the team: ${await teamName(teamId)}`, link: `/teams/${teamId}`, data: { teamId } });
  res.json({ ok: true, message: 'Member added successfully' });
});

export const transferLeadership = h(async (req, res) => {
  const { id: teamId } = req.params;
  const { newLeaderId } = req.body || {};
  if (!newLeaderId) throw new HttpError(400, 'newLeaderId is required');
  if (newLeaderId === req.user.id) throw new HttpError(400, 'You are already the leader');
  if (!isUuid(teamId) || !isUuid(newLeaderId)) throw new HttpError(404, 'Team or member not found');
  unwrap(await supabaseAdmin.rpc('ph_transfer_team_leadership', { p_team: teamId, p_from: req.user.id, p_to: newLeaderId }));
  await notify({ userId: newLeaderId, actorId: req.user.id, type: 'team', title: 'Leadership transferred', message: `You are now the team leader of ${await teamName(teamId)}!`, link: `/teams/${teamId}`, data: { teamId } });
  res.json({ ok: true, message: 'Leadership transferred successfully' });
});
