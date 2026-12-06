// Squad membership workflows: join requests, approve/reject, remove member, and leader transfer.

import { supabaseAdmin } from '../config/supabase.js';
import { broadcastNotification, getIo } from '../services/socket.service.js';
import { isTeamLeader } from './teams.shared.js';

export async function postJoinRequest(req, res, next) {
  try {
    const userId = req.user.id;
    const { teamId } = req.params;
    const { message = '' } = req.body || {};

    const { data: team } = await supabaseAdmin.from('teams').select('id, name, leader_id, is_open, category').eq('id', teamId).single();
    if (!team) return res.status(404).json({ error: 'Team not found' });

    const { data: mem } = await supabaseAdmin.from('team_members').select('id').eq('team_id', teamId).eq('user_id', userId).maybeSingle();
    if (mem) return res.status(400).json({ error: 'Already a member' });

    if (team.is_open && team.category?.startsWith('community:')) {
      await supabaseAdmin.from('team_members').insert({ team_id: teamId, user_id: userId, role: 'member' });
      const { data: u } = await supabaseAdmin.from('users').select('teams_joined').eq('id', userId).single();
      await supabaseAdmin.from('users').update({ teams_joined: (u?.teams_joined || 0) + 1 }).eq('id', userId);
      return res.status(201).json({ message: 'Joined community successfully', joined: true });
    }

    const { data: existing } = await supabaseAdmin.from('join_requests').select('id').eq('team_id', teamId).eq('user_id', userId).eq('status', 'pending').maybeSingle();
    if (existing) return res.status(400).json({ error: 'Join request already pending' });

    const { data: jr, error } = await supabaseAdmin.from('join_requests').insert({ team_id: teamId, user_id: userId, message }).select().single();
    if (error) throw error;

    const { data: applicant } = await supabaseAdmin.from('users').select('first_name, last_name').eq('id', userId).single();
    const notifTitle = 'New join request';
    const notifMsg = `${applicant?.first_name} ${applicant?.last_name} requested to join ${team.name}`;
    await supabaseAdmin.from('notifications').insert({
      user_id: team.leader_id,
      type: 'team',
      title: notifTitle,
      message: notifMsg,
      data: { teamId, userId },
    });
    broadcastNotification(getIo(), team.leader_id, {
      type: 'team',
      title: notifTitle,
      message: notifMsg,
      metadata: { teamId, userId },
    });

    res.status(201).json({ message: 'Join request submitted', joinRequest: jr });
  } catch (err) {
    next(err);
  }
}

export async function acceptJoinRequest(req, res, next) {
  try {
    const { teamId, requestId } = req.params;
    const userId = req.user.id;

    if (!(await isTeamLeader(teamId, userId))) {
      return res.status(403).json({ error: 'Only team leader can accept' });
    }

    const { data: jr } = await supabaseAdmin.from('join_requests').select('*').eq('id', requestId).single();
    if (!jr) return res.status(404).json({ error: 'Join request not found' });

    await supabaseAdmin.from('team_members').insert({ team_id: teamId, user_id: jr.user_id, role: 'member' });
    await supabaseAdmin.from('join_requests').update({ status: 'accepted' }).eq('id', requestId);

    const { data: team } = await supabaseAdmin.from('teams').select('name').eq('id', teamId).single();
    const acceptTitle = 'Join Request Accepted!';
    const acceptMsg = `You were accepted to join ${team?.name}`;
    await supabaseAdmin.from('notifications').insert({
      user_id: jr.user_id,
      type: 'team',
      title: acceptTitle,
      message: acceptMsg,
      data: { teamId },
    });
    broadcastNotification(getIo(), jr.user_id, {
      type: 'team',
      title: acceptTitle,
      message: acceptMsg,
      metadata: { teamId },
    });

    const { data: u } = await supabaseAdmin.from('users').select('teams_joined').eq('id', jr.user_id).single();
    await supabaseAdmin.from('users').update({ teams_joined: (u?.teams_joined || 0) + 1 }).eq('id', jr.user_id);

    res.json({ message: 'Join request accepted' });
  } catch (err) {
    next(err);
  }
}

