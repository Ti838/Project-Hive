import { supabaseAdmin } from '../config/supabase.js';
import { cacheService } from './cache.service.js';

let _io = null;
export function setIo(io) {
  _io = io;
  if (typeof global !== 'undefined') {
    global.io = io;
  }
}
export function getIo() {
  return _io || (typeof global !== 'undefined' ? global.io : null);
}

const activeUsers = new Map(); // userId -> Set of sockets
const userActivity = new Map(); // userId -> { lastActivity: ISO string }

export async function registerUserSocket(socket) {
  if (!activeUsers.has(socket.userId)) {
    activeUsers.set(socket.userId, new Set());
  }
  const sockets = activeUsers.get(socket.userId);
  sockets.add(socket);

  // Join personal user room for targeted notifications & direct dual-dispatch
  socket.join('user_' + socket.userId);

  const now = new Date().toISOString();
  userActivity.set(socket.userId, { lastActivity: now });

  if (sockets.size === 1) {
    try {
      await supabaseAdmin.from('users').update({ online_status: 'online', last_seen: now }).eq('id', socket.userId);
    } catch (_) { /* non-fatal */ }

    // Distributed Redis presence sync
    if (cacheService.isRedisReady && cacheService.redisClient) {
      cacheService.redisClient.sadd('online_users', socket.userId).catch(() => {});
    }

    if (_io) {
      _io.emit('status:update', { userId: socket.userId, status: 'online', lastSeen: now });
      _io.emit('user:status_changed', { userId: socket.userId, status: 'available', onlineStatus: 'online' });
      _io.emit('admin:presence', { activeSockets: activeUsers.size });
    }
  }

  // Track activity on any socket event (heartbeat)
  socket.on('heartbeat', () => {
    const ts = new Date().toISOString();
    userActivity.set(socket.userId, { lastActivity: ts });
  });
}

export async function unregisterUserSocket(socket) {
  const userId = socket.userId;
  const sockets = activeUsers.get(userId);
  if (sockets) {
    sockets.delete(socket);
    if (sockets.size === 0) {
      activeUsers.delete(userId);
      const now = new Date().toISOString();
      userActivity.set(userId, { lastActivity: now });
      try {
        await supabaseAdmin.from('users').update({ online_status: 'offline', last_seen: now }).eq('id', userId);
      } catch (_) { /* non-fatal */ }

      // Remove from distributed Redis presence
      if (cacheService.isRedisReady && cacheService.redisClient) {
        cacheService.redisClient.srem('online_users', userId).catch(() => {});
      }

      if (_io) {
        _io.emit('status:update', { userId, status: 'offline', lastSeen: now });
        _io.emit('user:status_changed', { userId, status: 'offline', onlineStatus: 'offline' });
        _io.emit('admin:presence', { activeSockets: activeUsers.size });
      }
    }
  }
}

export function getUserSocket(userId) {
  const sockets = activeUsers.get(userId);
  return (sockets && sockets.size > 0) ? Array.from(sockets)[0] : null;
}
export function getUserSockets(userId) {
  const sockets = activeUsers.get(userId);
  return (sockets && sockets.size > 0) ? Array.from(sockets) : [];
}
export function getActiveUsers() { return Array.from(activeUsers.keys()); }
export function isUserOnline(userId) { return activeUsers.has(userId); }

export async function handleJoinRoom(socket, data) {
  const roomId = typeof data === 'string' ? data : data?.roomId;
  if (!roomId) return socket.emit('error', { message: 'Missing roomId' });

  if (socket.roomId) {
    socket.leave(socket.roomId);
    socket.to(socket.roomId).emit('user:offline', { userId: socket.userId, timestamp: new Date() });
  }

  socket.join(roomId);
  socket.roomId = roomId;
  socket.to(roomId).emit('user:online', { userId: socket.userId, timestamp: new Date() });

  const roomSockets = await socket.in(roomId).fetchSockets?.() || [];
  const onlineUserIds = roomSockets.map(s => s.userId).filter(id => id && id !== socket.userId);
  socket.emit('room:joined', { roomId, onlineUsers: onlineUserIds });
}

export async function handleLeaveRoom(socket) {
  if (socket.roomId) {
    socket.leave(socket.roomId);
    socket.to(socket.roomId).emit('user:offline', { userId: socket.userId, timestamp: new Date() });
    socket.roomId = null;
  }
}

