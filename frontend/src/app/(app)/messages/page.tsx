'use client';
// ─── Messages Page (Telegram / Messenger / WhatsApp Studio Grade) ──────────────

import { useEffect, useState, useRef, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Send, X, Reply,
  Image as ImageIcon
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore, useSocketStore } from '@/lib/store';
import { useCallStore } from '@/lib/callStore';
import { displayName } from '@/lib/utils';
import type { Message, User, Conversation } from '@/types';
import { ConversationList, type ConversationFilter } from '@/features/messaging/components/ConversationList';
import { MessageComposer } from '@/features/messaging/components/MessageComposer';
import { MessageThread } from '@/features/messaging/components/MessageThread';
import { useVoiceNoteRecorder } from '@/features/messaging/hooks/useVoiceNoteRecorder';
import { useMessagingSocket } from '@/features/messaging/hooks/useMessagingSocket';

// Messenger Floating Reactions
import { renderReplySnippet } from '@/components/messages/messageUtils';

// ─── Messages Core Content ──────────────────────────────────────────────────
function MessagesContent() {
  const searchParams = useSearchParams();
  const deepLinkUserId = searchParams.get('user') || searchParams.get('userId');

  const { user } = useAuthStore();
  const isConnected = useSocketStore((s) => s.isConnected);
  const onlineUsers = useSocketStore((s) => s.onlineUsers);
  const userStatuses = useSocketStore((s) => s.userStatuses);

  const getUserPresence = useCallback((u?: User | null) => {
    if (!u) return { isOnline: false, status: 'offline' as const };
    const tracked = userStatuses[u.id];
    const isOnline = onlineUsers.includes(u.id) || tracked?.onlineStatus === 'online' || u.online_status === 'online';
    const rawStatus = tracked?.status || (isOnline ? 'online' : 'offline');
    const status = (rawStatus === 'busy' ? 'busy' : rawStatus === 'away' ? 'away' : isOnline ? 'online' : 'offline') as 'online' | 'busy' | 'away' | 'offline';
    return { isOnline, status };
  }, [onlineUsers, userStatuses]);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [content, setContent] = useState('');
  const [typing, setTyping] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<ConversationFilter>('all');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [imageAttachment, setImageAttachment] = useState<{ url: string; name?: string; size?: string } | null>(null);
  const [readReceipts, setReadReceipts] = useState<Record<string, boolean>>({});

  const typingTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const roomId = selectedUser && user?.id ? [user.id, selectedUser.id].sort().join('_') : null;

  const { startCall: triggerLiveKitCall } = useCallStore();

  const socket = useMessagingSocket({
    roomId,
    selectedUser,
    user,
    setMessages,
    setConversations,
    setReadReceipts,
    setPeerTyping,
  });

  const {
    isRecording,
    recordingSeconds,
    startVoiceRecording,
    cancelVoiceRecording,
    finishVoiceRecording,
  } = useVoiceNoteRecorder({ roomId, sendMessage: socket.sendMessage });

  const handleInitiateCall = (type: 'voice' | 'video') => {
    if (!selectedUser) return;
    triggerLiveKitCall({
      scope: 'direct',
      targetId: selectedUser.id,
      callType: type === 'voice' ? 'audio' : 'video',
      targetUser: selectedUser,
      socketEmit: (ev, data) => socket.socket?.emit(ev, data),
    });

    if (roomId) {
      socket.sendMessage(
        roomId,
        `📞 Join my ${type} call: In-App Collaborative Room`,
        { type: 'call_invite', callType: type }
      );
    }
  };

  // Initial fetch of conversation list
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    handleResize();
    window.addEventListener('resize', handleResize);

    api.messages.getConversations().then((res) => {
      if (res.ok && res.conversations) {
        const norm: Conversation[] = res.conversations.map((c: any) => ({
          ...c,
          room_id: c.room_id || c.roomId || (c.user && user?.id ? [user.id, c.user.id].sort().join('_') : ''),
          user: c.user || c.friend,
          last_message: c.last_message || c.lastMessage,
          unread_count: c.unread_count ?? c.unreadCount ?? 0,
          unreadCount: c.unread_count ?? c.unreadCount ?? 0,
          is_pinned: Boolean(c.is_pinned ?? c.isPinned),
          isPinned: Boolean(c.is_pinned ?? c.isPinned),
        })).filter((c: any) => c.user);
        setConversations(norm);

        // Auto-select deep-link user if present
        if (deepLinkUserId) {
          const match = norm.find((c) => c.user?.id === deepLinkUserId);
          if (match) {
            setSelectedUser(match.user);
          } else {
            api.users.getById(deepLinkUserId).then((uRes) => {
              if (uRes.ok && uRes.id) {
                setSelectedUser(uRes);
              }
            });
          }
        }
      }
      setLoading(false);
    }).catch(() => setLoading(false));

    return () => window.removeEventListener('resize', handleResize);
  }, [deepLinkUserId, user?.id]);

  // Load messages & acknowledge read when user selected
  useEffect(() => {
    if (!selectedUser || !roomId) return;
    setMessages([]);
    socket.joinRoom(roomId);

    api.messages.getRoom(roomId, 50, 0).then((res) => {
      if (res.ok && res.messages) {
        setMessages(res.messages);
      }
    });

    // Mark messages as read in DB and trigger socket read receipt
    api.messages.markAsRead(selectedUser.id).catch(() => {});
    socket.readMessage({ roomId, friendId: selectedUser.id });

    // Reset unread count locally in sidebar
    setConversations((prev) =>
      prev.map((c) => (c.user?.id === selectedUser.id ? { ...c, unreadCount: 0, unread_count: 0 } : c))
    );

    return () => { socket.leaveRoom(); };
  }, [selectedUser, roomId, socket]);

  const handleTogglePin = async (e: React.MouseEvent, conv: Conversation) => {
    e.stopPropagation();
    const targetRoomId = conv.room_id || conv.roomId || (conv.user && user?.id ? [user.id, conv.user.id].sort().join('_') : '');
    if (!targetRoomId) return;

    const nextPinnedState = !(conv.isPinned || conv.is_pinned);
    setConversations((prev) =>
      prev.map((c) => (c.room_id === targetRoomId || c.user?.id === conv.user?.id ? { ...c, isPinned: nextPinnedState, is_pinned: nextPinnedState } : c))
    );

    try {
      await api.messages.togglePin(targetRoomId);
    } catch {
      // Revert if error
      setConversations((prev) =>
        prev.map((c) => (c.room_id === targetRoomId || c.user?.id === conv.user?.id ? { ...c, isPinned: !nextPinnedState, is_pinned: !nextPinnedState } : c))
      );
    }
  };

  const handleSelectImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      setImageAttachment({
        url: reader.result as string,
        name: file.name,
        size: `${sizeMb} MB`,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (!file) continue;

        const reader = new FileReader();
        reader.onload = () => {
          const sizeKb = (file.size / 1024).toFixed(0);
          setImageAttachment({
            url: reader.result as string,
            name: `Screenshot-${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.png`,
            size: `${sizeKb} KB`,
          });
        };
        reader.readAsDataURL(file);
        return;
      }
    }
  };

  const handleReact = (messageId: string, emoji: string) => {
    if (!roomId) return;
    socket.reactMessage({ messageId, roomId, emoji });
    api.messages.react(messageId, emoji).catch(() => {});
  };

  const sendMessage = async () => {
    if ((!content.trim() && !imageAttachment) || !roomId || sending || !user) return;
    setSending(true);
    const extra: Record<string, unknown> = {};
    if (replyTo) {
      extra.reply_to = replyTo.id;
      const snippet = renderReplySnippet(replyTo.content);
      extra.reply_to_content = snippet.label;
      extra.reply_to_sender = displayName(replyTo.sender ?? undefined);
    }

    let payload = content.trim();
    if (imageAttachment) {
      payload = JSON.stringify({
        type: 'image',
        url: imageAttachment.url,
        caption: content.trim(),
      });
    }

    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const optimisticMsg: Message = {
      id: tempId,
      content: payload,
      type: (imageAttachment ? 'image' : 'text') as Message['type'],
      status: 'sent',
      sender: user,
      sender_id: user.id,
      room_id: roomId,
      created_at: new Date().toISOString(),
      reply_to_content: extra.reply_to_content as string | undefined,
      reactions: [],
    };

    // 1. Optimistically append locally for instant response
    setMessages((prev) => [...prev, optimisticMsg]);

    // 2. Update conversation list preview
    setConversations((prev) => {
      const idx = prev.findIndex(
        (c) => c.room_id === roomId || c.roomId === roomId || (c.user && [user?.id, c.user.id].sort().join('_') === roomId)
      );
      if (idx !== -1) {
        const existing = prev[idx];
        const updated: Conversation = {
          ...existing,
          last_message: optimisticMsg,
          lastMessage: optimisticMsg,
        };
        return [updated, ...prev.filter((_, i) => i !== idx)];
      }
      return prev;
    });

    // 3. Emit via socket
    socket.sendMessage(roomId, payload, extra);

    // 4. Fallback HTTP send if not connected
    if (!socket.socket?.connected && selectedUser) {
      api.messages.sendDirectMessage({
        receiverId: selectedUser.id,
        content: payload,
        roomId,
        reply_to: extra.reply_to as string | undefined,
        reply_to_content: extra.reply_to_content as string | undefined,
        reply_to_sender: extra.reply_to_sender as string | undefined,
      }).catch((e: any) => console.warn('[Chat] HTTP send fallback error:', e));
    }

    setContent('');
    setImageAttachment(null);
    setReplyTo(null);
    setSending(false);
    socket.stopTyping(roomId);
  };

  const handleTyping = (val: string) => {
    setContent(val);
    if (!roomId) return;
    if (!typing) { socket.startTyping(roomId); setTyping(true); }
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => { socket.stopTyping(roomId); setTyping(false); }, 1500);
  };

  // Segment conversations
  const pinnedConversations = conversations.filter((c) => c.isPinned || c.is_pinned);
  const unpinnedConversations = conversations.filter((c) => !(c.isPinned || c.is_pinned));

  const applyFilter = (list: Conversation[]) => {
    return list.filter((c) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        displayName(c.user).toLowerCase().includes(q) ||
        Boolean(c.user?.university?.toLowerCase().includes(q)) ||
        Boolean(c.user?.email?.toLowerCase().includes(q)) ||
        Boolean(c.last_message?.content && typeof c.last_message.content === 'string' && c.last_message.content.toLowerCase().includes(q));

      if (!matchSearch) return false;
      if (filterTab === 'unread') return (c.unreadCount || c.unread_count || 0) > 0;
      return true;
    });
  };

  const filteredPinned = applyFilter(pinnedConversations);
  const filteredUnpinned = applyFilter(unpinnedConversations);

  const showList = !selectedUser || !isMobile;

  return (
    <div className="h-[calc(100vh-4rem)] overflow-hidden flex flex-col md:flex-row min-h-0 w-full select-none bg-background">
      {showList && (
        <ConversationList
          conversations={conversations}
          filteredPinned={filteredPinned}
          filteredUnpinned={filteredUnpinned}
          filterTab={filterTab}
          getUserPresence={getUserPresence}
          isMobile={isMobile}
          loading={loading}
          onFilterTabChange={setFilterTab}
          onSearchChange={setSearch}
          onSelectUser={setSelectedUser}
          onTogglePin={handleTogglePin}
          search={search}
          selectedUser={selectedUser}
        />
      )}

      {/* Chat Panel */}
      {selectedUser && (
        <div className="flex-1 flex flex-col min-w-0 h-full min-h-0 bg-card/20">
          <MessageThread
            currentUserId={user?.id}
            getUserPresence={getUserPresence}
            isConnected={isConnected}
            isMobile={isMobile}
            messages={messages}
            onBack={() => setSelectedUser(null)}
            onCall={handleInitiateCall}
            onReact={handleReact}
            onReply={setReplyTo}
            peerTyping={peerTyping}
            readReceipts={readReceipts}
            selectedUser={selectedUser}
          />

          {/* Reply preview */}
          <AnimatePresence>
            {replyTo && (() => {
              const snippet = renderReplySnippet(replyTo.content);
              return (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="flex items-center gap-2.5 px-4 py-2 bg-muted/90 border-t border-border"
                >
                  <Reply className="w-4 h-4 text-primary shrink-0" />
                  {snippet.isMedia && snippet.mediaUrl && (
                    <img
                      src={snippet.mediaUrl}
                      alt="reply attachment"
                      className="w-7 h-7 rounded-md object-cover border border-border/70 shrink-0"
                    />
                  )}
                  <div className="text-xs text-muted-foreground flex-1 min-w-0 truncate">
                    <span className="font-semibold text-foreground mr-1.5">
                      {displayName(replyTo.sender ?? undefined)}:
                    </span>
                    <span className="text-foreground/80 font-medium">{snippet.label}</span>
                  </div>
                  <button onClick={() => setReplyTo(null)} className="p-1.5 hover:bg-accent rounded-lg tap-press">
                    <X className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                  </button>
                </motion.div>
              );
            })()}
          </AnimatePresence>

          {/* Attachment Staging Banner */}
          <AnimatePresence>
            {imageAttachment && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="flex items-center gap-3 px-4 py-2.5 bg-primary/10 dark:bg-primary/5 border-t border-border"
              >
                <div className="relative">
                  <img
                    src={imageAttachment.url}
                    alt="Attachment preview"
                    className="w-12 h-12 rounded-xl object-cover border border-primary/30 shadow-xs shrink-0"
                  />
                  <span className="absolute -top-1 -right-1 bg-primary text-primary-foreground text-[9px] font-bold px-1 rounded-full">
                    IMG
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-primary" />
                    <p className="text-xs font-bold text-foreground truncate">
                      {imageAttachment.name || 'Pasted Image / Screenshot'}
                    </p>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {imageAttachment.size || 'Image Ready'} · Add caption & hit Enter
                  </p>
                </div>
                <button
                  onClick={() => setImageAttachment(null)}
                  className="p-1.5 hover:bg-destructive/10 rounded-lg text-muted-foreground hover:text-destructive tap-press transition-colors"
                  title="Remove attachment"
                >
                  <X className="w-4 h-4" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <MessageComposer
            content={content}
            imageAttachment={imageAttachment}
            isRecording={isRecording}
            recordingSeconds={recordingSeconds}
            sending={sending}
            onCancelRecording={cancelVoiceRecording}
            onContentChange={handleTyping}
            onFinishRecording={finishVoiceRecording}
            onPaste={handlePaste}
            onSelectImage={handleSelectImage}
            onSendMessage={sendMessage}
            onStartRecording={startVoiceRecording}
          />
        </div>
      )}

      {/* Empty state when no conversation is selected on desktop */}
      {!selectedUser && !isMobile && (
        <div className="flex-1 flex items-center justify-center text-muted-foreground">
          <div className="text-center p-6 max-w-sm">
            <div className="w-16 h-16 rounded-3xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4 shadow-inner">
              <Send className="w-7 h-7" />
            </div>
            <h2 className="font-bold text-base text-foreground mb-1">Select a conversation</h2>
            <p className="text-xs leading-relaxed">Choose a friend from the left sidebar or start a new direct collaboration session.</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<div className="h-full flex items-center justify-center text-sm text-muted-foreground">Loading workspace…</div>}>
      <MessagesContent />
    </Suspense>
  );
}

