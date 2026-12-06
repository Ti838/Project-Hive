'use client';

// Feed post body: text, hashtags, media gallery, link preview, and interactive poll.

import { useState } from 'react';
import { Check, CheckCircle2, Code2, Copy, Trophy, Users2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MediaMosaic } from '@/components/feed/MediaMosaic';
import { RichPostContent } from '@/components/feed/RichPostContent';
import type { Post } from '@/types';

interface PostContentProps {
  currentUserId: string;
  onVotePoll: (postId: string, optionId: string) => void;
  post: Post;
}

export function PostContent({ currentUserId, onVotePoll, post }: PostContentProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const mediaList = post.media_urls || post.images || (post.image_url ? [post.image_url] : []);

  return (
    <div className="space-y-3">
      {post.type === 'achievement' && (
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-500 text-xs font-bold uppercase tracking-wider">
          <Trophy className="w-3.5 h-3.5" /> Achievement Unlocked
        </div>
      )}
      {post.type === 'looking_for_team' && (
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/25 text-indigo-400 text-xs font-bold uppercase tracking-wider">
          <Users2 className="w-3.5 h-3.5" /> Looking for Teammates
        </div>
      )}

      <RichPostContent content={post.content} />

      {mediaList.length > 0 && <MediaMosaic mediaUrls={mediaList} />}

      {post.code_snippet?.code && (
        <div className="mt-3.5 rounded-2xl overflow-hidden border border-foreground/10 bg-background/60 shadow-inner">
          <div className="flex items-center justify-between px-4 py-2 bg-foreground/5 border-b border-foreground/5 text-xs">
            <div className="flex items-center gap-2">
              <Code2 className="w-3.5 h-3.5 text-primary" />
              <span className="font-semibold text-foreground/90">{post.code_snippet.title || 'Code Snippet'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase text-muted-foreground bg-foreground/5 px-2 py-0.5 rounded-md">
                {post.code_snippet.language || 'code'}
              </span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(post.code_snippet?.code || '');
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 2000);
                }}
                className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-foreground/10 transition-colors cursor-pointer"
                title="Copy code"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
          <pre className="p-4 text-xs font-mono text-emerald-400/90 overflow-x-auto leading-relaxed no-scrollbar max-h-64">
            <code>{post.code_snippet.code}</code>
          </pre>
        </div>
      )}

      {post.poll_data?.options && post.poll_data.options.length > 0 && (
        <div className="mt-3.5 space-y-2 p-3.5 sm:p-4 rounded-2xl border border-foreground/10 bg-muted/20">
          {post.poll_data.question && post.poll_data.question !== post.content && (
            <p className="font-bold text-xs sm:text-sm text-foreground mb-2">{post.poll_data.question}</p>
          )}
          {post.poll_data.options.map((option) => {
            const votes = Array.isArray(option.votes) ? option.votes : [];
            const totalVotes =
              post.poll_data?.options.reduce((acc, item) => acc + (Array.isArray(item.votes) ? item.votes.length : 0), 0) || 1;
            const hasVotedThis = votes.includes(currentUserId);
            const percent = Math.round((votes.length / totalVotes) * 100);

            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onVotePoll(post.id, option.id)}
                className={cn(
                  'w-full relative p-3 rounded-xl border text-left overflow-hidden transition-all tap-press cursor-pointer group',
                  hasVotedThis
                    ? 'border-primary/50 bg-primary/10 shadow-xs'
                    : 'border-foreground/10 bg-muted/40 hover:border-foreground/20'
                )}
              >
                <div
                  className={cn(
                    'absolute inset-y-0 left-0 transition-all duration-700 rounded-l-xl',
                    hasVotedThis ? 'bg-primary/25' : 'bg-foreground/10'
                  )}
                  style={{ width: `${percent}%` }}
                />
                <div className="relative flex items-center justify-between text-xs font-semibold text-foreground">
                  <span className="flex items-center gap-2 truncate pr-2">
                    {hasVotedThis && <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />}
                    {option.text}
                  </span>
                  <span className="font-mono text-muted-foreground text-[11px] shrink-0">
                    {percent}% ({votes.length})
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
