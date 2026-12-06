'use client';

// Recommended peers shelf: highlights suggested collaborators with quick connect actions.

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Sparkles, Check, UserPlus } from 'lucide-react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { displayName } from '@/lib/utils';
import type { RelationshipState, User } from '@/types';

interface RecommendedPeersShelfProps {
  recommended: Array<User & { reason?: string }>;
  currentUserId?: string;
  relOverrides: Record<string, RelationshipState>;
  actionLoading: Record<string, boolean>;
  onConnect: (id: string) => void;
  onCancelRequest: (id: string) => void;
}

export function RecommendedPeersShelf({
  recommended,
  currentUserId,
  relOverrides,
  actionLoading,
  onConnect,
  onCancelRequest,
}: RecommendedPeersShelfProps) {
  const router = useRouter();

  if (recommended.length === 0) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-amber-500 animate-pulse" />
          <h2 className="text-lg font-bold text-foreground tracking-tight">
            Recommended for You
          </h2>
        </div>
        <span className="text-xs text-muted-foreground">Based on your campus &amp; skill graph</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {recommended.map((student) => {
          const name = displayName(student);
          const isSelf = currentUserId === student.id;
          const relState = relOverrides[student.id] || student.friendshipStatus || 'NOT_FRIEND';

          return (
            <div
              key={student.id}
              className="surface-glass rounded-3xl p-4 border border-amber-500/20 bg-linear-to-br from-amber-500/5 via-transparent to-primary/5 hover:border-amber-500/40 hover:shadow-lg transition-all flex flex-col justify-between gap-3 relative overflow-hidden group"
            >
              {student.reason && (
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full w-fit">
                  <Sparkles className="w-3 h-3" />
                  <span className="truncate max-w-[240px]">{student.reason}</span>
                </div>
              )}

              <div className="flex items-center gap-3">
                <UserAvatar
                  user={student}
                  size="lg"
                  showStatus
                  status={student.online_status}
                  interactive
                  onClick={() => router.push(`/profile?id=${student.id}`)}
                />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/profile?id=${student.id}`}
                    className="font-bold text-sm text-foreground hover:text-primary transition-colors truncate block"
                  >
                    {name}
                  </Link>
                  <p className="text-xs text-muted-foreground truncate">
                    {student.major || student.department || student.university || 'Campus Scholar'}
                  </p>
                </div>
              </div>

              {!isSelf && (
                <div className="pt-2 border-t border-border/40 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted-foreground/80 truncate">
                    {student.university || 'Active Member'}
                  </span>

                  {relState === 'FRIEND' ? (
                    <Link
                      href={`/messages?user=${student.id}`}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-semibold hover:bg-emerald-500/25 transition-colors inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Message</span>
                    </Link>
                  ) : relState === 'REQUEST_SENT' ? (
                    <button
                      onClick={() => onCancelRequest(student.id)}
                      disabled={actionLoading[student.id]}
                      className="px-3 py-1.5 rounded-xl bg-muted/60 text-muted-foreground hover:text-rose-500 hover:bg-rose-500/10 text-xs font-semibold transition-all cursor-pointer"
                      title="Click to cancel request"
                    >
                      Pending
                    </button>
                  ) : (
                    <button
                      onClick={() => onConnect(student.id)}
                      disabled={actionLoading[student.id]}
                      className="px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold shadow-xs hover:bg-primary/90 tap-press transition-all cursor-pointer inline-flex items-center gap-1"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Connect</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
