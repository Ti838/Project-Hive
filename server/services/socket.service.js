// Realtime layer: presence, authorized rooms, targeted delivery and call signalling.
// Every socket sits in `user_<id>`; staff also join `admins`. Anything private is emitted to one of
// those or to an authorized chat room, never to every connected client.

import { supabaseAdmin } from '../config/supabase.js';
import { effectiveRole, isStaff } from '../authz/permissions.js';
import { cacheService } from './cache.service.js';

export const ADMIN_ROOM = 'admins';
let _io = null;
export function setIo(io) { _io = io; }
export function getIo() { return _io; }

const activeUsers = new Map(); // userId -> Set of sockets on this instance
const isUserId = (id) => id && id !== 'admin';

export function emitToAdmins(event, payload) { _io?.to(ADMIN_ROOM).emit(event, payload); }
export function emitToUser(userId, event, payload) { if (userId) _io?.to(`user_${userId}`).emit(event, payload); }

export async function registerUserSocket(socket) {
  const { userId } = socket;
  if (!activeUsers.has(userId)) activeUsers.set(userId, new Set());
  const sockets = activeUsers.get(userId);
  sockets.add(socket);

  // The bare id is what social-graph events target.
  socket.join([`user_${userId}`, String(userId)]);
  if (isStaff(effectiveRole(socket.user))) socket.join(ADMIN_ROOM);

  if (sockets.size === 1) await setPresence(userId, 'online');
}

export async function unregisterUserSocket(socket) {
  const sockets = activeUsers.get(socket.userId);
  if (!sockets) return;
  sockets.delete(socket);
  if (sockets.size === 0) {
    activeUsers.delete(socket.userId);
    await setPresence(socket.userId, 'offline');
  }
}

async function setPresence(userId, status) {
  const lastSeen = new Date().toISOString();
  if (isUserId(userId)) {
    const { error } = await supabaseAdmin.from('users').update({ online_status: status, last_seen: lastSeen }).eq('id', userId);
    if (error) console.warn('[Socket] Presence update failed:', error.message);
    if (cacheService.isRedisReady && cacheService.redisClient) {
      const op = status === 'online' ? 'sadd' : 'srem';
      cacheService.redisClient[op]('online_users', userId).catch(() => {});
    }
  }
  _io?.emit('status:update', { userId, status, lastSeen });
  _io?.emit('user:status_changed', { userId, status: status === 'online' ? 'available' : 'offline', onlineStatus: status });
  emitToAdmins('admin:presence', { activeSockets: activeUsers.size });
}

export function getActiveUsers() { return [...activeUsers.keys()]; }
export function isUserOnline(userId) { return activeUsers.has(userId); }

/** Closes live connections for revoked sessions so sign-out is immediate, not just for new requests. */
export function disconnectUser(userId, { only, except } = {}) {
  for (const socket of [...(activeUsers.get(userId) || [])]) {
    if (only && socket.sessionId !== only) continue;
    if (except && socket.sessionId === except) continue;
    socket.emit('session:revoked', { reason: 'signed_out' });
    socket.disconnect(true);
  }
}

/** Removes someone's live access to a room when they leave or are removed from a team or project. */
export function evictFromRoom(userId, roomId) {
  _io?.in(`user_${userId}`).socketsLeave(roomId);
}

// ── Chat rooms ──────────────────────────────────────────────────────────────

function fail(socket, err) {
  if (!(err.status >= 400 && err.status < 500)) console.error('[Socket] Handler failed:', err.message);
  socket.emit('error', { message: err.status < 500 ? err.message : 'Something went wrong. Please try again.', code: err.publicCode });
}

/** Wraps a handler so a bad payload or failed check becomes an error event, never a crash. */
export function safely(socket, handler) {
  return async (data, ack) => {
    try {
      const result = await handler(data ?? {});
      if (typeof ack === 'function') ack({ ok: true, ...result });
    } catch (err) {
      if (typeof ack === 'function') ack({ ok: false, error: err.status < 500 ? err.message : 'Something went wrong.' });
      fail(socket, err);
    }
  };
}

// message.service imports getIo from this module, so load it lazily to keep the graph acyclic at startup.
const messages = () => import('./message.service.js');

export async function handleJoinRoom(socket, data) {
  const { requireRoom } = await messages();
  const room = await requireRoom(socket.userId, typeof data === 'string' ? data : data.roomId);
  // One active room per kind: opening another DM leaves the previous one, but not the team you are in.
  socket.chatRooms ||= {};
  const previous = socket.chatRooms[room.kind];
  if (previous && previous !== room.roomId) leaveRoom(socket, previous);
  socket.join(room.roomId);
  socket.chatRooms[room.kind] = room.roomId;
  socket.roomId = room.roomId;
  socket.to(room.roomId).emit('user:online', { userId: socket.userId, roomId: room.roomId });
  const members = await _io.in(room.roomId).fetchSockets();
  const onlineUsers = [...new Set(members.map((s) => [...s.rooms].find((r) => r.startsWith('user_'))?.slice(5)))].filter((id) => id && id !== socket.userId);
  socket.emit('room:joined', { roomId: room.roomId, onlineUsers });
}

