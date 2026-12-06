// Socket.IO messaging synchronization for live messages, typing, read receipts, and presence.

import type { Dispatch, SetStateAction } from 'react';
import { api } from '@/lib/api';
import { useSocket } from '@/hooks/useSocket';
import type { Conversation, Message, User } from '@/types';

interface UseMessagingSocketOptions {
  roomId: string | null;
  selectedUser: User | null;
  user: User | null;
  setMessages: Dispatch<SetStateAction<Message[]>>;
  setConversations: Dispatch<SetStateAction<Conversation[]>>;
  setReadReceipts: Dispatch<SetStateAction<Record<string, boolean>>>;
  setPeerTyping: Dispatch<SetStateAction<boolean>>;
}

export function useMessagingSocket({
  roomId,
  selectedUser,
  user,
  setMessages,
  setConversations,
  setReadReceipts,
  setPeerTyping,
}: UseMessagingSocketOptions) {
  const socket = useSocket({
    onMessage: (msg) => {
      if (msg.roomId !== roomId) return;

      setMessages((previous) => {
        const existingIndex = previous.findIndex((message) =>
          message.id === msg.id ||
          (message.id.startsWith('temp_') &&
            message.content === msg.content &&
            message.sender_id === msg.sender?.id)
        );
        const newMessage = {
          id: msg.id,
          content: msg.content,
          type: msg.type as Message['type'],
          status: 'seen' as const,
          sender: msg.sender,
          sender_id: msg.sender?.id || '',
          room_id: msg.roomId,
          created_at: msg.createdAt || new Date().toISOString(),
          reply_to_content: msg.reply_to_content,
          reactions: [],
        };
        if (existingIndex < 0) return [...previous, newMessage];
        const updated = [...previous];
        updated[existingIndex] = newMessage;
        return updated;
      });

      if (selectedUser) {
        socket.ackDelivered({ messageId: msg.id, roomId: msg.roomId, senderId: msg.sender?.id });
        socket.readMessage({ roomId: msg.roomId, friendId: selectedUser.id, messageIds: [msg.id] });
        api.messages.markAsRead(selectedUser.id).catch(() => {});
      }
    },
    onConversationNewMessage: ({ roomId: incomingRoomId, message: incomingMessage }) => {
      setConversations((previous) => {
        const index = previous.findIndex((conversation) =>
          conversation.room_id === incomingRoomId ||
          conversation.roomId === incomingRoomId ||
          (conversation.user && [user?.id, conversation.user.id].sort().join('_') === incomingRoomId)
        );
        const isCurrentActive = roomId === incomingRoomId;
        if (index < 0) return previous;

        const existing = previous[index];
        const unreadCount = isCurrentActive
          ? 0
          : (existing.unreadCount || existing.unread_count || 0) + 1;
        const updated: Conversation = {
          ...existing,
          last_message: incomingMessage,
          lastMessage: incomingMessage,
          unreadCount,
          unread_count: unreadCount,
        };
        return [updated, ...previous.filter((_, currentIndex) => currentIndex !== index)];
      });

      if (incomingMessage?.id && incomingMessage.sender_id !== user?.id) {
        socket.ackDelivered({
          messageId: incomingMessage.id,
          roomId: incomingRoomId,
          senderId: incomingMessage.sender_id,
        });
      }
    },
    onMessageDelivered: ({ messageId, roomId: deliveredRoomId }) => {
      if (deliveredRoomId !== roomId) return;
      setMessages((previous) => previous.map((message) =>
        message.id === messageId && message.status !== 'seen'
          ? { ...message, status: 'delivered' }
          : message
      ));
    },
    onReaction: (data) => {
      if (data.roomId !== roomId) return;
      setMessages((previous) => previous.map((message) => {
        if (message.id !== data.messageId) return message;
        const reactions = message.reactions || [];
        if (data.action === 'removed') {
          return {
            ...message,
            reactions: reactions.filter((reaction) =>
              !(reaction.user_id === data.userId && reaction.emoji === data.emoji)
            ),
          };
        }
        return {
          ...message,
          reactions: [
            ...reactions.filter((reaction) =>
              !(reaction.user_id === data.userId && reaction.emoji === data.emoji)
            ),
            { emoji: data.emoji, user_id: data.userId },
          ],
        };
      }));
    },
    onReadReceipt: (data) => {
      if (data.roomId !== roomId || data.readBy !== selectedUser?.id) return;
      setReadReceipts((previous) => {
        const updated = { ...previous };
        (data.messageIds || []).forEach((id) => { updated[id] = true; });
        return updated;
      });
      setMessages((previous) => previous.map((message) => {
        if (message.sender_id !== user?.id) return message;
        const readBy = message.read_by || [];
        const updatedReadBy = readBy.includes(selectedUser.id)
          ? readBy
          : [...readBy, selectedUser.id];
        return { ...message, read_by: updatedReadBy, status: 'seen' };
      }));
    },
    onTyping: (data) => {
      if (data.userId === selectedUser?.id) setPeerTyping(true);
    },
    onStopTyping: (data) => {
      if (data.userId === selectedUser?.id) setPeerTyping(false);
    },
  });

  return socket;
}
