// The only place chat messages are created or changed. REST and Socket.IO both go through it,
// so room authorization, blocking and message-request rules cannot be bypassed by picking a transport.

import { supabaseAdmin } from '../config/supabase.js';
import { authorizeRoom, isBlockedBetween } from '../authz/rooms.js';
import { HttpError, isUuid, unwrap } from '../utils/http.js';
import { getIo } from './socket.service.js';

const SENDER = '*, sender:sender_id(id, first_name, last_name, avatar, avatar_color)';
const MAX_TEXT = 10_000;
const MAX_MEDIA = 10_000_000; // inline base64 image / voice payloads
const TYPES = ['text', 'image', 'voice', 'video', 'file'];

export async function requireRoom(userId, roomId) {
  const room = await authorizeRoom(userId, roomId);
  if (!room) throw new HttpError(403, 'You do not have access to this conversation.', 'ROOM_FORBIDDEN');
  return room;
}

/** Strangers may send one message request; the recipient decides what happens next. */
async function checkDirectMessage(senderId, room) {
  if (await isBlockedBetween(senderId, room.otherId)) throw new HttpError(403, 'You cannot message this person.');
  const friend = unwrap(await supabaseAdmin.from('friends').select('id').eq('user_id', senderId).eq('friend_id', room.otherId).maybeSingle());
  if (friend) return false;
  const [request] = unwrap(await supabaseAdmin.from('dm_requests').select('id, status, from_user_id')
    .eq('room_id', room.roomId).order('created_at', { ascending: false }).limit(1));
  if (!request) {
    unwrap(await supabaseAdmin.from('dm_requests').insert({ from_user_id: senderId, to_user_id: room.otherId, room_id: room.roomId, status: 'pending' }));
    return true;
  }
  if (request.status === 'accepted') return false;
  if (request.status === 'declined') throw new HttpError(403, 'Message request was declined');
  if (request.from_user_id === senderId) throw new HttpError(403, 'Wait for this person to accept your message request.', 'REQUEST_PENDING');
  // Replying to a request accepts it.
  unwrap(await supabaseAdmin.from('dm_requests').update({ status: 'accepted' }).eq('id', request.id));
  return false;
}

export function toPayload(m) {
  return {
    id: m.id,
    content: m.content,
    type: m.type || 'text',
    sender: m.sender,
    sender_id: m.sender_id,
    roomId: m.room_id,
    createdAt: m.created_at,
    status: m.status || 'sent',
    clientId: m.client_id || null,
    media_url: m.media_url || null,
    voice_url: m.voice_url || null,
    voice_duration: m.voice_duration || null,
    reply_to: m.reply_to || null,
    reply_to_content: m.reply_to_content || null,
    reply_to_sender: m.reply_to_sender || null,
  };
}

export async function createMessage(senderId, input) {
  const room = await requireRoom(senderId, input.roomId);
  const content = typeof input.content === 'string' ? input.content.trim() : '';
  if (!content) throw new HttpError(400, 'Message cannot be empty.');
  const type = TYPES.includes(input.type) ? input.type : 'text';
  const isMedia = type !== 'text' || content.startsWith('{"type":');
  if (content.length > (isMedia ? MAX_MEDIA : MAX_TEXT)) throw new HttpError(413, 'Message is too long.');
  const isRequest = room.kind === 'dm' ? await checkDirectMessage(senderId, room) : false;

  const row = {
    room_id: room.roomId,
    sender_id: senderId,
    content,
    type,
    read_by: [senderId],
    status: 'sent',
    reply_to: isUuid(input.reply_to) ? input.reply_to : null,
    reply_to_content: input.reply_to_content ? String(input.reply_to_content).slice(0, 300) : null,
    reply_to_sender: input.reply_to_sender ? String(input.reply_to_sender).slice(0, 120) : null,
    voice_duration: Number.isFinite(input.voice_duration) ? Math.round(input.voice_duration) : null,
    client_id: typeof input.clientId === 'string' ? input.clientId.slice(0, 64) : null,
  };
  const { data, error } = await supabaseAdmin.from('messages').insert(row).select(SENDER).single();
  if (error?.code === '23505' && row.client_id) {
    // The client retried a send that had already succeeded.
    const message = unwrap(await supabaseAdmin.from('messages').select(SENDER).eq('sender_id', senderId).eq('client_id', row.client_id).single());
    return { message, room, isRequest, duplicate: true };
  }
  if (error) throw error;

  const payload = toPayload(data);
  emitToRoom(room, 'message:received', payload);
  if (room.kind === 'dm') {
    getIo()?.to(`user_${room.otherId}`).emit('conversation:new_message', { roomId: room.roomId, message: payload });
  }
  return { message: data, room, isRequest };
}