export async function handleSendMessage(socket, io, data) {
  try {
    const roomId = data.roomId || data.teamId;
    const { content, type, reply_to, reply_to_content, reply_to_sender, media_url, voice_url, voice_duration } = data;
    if (!content || !roomId) return socket.emit('error', { message: 'Missing content or roomId' });

    // Safety: Per-socket burst rate limiting (max 10 messages per 2 seconds)
    const nowTs = Date.now();
    if (!socket.msgRateLimit || nowTs > socket.msgRateLimit.resetAt) {
      socket.msgRateLimit = { count: 0, resetAt: nowTs + 2000 };
    }
    socket.msgRateLimit.count++;
    if (socket.msgRateLimit.count > 10) {
      return socket.emit('error', { message: 'Message rate limit exceeded. Please wait 2 seconds.' });
    }

    // Safety: Payload size constraint
    if (typeof content === 'string' && content.length > 50000) {
      return socket.emit('error', { message: 'Message exceeds maximum allowed length of 50,000 characters.' });
    }

    // Insert payload
    const insertData = {
      room_id: roomId,
      sender_id: socket.userId,
      content,
      type: type || 'text',
      read_by: [socket.userId],
      status: 'sent',
    };
    if (reply_to)         insertData.reply_to         = reply_to;
    if (reply_to_content) insertData.reply_to_content = reply_to_content;
    if (reply_to_sender)  insertData.reply_to_sender  = reply_to_sender;
    if (media_url)        insertData.media_url        = media_url;
    if (voice_url)        insertData.voice_url        = voice_url;
    if (voice_duration)   insertData.voice_duration   = voice_duration;

    // Save to Supabase
    const { data: message, error } = await supabaseAdmin
      .from('messages')
      .insert(insertData)
      .select('*, sender:sender_id(id, first_name, last_name, avatar, avatar_color)')
      .single();

    if (error) {
      console.error('[ProjectHive] DB insert error:', error.message, error.details);
      return socket.emit('error', { message: 'Failed to save message: ' + error.message });
    }

    const payload = {
      id: message.id,
      content: message.content,
      type: message.type || 'text',
      sender: message.sender,
      roomId: message.room_id,
      createdAt: message.created_at,
      status: message.status || 'sent',
      media_url: message.media_url || null,
      voice_url: message.voice_url || null,
      voice_duration: message.voice_duration || null,
      reply_to: message.reply_to || null,
      reply_to_content: message.reply_to_content || null,
      reply_to_sender: message.reply_to_sender || null,
    };

    // 1. Broadcast to active room members
    io.to(roomId).emit('message:received', payload);

    // 2. Dual-dispatch to recipient's personal user channel (never miss messages live)
    if (roomId && roomId.includes('_')) {
      const recipientId = roomId.split('_').find(p => p !== socket.userId);
      if (recipientId) {
        io.to('user_' + recipientId).emit('message:received', payload);
        io.to('user_' + recipientId).emit('conversation:new_message', {
          roomId,
          message: payload,
        });
      }
    }
  } catch (err) {
    console.error('[ProjectHive] Send message error:', err);
    socket.emit('error', { message: 'Failed to send message' });
  }
}

export async function handleMessageDelivered(socket, io, data) {
  try {
    const { messageId, roomId, senderId } = data || {};
    if (!messageId) return;

    // Update status to 'delivered' in DB if currently 'sent'
    try {
      await supabaseAdmin
        .from('messages')
        .update({ status: 'delivered' })
        .eq('id', messageId)
        .eq('status', 'sent');
    } catch {
      /* non-fatal delivery status update */
    }

    const targetSender = senderId || (roomId && roomId.includes('_') ? roomId.split('_').find(p => p !== socket.userId) : null);
    if (targetSender) {
      io.to('user_' + targetSender).emit('message:delivered', {
        messageId,
        roomId: roomId || socket.roomId,
        deliveredTo: socket.userId,
        timestamp: new Date().toISOString(),
      });
    }

    if (roomId) {
      io.to(roomId).emit('message:delivered', {
        messageId,
        roomId,
        deliveredTo: socket.userId,
        timestamp: new Date().toISOString(),
      });
    }
  } catch (err) {
    console.warn('[Socket] Delivery ack error:', err.message);
  }
}


