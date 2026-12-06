// Shared messaging helpers: deterministic DM room IDs and Socket.IO broadcast fanout.

export function buildDirectRoomId(userA, userB) {
  return [userA, userB].sort().join('_');
}

export function formatMessageBroadcastPayload(message) {
  return {
    id: message.id,
    content: message.content,
    type: message.type || 'text',
    sender: message.sender,
    roomId: message.room_id,
    createdAt: message.created_at,
    status: message.status || 'sent',
    reply_to: message.reply_to || null,
    reply_to_content: message.reply_to_content || null,
    reply_to_sender: message.reply_to_sender || null,
  };
}

export function emitMessageCreated(io, message, senderId, explicitReceiverId = null) {
  if (!io || !message) return;
  const payload = formatMessageBroadcastPayload(message);
  const roomId = message.room_id;

  io.to(roomId).emit('message:received', payload);

  const otherId = explicitReceiverId || (roomId && roomId.includes('_')
    ? roomId.split('_').find((p) => p !== senderId)
    : null);

  if (otherId) {
    io.to('user_' + otherId).emit('message:received', payload);
    io.to('user_' + otherId).emit('conversation:new_message', {
      roomId,
      message: payload,
    });
  }
}
