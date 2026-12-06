'use client';

// Feed post contextual menu and report confirmation sheet.

import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, Check, Copy, Pencil, Share2, Trash2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Post } from '@/types';

interface PostActionSheetProps {
  copied: boolean;
  currentUserId: string;
  isOpen: boolean;
  onClose: () => void;
  onCopyLink: () => void;
  onDelete: (postId: string) => void;
  onEdit?: (post: Post) => void;
  onShare: () => void;
  onToggleSaved: () => void;
  post: Post;
  saved: boolean;
}

export function PostActionSheet({
  copied,
  currentUserId,
  isOpen,
  onClose,
  onCopyLink,
  onDelete,
  onEdit,
  onShare,
  onToggleSaved,
  post,
  saved,
}: PostActionSheetProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-background/60 backdrop-blur-xs z-50 transition-opacity"
          />

          <motion.div
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="fixed inset-x-0 bottom-0 z-50 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:max-w-md md:w-full bg-card border-t md:border border-border/60 rounded-t-3xl md:rounded-2xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,16px))] shadow-2xl space-y-4"
          >
            <div className="w-12 h-1.5 bg-muted-foreground/30 rounded-full mx-auto my-1 md:hidden" />

            <div className="flex items-center justify-between pb-2 border-b border-border/40">
              <h3 className="font-bold text-base">Post Options</h3>
              <button
                onClick={onClose}
                className="p-1 rounded-xl text-muted-foreground hover:bg-accent tap-press transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 pt-1">
              <button
                onClick={onShare}
                className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-accent tap-press transition-colors text-left cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Share2 className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-sm">Share Post</p>
                  <p className="text-xs text-muted-foreground">Send to study groups or social apps</p>
                </div>
              </button>

              <button
                onClick={onCopyLink}
                className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-accent tap-press transition-colors text-left cursor-pointer"
              >
                <div className="w-9 h-9 rounded-xl bg-muted text-foreground flex items-center justify-center shrink-0">
                  {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-sm">{copied ? 'Link Copied!' : 'Copy Link'}</p>
                  <p className="text-xs text-muted-foreground">Copy direct URL to clipboard</p>
                </div>
              </button>

              <button
                onClick={onToggleSaved}
                className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-accent tap-press transition-colors text-left cursor-pointer"
              >
                <div
                  className={cn(
                    'w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors',
                    saved ? 'bg-amber-500/15 text-amber-600' : 'bg-muted text-foreground'
                  )}
                >
                  <Bookmark className={cn('w-4 h-4', saved && 'fill-amber-500 text-amber-500')} />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-sm">{saved ? 'Saved in Bookmarks' : 'Bookmark Post'}</p>
                  <p className="text-xs text-muted-foreground">
                    {saved ? 'Click to remove bookmark' : 'Save for quick access in /saved'}
                  </p>
                </div>
              </button>

              {post.author_id === currentUserId && onEdit && (
                <button
                  onClick={() => {
                    onEdit(post);
                    onClose();
                  }}
                  className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-accent tap-press transition-colors text-left cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                    <Pencil className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold text-sm">Edit Post</p>
                    <p className="text-xs text-muted-foreground">Modify text or snippet</p>
                  </div>
                </button>
              )}

              {post.author_id === currentUserId && (
                <button
                  onClick={() => {
                    onDelete(post.id);
                    onClose();
                  }}
                  className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-destructive/10 text-destructive tap-press transition-colors text-left cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-destructive/15 text-destructive flex items-center justify-center shrink-0">
                    <Trash2 className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold text-sm">Delete Post</p>
                    <p className="text-xs text-destructive/80">Permanently remove this update</p>
                  </div>
                </button>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
