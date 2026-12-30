// HTTP handlers for messages. Rules live in services/message.service.js, shared with Socket.IO.

import { supabaseAdmin } from '../config/supabase.js';
import {
  createMessage, editMessage, listMessages, markRoomRead, removeMessage, toggleReaction,
} from '../services/message.service.js';
import { HttpError, h, isUuid, paging, searchTerm, unwrap } from '../utils/http.js';
import { buildDirectRoomId } from './messages.shared.js';

export const saveMessage = h(async (req, res) => {
  const { message, duplicate } = await createMessage(req.user.id, req.body || {});
  res.status(duplicate ? 200 : 201).json(message);
});

/** GET /messages/:friendId — accepts a friend id or a full room id (DM, team or project). */
export const getDmHistory = h(async (req, res) => {
  const { friendId } = req.params;
  const { limit, skip, meta } = paging(req.query, { fallback: 50 });
  const isRoom = friendId.includes('_') || friendId.includes(':');
  const roomId = isRoom ? friendId : buildDirectRoomId(req.user.id, friendId);
  const { room, messages, total } = await listMessages(req.user.id, roomId, { limit, skip, search: searchTerm(req.query.search) });
  res.json({ messages, roomId: room.roomId, pagination: meta(total) });
});

export const markAsRead = h(async (req, res) => {
  const { friendId, roomId, messageIds } = req.body || {};
  const target = roomId || (friendId ? buildDirectRoomId(req.user.id, friendId) : null);
  if (!target) throw new HttpError(400, 'Missing roomId or friendId');
  res.json({ ok: true, readCount: await markRoomRead(req.user.id, target, messageIds) });
});

export const sendDirectMessage = h(async (req, res) => {
  const { receiverId, content } = req.body || {};
  if (!receiverId || typeof content !== 'string' || !content.trim()) throw new HttpError(400, 'Missing receiverId or content');
  const { message, room, isRequest } = await createMessage(req.user.id, { ...req.body, roomId: buildDirectRoomId(req.user.id, receiverId) });
  res.status(201).json({ message, roomId: room.roomId, isRequest });
});

export const getMessageRequests = h(async (req, res) => {
  const requests = unwrap(await supabaseAdmin.from('dm_requests')
    .select('id, room_id, status, created_at, sender:from_user_id(id, first_name, last_name, avatar, avatar_color, university, online_status)')
    .eq('to_user_id', req.user.id).eq('status', 'pending').order('created_at', { ascending: false }).limit(50));
  const result = await Promise.all(requests.map(async (r) => {
    const { data: preview } = await supabaseAdmin.from('messages').select('content').eq('room_id', r.room_id)
      .order('created_at', { ascending: true }).limit(1).maybeSingle();
    const s = r.sender;
    return {
      id: r.id,
      roomId: r.room_id,
      status: r.status,
      createdAt: r.created_at,
      sender: s && {
        id: s.id, firstName: s.first_name, lastName: s.last_name, avatar: s.avatar, avatarColor: s.avatar_color,
        university: s.university, onlineStatus: s.online_status,
      },
      preview: (preview?.content || '').slice(0, 200),
    };
  }));
  res.json({ requests: result, total: result.length });
});

async function resolveRequest(req, status) {
  if (!isUuid(req.params.id)) throw new HttpError(404, 'Request not found');
  const [request] = unwrap(await supabaseAdmin.from('dm_requests').update({ status })
    .eq('id', req.params.id).eq('to_user_id', req.user.id).eq('status', 'pending').select('*'));
  if (!request) throw new HttpError(404, 'Request not found');
  return request;
}

export const acceptMessageRequest = h(async (req, res) => {
  const request = await resolveRequest(req, 'accepted');
  res.json({ ok: true, roomId: request.room_id, senderId: request.from_user_id });
});

export const declineMessageRequest = h(async (req, res) => {
  const request = await resolveRequest(req, 'declined');
  unwrap(await supabaseAdmin.from('messages').delete().eq('room_id', request.room_id).eq('sender_id', request.from_user_id));
  res.json({ ok: true });
});

export const deleteMessage = h(async (req, res) => {
  res.json({ ok: true, roomId: await removeMessage(req.user.id, req.params.id) });
});

export const reactToMessage = h(async (req, res) => {
  res.json({ ok: true, action: await toggleReaction(req.user.id, req.params.id, req.body?.emoji) });
});

export const updateMessage = h(async (req, res) => {
  res.json({ ok: true, message: await editMessage(req.user.id, req.params.id, req.body?.content) });
});
