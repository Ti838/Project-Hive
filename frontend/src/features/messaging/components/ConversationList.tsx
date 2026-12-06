'use client';

// Left sidebar conversation list with DM/squad tabs, pins, and search.

import type { MouseEvent } from 'react';
import { MessageCircle, MessageSquare, Search, Star, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Conversation, User } from '@/types';
import { ConversationListItem } from './ConversationListItem';

export type ConversationFilter = 'all' | 'direct' | 'squads' | 'unread';

interface ConversationListProps {
  conversations: Conversation[];
  filteredPinned: Conversation[];
  filteredUnpinned: Conversation[];
  filterTab: ConversationFilter;
  getUserPresence: (user?: User | null) => {
    isOnline: boolean;
    status: 'online' | 'busy' | 'away' | 'offline';
  };
  isMobile: boolean;
  loading: boolean;
  onFilterTabChange: (filter: ConversationFilter) => void;
  onSearchChange: (value: string) => void;
  onSelectUser: (user: User) => void;
  onTogglePin: (event: MouseEvent<HTMLButtonElement>, conversation: Conversation) => void;
  search: string;
  selectedUser: User | null;
}

export function ConversationList({
  conversations,
  filteredPinned,
  filteredUnpinned,
  filterTab,
  getUserPresence,
  isMobile,
  loading,
  onFilterTabChange,
  onSearchChange,
  onSelectUser,
  onTogglePin,
  search,
  selectedUser,
}: ConversationListProps) {
  return (
    <div className={cn(
      'flex flex-col border-r border-border/70 bg-card/40 backdrop-blur-xl shrink-0 h-full min-h-0',
      isMobile ? 'w-full' : 'w-80 lg:w-96'
    )}>
      <div className="p-4 border-b border-border/70 space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <h1 className="font-bold text-lg flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-primary" /> Messages
          </h1>
          <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">
            {conversations.reduce((acc, conversation) => acc + (conversation.unreadCount || conversation.unread_count || 0), 0)} unread
          </span>
        </div>

        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search conversations…"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            className="w-full h-10 pl-10 pr-10 text-sm bg-muted/70 rounded-xl border border-transparent focus:border-primary focus:outline-none transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground rounded-lg transition-colors cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-muted/50 rounded-xl">
          {(['all', 'direct', 'squads', 'unread'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => onFilterTabChange(tab)}
              className={cn(
                'flex-1 py-1 text-xs font-semibold rounded-lg capitalize transition-all',
                filterTab === tab
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto min-h-0 divide-y divide-border/40">
        {loading ? (
          Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="flex gap-3 p-4">
              <div className="w-11 h-11 rounded-full bg-muted animate-pulse shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 bg-muted rounded animate-pulse w-3/4" />
                <div className="h-3 bg-muted rounded animate-pulse w-1/2" />
              </div>
            </div>
          ))
        ) : conversations.length === 0 ? (
          <div className="text-center py-20 text-muted-foreground px-4">
            <MessageCircle className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="font-semibold text-sm">No conversations yet</p>
            <p className="text-xs mt-1">Connect with friends and start collaborating!</p>
          </div>
        ) : (
          <>
            {filteredPinned.length > 0 && (
              <div className="bg-primary/5 pb-1">
                <div className="px-4 py-2 text-[11px] font-bold text-primary flex items-center gap-1.5 uppercase tracking-wider">
                  <Star className="w-3 h-3 fill-current" /> Pinned Chats
                </div>
                {filteredPinned.map((conversation) => (
                  <ConversationListItem
                    key={conversation.user.id}
                    conversation={conversation}
                    getUserPresence={getUserPresence}
                    isPinned
                    isSelected={selectedUser?.id === conversation.user.id}
                    onSelectUser={onSelectUser}
                    onTogglePin={onTogglePin}
                  />
                ))}
              </div>
            )}

            {filteredUnpinned.map((conversation) => (
              <ConversationListItem
                key={conversation.user.id}
                conversation={conversation}
                getUserPresence={getUserPresence}
                isPinned={false}
                isSelected={selectedUser?.id === conversation.user.id}
                onSelectUser={onSelectUser}
                onTogglePin={onTogglePin}
              />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
