'use client';
// ─── useSocket — Socket.IO React Hook ─────────────────────────────────────────

import { useEffect, useMemo, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuthStore, useSocketStore } from '@/lib/store';
import { useBrandStore, type RemoteBrandingPayload } from '@/lib/brandConfig';
import { getAccessToken } from '@/lib/api';
import type { SocketMessage, StatusUpdate, CallEvent } from '@/types';

const DEFAULT_SOCKET_URL = 'https://projecthive-backend.onrender.com';

// Singleton socket — one connection shared across all components
let socketSingleton: Socket | null = null;

export function getSocketUrl(): string {
  if (process.env.NEXT_PUBLIC_SOCKET_URL) {
    return process.env.NEXT_PUBLIC_SOCKET_URL.replace(/\/+$/, '');
  }
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '').replace(/\/api$/, '');
  }
  if (typeof window !== 'undefined') {
    const { hostname } = window.location;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:5000';
    }
  }
  return DEFAULT_SOCKET_URL;
}

function getSocket(): Socket {
  if (!socketSingleton) {
    const url = getSocketUrl();

    socketSingleton = io(url, {
      auth: (cb) => {
        // Dynamically provide current token for every connection/reconnection attempt
        cb({ token: getAccessToken() });
      },
      withCredentials: true,
      transports: ['websocket', 'polling'],
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: 25,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });

    // Re-evaluate token dynamically on each reconnection attempt
    socketSingleton.io.on('reconnect_attempt', (attempt) => {
      console.log(`[Socket] Reconnect attempt #${attempt} — syncing fresh access token`);
      if (socketSingleton) {
        socketSingleton.auth = { token: getAccessToken() };
      }
    });

    socketSingleton.io.on('reconnect', (attempt) => {
      console.log(`[Socket] Reconnected successfully after ${attempt} attempts`);
      useSocketStore.getState().setConnected(true);
    });

    socketSingleton.io.on('reconnect_error', (error) => {
      console.warn('[Socket] Reconnection error:', error.message);
    });

    socketSingleton.io.on('reconnect_failed', () => {
      console.error('[Socket] Reconnection failed after maximum attempts');
      useSocketStore.getState().setConnected(false);
    });
  }
  return socketSingleton;
}

export interface WhiteboardDrawPayload {
  roomId: string;
  points?: { x: number; y: number }[];
  color?: string;
  strokeWidth?: number;
  tool?: string;
  text?: string;
  x?: number;
  y?: number;
  [key: string]: unknown;
}

interface UseSocketOptions {
  onMessage?: (msg: SocketMessage) => void;
  onStatusUpdate?: (update: StatusUpdate) => void;
  onUserStatusChanged?: (data: { userId: string; status: string; onlineStatus?: string }) => void;
  onIncomingCall?: (event: CallEvent) => void;
  onTyping?: (data: { userId: string }) => void;
  onStopTyping?: (data: { userId: string }) => void;
  onNotification?: (data: unknown) => void;
  onWhiteboardDraw?: (data: WhiteboardDrawPayload) => void;
  onWhiteboardClear?: () => void;
  onReaction?: (data: { messageId: string; roomId: string; emoji: string; userId: string; action: 'added' | 'removed' }) => void;
  onReadReceipt?: (data: { roomId: string; readBy: string; messageIds: string[]; timestamp: string }) => void;
  onRelationshipUpdate?: (data: { senderId: string; receiverId: string; relationship: string; reverseRelationship: string }) => void;
  onConversationNewMessage?: (data: { roomId: string; message: any }) => void;
  onMessageDelivered?: (data: { messageId: string; roomId: string }) => void;
  onPostNew?: (data: { post?: import('@/types').Post; postId: string; authorId: string }) => void;
  onPostReacted?: (data: { postId: string; type: import('@/types').ReactionType | null; action: string; userId: string; reactionCounts: Record<string, number> }) => void;
  onPostComment?: (data: { postId: string; comment: import('@/types').PostComment; parentCommentId?: string | null; authorId: string }) => void;
  onPostCommentDeleted?: (data: { postId: string; commentId: string }) => void;
  onPostDeleted?: (data: { postId: string }) => void;
  onPostPollVoted?: (data: { postId: string; pollData: any }) => void;
  onAdminReload?: (data: { section?: string }) => void;
  onAdminActivity?: (data: { time?: string; action?: string; details?: string; admin?: string }) => void;
  onAdminPresence?: (data: { activeSockets: number }) => void;
  onStatsInvalidate?: (data: { section?: string }) => void;
}

