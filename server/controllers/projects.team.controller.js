// Team formation: applications, invitations, membership, leadership, and explainable candidate matching.

import { supabaseAdmin } from '../config/supabase.js';
import { OPEN_TO_APPLICANTS, projectCan } from '../authz/projects.js';
import { isBlockedBetween } from '../authz/rooms.js';
import { scoreMatch, skillGap } from '../services/matching.service.js';
import { notify, notifyMany } from '../services/notification.service.js';
import { clearProjectCache, memberIds, track } from '../services/projectEvents.js';
import { evictFromRoom } from '../services/socket.service.js';
import { HttpError, h, isUuid, unwrap } from '../utils/http.js';

const PERSON = 'id, first_name, last_name, avatar, avatar_color, university, major, skills';
const nameOf = (u) => `${u?.first_name || ''} ${u?.last_name || ''}`.trim() || 'Someone';
const me = async (req) => nameOf(unwrap(await supabaseAdmin.from('users').select('first_name, last_name').eq('id', req.user.id).single()));

export const applyToProject = h(async (req, res) => {
  const { project } = req;
  if (req.membership) throw new HttpError(409, 'You are already on this team.');
  if (!project.looking_for_members || !OPEN_TO_APPLICANTS.includes(project.status)) throw new HttpError(409, 'This project is not accepting applications.');
  if (project.application_deadline && project.application_deadline < new Date().toISOString().slice(0, 10)) throw new HttpError(409, 'The application deadline has passed.');
  if (await isBlockedBetween(req.user.id, project.owner_id)) throw new HttpError(403, 'You cannot apply to this project.');
  const invited = unwrap(await supabaseAdmin.from('project_invitations').select('id').eq('project_id', project.id).eq('invitee_id', req.user.id).eq('status', 'pending'));
  if (invited.length) throw new HttpError(409, 'You already have an invitation to this project. Accept it instead.');

  const { data: application, error } = await supabaseAdmin.from('project_applications')
    .insert({ project_id: project.id, user_id: req.user.id, ...req.valid.body }).select('*').single();
  if (error?.code === '23505') throw new HttpError(409, 'You already have a pending application.');
  if (error) throw error;
  await notifyMany(await memberIds(project.id, ['leader', 'co_leader']), {
    actorId: req.user.id, type: 'applications', title: 'New application', message: `${await me(req)} applied to join ${project.title}.`,
    link: `/projects/${project.id}/workspace?tab=team`, data: { projectId: project.id, applicationId: application.id }, eventKey: `application:${application.id}`,
  });
  res.status(201).json({ message: 'Application sent', application });
});

export const listApplications = h(async (req, res) => {
  const applications = unwrap(await supabaseAdmin.from('project_applications')
    .select(`id, role, message, status, created_at, resolved_at, user:users!project_applications_user_id_fkey(${PERSON}, interests, status, hours_per_week, university_id)`)
    .eq('project_id', req.project.id).order('created_at', { ascending: false }).limit(200));
  res.json({ applications: applications.map((a) => ({ ...a, match: scoreMatch(a.user, req.project) })) });
});

export const reviewApplication = h(async (req, res) => {
  const { applicationId, decision } = req.params;
  if (!['accept', 'reject'].includes(decision)) throw new HttpError(404, 'Not found');
  const accept = decision === 'accept';
  const userId = unwrap(await supabaseAdmin.rpc('ph_resolve_application', {
    p_project: req.project.id, p_application: applicationId, p_reviewer: req.user.id, p_accept: accept,
  }));
  await track(req, accept ? 'member_joined' : 'application_rejected', { entityType: 'member', entityId: userId, section: 'team' });
  await notify({
    userId, actorId: req.user.id, type: 'applications', title: accept ? 'Application accepted' : 'Application update',
    message: accept ? `Welcome to ${req.project.title}!` : `Your application to ${req.project.title} was not accepted this time.`,
    link: accept ? `/projects/${req.project.id}/workspace` : `/projects/${req.project.id}`, data: { projectId: req.project.id }, eventKey: `application-result:${applicationId}`,
  });
  await clearProjectCache();
  res.json({ message: accept ? 'Applicant added to the team' : 'Application rejected' });
});

export const withdrawApplication = h(async (req, res) => {
  const rows = unwrap(await supabaseAdmin.from('project_applications').update({ status: 'withdrawn', resolved_at: new Date().toISOString() })
    .eq('project_id', req.project.id).eq('user_id', req.user.id).eq('status', 'pending').select('id'));
  if (!rows.length) throw new HttpError(404, 'You have no pending application.');
  res.json({ message: 'Application withdrawn' });
});

