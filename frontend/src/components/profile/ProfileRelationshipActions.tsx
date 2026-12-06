'use client';

import { AnimatePresence, motion } from 'framer-motion';
import {
  Ban,
  Check,
  ChevronDown,
  Clock,
  Edit2,
  Loader2,
  MessageSquare,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import type { RelationshipState, User } from '@/types';

interface ProfileRelationshipActionsProps {
  activeUser: User;
  isOwnProfile: boolean;
  editing: boolean;
  relState: RelationshipState;
  actionLoading: boolean;
  isHoveringSent: boolean;
  showFriendMenu: boolean;
  onToggleEdit: () => void;
  onSetHoveringSent: (hovering: boolean) => void;
  onToggleFriendMenu: () => void;
  onSendFriendRequest: () => void;
  onCancelRequest: () => void;
  onAcceptRequest: () => void;
  onRejectRequest: () => void;
  onUnfriend: () => void;
  onUnblock: () => void;
}

export function ProfileRelationshipActions({
  activeUser,
  isOwnProfile,
  editing,
  relState,
  actionLoading,
  isHoveringSent,
  showFriendMenu,
  onToggleEdit,
  onSetHoveringSent,
  onToggleFriendMenu,
  onSendFriendRequest,
  onCancelRequest,
  onAcceptRequest,
  onRejectRequest,
  onUnfriend,
  onUnblock,
}: ProfileRelationshipActionsProps) {
  return (
    <div className="flex items-center gap-2.5 flex-wrap self-start sm:self-end pt-2 sm:pt-0">
      {isOwnProfile ? (
        <button
          onClick={onToggleEdit}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground text-sm font-semibold rounded-2xl hover:bg-primary/90 transition-all shadow-sm tap-press cursor-pointer"
        >
          {editing ? <X className="w-4 h-4" /> : <Edit2 className="w-4 h-4" />}
          <span>{editing ? 'Cancel' : 'Edit Profile'}</span>
        </button>
      ) : (
        <>
          {relState === 'NOT_FRIEND' && (
            <button
              onClick={onSendFriendRequest}
              disabled={actionLoading}
              className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground text-sm font-semibold rounded-2xl hover:bg-primary/90 transition-all shadow-sm tap-press cursor-pointer disabled:opacity-50"
            >
              {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              <span>Add Friend</span>
            </button>
          )}

          {relState === 'REQUEST_SENT' && (
            <button
              onClick={onCancelRequest}
              onMouseEnter={() => onSetHoveringSent(true)}
              onMouseLeave={() => onSetHoveringSent(false)}
              disabled={actionLoading}
              className={cn(
                'flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold transition-all shadow-sm tap-press cursor-pointer border',
                isHoveringSent
                  ? 'bg-destructive/10 text-destructive border-destructive/30'
                  : 'bg-amber-500/10 text-amber-500 border-amber-500/30'
              )}
            >
              {actionLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isHoveringSent ? (
                <X className="w-4 h-4" />
              ) : (
                <Clock className="w-4 h-4" />
              )}
              <span>{isHoveringSent ? 'Cancel Request' : 'Request Sent'}</span>
            </button>
          )}

          {relState === 'REQUEST_RECEIVED' && (
            <div className="flex items-center gap-2">
              <button
                onClick={onAcceptRequest}
                disabled={actionLoading}
                className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl text-sm font-semibold transition-all shadow-sm tap-press cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>Accept</span>
              </button>
              <button
                onClick={onRejectRequest}
                disabled={actionLoading}
                className="flex items-center gap-1.5 px-3.5 py-2.5 bg-muted hover:bg-destructive/10 hover:text-destructive text-muted-foreground rounded-2xl text-sm font-semibold transition-all tap-press cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Decline</span>
              </button>
            </div>
          )}

          {relState === 'FRIEND' && (
            <div className="relative">
              <button
                onClick={onToggleFriendMenu}
                className="flex items-center gap-2 px-4 py-2.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 rounded-2xl text-sm font-semibold hover:bg-emerald-500/20 transition-all shadow-xs tap-press cursor-pointer"
              >
                <UserCheck className="w-4 h-4" />
                <span>Friends</span>
                <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', showFriendMenu && 'rotate-180')} />
              </button>

              <AnimatePresence>
                {showFriendMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.95 }}
                    className="absolute right-0 top-full mt-2 w-48 surface-floating border border-foreground/10 rounded-2xl p-1.5 shadow-2xl z-30 space-y-1"
                  >
                    <Link
                      href={`/messages?userId=${activeUser.id}`}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold hover:bg-muted/70 text-foreground transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-primary" />
                      <span>Direct Message</span>
                    </Link>
                    <button
                      onClick={onUnfriend}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-destructive hover:bg-destructive/10 transition-colors text-left cursor-pointer"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      <span>Unfriend</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {relState === 'BLOCKED' && (
            <button
              onClick={onUnblock}
              disabled={actionLoading}
              className="flex items-center gap-2 px-4 py-2.5 bg-muted text-muted-foreground hover:text-foreground rounded-2xl text-sm font-semibold transition-all tap-press cursor-pointer"
            >
              <Ban className="w-4 h-4" />
              <span>Unblock</span>
            </button>
          )}

          <Link
            href={`/messages?userId=${activeUser.id}`}
            className="p-2.5 bg-secondary hover:bg-accent border border-border/80 rounded-2xl text-muted-foreground hover:text-foreground transition-colors tap-press cursor-pointer"
            title="Send message"
          >
            <MessageSquare className="w-4 h-4" />
          </Link>
        </>
      )}
    </div>
  );
}
