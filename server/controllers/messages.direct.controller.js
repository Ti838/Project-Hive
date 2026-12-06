// Message CRUD & thread actions: send, upload media/voice, edit, delete, react, pin, and read.

import { supabaseAdmin } from '../config/supabase.js';
import { getIo } from '../services/socket.service.js';
import { buildDirectRoomId, emitMessageCreated } from './messages.shared.js';

export async function saveMessage(req, res, next) {
  try {
    const { roomId, content, type, reply_to, reply_to_content, reply_to_sender } = req.body;
    const userId = req.user.id;

    const { data: message, error } = await supabaseAdmin
      .from('messages')
      .insert({
        room_id: roomId,
        sender_id: userId,
        content,
        type: type || 'text',
        read_by: [userId],
        reply_to: reply_to || null,
        reply_to_content: reply_to_content || null,
        reply_to_sender: reply_to_sender || null,
      })
      .select('*, sender:sender_id(id, first_name, last_name, avatar, avatar_color)')
      .single();

    if (error) throw error;

    emitMessageCreated(getIo(), message, userId);

    res.status(201).json(message);
  } catch (err) {
    next(err);
  }
}

export async function getDmHistory(req, res, next) {
  try {
    const myId = req.user.id;
    const { friendId } = req.params;
    const { skip = 0, limit = 50 } = req.query;

    const roomId = friendId.includes('_') ? friendId : buildDirectRoomId(myId, friendId);

    const { data: messages, error } = await supabaseAdmin
      .from('messages')
      .select('*, sender:sender_id(id, first_name, last_name, avatar, avatar_color)')
      .eq('room_id', roomId)
      .order('created_at', { ascending: false })
      .range(+skip, +skip + +limit - 1);

    if (error) throw error;

    const messageIds = (messages || []).map(m => m.id).filter(Boolean);
    const reactionsMap = {};
    if (messageIds.length > 0) {
      const { data: reactions } = await supabaseAdmin
        .from('message_reactions')
        .select('message_id, emoji, user_id')
        .in('message_id', messageIds);
      (reactions || []).forEach(r => {
        if (!reactionsMap[r.message_id]) reactionsMap[r.message_id] = [];
        reactionsMap[r.message_id].push(r);
      });
    }

    const messagesWithReactions = (messages || []).reverse().map(m => ({
      ...m,
      reactions: reactionsMap[m.id] || [],
    }));

    res.json({ messages: messagesWithReactions, roomId });
  } catch (err) {
    next(err);
  }
}

export async function markAsRead(req, res, next) {
  try {
    const myId = req.user.id;
    const { friendId, roomId: givenRoomId, messageIds } = req.body || {};
    const roomId = givenRoomId || (friendId ? buildDirectRoomId(myId, friendId) : null);
    if (!roomId) return res.status(400).json({ error: 'Missing roomId or friendId' });

    let query = supabaseAdmin
      .from('messages')
      .select('id, read_by')
      .eq('room_id', roomId)
      .neq('sender_id', myId);

    if (messageIds && Array.isArray(messageIds) && messageIds.length > 0) {
      query = query.in('id', messageIds);
    }

    const { data: msgs, error } = await query;
    if (error) throw error;

    const toUpdate = (msgs || []).filter((m) => !m.read_by || !m.read_by.includes(myId));

    if (toUpdate.length > 0) {
      await Promise.all(
        toUpdate.map((m) => {
          const newReadBy = [...(m.read_by || []), myId];
          return supabaseAdmin
            .from('messages')
            .update({ read_by: newReadBy, status: 'seen' })
            .eq('id', m.id);
        })
      );
    }

    const io = getIo();
    if (io) {
      const readPayload = {
        roomId,
        readBy: myId,
        messageIds: toUpdate.map((m) => m.id),
        timestamp: new Date().toISOString(),
      };
      io.to(roomId).emit('message:read_receipt', readPayload);

      if (roomId.includes('_')) {
        const otherId = roomId.split('_').find((p) => p !== myId);
        if (otherId) {
          io.to('user_' + otherId).emit('message:read_receipt', readPayload);
        }
      }
    }

    res.json({ ok: true, readCount: toUpdate.length });
  } catch (err) {
    next(err);
  }
}

export async function sendDirectMessage(req, res, next) {
  try {
    const senderId = req.user.id;
    const { receiverId, content, roomId: givenRoomId, reply_to, reply_to_content, reply_to_sender } = req.body || {};
    if (!receiverId || !content?.trim()) return res.status(400).json({ error: 'Missing receiverId or content' });

    const roomId = givenRoomId || buildDirectRoomId(senderId, receiverId);

    const { data: friendship } = await supabaseAdmin
      .from('friends')
      .select('id')
      .eq('user_id', senderId)
      .eq('friend_id', receiverId)
      .maybeSingle();

    const areFriends = !!friendship;

    if (!areFriends) {
      const { data: existingReq } = await supabaseAdmin
        .from('dm_requests')
        .select('id, status')
        .eq('room_id', roomId)
        .maybeSingle();

      if (!existingReq) {
        await supabaseAdmin.from('dm_requests').insert({
          from_user_id: senderId,
          to_user_id: receiverId,
          room_id: roomId,
          status: 'pending',
        });
      } else if (existingReq.status === 'declined') {
        return res.status(403).json({ error: 'Message request was declined' });
      }
    }

    const { data: message, error } = await supabaseAdmin
      .from('messages')
      .insert({
        room_id: roomId,
        sender_id: senderId,
        content: content.trim(),
        read_by: [senderId],
        reply_to: reply_to || null,
        reply_to_content: reply_to_content || null,
        reply_to_sender: reply_to_sender || null,
      })
      .select('*, sender:sender_id(id, first_name, last_name, avatar, avatar_color)')
      .single();

    if (error) throw error;

    emitMessageCreated(getIo(), message, senderId, receiverId);

    res.status(201).json({ message, roomId, isRequest: !areFriends });
  } catch (err) {
    next(err);
  }
}

