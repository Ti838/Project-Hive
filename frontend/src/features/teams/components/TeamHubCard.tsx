'use client';

// Squad/community directory card: cover banner, status badges, member stack, and join/call actions.

import { motion } from 'framer-motion';
import Link from 'next/link';
import { ChevronRight, Clock, Globe, Lock, Plus, Video } from 'lucide-react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { getAvatarColor, getInitials, parseDescription } from '@/lib/utils';
import type { Team } from '@/types';

interface TeamHubCardProps {
  team: Team;
  isMember: boolean;
  hasPending: boolean;
  onStartCall: (team: Team) => void;
  onOpenJoin: (team: Team) => void;
}

export function TeamHubCard({
  team,
  isMember,
  hasPending,
  onStartCall,
  onOpenJoin,
}: TeamHubCardProps) {
  const isCommunity = team.type === 'community' || team.category?.startsWith('community:');
  const cleanCat = team.category?.replace('community:', '') || 'General';
  const members = team.team_members || [];
  const memberCount = team.member_count ?? members.length ?? 0;
  const maxSize = team.max_members || (team as any).max_size || 5;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="surface-glass rounded-3xl border border-foreground/10 dark:border-foreground/5 hover:border-primary/40 hover:shadow-xl transition-all flex flex-col justify-between overflow-hidden bg-card/70 backdrop-blur-md group"
    >
      <div>
        <div className="h-28 relative bg-linear-to-r from-primary/30 via-indigo-500/20 to-purple-500/20 overflow-hidden">
          {team.banner_url ? (
            <img
              src={team.banner_url}
              alt={team.name}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-40"
            />
          ) : (
            <div className="absolute inset-0 bg-linear-to-tr from-primary/20 via-accent/15 to-transparent" />
          )}
          <div className="absolute inset-0 bg-linear-to-t from-card via-card/40 to-transparent" />

          <div className="absolute top-3 right-3 flex items-center gap-1.5">
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-background/50 text-white backdrop-blur-md border border-foreground/10 flex items-center gap-1">
              {team.is_private ? (
                <>
                  <Lock className="w-3 h-3 text-amber-400" /> Private
                </>
              ) : (
                <>
                  <Globe className="w-3 h-3 text-emerald-400" /> Public
                </>
              )}
            </span>
          </div>

          <div className="absolute -bottom-4 left-5">
            <div
              className="w-14 h-14 rounded-2xl border-2 border-card flex items-center justify-center text-white font-extrabold text-xl shadow-lg overflow-hidden group-hover:scale-105 transition-transform"
              style={{
                backgroundColor: team.avatar_color || getAvatarColor(team.id || team.name),
              }}
            >
              {team.avatar_url || team.avatar ? (
                <img
                  src={team.avatar_url || team.avatar}
                  alt={team.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{getInitials(team.name)}</span>
              )}
            </div>
          </div>
        </div>

        <div className="p-5 pt-6 space-y-3.5">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-primary/15 text-primary border border-primary/25">
                {isCommunity ? 'Community' : 'Squad'}
              </span>
              <span className="text-[11px] font-medium text-muted-foreground truncate">
                {cleanCat}
              </span>
            </div>
            <Link
              href={`/teams/${team.id}`}
              className="font-extrabold text-base text-foreground hover:text-primary transition-colors block mt-1 truncate"
            >
              {team.name}
            </Link>
          </div>

          {team.description && (
            <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed font-normal">
              {parseDescription(team.description)}
            </p>
          )}

          {(team.status === 'recruiting' || (team as any).is_open) && (
            <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-xl w-fit font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Recruiting Members</span>
            </div>
          )}

          {team.required_skills && team.required_skills.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {team.required_skills.slice(0, 3).map((sk) => (
                <span
                  key={sk}
                  className="text-[10px] font-medium bg-muted/60 text-foreground/80 px-2 py-0.5 rounded-md border border-border/50"
                >
                  {sk}
                </span>
              ))}
              {team.required_skills.length > 3 && (
                <span className="text-[10px] text-muted-foreground self-center px-1 font-medium">
                  +{team.required_skills.length - 3}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="p-5 pt-3 border-t border-border/50 flex items-center justify-between gap-3 bg-muted/20">
        <div className="flex items-center gap-2">
          <div className="flex items-center -space-x-2 overflow-hidden">
            {members.slice(0, 3).map((m: any, idx: number) => {
              const memUser = m.users || m.user || { id: m.user_id };
              return (
                <UserAvatar
                  key={m.user_id || idx}
                  user={memUser}
                  size="xs"
                  className="ring-2 ring-card"
                />
              );
            })}
          </div>
          <span className="text-[11px] font-medium text-muted-foreground">
            <strong className="text-foreground">{memberCount}</strong>
            {maxSize ? `/${maxSize}` : ''} builders
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isMember && (
            <button
              onClick={() => onStartCall(team)}
              className="p-2 rounded-xl bg-primary/15 text-primary hover:bg-primary/25 transition-colors cursor-pointer"
              title="Start LiveKit Group Call"
            >
              <Video className="w-3.5 h-3.5" />
            </button>
          )}

          {isMember ? (
            <Link
              href={`/teams/${team.id}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 tap-press transition-all shadow-xs"
            >
              <span>Workspace</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          ) : hasPending ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-semibold border border-amber-500/20 select-none">
              <Clock className="w-3.5 h-3.5" />
              <span>Pending</span>
            </span>
          ) : (
            <button
              onClick={() => onOpenJoin(team)}
              disabled={team.status === 'completed'}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 disabled:opacity-50 tap-press transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{isCommunity ? 'Join Hub' : 'Join Squad'}</span>
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