export const inviteMember = h(async (req, res) => {
  const { userId, role, message } = req.valid.body;
  if (role === 'co_leader' && !projectCan(req.membership, 'manage')) throw new HttpError(403, 'Only the project leader can invite a co-leader.');
  const invitee = unwrap(await supabaseAdmin.from('users').select('id, role, is_banned, is_public').eq('id', userId).maybeSingle());
  if (!invitee || invitee.is_banned) throw new HttpError(404, 'This person was not found.');
  if (role === 'mentor' && invitee.role !== 'mentor') throw new HttpError(400, 'Only accounts with the mentor role can be invited as a mentor.');
  if (await isBlockedBetween(req.user.id, userId)) throw new HttpError(403, 'You cannot invite this person.');
  const member = unwrap(await supabaseAdmin.from('project_members').select('user_id').eq('project_id', req.project.id).eq('user_id', userId));
  if (member.length) throw new HttpError(409, 'This person is already on the team.');

  const { data: invitation, error } = await supabaseAdmin.from('project_invitations')
    .insert({ project_id: req.project.id, invitee_id: userId, invited_by: req.user.id, role, message: message || null }).select('*').single();
  if (error?.code === '23505') throw new HttpError(409, 'This person already has a pending invitation.');
  if (error) throw error;
  await track(req, 'member_invited', { entityType: 'invitation', entityId: invitation.id, section: 'team' });
  await notify({
    userId, actorId: req.user.id, type: 'invitations', title: 'Project invitation',
    message: `${await me(req)} invited you to join ${req.project.title}${role === 'mentor' ? ' as a mentor' : ''}.`,
    link: '/invitations', data: { projectId: req.project.id, invitationId: invitation.id }, eventKey: `invitation:${invitation.id}`,
  });
  res.status(201).json({ message: 'Invitation sent', invitation });
});

export const listInvitations = h(async (req, res) => {
  const invitations = unwrap(await supabaseAdmin.from('project_invitations')
    .select(`id, role, message, status, created_at, resolved_at, invitee:users!project_invitations_invitee_id_fkey(${PERSON})`)
    .eq('project_id', req.project.id).order('created_at', { ascending: false }).limit(200));
  res.json({ invitations });
});

export const cancelInvitation = h(async (req, res) => {
  const rows = unwrap(await supabaseAdmin.from('project_invitations').update({ status: 'cancelled', resolved_at: new Date().toISOString() })
    .eq('id', req.params.invitationId).eq('project_id', req.project.id).eq('status', 'pending').select('id'));
  if (!rows.length) throw new HttpError(404, 'Invitation not found or already answered.');
  res.json({ message: 'Invitation cancelled' });
});

/** Everything waiting on, or sent by, the signed-in user. */
export const listMyInvitations = h(async (req, res) => {
  const project = 'project:project_id(id, title, summary, category, status, thumbnail)';
  const [invitations, applications] = await Promise.all([
    supabaseAdmin.from('project_invitations').select(`id, role, message, status, created_at, ${project}, inviter:users!project_invitations_invited_by_fkey(${PERSON})`)
      .eq('invitee_id', req.user.id).order('created_at', { ascending: false }).limit(100).then(unwrap),
    supabaseAdmin.from('project_applications').select(`id, role, message, status, created_at, ${project}`)
      .eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(100).then(unwrap),
  ]);
  res.json({ invitations, applications });
});

export const respondToInvitation = h(async (req, res) => {
  const { id, decision } = req.params;
  if (!isUuid(id) || !['accept', 'reject'].includes(decision)) throw new HttpError(404, 'Invitation not found');
  const accept = decision === 'accept';
  const [result] = unwrap(await supabaseAdmin.rpc('ph_respond_invitation', { p_invitation: id, p_user: req.user.id, p_accept: accept }));
  const project = unwrap(await supabaseAdmin.from('projects').select('id, title').eq('id', result.project_id).single());
  req.project = project;
  if (accept) await track(req, 'member_joined', { entityType: 'member', entityId: req.user.id, section: 'team' });
  await notify({
    userId: result.invited_by, actorId: req.user.id, type: 'invitations', title: accept ? 'Invitation accepted' : 'Invitation declined',
    message: `${await me(req)} ${accept ? 'joined' : 'declined to join'} ${project.title}.`, link: `/projects/${project.id}/workspace?tab=team`,
    data: { projectId: project.id }, eventKey: `invitation-result:${id}`,
  });
  await clearProjectCache();
  res.json({ message: accept ? `You joined ${project.title}` : 'Invitation declined', projectId: project.id });
});