export function useSocket(options: UseSocketOptions = {}) {
  const { isAuthenticated } = useAuthStore();
  const { setConnected, addOnlineUser, removeOnlineUser, updateUserPresence } = useSocketStore();
  const socketRef = useRef<Socket | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    if (!isAuthenticated) {
      if (socketSingleton?.connected) {
        socketSingleton.disconnect();
        setConnected(false);
      }
      return;
    }

    const socket = getSocket();
    socketRef.current = socket;

    // Update auth token before connecting (handles refreshed tokens)
    socket.auth = { token: getAccessToken() };

    if (!socket.connected) socket.connect();

    // ── Lifecycle ──────────────────────────────────────────────────────────────
    const onConnect = () => {
      setConnected(true);
      socket.emit('heartbeat');
    };

    const onDisconnect = (reason: string) => {
      setConnected(false);
      console.log('[Socket] Disconnected:', reason);
      if (reason === 'io server disconnect') {
        // Disconnected by server, re-authenticate and reconnect
        socket.auth = { token: getAccessToken() };
        socket.connect();
      }
    };

    const onConnectError = (err: Error) => {
      console.warn('[Socket] Connection error:', err.message);
      // Re-evaluate auth token for the next attempt
      socket.auth = { token: getAccessToken() };
      setConnected(false);
    };

    const onError = (err: unknown) => {
      console.warn('[Socket] Centralized socket error:', err);
    };

    // ── Status & Presence ──────────────────────────────────────────────────────
    const onStatusUpdate = (data: StatusUpdate) => {
      if (data.status === 'online') addOnlineUser(data.userId);
      else removeOnlineUser(data.userId);
      optionsRef.current.onStatusUpdate?.(data);
    };

    const onUserStatusChanged = (data: { userId: string; status: string; onlineStatus?: string }) => {
      if (data?.userId) {
        updateUserPresence(data.userId, data.status, data.onlineStatus);
        optionsRef.current.onUserStatusChanged?.(data);
      }
    };

    const onMessage = (msg: SocketMessage) => optionsRef.current.onMessage?.(msg);
    const onIncomingCall = (event: CallEvent) => optionsRef.current.onIncomingCall?.(event);
    const onTyping = (data: { userId: string }) => optionsRef.current.onTyping?.(data);
    const onStopTyping = (data: { userId: string }) => optionsRef.current.onStopTyping?.(data);
    const onNotification = (data: unknown) => optionsRef.current.onNotification?.(data);
    const onWhiteboardDraw = (data: WhiteboardDrawPayload) => optionsRef.current.onWhiteboardDraw?.(data);
    const onWhiteboardClear = () => optionsRef.current.onWhiteboardClear?.();
    const onReaction = (data: Parameters<NonNullable<UseSocketOptions['onReaction']>>[0]) =>
      optionsRef.current.onReaction?.(data);
    const onReadReceipt = (data: Parameters<NonNullable<UseSocketOptions['onReadReceipt']>>[0]) =>
      optionsRef.current.onReadReceipt?.(data);
    const onConversationNewMessage = (data: Parameters<NonNullable<UseSocketOptions['onConversationNewMessage']>>[0]) =>
      optionsRef.current.onConversationNewMessage?.(data);
    const onMessageDelivered = (data: Parameters<NonNullable<UseSocketOptions['onMessageDelivered']>>[0]) =>
      optionsRef.current.onMessageDelivered?.(data);
    const onRelationshipUpdate = (data: Parameters<NonNullable<UseSocketOptions['onRelationshipUpdate']>>[0]) =>
      optionsRef.current.onRelationshipUpdate?.(data);
    const onBrandingUpdate = (nextBrand: RemoteBrandingPayload) => {
      useBrandStore.getState().applyRemoteBranding(nextBrand);
    };
    const onPostNew = (data: Parameters<NonNullable<UseSocketOptions['onPostNew']>>[0]) =>
      optionsRef.current.onPostNew?.(data);
    const onPostReacted = (data: Parameters<NonNullable<UseSocketOptions['onPostReacted']>>[0]) =>
      optionsRef.current.onPostReacted?.(data);
    const onPostComment = (data: Parameters<NonNullable<UseSocketOptions['onPostComment']>>[0]) =>
      optionsRef.current.onPostComment?.(data);
    const onPostCommentDeleted = (data: Parameters<NonNullable<UseSocketOptions['onPostCommentDeleted']>>[0]) =>
      optionsRef.current.onPostCommentDeleted?.(data);
    const onPostDeleted = (data: Parameters<NonNullable<UseSocketOptions['onPostDeleted']>>[0]) =>
      optionsRef.current.onPostDeleted?.(data);
    const onPostPollVoted = (data: Parameters<NonNullable<UseSocketOptions['onPostPollVoted']>>[0]) =>
      optionsRef.current.onPostPollVoted?.(data);
    const onAdminReload = (data: { section?: string }) => optionsRef.current.onAdminReload?.(data || {});
    const onAdminActivity = (data: { time?: string; action?: string; details?: string; admin?: string }) =>
      optionsRef.current.onAdminActivity?.(data || {});
    const onAdminPresence = (data: { activeSockets: number }) => optionsRef.current.onAdminPresence?.(data);
    const onStatsInvalidate = (data: { section?: string }) => optionsRef.current.onStatsInvalidate?.(data || {});

    // ── Register listeners ─────────────────────────────────────────────────────
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('error', onError);
    socket.on('status:update', onStatusUpdate);
    socket.on('user:status_changed', onUserStatusChanged);
    socket.on('branding:update', onBrandingUpdate);

    if (optionsRef.current.onMessage) socket.on('message:received', onMessage);
    if (optionsRef.current.onIncomingCall) socket.on('call:incoming', onIncomingCall);
    if (optionsRef.current.onTyping) socket.on('user:typing', onTyping);
    if (optionsRef.current.onStopTyping) socket.on('user:stop-typing', onStopTyping);
    if (optionsRef.current.onNotification) socket.on('notification:new', onNotification);
    if (optionsRef.current.onWhiteboardDraw) socket.on('whiteboard:draw', onWhiteboardDraw);
    if (optionsRef.current.onWhiteboardClear) socket.on('whiteboard:clear', onWhiteboardClear);
    if (optionsRef.current.onReaction) socket.on('message:reaction', onReaction);
    if (optionsRef.current.onReadReceipt) socket.on('message:read_receipt', onReadReceipt);
    if (optionsRef.current.onConversationNewMessage) socket.on('conversation:new_message', onConversationNewMessage);
    if (optionsRef.current.onMessageDelivered) socket.on('message:delivered', onMessageDelivered);
    if (optionsRef.current.onRelationshipUpdate) socket.on('social:relationship-update', onRelationshipUpdate);
    if (optionsRef.current.onPostNew) socket.on('post:new', onPostNew);
    if (optionsRef.current.onPostReacted) socket.on('post:reacted', onPostReacted);
    if (optionsRef.current.onPostComment) socket.on('post:comment', onPostComment);
    if (optionsRef.current.onPostCommentDeleted) socket.on('post:comment-deleted', onPostCommentDeleted);
    if (optionsRef.current.onPostDeleted) socket.on('post:deleted', onPostDeleted);
    if (optionsRef.current.onPostPollVoted) socket.on('post:poll-voted', onPostPollVoted);
    if (optionsRef.current.onAdminReload) socket.on('admin:reload', onAdminReload);
    if (optionsRef.current.onAdminActivity) socket.on('admin:activity', onAdminActivity);
    if (optionsRef.current.onAdminPresence) socket.on('admin:presence', onAdminPresence);
    if (optionsRef.current.onStatsInvalidate) socket.on('stats:invalidate', onStatsInvalidate);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('error', onError);
      socket.off('status:update', onStatusUpdate);
      socket.off('user:status_changed', onUserStatusChanged);
      socket.off('branding:update', onBrandingUpdate);
      socket.off('message:received', onMessage);
      socket.off('call:incoming', onIncomingCall);
      socket.off('user:typing', onTyping);
      socket.off('user:stop-typing', onStopTyping);
      socket.off('notification:new', onNotification);
      socket.off('whiteboard:draw', onWhiteboardDraw);
      socket.off('whiteboard:clear', onWhiteboardClear);
      socket.off('message:reaction', onReaction);
      socket.off('message:read_receipt', onReadReceipt);
      socket.off('conversation:new_message', onConversationNewMessage);
      socket.off('message:delivered', onMessageDelivered);
      socket.off('social:relationship-update', onRelationshipUpdate);
      socket.off('post:new', onPostNew);
      socket.off('post:reacted', onPostReacted);
      socket.off('post:comment', onPostComment);
      socket.off('post:comment-deleted', onPostCommentDeleted);
      socket.off('post:deleted', onPostDeleted);
      socket.off('post:poll-voted', onPostPollVoted);
      socket.off('admin:reload', onAdminReload);
      socket.off('admin:activity', onAdminActivity);
      socket.off('admin:presence', onAdminPresence);
      socket.off('stats:invalidate', onStatsInvalidate);
    };
  }, [isAuthenticated, setConnected, addOnlineUser, removeOnlineUser, updateUserPresence]);

  return useMemo(() => ({
    get socket() {
      return socketRef.current;
    },
    joinRoom: (roomId: string) => socketRef.current?.emit('join:room', { roomId }),
    leaveRoom: () => socketRef.current?.emit('leave:room'),
    sendMessage: (roomId: string, content: string, extra?: Record<string, unknown>) =>
      socketRef.current?.emit('message:send', { roomId, content, ...extra }),
    ackDelivered: (data: { messageId: string; roomId: string; senderId?: string }) =>
      socketRef.current?.emit('message:ack_delivered', data),
    startTyping: (roomId: string) => socketRef.current?.emit('typing:start', { roomId }),
    stopTyping: (roomId: string) => socketRef.current?.emit('typing:stop', { roomId }),
    reactMessage: (data: { messageId: string; roomId: string; emoji: string }) =>
      socketRef.current?.emit('message:react', data),
    readMessage: (data: { roomId: string; friendId?: string; messageIds?: string[] }) =>
      socketRef.current?.emit('message:read', data),
    initiateCall: (data: { roomId: string; targetId: string; callerName: string; isWebRTC?: boolean; isVoiceOnly?: boolean }) =>
      socketRef.current?.emit('call:initiate', data),
    acceptCall: (data: { roomId: string; targetId: string }) =>
      socketRef.current?.emit('call:accept', data),
    declineCall: (data: { roomId: string; targetId: string }) =>
      socketRef.current?.emit('call:decline', data),
    hangup: (data: { roomId: string; targetId: string }) =>
      socketRef.current?.emit('call:hangup', data),
    emitWhiteboardDraw: (data: unknown) => socketRef.current?.emit('whiteboard:draw', data),
    emitWhiteboardClear: () => socketRef.current?.emit('whiteboard:clear'),
  }), []);
}