export async function rejectJoinRequest(req, res, next) {
  try {
    const { teamId, requestId } = req.params;
    const userId = req.user.id;

    if (!(await isTeamLeader(teamId, userId))) {
      return res.status(403).json({ error: 'Only team leader can reject' });
    }

    await supabaseAdmin.from('join_requests').update({ status: 'rejected' }).eq('id', requestId);
    res.json({ message: 'Join request rejected' });
  } catch (err) {
    next(err);
  }
}

export async function getTeamRequests(req, res, next) {
  try {
    const { teamId } = req.params;
    const userId = req.user.id;

    if (!(await isTeamLeader(teamId, userId))) {
      return res.status(403).json({ error: 'Only team leader can view requests' });
    }

    const { data: requests, error } = await supabaseAdmin
      .from('join_requests')
      .select('*, users(id, first_name, last_name, avatar, avatar_color, university, skills(*))')
      .eq('team_id', teamId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json(requests || []);
  } catch (err) {
    next(err);
  }
}

export async function leaveTeam(req, res, next) {
  try {
    const userId = req.user.id;
    const { id: teamId } = req.params;

    const { data: mem } = await supabaseAdmin
      .from('team_members').select('role').eq('team_id', teamId).eq('user_id', userId).single();
    if (!mem) return res.status(404).json({ error: 'You are not a member of this team' });
    if (mem.role === 'leader') return res.status(400).json({ error: 'Team leader cannot leave. Transfer leadership or delete the team first.' });

    await supabaseAdmin.from('team_members').delete().eq('team_id', teamId).eq('user_id', userId);

    const { data: u } = await supabaseAdmin.from('users').select('teams_joined').eq('id', userId).single();
    await supabaseAdmin.from('users').update({ teams_joined: Math.max(0, (u?.teams_joined || 1) - 1) }).eq('id', userId);

    res.json({ ok: true, message: 'You have left the team' });
  } catch (err) {
    next(err);
  }
}

export async function kickMember(req, res, next) {
  try {
    const leaderId = req.user.id;
    const { id: teamId, memberId } = req.params;

    if (memberId === leaderId) return res.status(400).json({ error: 'Leader cannot kick themselves' });

    if (!(await isTeamLeader(teamId, leaderId))) {
      return res.status(403).json({ error: 'Only team leader can kick members' });
    }

    const { data: targetMem } = await supabaseAdmin
      .from('team_members').select('role').eq('team_id', teamId).eq('user_id', memberId).single();
    if (!targetMem) return res.status(404).json({ error: 'User is not a member of this team' });

    await supabaseAdmin.from('team_members').delete().eq('team_id', teamId).eq('user_id', memberId);

    const { data: team } = await supabaseAdmin.from('teams').select('name').eq('id', teamId).single();
    const kickTitle = 'Removed from Team';
    const kickMsg = `You have been removed from ${team?.name || 'a team'}`;
    await supabaseAdmin.from('notifications').insert({
      user_id: memberId,
      type: 'team',
      title: kickTitle,
      message: kickMsg,
      data: { teamId },
    });
    broadcastNotification(getIo(), memberId, {
      type: 'team',
      title: kickTitle,
      message: kickMsg,
      metadata: { teamId },
    });

    const { data: u } = await supabaseAdmin.from('users').select('teams_joined').eq('id', memberId).single();
    await supabaseAdmin.from('users').update({ teams_joined: Math.max(0, (u?.teams_joined || 1) - 1) }).eq('id', memberId);

    res.json({ ok: true, message: 'Member removed from team' });
  } catch (err) {
    next(err);
  }
}

export async function addMember(req, res, next) {
  try {
    const leaderId = req.user.id;
    const { id: teamId } = req.params;
    const { userId } = req.body || {};

    if (!userId) return res.status(400).json({ error: 'User ID is required' });

    if (!(await isTeamLeader(teamId, leaderId))) {
      return res.status(403).json({ error: 'Only team leader can add members directly' });
    }

    const { data: team } = await supabaseAdmin
      .from('teams')
      .select('name, max_size')
      .eq('id', teamId)
      .single();
    if (!team) return res.status(404).json({ error: 'Team not found' });

    const { count: currentCount } = await supabaseAdmin
      .from('team_members')
      .select('user_id', { count: 'exact', head: true })
      .eq('team_id', teamId);
    if (currentCount >= (team.max_size || 5)) {
      return res.status(400).json({ error: 'Team is already at maximum capacity' });
    }

    const { data: existingMem } = await supabaseAdmin
      .from('team_members').select('role').eq('team_id', teamId).eq('user_id', userId).maybeSingle();
    if (existingMem) return res.status(400).json({ error: 'User is already a member of this team' });

    await supabaseAdmin.from('team_members').insert({ team_id: teamId, user_id: userId, role: 'member' });
    await supabaseAdmin.from('join_requests').delete().eq('team_id', teamId).eq('user_id', userId);

    const addTitle = 'Added to Team';
    const addMsg = `You have been added to the team: ${team.name}`;
    await supabaseAdmin.from('notifications').insert({
      user_id: userId,
      type: 'team',
      title: addTitle,
      message: addMsg,
      data: { teamId },
    });
    broadcastNotification(getIo(), userId, {
      type: 'team',
      title: addTitle,
      message: addMsg,
      metadata: { teamId },
    });

    const { data: u } = await supabaseAdmin.from('users').select('teams_joined').eq('id', userId).single();
    await supabaseAdmin.from('users').update({ teams_joined: (u?.teams_joined || 0) + 1 }).eq('id', userId);

    res.json({ ok: true, message: 'Member added successfully' });
  } catch (err) {
    next(err);
  }
}

export async function transferLeadership(req, res, next) {
  try {
    const leaderId = req.user.id;
    const { id: teamId } = req.params;
    const { newLeaderId } = req.body || {};

    if (!newLeaderId) return res.status(400).json({ error: 'newLeaderId is required' });
    if (newLeaderId === leaderId) return res.status(400).json({ error: 'You are already the leader' });

    if (!(await isTeamLeader(teamId, leaderId))) {
      return res.status(403).json({ error: 'Only the current team leader can transfer leadership' });
    }

    const { data: targetMem } = await supabaseAdmin
      .from('team_members')
      .select('role')
      .eq('team_id', teamId)
      .eq('user_id', newLeaderId)
      .maybeSingle();

    if (!targetMem) {
      return res.status(404).json({ error: 'Target user is not a member of this team' });
    }

    const { error: teamUpdateErr } = await supabaseAdmin
      .from('teams')
      .update({ leader_id: newLeaderId })
      .eq('id', teamId);

    if (teamUpdateErr) throw teamUpdateErr;

    await supabaseAdmin
      .from('team_members')
      .update({ role: 'leader' })
      .eq('team_id', teamId)
      .eq('user_id', newLeaderId);

    await supabaseAdmin
      .from('team_members')
      .update({ role: 'member' })
      .eq('team_id', teamId)
      .eq('user_id', leaderId);

    const { data: team } = await supabaseAdmin
      .from('teams')
      .select('name')
      .eq('id', teamId)
      .single();

    const notifTitle = 'Leadership Transferred';
    const notifMsg = `You are now the team leader of ${team?.name || 'the team'}!`;

    await supabaseAdmin.from('notifications').insert({
      user_id: newLeaderId,
      type: 'team',
      title: notifTitle,
      message: notifMsg,
      data: { teamId },
    });

    broadcastNotification(getIo(), newLeaderId, {
      type: 'team',
      title: notifTitle,
      message: notifMsg,
      metadata: { teamId },
    });

    res.json({ ok: true, message: 'Leadership transferred successfully' });
  } catch (err) {
    next(err);
  }
}