export const updateMember = h(async (req, res) => {
  const { userId } = req.params;
  const target = unwrap(await supabaseAdmin.from('project_members').select('role').eq('project_id', req.project.id).eq('user_id', userId).maybeSingle());
  if (!target) throw new HttpError(404, 'Member not found');
  if (target.role === 'leader') throw new HttpError(409, 'Use "transfer leadership" to change the leader.');
  const patch = Object.fromEntries(Object.entries(req.valid.body).filter(([, v]) => v !== undefined));
  if (!Object.keys(patch).length) throw new HttpError(400, 'Nothing to update.');
  if (patch.role === 'mentor' || (target.role === 'mentor' && patch.role)) throw new HttpError(409, 'Mentors join by invitation. Remove and re-invite this person instead.');
  unwrap(await supabaseAdmin.from('project_members').update(patch).eq('project_id', req.project.id).eq('user_id', userId));
  await track(req, 'member_updated', { entityType: 'member', entityId: userId, details: patch, section: 'team' });
  await notify({
    userId, actorId: req.user.id, type: 'team', title: 'Your project role changed', message: `Your role in ${req.project.title} was updated.`, link: `/projects/${req.project.id}/workspace?tab=team`,
  });
  res.json({ message: 'Member updated' });
});

/** Leaders remove members; anyone else may only remove themselves. */
export const removeMember = h(async (req, res) => {
  const { userId } = req.params;
  const leaving = userId === req.user.id;
  if (!leaving && !projectCan(req.membership, 'lead')) throw new HttpError(403, 'Only project leads can remove members.');
  if (!leaving && req.membership.role === 'co_leader') {
    const target = unwrap(await supabaseAdmin.from('project_members').select('role').eq('project_id', req.project.id).eq('user_id', userId).maybeSingle());
    if (target?.role === 'co_leader') throw new HttpError(403, 'Only the project leader can remove a co-leader.');
  }
  unwrap(await supabaseAdmin.rpc('ph_remove_project_member', { p_project: req.project.id, p_user: userId }));
  evictFromRoom(userId, `project:${req.project.id}`);
  await track(req, leaving ? 'member_left' : 'member_removed', { entityType: 'member', entityId: userId, section: 'team' });
  if (!leaving) await notify({ userId, actorId: req.user.id, type: 'team', title: 'Removed from project', message: `You were removed from ${req.project.title}.` });
  await clearProjectCache();
  res.json({ message: leaving ? 'You left the project' : 'Member removed' });
});

export const transferLeadership = h(async (req, res) => {
  const { userId } = req.valid.body;
  unwrap(await supabaseAdmin.rpc('ph_transfer_project_leadership', { p_project: req.project.id, p_from: req.user.id, p_to: userId }));
  await track(req, 'leadership_transferred', { entityType: 'member', entityId: userId, section: 'team' });
  await notify({ userId, actorId: req.user.id, type: 'team', title: 'You are now the project leader', message: `You now lead ${req.project.title}.`, link: `/projects/${req.project.id}/workspace` });
  res.json({ message: 'Leadership transferred' });
});

/** Ranked, explained candidates plus the skills the current team is missing. */
export const getCandidates = h(async (req, res) => {
  const team = unwrap(await supabaseAdmin.from('project_members').select('user_id, user:user_id(skills)').eq('project_id', req.project.id));
  const invited = unwrap(await supabaseAdmin.from('project_invitations').select('invitee_id').eq('project_id', req.project.id).eq('status', 'pending'));
  const blocked = unwrap(await supabaseAdmin.from('blocks').select('blocker_id, blocked_id').or(`blocker_id.eq.${req.user.id},blocked_id.eq.${req.user.id}`));
  const exclude = new Set([...team.map((m) => m.user_id), ...invited.map((i) => i.invitee_id), ...blocked.flatMap((b) => [b.blocker_id, b.blocked_id])]);
  const people = unwrap(await supabaseAdmin.from('users').select(`${PERSON}, interests, status, hours_per_week, university_id`)
    .eq('is_public', true).eq('is_banned', false).in('role', ['user', 'mentor']).neq('skills', '[]').order('last_seen', { ascending: false, nullsFirst: false }).limit(500));
  const candidates = people.filter((p) => !exclude.has(p.id))
    .map(({ university_id, interests, hours_per_week, ...p }) => ({ ...p, match: scoreMatch({ ...p, university_id, interests, hours_per_week }, req.project) }))
    .filter((c) => c.match.matchedSkills.length).sort((a, b) => b.match.score - a.match.score).slice(0, 20);
  res.json({ candidates, skillGap: skillGap(req.project, team.map((m) => m.user)) });
});
