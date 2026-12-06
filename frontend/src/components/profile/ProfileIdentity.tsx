'use client';

import { ArrowUpRight, ExternalLink, GitBranch, Globe, School, ShieldCheck } from 'lucide-react';
import { displayName } from '@/lib/utils';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { UserProfileHoverCard } from '@/components/ui/UserProfileHoverCard';
import type { User } from '@/types';

interface ProfileIdentityProps {
  user: User;
  name: string;
  isVerifiedStudent: boolean;
  isOwnProfile: boolean;
  mutualCount: number;
  mutualFriends: NonNullable<User['mutualFriends']>;
}

export function ProfileIdentity({
  user,
  name,
  isVerifiedStudent,
  isOwnProfile,
  mutualCount,
  mutualFriends,
}: ProfileIdentityProps) {
  return (
    <div className="space-y-2 mt-2">
      <div className="flex items-center gap-2.5 flex-wrap">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">{name}</h1>
        {isVerifiedStudent && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/25 text-primary text-xs font-bold shadow-2xs">
            <ShieldCheck className="w-3.5 h-3.5 text-primary" />
            <span>Verified Campus Student</span>
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground flex-wrap">
        {user.university && (
          <span className="flex items-center gap-1.5 font-medium">
            <School className="w-3.5 h-3.5 text-primary/70" />
            {user.university}
          </span>
        )}
        {(user.major || user.department) && (
          <>
            <span>•</span>
            <span>{user.major || user.department}</span>
          </>
        )}
        {(user.year_of_study || user.yearOfStudy) && (
          <span className="px-2 py-0.5 rounded-md bg-muted text-foreground text-[11px] font-semibold">
            Year {user.year_of_study || user.yearOfStudy}
          </span>
        )}
      </div>

      {user.bio && (
        <p className="text-sm text-foreground/90 leading-relaxed pt-1 max-w-2xl whitespace-pre-wrap">
          {user.bio}
        </p>
      )}

      {!isOwnProfile && mutualCount > 0 && (
        <div className="pt-2">
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full surface-glass border border-foreground/10 text-xs text-muted-foreground shadow-xs">
            <div className="flex -space-x-2 shrink-0">
              {mutualFriends.slice(0, 3).map((friend) => (
                <UserProfileHoverCard key={friend.id} user={friend}>
                  <div className="ring-2 ring-background rounded-full">
                    <UserAvatar user={friend} size="xs" />
                  </div>
                </UserProfileHoverCard>
              ))}
            </div>
            <span>
              <strong className="text-foreground font-semibold">
                {mutualCount} mutual friend{mutualCount === 1 ? '' : 's'}
              </strong>
              {mutualFriends.length > 0 && (
                <span className="hidden sm:inline">
                  {' '}including {mutualFriends.slice(0, 2).map((friend) => displayName(friend)).join(', ')}
                </span>
              )}
            </span>
          </div>
        </div>
      )}

      <div className="flex gap-4 pt-2 text-xs text-muted-foreground flex-wrap">
        {(user.github_url || user.github) && (
          <a
            href={user.github_url || user.github}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 hover:text-foreground transition-colors"
          >
            <GitBranch className="w-4 h-4 text-primary/80" />
            <span>GitHub</span>
            <ArrowUpRight className="w-3 h-3" />
          </a>
        )}
        {(user.linkedin_url || user.linkedin) && (
          <a
            href={user.linkedin_url || user.linkedin}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 hover:text-foreground transition-colors"
          >
            <ExternalLink className="w-4 h-4 text-blue-500/80" />
            <span>LinkedIn</span>
            <ArrowUpRight className="w-3 h-3" />
          </a>
        )}
        {(user.portfolio_url || user.portfolio) && (
          <a
            href={user.portfolio_url || user.portfolio}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 hover:text-foreground transition-colors"
          >
            <Globe className="w-4 h-4 text-emerald-500/80" />
            <span>Portfolio</span>
            <ArrowUpRight className="w-3 h-3" />
          </a>
        )}
      </div>
    </div>
  );
}
