'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MessageCircle,
  Share2,
  MoreHorizontal,
  Globe,
} from 'lucide-react';
import { api } from '@/lib/api';
import { displayName, timeAgo, cn } from '@/lib/utils';
import { BRAND_CONFIG } from '@/lib/brandConfig';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { UserProfileHoverCard } from '@/components/ui/UserProfileHoverCard';
import { ReactionDock, StackedReactionBadge } from './ReactionDock';
import { ThreadedComments } from './ThreadedComments';
import { ReactionListModal } from './ReactionListModal';
import { PostContent } from '@/features/feed/components/PostContent';
import { PostActionSheet } from '@/features/feed/components/PostActionSheet';
import type { Post, ReactionType } from '@/types';

export function PostCard({
  post,
  currentUserId,
  onReact,
  onEdit,
  onDelete,
  onVotePoll,
  onCommentCountChange,
}: {
  post: Post;
  currentUserId: string;
  onReact: (id: string, type: ReactionType) => void;
  onEdit?: (post: Post) => void;
  onDelete: (id: string) => void;
  onVotePoll: (postId: string, optionId: string) => void;
  onCommentCountChange: (postId: string, delta: number) => void;
}) {
  const [expandedComments, setExpandedComments] = useState(false);
  const [showSheet, setShowSheet] = useState(false);
  const [showReactionModal, setShowReactionModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const copyPostLink = () => {
    const url = `${window.location.origin}/feed#post-${post.id}`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
      setShowSheet(false);
    }, 1400);
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${BRAND_CONFIG.name} update by ${displayName(post.author ?? undefined)}`,
          text: post.content.slice(0, 100),
          url: `${window.location.origin}/feed#post-${post.id}`,
        });
        setShowSheet(false);
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    copyPostLink();
  };

  const toggleSaved = async () => {
    const next = !saved;
    setSaved(next);
    try {
      const res = await api.posts.save(post.id);
      if (res.ok) setSaved(res.saved);
    } catch {
      setSaved(!next);
    }
  };

  return (
    <>
      <motion.article
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        id={`post-${post.id}`}
        className="surface-glass rounded-3xl border border-foreground/10 dark:border-foreground/5 shadow-xl hover:shadow-2xl hover:border-primary/40 transition-all duration-300 overflow-hidden space-y-4 p-5 sm:p-6"
      >
        {/* Header */}
        <div className="flex items-start gap-3.5">
          <UserProfileHoverCard user={post.author}>
            <UserAvatar user={post.author} size="md" interactive />
          </UserProfileHoverCard>
          <div className="flex-1 min-w-0">
            <UserProfileHoverCard user={post.author}>
              <p className="font-bold text-sm leading-tight text-foreground truncate cursor-pointer hover:underline">
                {displayName(post.author ?? undefined)}
              </p>
            </UserProfileHoverCard>
            <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5">
              <span>{post.author?.university ?? 'Student'}</span>
              <span>·</span>
              <span>{timeAgo(post.created_at)}</span>
              <span>·</span>
              <span className="inline-flex items-center gap-0.5 text-muted-foreground/70" title="Public post">
                <Globe className="w-3 h-3" />
              </span>
            </p>
          </div>
          <button
            onClick={() => setShowSheet(true)}
            className="p-2 -mr-1 rounded-xl text-muted-foreground hover:bg-foreground/10 hover:text-foreground tap-press transition-colors cursor-pointer"
            aria-label="Post actions"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>

        <PostContent post={post} currentUserId={currentUserId} onVotePoll={onVotePoll} />

        {/* Reaction & Engagement Summary Row */}
        {((post.reaction_count ?? 0) > 0 || (post.comment_count ?? post.comments_count ?? 0) > 0) && (
          <div className="flex items-center justify-between pt-2 pb-0.5 text-xs text-muted-foreground border-t border-border/40 dark:border-foreground/5">
            <StackedReactionBadge
              reactionCounts={post.reaction_counts}
              total={post.reaction_count}
              onClick={() => setShowReactionModal(true)}
            />

            <div className="flex items-center gap-3 text-xs ml-auto">
              {(post.comment_count ?? post.comments_count ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setExpandedComments(!expandedComments)}
                  className="hover:underline hover:text-foreground transition-colors cursor-pointer"
                >
                  {post.comment_count ?? post.comments_count ?? 0} comment
                  {(post.comment_count ?? post.comments_count ?? 0) === 1 ? '' : 's'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* 3-Button Full Action Bar */}
        <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-border/50 dark:border-foreground/10 relative select-none">
          <div className="w-full flex items-center justify-center">
            <ReactionDock
              currentReaction={post.user_reaction}
              onReact={(type) => onReact(post.id, type)}
              className="w-full flex justify-center"
            />
          </div>

          <button
            type="button"
            onClick={() => setExpandedComments(!expandedComments)}
            className={cn(
              'flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs sm:text-sm font-semibold tap-press transition-all cursor-pointer group',
              expandedComments
                ? 'bg-primary/10 text-primary font-bold'
                : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
            )}
          >
            <MessageCircle className="w-4 h-4 group-hover:scale-110 transition-transform shrink-0" />
            <span className="truncate">Comment</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs sm:text-sm font-semibold text-muted-foreground hover:bg-muted/70 hover:text-foreground tap-press transition-all cursor-pointer group"
          >
            <Share2 className="w-4 h-4 group-hover:scale-110 transition-transform shrink-0" />
            <span className="truncate">Share</span>
          </button>
        </div>

        {/* 2-Tier Threaded Discussion Tree */}
        <AnimatePresence>
          {expandedComments && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <ThreadedComments
                postId={post.id}
                postAuthorId={post.author_id}
                onCommentCountChange={(delta) => onCommentCountChange(post.id, delta)}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.article>

      <PostActionSheet
        copied={copied}
        currentUserId={currentUserId}
        isOpen={showSheet}
        onClose={() => setShowSheet(false)}
        onCopyLink={copyPostLink}
        onDelete={onDelete}
        onEdit={onEdit}
        onShare={handleShare}
        onToggleSaved={toggleSaved}
        post={post}
        saved={saved}
      />

      {/* Reaction Details Modal */}
      <ReactionListModal
        isOpen={showReactionModal}
        onClose={() => setShowReactionModal(false)}
        postId={post.id}
        reactionCounts={post.reaction_counts}
        totalCount={post.reaction_count}
      />
    </>
  );
}

