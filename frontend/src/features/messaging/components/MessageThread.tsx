'use client';

// Active conversation stream with live reactions, pins, calls, and reply anchors.

import { useEffect, useRef } from 'react';
import { ChevronLeft, Phone, Video } from 'lucide-react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { UserProfileHoverCard } from '@/components/ui/UserProfileHoverCard';
import { MessageBubble } from '@/components/messages/MessageBubble';
import { displayName, timeAgo } from '@/lib/utils';
import type { Message, User } from '@/types';

interface MessageThreadProps {
  currentUserId?: string;
  getUserPresence: (user?: User | null) => {
    isOnline: boolean;
    status: 'online' | 'busy' | 'away' | 'offline';
  };
  isConnected: boolean;
  isMobile: boolean;
  messages: Message[];
  onBack: () => void;
  onCall: (type: 'voice' | 'video') => void;
  onReact: (messageId: string, emoji: string) => void;
  onReply: (message: Message) => void;
  peerTyping: boolean;
  readReceipts: Record<string, boolean>;
  selectedUser: User;
}

export function MessageThread({
  currentUserId,
  getUserPresence,
  isConnected,
  isMobile,
  messages,
  onBack,
  onCall,
  onReact,
  onReply,
  peerTyping,
  readReceipts,
  selectedUser,
}: MessageThreadProps) {
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const presence = getUserPresence(selectedUser);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages]);

  return (
    <>
      <div className="flex items-center gap-3 p-4 border-b border-border/70 bg-card shrink-0">
        {isMobile && (
          <button onClick={onBack} className="p-2 -ml-1 rounded-lg hover:bg-accent text-foreground">
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}
        <UserProfileHoverCard user={selectedUser}>
          <UserAvatar user={selectedUser} size="md" showStatus status={presence.status} />
        </UserProfileHoverCard>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm truncate">{displayName(selectedUser)}</p>
          <p className="text-xs text-muted-foreground">
            {peerTyping ? (
              <span className="text-primary animate-pulse font-medium">typing…</span>
            ) : presence.isOnline ? (
              <span className="capitalize text-emerald-500 font-medium">{presence.status}</span>
            ) : (
              `Last seen ${timeAgo(selectedUser.last_seen ?? '')}`
            )}
          </p>
        </div>
        <div className="flex gap-1 shrink-0">
          <button
            onClick={() => onCall('voice')}
            className="w-10 h-10 flex items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground tap-press transition-colors"
            title="Voice call"
          >
            <Phone className="w-5 h-5" />
          </button>
          <button
            onClick={() => onCall('video')}
            className="w-10 h-10 flex items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground tap-press transition-colors"
            title="Video call"
          >
            <Video className="w-5 h-5" />
          </button>
        </div>
      </div>

      {!isConnected && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2 text-xs text-amber-600 dark:text-amber-400 flex items-center justify-center gap-2 shrink-0">
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
          <span className="font-medium">Connecting to real-time chat service…</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
        {messages.map((message) => (
          <MessageBubble
            key={message.id}
            msg={message}
            isMine={message.sender_id === currentUserId}
            currentUserId={currentUserId}
            peerIsOnline={presence.isOnline}
            peerId={selectedUser.id}
            isSeen={readReceipts[message.id]}
            onReply={() => onReply(message)}
            onJoinCall={() => onCall(message.content.includes('video') ? 'video' : 'voice')}
            onReact={onReact}
          />
        ))}
        {peerTyping && (
          <div className="flex gap-2 items-center">
            <UserAvatar user={selectedUser} size="sm" />
            <div className="bg-card border border-border rounded-2xl rounded-bl-sm px-3 py-2">
              <div className="flex gap-1">
                {[0, 1, 2].map((index) => (
                  <div
                    key={index}
                    className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-bounce"
                    style={{ animationDelay: `${index * 0.15}s` }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>
    </>
  );
}
