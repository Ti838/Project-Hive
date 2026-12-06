// Friend request workflows: send, accept, decline, and remove friendships.

import { supabaseAdmin } from '../config/supabase.js';
import { broadcastNotification, getIo } from '../services/socket.service.js';
import { computeRelationshipState } from './friends.graph.controller.js';

export async function sendFriendRequest(req, res, next) {
  try {
    const senderId = req.user.id;
    const receiverId = req.params.userId;
    if (senderId === receiverId) return res.status(400).json({ error: 'Cannot send request to yourself' });

    const rel = await computeRelationshipState(senderId, receiverId);
    if (rel === 'BLOCKED') return res.status(400).json({ error: 'You have blocked this user' });
    if (rel === 'BLOCKED_BY_OTHER') return res.status(400).json({ error: 'This user has blocked you' });
    if (rel === 'FRIEND') return res.status(400).json({ error: 'Already friends' });
    if (rel === 'REQUEST_SENT' || rel === 'REQUEST_RECEIVED') return res.status(400).json({ error: 'Friend request already pending' });

    const { data: request, error } = await supabaseAdmin.from('friend_requests')
      .insert({ from_user_id: senderId, to_user_id: receiverId })
      .select()
      .single();
    if (error) throw error;

    const { data: sender } = await supabaseAdmin.from('users').select('first_name, last_name').eq('id', senderId).single();
    const title = 'New Friend Request';
    const message = `${sender?.first_name} ${sender?.last_name} sent you a friend request`;

    await supabaseAdmin.from('notifications').insert({
      user_id: receiverId,
      type: 'friend_request',
      title,
      message,
      link: '/people',
      is_read: false,
    });

    broadcastNotification(getIo(), receiverId, {
      id: request.id,
      type: 'friend',
      title,
      message,
      is_read: false,
      created_at: new Date().toISOString(),
      metadata: { senderId, requestId: request.id },
    });

    const io = getIo();
    if (io) {
      io.to(senderId).to(receiverId).emit('social:relationship-update', {
        senderId,
        receiverId,
        relationship: 'REQUEST_SENT',
        reverseRelationship: 'REQUEST_RECEIVED',
      });
    }

    res.status(201).json({ message: 'Friend request sent', request });
  } catch (err) {
    next(err);
  }
}

export async function cancelFriendRequest(req, res, next) {
  try {
    const myId = req.user.id;
    const targetId = req.params.userId;

    const { data: deletedReq } = await supabaseAdmin
      .from('friend_requests')
      .delete()
      .eq('from_user_id', myId)
      .eq('to_user_id', targetId)
      .select()
      .maybeSingle();

    if (!deletedReq) return res.status(404).json({ error: 'Request not found' });

    await supabaseAdmin.from('notifications')
      .delete()
      .eq('user_id', targetId)
      .eq('type', 'friend_request');

    const io = getIo();
    if (io) {
      io.to(myId).to(targetId).emit('social:relationship-update', {
        senderId: myId,
        receiverId: targetId,
        relationship: 'NOT_FRIEND',
        reverseRelationship: 'NOT_FRIEND',
      });
    }

    res.json({ ok: true, message: 'Request cancelled successfully' });
  } catch (err) {
    next(err);
  }
}

async function lookupPendingRequest(requestId, userId) {
  if (requestId.length === 36) {
    const { data } = await supabaseAdmin.from('friend_requests').select('*').eq('id', requestId).maybeSingle();
    if (data) return data;
  }
  const { data } = await supabaseAdmin.from('friend_requests')
    .select('*')
    .eq('from_user_id', requestId)
    .eq('to_user_id', userId)
    .eq('status', 'pending')
    .maybeSingle();
  return data || null;
}

export async function acceptFriendRequest(req, res, next) {
  try {
    const userId = req.user.id;
    const request = await lookupPendingRequest(req.params.requestId, userId);

    if (!request) return res.status(404).json({ error: 'Request not found' });
    if (request.to_user_id !== userId) return res.status(403).json({ error: 'Not authorized' });

    await supabaseAdmin.from('friend_requests').delete().eq('id', request.id);

    await supabaseAdmin.from('friends').insert([
      { user_id: request.from_user_id, friend_id: request.to_user_id },
      { user_id: request.to_user_id, friend_id: request.from_user_id },
    ]);

    const { data: accepter } = await supabaseAdmin.from('users').select('first_name, last_name').eq('id', userId).single();
    const title = 'Friend Request Accepted';
    const message = `${accepter?.first_name} ${accepter?.last_name} accepted your friend request`;

    await supabaseAdmin.from('notifications').insert({
      user_id: request.from_user_id,
      type: 'friend_accepted',
      title,
      message,
      link: `/profile/view?id=${userId}`,
      is_read: false,
    });

    broadcastNotification(getIo(), request.from_user_id, {
      id: `friend_accepted_${request.id}_${Date.now()}`,
      type: 'friend',
      title,
      message,
      is_read: false,
      created_at: new Date().toISOString(),
      metadata: { accepterId: userId },
    });

    const io = getIo();
    if (io) {
      io.to(request.from_user_id).to(request.to_user_id).emit('social:relationship-update', {
        senderId: request.from_user_id,
        receiverId: request.to_user_id,
        relationship: 'FRIEND',
        reverseRelationship: 'FRIEND',
      });
    }

    res.json({ message: 'Friend request accepted' });
  } catch (err) {
    next(err);
  }
}