export async function getMessageRequests(req, res, next) {
  try {
    const myId = req.user.id;
    const { data: requests, error } = await supabaseAdmin
      .from('dm_requests')
      .select(`
        id, room_id, status, created_at,
        sender:from_user_id(id, first_name, last_name, avatar, avatar_color, university, online_status)
      `)
      .eq('to_user_id', myId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) throw error;

    const result = await Promise.all((requests || []).map(async r => {
      const { data: preview } = await supabaseAdmin
        .from('messages')
        .select('content, created_at')
        .eq('room_id', r.room_id)
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      return {
        id: r.id,
        roomId: r.room_id,
        status: r.status,
        createdAt: r.created_at,
        sender: r.sender ? {
          id: r.sender.id,
          firstName: r.sender.first_name,
          lastName: r.sender.last_name,
          avatar: r.sender.avatar,
          avatarColor: r.sender.avatar_color,
          university: r.sender.university,
          onlineStatus: r.sender.online_status,
        } : null,
        preview: preview?.content || '',
      };
    }));

    res.json({ requests: result, total: result.length });
  } catch (err) {
    next(err);
  }
}

export async function acceptMessageRequest(req, res, next) {
  try {
    const myId = req.user.id;
    const { id } = req.params;

    const { data: req_ } = await supabaseAdmin.from('dm_requests').select('*').eq('id', id).single();
    if (!req_) return res.status(404).json({ error: 'Request not found' });
    if (req_.to_user_id !== myId) return res.status(403).json({ error: 'Not authorized' });

    await supabaseAdmin.from('dm_requests').update({ status: 'accepted' }).eq('id', id);
    res.json({ ok: true, roomId: req_.room_id, senderId: req_.from_user_id });
  } catch (err) {
    next(err);
  }
}

export async function declineMessageRequest(req, res, next) {
  try {
    const myId = req.user.id;
    const { id } = req.params;

    const { data: req_ } = await supabaseAdmin.from('dm_requests').select('*').eq('id', id).single();
    if (!req_) return res.status(404).json({ error: 'Request not found' });
    if (req_.to_user_id !== myId) return res.status(403).json({ error: 'Not authorized' });

    await supabaseAdmin.from('dm_requests').update({ status: 'declined' }).eq('id', id);
    await supabaseAdmin.from('messages').delete().eq('room_id', req_.room_id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function deleteMessage(req, res, next) {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { data: msg } = await supabaseAdmin.from('messages').select('sender_id, room_id').eq('id', id).maybeSingle();
    if (!msg) return res.status(404).json({ error: 'Not found' });
    if (msg.sender_id !== userId) return res.status(403).json({ error: 'Unauthorized' });

    await supabaseAdmin.from('message_reactions').delete().eq('message_id', id);
    await supabaseAdmin.from('messages').delete().eq('id', id);

    const io = getIo();
    if (io) {
      io.to(msg.room_id).emit('message:deleted', { messageId: id, roomId: msg.room_id });
    }

    res.json({ ok: true, roomId: msg.room_id });
  } catch (err) {
    next(err);
  }
}

export async function reactToMessage(req, res, next) {
  try {
    const { id: messageId } = req.params;
    const { emoji } = req.body || {};
    const userId = req.user.id;

    if (!emoji) return res.status(400).json({ error: 'Missing emoji' });

    const { data: existing } = await supabaseAdmin
      .from('message_reactions')
      .select('id')
      .eq('message_id', messageId)
      .eq('user_id', userId)
      .eq('emoji', emoji)
      .maybeSingle();

    if (existing) {
      await supabaseAdmin.from('message_reactions').delete().eq('id', existing.id);
      return res.json({ ok: true, action: 'removed' });
    }

    await supabaseAdmin.from('message_reactions').insert({
      message_id: messageId,
      user_id: userId,
      emoji,
    });

    res.json({ ok: true, action: 'added' });
  } catch (err) {
    next(err);
  }
}

export async function updateMessage(req, res, next) {
  try {
    const { id } = req.params;
    const { content } = req.body;
    const userId = req.user.id;

    const { data: msg } = await supabaseAdmin.from('messages').select('sender_id, room_id').eq('id', id).maybeSingle();
    if (!msg) return res.status(404).json({ error: 'Message not found' });
    if (msg.sender_id !== userId) return res.status(403).json({ error: 'Unauthorized to edit this message' });

    const { data: updatedMsg, error } = await supabaseAdmin
      .from('messages')
      .update({ content, is_edited: true })
      .eq('id', id)
      .select('*, sender:sender_id(id, first_name, last_name, avatar, avatar_color)')
      .maybeSingle();

    let finalMsg = updatedMsg;
    if (error) {
      const { data: fallbackMsg, error: err2 } = await supabaseAdmin
        .from('messages')
        .update({ content })
        .eq('id', id)
        .select('*, sender:sender_id(id, first_name, last_name, avatar, avatar_color)')
        .maybeSingle();
      if (err2) throw err2;
      finalMsg = fallbackMsg;
    }

    const io = getIo();
    if (io && finalMsg) {
      io.to(msg.room_id).emit('message:updated', { messageId: id, roomId: msg.room_id, content: finalMsg.content });
    }

    res.json({ ok: true, message: finalMsg });
  } catch (err) {
    next(err);
  }
}