function leaveRoom(socket, roomId) {
  socket.leave(roomId);
  socket.to(roomId).emit('user:offline', { userId: socket.userId, roomId });
  for (const [kind, id] of Object.entries(socket.chatRooms || {})) if (id === roomId) delete socket.chatRooms[kind];
  if (socket.roomId === roomId) socket.roomId = Object.values(socket.chatRooms || {})[0] || null;
}

export function handleLeaveRoom(socket, data) {
  const requested = typeof data === 'string' ? data : data?.roomId;
  const rooms = requested ? [requested.replace(/^team:/, '')] : Object.values(socket.chatRooms || {});
  rooms.filter((r) => Object.values(socket.chatRooms || {}).includes(r)).forEach((r) => leaveRoom(socket, r));
}

export async function handleSendMessage(socket, data) {
  const now = Date.now();
  if (!socket.msgRateLimit || now > socket.msgRateLimit.resetAt) socket.msgRateLimit = { count: 0, resetAt: now + 2000 };
  socket.msgRateLimit.count += 1;
  if (socket.msgRateLimit.count > 10) {
    throw Object.assign(new Error('You are sending messages too quickly. Please wait a moment.'), { status: 429 });
  }
  const { createMessage, toPayload } = await messages();
  const { message } = await createMessage(socket.userId, { ...data, roomId: data.roomId || data.teamId });
  return { message: toPayload(message) };
}

export async function handleMessageDelivered(socket, data) {
  await (await messages()).markDelivered(socket.userId, data.messageId);
}

export async function handleMessageReact(socket, data) {
  await (await messages()).toggleReaction(socket.userId, data.messageId, data.emoji);
}

export async function handleMessageRead(socket, data) {
  const roomId = data.roomId || (data.friendId ? [socket.userId, data.friendId].sort().join('_') : socket.roomId);
  await (await messages()).markRoomRead(socket.userId, roomId, data.messageIds);
}

/** Only rooms the socket was allowed to join can receive typing or whiteboard events from it. */
function joinedRoom(socket, requested) {
  const roomId = (requested || socket.roomId || '').replace(/^team:/, '');
  return roomId && Object.values(socket.chatRooms || {}).includes(roomId) ? roomId : null;
}

export function handleTyping(socket, data, isTyping) {
  const roomId = joinedRoom(socket, data?.roomId || data?.teamId);
  if (roomId) socket.to(roomId).emit(isTyping ? 'user:typing' : 'user:stop-typing', { userId: socket.userId, roomId });
}

export function handleWhiteboard(socket, event, data) {
  const roomId = joinedRoom(socket);
  if (roomId) socket.to(roomId).emit(event, data);
}

export function broadcastNotification(io, recipientId, notification) {
  const target = io || _io;
  if (target && recipientId) target.to(`user_${recipientId}`).emit('notification:new', notification);
}

// ── Call signalling ─────────────────────────────────────────────────────────

async function areFriends(a, b) {
  const { data, error } = await supabaseAdmin.from('friends').select('id').eq('user_id', a).eq('friend_id', b).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function handleCallInitiate(socket, data) {
  const { roomId, targetId, callerName, isWebRTC, isVoiceOnly } = data;
  if (!roomId || !targetId) return;
  if (!(await areFriends(socket.userId, targetId))) {
    socket.emit('call:error', { message: 'You must be friends to call this person' });
    return;
  }
  const online = await _io.in(`user_${targetId}`).fetchSockets();
  if (!online.length) {
    socket.emit('call:error', { message: 'User is currently offline' });
    return;
  }
  emitToUser(targetId, 'call:incoming', {
    roomId, callerName: String(callerName || '').slice(0, 120), callerId: socket.userId, isWebRTC: Boolean(isWebRTC), isVoiceOnly: Boolean(isVoiceOnly),
  });
}

/** Relays accept / decline / hang-up, but only between two people who may call each other. */
export async function relayCallEvent(socket, data, event) {
  const { roomId, targetId } = data;
  if (!targetId || !(await areFriends(socket.userId, targetId))) return;
  emitToUser(targetId, event, { roomId });
}

export async function handleGroupCallInitiate(socket, data) {
  const { roomId, teamId, callerName } = data;
  const { requireRoom } = await messages();
  if (!roomId) return;
  const room = await requireRoom(socket.userId, teamId);
  const { data: members, error } = await supabaseAdmin.from('team_members').select('user_id').eq('team_id', room.id).neq('user_id', socket.userId);
  if (error) throw error;
  members.forEach((m) => emitToUser(m.user_id, 'call:incoming', {
    roomId, callerName: String(callerName || '').slice(0, 120), callerId: socket.userId, isGroup: true, teamId: room.id,
  }));
}