export async function rejectFriendRequest(req, res, next) {
  try {
    const userId = req.user.id;
    const request = await lookupPendingRequest(req.params.requestId, userId);

    if (!request) return res.status(404).json({ error: 'Request not found' });
    if (request.to_user_id !== userId) return res.status(403).json({ error: 'Not authorized' });

    await supabaseAdmin.from('friend_requests').delete().eq('id', request.id);

    const io = getIo();
    if (io) {
      io.to(request.from_user_id).to(request.to_user_id).emit('social:relationship-update', {
        senderId: request.from_user_id,
        receiverId: request.to_user_id,
        relationship: 'NOT_FRIEND',
        reverseRelationship: 'NOT_FRIEND',
      });
    }

    res.json({ message: 'Friend request rejected' });
  } catch (err) {
    next(err);
  }
}

export async function unfriendUser(req, res, next) {
  try {
    const myId = req.user.id;
    const { userId } = req.params;
    if (!userId) return res.status(400).json({ error: 'User ID required' });

    await Promise.all([
      supabaseAdmin.from('friends').delete().eq('user_id', myId).eq('friend_id', userId),
      supabaseAdmin.from('friends').delete().eq('user_id', userId).eq('friend_id', myId),
    ]);

    const io = getIo();
    if (io) {
      io.to(myId).to(userId).emit('social:relationship-update', {
        senderId: myId,
        receiverId: userId,
        relationship: 'NOT_FRIEND',
        reverseRelationship: 'NOT_FRIEND',
      });
    }

    res.json({ ok: true, message: 'Unfriended successfully' });
  } catch (err) {
    next(err);
  }
}

export async function getFriends(req, res, next) {
  try {
    const { data: rows, error } = await supabaseAdmin
      .from('friends')
      .select('friend:friend_id(id, first_name, last_name, avatar, avatar_color, online_status, last_seen, university, major)')
      .eq('user_id', req.user.id);
    if (error) throw error;
    res.json({ friends: (rows || []).map(r => r.friend).filter(Boolean) });
  } catch (err) {
    next(err);
  }
}

export async function getPendingRequests(req, res, next) {
  try {
    const { data: requests, error } = await supabaseAdmin
      .from('friend_requests')
      .select('*, sender:from_user_id(id, first_name, last_name, avatar, avatar_color, university, major)')
      .eq('to_user_id', req.user.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ requests: requests || [] });
  } catch (err) {
    next(err);
  }
}

export async function getSentRequests(req, res, next) {
  try {
    const { data: requests, error } = await supabaseAdmin
      .from('friend_requests')
      .select('*, receiver:to_user_id(id, first_name, last_name, avatar, avatar_color, university, major)')
      .eq('from_user_id', req.user.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ requests: requests || [] });
  } catch (err) {
    next(err);
  }
}

export async function getDMHistory(req, res, next) {
  try {
    const myId = req.user.id;
    const friendId = req.params.friendId;
    const { skip = 0, limit = 50 } = req.query;

    const rel = await computeRelationshipState(myId, friendId);
    if (rel === 'BLOCKED' || rel === 'BLOCKED_BY_OTHER') {
      return res.status(403).json({ error: 'Interaction blocked' });
    }

    const roomId = [myId, friendId].sort().join('_');

    const { data: messages, error } = await supabaseAdmin
      .from('messages')
      .select('*, sender:sender_id(id, first_name, last_name, avatar, avatar_color)')
      .eq('room_id', roomId)
      .range(parseInt(skip), parseInt(skip) + parseInt(limit) - 1)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const toUpdate = (messages || []).filter(m => m.sender_id !== myId && (!m.read_by || !m.read_by.includes(myId)));
    for (const msg of toUpdate) {
      const newReadBy = [...(msg.read_by || []), myId];
      await supabaseAdmin.from('messages').update({ read_by: newReadBy }).eq('id', msg.id);
    }

    res.json({ messages: (messages || []).reverse(), roomId });
  } catch (err) {
    next(err);
  }
}
