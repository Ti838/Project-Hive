// Follow/unfollow and block/unblock user relationships with socket updates.

import { supabaseAdmin } from '../config/supabase.js';
import { broadcastNotification, getIo } from '../services/socket.service.js';
import { computeRelationshipState } from './friends.graph.controller.js';

export async function followUser(req, res, next) {
  try {
    const myId = req.user.id;
    const targetId = req.params.userId;
    if (myId === targetId) return res.status(400).json({ error: 'Cannot follow yourself' });

    const rel = await computeRelationshipState(myId, targetId);
    if (rel === 'BLOCKED' || rel === 'BLOCKED_BY_OTHER') {
      return res.status(400).json({ error: 'Cannot interact with blocked user' });
    }

    const { error } = await supabaseAdmin.from('follows')
      .insert({ follower_id: myId, following_id: targetId });

    if (error && error.code !== '23505') throw error;

    const { data: follower } = await supabaseAdmin.from('users').select('first_name, last_name').eq('id', myId).single();
    await supabaseAdmin.from('notifications').insert({
      user_id: targetId,
      type: 'follow',
      title: 'New Follower',
      message: `${follower?.first_name} ${follower?.last_name} started following you`,
      link: `/profile/view?id=${myId}`,
    });

    broadcastNotification(getIo(), targetId, {
      id: `follow_${myId}_${Date.now()}`,
      type: 'follow',
      title: 'New Follower',
      message: `${follower?.first_name} ${follower?.last_name} started following you`,
      metadata: { followerId: myId },
    });

    const io = getIo();
    if (io) {
      io.to(myId).to(targetId).emit('social:relationship-update', {
        senderId: myId,
        receiverId: targetId,
        relationship: 'FOLLOWING',
        reverseRelationship: 'FOLLOWER',
      });
    }

    res.json({ ok: true, message: 'Followed successfully' });
  } catch (err) {
    next(err);
  }
}

export async function unfollowUser(req, res, next) {
  try {
    const myId = req.user.id;
    const targetId = req.params.userId;

    await supabaseAdmin.from('follows')
      .delete()
      .eq('follower_id', myId)
      .eq('following_id', targetId);

    const io = getIo();
    if (io) {
      io.to(myId).to(targetId).emit('social:relationship-update', {
        senderId: myId,
        receiverId: targetId,
        relationship: 'NOT_FRIEND',
        reverseRelationship: 'NOT_FRIEND',
      });
    }

    res.json({ ok: true, message: 'Unfollowed successfully' });
  } catch (err) {
    next(err);
  }
}

export async function blockUser(req, res, next) {
  try {
    const myId = req.user.id;
    const targetId = req.params.userId;
    if (myId === targetId) return res.status(400).json({ error: 'Cannot block yourself' });

    const { error } = await supabaseAdmin.from('blocks')
      .insert({ blocker_id: myId, blocked_id: targetId });

    if (error && error.code !== '23505') throw error;

    await Promise.all([
      supabaseAdmin.from('friends').delete().eq('user_id', myId).eq('friend_id', targetId),
      supabaseAdmin.from('friends').delete().eq('user_id', targetId).eq('friend_id', myId),
      supabaseAdmin.from('friend_requests').delete().or(`and(from_user_id.eq.${myId},to_user_id.eq.${targetId}),and(from_user_id.eq.${targetId},to_user_id.eq.${myId})`),
      supabaseAdmin.from('follows').delete().or(`and(follower_id.eq.${myId},following_id.eq.${targetId}),and(follower_id.eq.${targetId},following_id.eq.${myId})`),
    ]);

    const io = getIo();
    if (io) {
      io.to(myId).to(targetId).emit('social:relationship-update', {
        senderId: myId,
        receiverId: targetId,
        relationship: 'BLOCKED',
        reverseRelationship: 'BLOCKED_BY_OTHER',
      });
    }

    res.json({ ok: true, message: 'User blocked successfully' });
  } catch (err) {
    next(err);
  }
}

export async function unblockUser(req, res, next) {
  try {
    const myId = req.user.id;
    const targetId = req.params.userId;

    await supabaseAdmin.from('blocks')
      .delete()
      .eq('blocker_id', myId)
      .eq('blocked_id', targetId);

    const io = getIo();
    if (io) {
      io.to(myId).to(targetId).emit('social:relationship-update', {
        senderId: myId,
        receiverId: targetId,
        relationship: 'NOT_FRIEND',
        reverseRelationship: 'NOT_FRIEND',
      });
    }

    res.json({ ok: true, message: 'User unblocked successfully' });
  } catch (err) {
    next(err);
  }
}

export async function getFollowers(req, res, next) {
  try {
    const { data: rows, error } = await supabaseAdmin
      .from('follows')
      .select('follower:follower_id(id, first_name, last_name, avatar, avatar_color, university, major)')
      .eq('following_id', req.user.id);
    if (error) return res.json({ followers: [] });
    res.json({ followers: (rows || []).map(r => r.follower).filter(Boolean) });
  } catch (err) {
    next(err);
  }
}

export async function getFollowing(req, res, next) {
  try {
    const { data: rows, error } = await supabaseAdmin
      .from('follows')
      .select('following:following_id(id, first_name, last_name, avatar, avatar_color, university, major)')
      .eq('follower_id', req.user.id);
    if (error) return res.json({ following: [] });
    res.json({ following: (rows || []).map(r => r.following).filter(Boolean) });
  } catch (err) {
    next(err);
  }
}

export async function getBlockedUsers(req, res, next) {
  try {
    const { data: rows, error } = await supabaseAdmin
      .from('blocks')
      .select('blocked:blocked_id(id, first_name, last_name, avatar, avatar_color, university, major)')
      .eq('blocker_id', req.user.id);
    if (error) return res.json({ blocked: [] });
    res.json({ blocked: (rows || []).map(r => r.blocked).filter(Boolean) });
  } catch (err) {
    next(err);
  }
}