/** Emits once across the union of rooms; Socket.IO delivers a single copy per socket. */
function emitToRoom(room, event, payload) {
  const io = getIo();
  if (!io) return;
  let target = io.to(room.roomId);
  if (room.kind === 'dm') target = target.to(`user_${room.users[0]}`).to(`user_${room.users[1]}`);
  target.emit(event, payload);
}

async function loadMessage(userId, messageId) {
  if (!isUuid(messageId)) throw new HttpError(404, 'Message not found');
  const message = unwrap(await supabaseAdmin.from('messages').select('id, sender_id, room_id').eq('id', messageId).maybeSingle());
  const room = message && await authorizeRoom(userId, message.room_id);
  if (!room) throw new HttpError(404, 'Message not found');
  return { message, room };
}

export async function toggleReaction(userId, messageId, emoji) {
  if (typeof emoji !== 'string' || !emoji || emoji.length > 16) throw new HttpError(400, 'Missing emoji');
  const { room } = await loadMessage(userId, messageId);
  const removed = unwrap(await supabaseAdmin.from('message_reactions').delete()
    .eq('message_id', messageId).eq('user_id', userId).eq('emoji', emoji).select('id'));
  if (!removed.length) {
    unwrap(await supabaseAdmin.from('message_reactions')
      .upsert({ message_id: messageId, user_id: userId, emoji }, { onConflict: 'message_id,user_id,emoji', ignoreDuplicates: true }));
  }
  const action = removed.length ? 'removed' : 'added';
  emitToRoom(room, 'message:reaction', { messageId, roomId: room.roomId, emoji, userId, action });
  return action;
}

export async function editMessage(userId, messageId, content) {
  const text = typeof content === 'string' ? content.trim() : '';
  if (!text || text.length > MAX_TEXT) throw new HttpError(400, 'Message must be between 1 and 10,000 characters.');
  const { message, room } = await loadMessage(userId, messageId);
  if (message.sender_id !== userId) throw new HttpError(403, 'You can only edit your own messages.');
  const updated = unwrap(await supabaseAdmin.from('messages').update({ content: text, is_edited: true }).eq('id', messageId).select(SENDER).single());
  emitToRoom(room, 'message:updated', { messageId, roomId: room.roomId, content: text, isEdited: true });
  return updated;
}

export async function removeMessage(userId, messageId) {
  const { message, room } = await loadMessage(userId, messageId);
  if (message.sender_id !== userId) throw new HttpError(403, 'You can only delete your own messages.');
  unwrap(await supabaseAdmin.from('messages').delete().eq('id', messageId));
  emitToRoom(room, 'message:deleted', { messageId, roomId: room.roomId });
  return room.roomId;
}

export async function markRoomRead(userId, roomId, messageIds) {
  const room = await requireRoom(userId, roomId);
  let q = supabaseAdmin.from('messages').select('id, read_by').eq('room_id', room.roomId).neq('sender_id', userId)
    .not('read_by', 'cs', `{${userId}}`).order('created_at', { ascending: false }).limit(200);
  if (Array.isArray(messageIds) && messageIds.length) q = q.in('id', messageIds.filter(isUuid).slice(0, 200));
  const unread = unwrap(await q);
  await Promise.all(unread.map((m) => supabaseAdmin.from('messages')
    .update({ read_by: [...(m.read_by || []), userId], status: 'seen' }).eq('id', m.id)));
  if (unread.length) {
    emitToRoom(room, 'message:read_receipt', {
      roomId: room.roomId, readBy: userId, messageIds: unread.map((m) => m.id), timestamp: new Date().toISOString(),
    });
  }
  return unread.length;
}

export async function markDelivered(userId, messageId) {
  const { message, room } = await loadMessage(userId, messageId);
  if (message.sender_id === userId) return;
  const changed = unwrap(await supabaseAdmin.from('messages').update({ status: 'delivered' }).eq('id', messageId).eq('status', 'sent').select('id'));
  if (changed.length) {
    emitToRoom(room, 'message:delivered', { messageId, roomId: room.roomId, deliveredTo: userId, timestamp: new Date().toISOString() });
  }
}

export async function listMessages(userId, roomId, { limit = 50, skip = 0, search } = {}) {
  const room = await requireRoom(userId, roomId);
  let q = supabaseAdmin.from('messages').select(`${SENDER}, reactions:message_reactions(message_id, emoji, user_id)`, { count: 'exact' })
    .eq('room_id', room.roomId).order('created_at', { ascending: false });
  if (search) q = q.eq('type', 'text').ilike('content', `%${search}%`);
  const { data, error, count } = await q.range(skip, skip + limit - 1);
  if (error) throw error;
  return { room, messages: data.reverse(), total: count || 0 };
}
