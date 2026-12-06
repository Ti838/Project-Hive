'use client';

// Team workspace overview tab: mission summary, required skills, linked projects, and roster.

import Link from 'next/link';
import { Users, Sparkles, Crown, ExternalLink, UserMinus } from 'lucide-react';
import { getInitials, getAvatarColor, cn, parseDescription } from '@/lib/utils';

interface TeamOverviewTabProps {
  team: any;
  memberCount: number;
  maxSize: number;
  isLeader: boolean;
  onSelectTransferTarget: (target: { id: string; name: string }) => void;
  onKickMember: (memberId: string) => void;
}

export function TeamOverviewTab({
  team,
  memberCount,
  maxSize,
  isLeader,
  onSelectTransferTarget,
  onKickMember,
}: TeamOverviewTabProps) {
  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="md:col-span-2 bg-card border border-border rounded-2xl p-6 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-primary" /> Squad Mission & Objective
            </h2>
          </div>
          <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
            {parseDescription(team.description) || 'This squad has not published a detailed mission statement yet.'}
          </p>

          {team.tags && team.tags.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-border/50">
              <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Required Tech Stack & Skills</p>
              <div className="flex flex-wrap gap-2">
                {team.tags.map((tag: string) => (
                  <span key={tag} className="text-xs font-semibold px-3 py-1 rounded-lg bg-primary/10 text-primary border border-primary/20">
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {team.leader && (
          <div className="bg-card border-2 border-primary/30 rounded-2xl p-5 flex flex-col justify-between space-y-4 shadow-xs">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-600 dark:text-amber-400">
                  Squad Leader
                </span>
                <Crown className="w-4 h-4 text-amber-500" />
              </div>

              <div className="flex items-center gap-3">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-sm"
                  style={{ backgroundColor: team.leader.avatar_color || getAvatarColor(team.leader.id) }}
                >
                  {getInitials(`${team.leader.first_name || ''} ${team.leader.last_name || ''}`)}
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">
                    {team.leader.first_name} {team.leader.last_name}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">{team.leader.university || 'Student'}</p>
                </div>
              </div>
            </div>

            <Link
              href={`/profile/${team.leader.id}`}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-muted hover:bg-accent text-xs font-semibold rounded-xl text-foreground transition-colors"
            >
              <span>View Leader Profile</span>
              <ExternalLink className="w-3 h-3 text-muted-foreground" />
            </Link>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Users className="w-4 h-4 text-primary" /> Active Squad Roster
            </h2>
            <p className="text-xs text-muted-foreground">Collaborators currently building in this squad</p>
          </div>
          <span className="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-muted text-muted-foreground">
            {memberCount} / {maxSize} Filled
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {team.team_members?.map((member: any) => {
            const u = member.users || member.user;
            const memberId = member.user_id || u?.id;
            const memberIsLeader = member.role === 'leader' || memberId === team.leader_id;

            return (
              <div
                key={memberId}
                className={cn(
                  'bg-card border rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-xs transition-all',
                  memberIsLeader ? 'border-primary/40 bg-primary/[0.02]' : 'border-border'
                )}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-xs"
                    style={{ backgroundColor: u?.avatar_color || getAvatarColor(memberId) }}
                  >
                    {getInitials(`${u?.first_name || ''} ${u?.last_name || ''}`)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="font-bold text-sm truncate">
                        {u?.first_name ? `${u.first_name} ${u.last_name || ''}` : 'Squad Member'}
                      </p>
                      {memberIsLeader && <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                    </div>
                    <p className="text-xs text-muted-foreground truncate">{u?.university || 'Collaborator'}</p>
                    <span className={cn(
                      'inline-block mt-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md',
                      memberIsLeader ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400' : 'bg-muted text-muted-foreground'
                    )}>
                      {memberIsLeader ? 'Squad Lead' : 'Member'}
                    </span>
                  </div>
                </div>

                {isLeader && !memberIsLeader && (
                  <div className="border-t border-border/50 pt-2 flex items-center justify-between">
                    <button
                      onClick={() => onSelectTransferTarget({ id: memberId, name: `${u?.first_name} ${u?.last_name}` })}
                      className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-1"
                    >
                      <Crown className="w-3 h-3" /> Make Leader
                    </button>
                    <button
                      onClick={() => onKickMember(memberId)}
                      className="text-[11px] font-semibold text-destructive hover:underline flex items-center gap-1"
                    >
                      <UserMinus className="w-3 h-3" /> Remove
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
