'use client';

// Single conversation row showing avatar, presence dot, unread badge, and preview.

import type { MouseEvent } from 'react';
import { Pin, PinOff } from 'lucide-react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { UserProfileHoverCard } from '@/components/ui/UserProfileHoverCard';
import { cn, displayName, timeAgo } from '@/lib/utils';
import type { Conversation, User } from '@/types';

interface ConversationListItemProps {
  conversation: Conversation;
  getUserPresence: (user?: User | null) => {
    isOnline: boolean;
    status: 'online' | 'busy' | 'away' | 'offline';
  };
  isPinned: boolean;
  isSelected: boolean;
  onSelectUser: (user: User) => void;
  onTogglePin: (event: MouseEvent<HTMLButtonElement>, conversation: Conversation) => void;
}

export function ConversationListItem({
  conversation,
  getUserPresence,
  isPinned,
  isSelected,
  onSelectUser,
  onTogglePin,
}: ConversationListItemProps) {
  const peer = conversation.user;
  const unread = conversation.unreadCount || conversation.unread_count || 0;

  return (
    <div
      onClick={() => onSelectUser(peer)}
      className={cn(
        'group w-full flex items-center gap-3 p-3.5 transition-colors text-left cursor-pointer relative',
        isPinned ? 'hover:bg-accent/60' : 'hover:bg-accent/50',
        isSelected && (isPinned ? 'bg-primary/10 border-l-3 border-l-primary' : 'bg-primary/5 border-l-3 border-l-primary')
      )}
    >
      <UserProfileHoverCard user={peer}>
        <UserAvatar user={peer} size="md" showStatus status={getUserPresence(peer).status} />
      </UserProfileHoverCard>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <p className={cn('text-sm font-semibold truncate', isPinned && 'flex items-center gap-1')}>
            {displayName(peer)}
          </p>
          {conversation.last_message && (
            <span className="text-[10px] text-muted-foreground shrink-0">
              {timeAgo(conversation.last_message.created_at)}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between mt-0.5">
          <p className="text-xs text-muted-foreground truncate">
            {conversation.last_message?.content?.startsWith('data:audio')
              ? '🎤 Voice note'
              : (conversation.last_message?.content ?? 'No messages yet')}
          </p>
          <div className="flex items-center gap-1.5 ml-2">
            <button
              type="button"
              onClick={(event) => onTogglePin(event, conversation)}
              className="opacity-0 group-hover:opacity-100 p-1 hover:bg-muted rounded-md text-muted-foreground hover:text-amber-500 transition-all"
              title={isPinned ? 'Unpin conversation' : 'Pin conversation'}
            >
              {isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
            </button>
            {unread > 0 && (
              <span className="min-w-5 h-5 flex items-center justify-center bg-primary text-primary-foreground text-[10px] font-bold rounded-full px-1.5">
                {unread}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