export function handleTyping(socket, io, data) {
  const roomId = data.roomId || data.teamId || socket.roomId;
  if (!roomId) return;
  if (data.isTyping) {
    socket.to(roomId).emit('user:typing', { userId: socket.userId });
  } else {
    socket.to(roomId).emit('user:stop-typing', { userId: socket.userId });
  }
}

export async function handleMessageReact(socket, io, data) {
  try {
    const { messageId, roomId, emoji } = data;
    if (!messageId || !emoji) return;
    const userId = socket.userId;

    const { data: existing } = await supabaseAdmin
      .from('message_reactions')
      .select('id')
      .eq('message_id', messageId)
      .eq('user_id', userId)
      .eq('emoji', emoji)
      .maybeSingle();

    let action = 'added';
    if (existing) {
      await supabaseAdmin.from('message_reactions').delete().eq('id', existing.id);
      action = 'removed';
    } else {
      await supabaseAdmin.from('message_reactions').insert({
        message_id: messageId,
        user_id: userId,
        emoji,
      });
    }

    const targetRoom = roomId || socket.roomId;
    if (targetRoom) {
      io.to(targetRoom).emit('message:reaction', {
        messageId,
        roomId: targetRoom,
        emoji,
        userId,
        action,
      });
    }
  } catch (err) {
    console.error('[ProjectHive] Reaction error:', err.message);
  }
}

