// Direct and team chat messages, reactions, conversations, and call UI types.

import type { User } from './user';

export interface Message {
  id: string;
  room_id: string;
  sender_id: string;
  content: string;
  type: 'text' | 'voice' | 'image' | 'system';
  status?: 'sent' | 'delivered' | 'seen';
  media_url?: string | null;
  voice_url?: string | null;
  voice_duration?: number | null;
  is_pinned?: boolean;
  read_by?: string[];
  reply_to?: string;
  reply_to_content?: string;
  reply_to_sender?: string;
  created_at: string;
  sender?: User;
  reactions?: Array<{ emoji: string; user_id: string }>;
}

export interface Conversation {
  id?: string;
  room_id: string;
  roomId?: string;
  user: User;
  friend?: User;
  lastMessage?: Message | null;
  last_message?: Message | null;
  unreadCount: number;
  unread_count?: number;
  isPinned?: boolean;
  is_pinned?: boolean;
}

export interface Notification {
  id: string;
  user_id: string;
  type: string;
  title?: string;
  message: string;
  data?: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
}

export interface SocketMessage {
  id: string;
  content: string;
  type: string;
  sender: User;
  roomId: string;
  createdAt: string;
  reply_to?: string;
  reply_to_content?: string;
  reply_to_sender?: string;
}

export interface CallEvent {
  roomId: string;
  callerId?: string;
  callerName?: string;
  isWebRTC?: boolean;
  isVoiceOnly?: boolean;
  isGroup?: boolean;
  teamId?: string;
}
