'use client';

import { BookOpen, FolderGit2, Sparkles, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { User } from '@/types';

export type ProfileTabId = 'overview' | 'skills' | 'projects' | 'friends';

interface ProfileTabNavigationProps {
  activeTab: ProfileTabId;
  user: User;
  skillCount: number;
  onSelect: (tab: ProfileTabId) => void;
}

export function ProfileTabNavigation({
  activeTab,
  user,
  skillCount,
  onSelect,
}: ProfileTabNavigationProps) {
  const tabs = [
    { id: 'overview', label: 'Overview', icon: BookOpen },
    { id: 'skills', label: `Skills (${skillCount || user.skills?.length || 0})`, icon: Sparkles },
    { id: 'projects', label: `Projects (${user.projectCount ?? 0})`, icon: FolderGit2 },
    { id: 'friends', label: `Friends (${user.friendCount ?? 0})`, icon: Users },
  ] as const;

  return (
    <div className="flex items-center gap-2 px-5 sm:px-7 border-t border-foreground/10 dark:border-foreground/5 bg-muted/20 overflow-x-auto py-2">
      {tabs.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          onClick={() => onSelect(id)}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer tap-press',
            activeTab === id
              ? 'bg-primary text-primary-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
          )}
        >
          <Icon className="w-3.5 h-3.5" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