export async function handleMessageRead(socket, io, data) {
  try {
    const { roomId, friendId, messageIds } = data;
    const targetRoom = roomId || (friendId ? [socket.userId, friendId].sort().join('_') : socket.roomId);
    if (!targetRoom) return;

    // Update in database
    if (friendId) {
      const { data: msgs } = await supabaseAdmin
        .from('messages')
        .select('id, read_by')
        .eq('room_id', targetRoom)
        .neq('sender_id', socket.userId);

      const toUpdate = (msgs || []).filter(m => !m.read_by || !m.read_by.includes(socket.userId));
      for (const msg of toUpdate) {
        const newReadBy = [...(msg.read_by || []), socket.userId];
        await supabaseAdmin.from('messages').update({ read_by: newReadBy }).eq('id', msg.id);
      }
    }

    io.to(targetRoom).emit('message:read_receipt', {
      roomId: targetRoom,
      readBy: socket.userId,
      messageIds: messageIds || [],
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[ProjectHive] Read receipt error:', err.message);
  }
}

export function broadcastNotification(io, recipientId, notification) {
  const targetIo = io || _io || (typeof global !== 'undefined' ? global.io : null);
  
  // 1. Dual-dispatch to personal user room (cross-worker/cluster resilient)
  if (targetIo && recipientId) {
    try {
      targetIo.to('user_' + recipientId).emit('notification:new', notification);
    } catch {
      /* non-fatal room broadcast */
    }
  }

  // 2. Direct socket dispatch to local connected sockets
  const userSockets = getUserSockets(recipientId);
  userSockets.forEach(socket => {
    try {
      socket.emit('notification:new', notification);
    } catch {
      /* non-fatal socket notification */
    }
  });
}

export function broadcastToRoom(io, roomId, event, data) {
  if (_io) _io.to(roomId).emit(event, data);
}

export async function handleCallInitiate(socket, data) {
  const { roomId, targetId, callerName, isWebRTC, isVoiceOnly } = data;

  console.log('[Call] 📞 Call initiation request:', {
    from: socket.userId,
    to: targetId,
    roomId,
    isWebRTC,
    isVoiceOnly
  });

  if (!roomId || !targetId) {
    console.error('[Call] ❌ Missing roomId or targetId');
    return;
  }

  // Server-side friend-gating: verify friendship before allowing call
  try {
    const { data: friendship } = await supabaseAdmin
      .from('friends')
      .select('id')
      .eq('user_id', socket.userId)
      .eq('friend_id', targetId)
      .maybeSingle();

    if (!friendship) {
      console.warn('[Call] ⚠️ Not friends:', socket.userId, '->', targetId);
      socket.emit('call:error', { message: 'You must be friends to call this person' });
      return;
    }

    console.log('[Call] ✅ Friendship verified');
  } catch (e) {
    console.error('[Call] ⚠️ Friendship check error:', e.message);
    // If DB check fails, allow the call (fail-open for UX)
  }

  // Emit call:incoming to ALL sockets of the target user (mobile + PC = both ring)
  const targetSockets = getUserSockets(targetId);

  console.log('[Call] Target user sockets:', {
    targetId,
    socketCount: targetSockets.length,
    socketIds: targetSockets.map(s => s.id)
  });

  if (targetSockets.length > 0) {
    const payload = {
      roomId,
      callerName,
      callerId: socket.userId,
      isWebRTC: !!isWebRTC,
      isVoiceOnly: !!isVoiceOnly
    };

    console.log('[Call] 📤 Emitting call:incoming to', targetSockets.length, 'sockets');

    const targetIo = _io || (typeof global !== 'undefined' ? global.io : null);
    if (targetIo) {
      targetIo.to('user_' + targetId).emit('call:incoming', payload);
    }

    targetSockets.forEach(s => {
      s.emit('call:incoming', payload);
      console.log('[Call] 📨 Sent to socket:', s.id);
    });

    console.log('[Call] ✅ Call notification sent successfully');
  } else {
    // Target user is offline
    console.warn('[Call] ❌ Target user offline:', targetId);
    socket.emit('call:error', { message: 'User is currently offline' });
  }
}

export function handleCallAccept(socket, data) {
  const { roomId, targetId } = data;
  if (!roomId || !targetId) return;
  const targetIo = _io || (typeof global !== 'undefined' ? global.io : null);
  if (targetIo) targetIo.to('user_' + targetId).emit('call:accepted', { roomId });
  const targetSockets = getUserSockets(targetId);
  targetSockets.forEach(s => s.emit('call:accepted', { roomId }));
}

export function handleCallDecline(socket, data) {
  const { roomId, targetId } = data;
  if (!roomId || !targetId) return;
  const targetIo = _io || (typeof global !== 'undefined' ? global.io : null);
  if (targetIo) targetIo.to('user_' + targetId).emit('call:declined', { roomId });
  const targetSockets = getUserSockets(targetId);
  targetSockets.forEach(s => s.emit('call:declined', { roomId }));
}

export async function handleCallHangup(socket, data) {
  const { roomId, targetId } = data || {};
  if (roomId) {
    try {
      const { data: call } = await supabaseAdmin
        .from('call_sessions')
        .select('id, started_at')
        .eq('room_name', roomId)
        .neq('status', 'ended')
        .maybeSingle();

      if (call) {
        const started = new Date(call.started_at || Date.now()).getTime();
        const durationSeconds = Math.max(0, Math.round((Date.now() - started) / 1000));
        await supabaseAdmin
          .from('call_sessions')
          .update({
            status: 'ended',
            ended_at: new Date().toISOString(),
            duration_seconds: durationSeconds,
            updated_at: new Date().toISOString(),
          })
          .eq('id', call.id);
      }
    } catch (err) {
      console.warn('[Call] Error updating call session on hangup:', err.message);
    }
  }

  if (targetId) {
    const targetIo = _io || (typeof global !== 'undefined' ? global.io : null);
    if (targetIo) targetIo.to('user_' + targetId).emit('call:hungup', { roomId });
    const targetSockets = getUserSockets(targetId);
    targetSockets.forEach(s => s.emit('call:hungup', { roomId }));
  }
}


// ── Group Call: notify all team members ──────────────────────────────────────
export async function handleGroupCallInitiate(socket, data) {
  const { roomId, teamId, callerName } = data;
  if (!roomId || !teamId) return;

  try {
    // Get all team members except the caller
    const { data: members } = await supabaseAdmin
      .from('team_members')
      .select('user_id')
      .eq('team_id', teamId)
      .neq('user_id', socket.userId);

    if (!members) return;

    // Notify each online team member
    for (const member of members) {
      const memberSocket = getUserSocket(member.user_id);
      if (memberSocket) {
        memberSocket.emit('call:incoming', {
          roomId,
          callerName,
          callerId: socket.userId,
          isGroup: true,
          teamId
        });
      }
    }
  } catch (err) {
    console.error('[ProjectHive] Group call error:', err);
  }
}
