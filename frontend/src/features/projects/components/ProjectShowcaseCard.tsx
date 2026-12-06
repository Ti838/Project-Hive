'use client';

// Project showcase card: category badge, upvote toggle, preview media, stack tags, and repo/demo links.

import type React from 'react';
import { motion } from 'framer-motion';
import { ChevronUp, ExternalLink, GitBranch } from 'lucide-react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { UserProfileHoverCard } from '@/components/ui/UserProfileHoverCard';
import { cn, displayName } from '@/lib/utils';
import type { Project } from '@/types';

interface ProjectShowcaseCardProps {
  project: Project;
  onUpvote: (e: React.MouseEvent, projectId: string) => void;
}

export function ProjectShowcaseCard({ project: proj, onUpvote }: ProjectShowcaseCardProps) {
  const upvotesCount = proj.upvotes ?? proj.upvote_count ?? proj.likes_count ?? proj.likes ?? 0;
  const isUpvoted = Boolean(proj.isUpvoted ?? proj.is_upvoted ?? proj.is_liked ?? proj.isLiked);
  const creator = proj.owner || proj.creator;
  const techList = proj.tech_stack || proj.techStack || [];
  const demoLink = proj.demo_url || proj.demoURL;
  const repoLink = proj.repo_url || proj.github_url || proj.githubURL;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-card/70 border border-border/70 hover:border-primary/40 rounded-3xl p-5 flex flex-col justify-between shadow-xs hover:shadow-md transition-all group relative overflow-hidden"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-primary/10 text-primary uppercase tracking-wider">
            {proj.category || 'Engineering'}
          </span>

          <button
            type="button"
            onClick={(e) => onUpvote(e, proj.id)}
            className={cn(
              'flex flex-col items-center justify-center min-w-14 px-3 py-2 rounded-2xl border transition-all tap-press cursor-pointer shadow-xs',
              isUpvoted
                ? 'bg-primary text-primary-foreground border-primary glow-primary font-black'
                : 'bg-muted/70 hover:bg-primary/15 hover:border-primary/40 text-foreground border-border/80 font-bold'
            )}
            title={isUpvoted ? 'Remove upvote' : 'Upvote this project'}
          >
            <ChevronUp className={cn('w-4 h-4 stroke-[3]', isUpvoted ? 'text-primary-foreground' : 'text-primary')} />
            <span className="text-xs font-bold leading-tight mt-0.5">{upvotesCount}</span>
          </button>
        </div>

        {(proj.thumbnail || proj.image_url) && (
          <div className="relative h-36 w-full rounded-2xl overflow-hidden bg-muted/40 border border-border/50">
            <img
              src={proj.thumbnail || proj.image_url}
              alt={proj.title}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          </div>
        )}

        <div>
          <h2 className="font-bold text-base text-foreground group-hover:text-primary transition-colors line-clamp-1">
            {proj.title}
          </h2>
          <p className="text-xs text-muted-foreground line-clamp-2 mt-1.5 leading-relaxed">
            {proj.description}
          </p>
        </div>

        {techList.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {techList.slice(0, 4).map((tech, idx) => (
              <span
                key={idx}
                className="text-[10px] font-medium px-2 py-0.5 rounded-lg bg-muted/80 text-muted-foreground border border-border/40"
              >
                {tech}
              </span>
            ))}
            {techList.length > 4 && (
              <span className="text-[10px] text-muted-foreground font-semibold px-1 py-0.5">
                +{techList.length - 4}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="mt-5 pt-4 border-t border-border/60 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {creator && (
            <UserProfileHoverCard user={creator}>
              <div className="flex items-center gap-2 cursor-pointer">
                <UserAvatar user={creator} size="sm" interactive />
                <div className="min-w-0 hidden sm:block">
                  <p className="text-xs font-semibold truncate leading-tight">{displayName(creator)}</p>
                  <p className="text-[10px] text-muted-foreground truncate">{creator.university || 'Creator'}</p>
                </div>
              </div>
            </UserProfileHoverCard>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {repoLink && (
            <a
              href={repoLink}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl bg-muted/70 hover:bg-muted text-muted-foreground hover:text-foreground transition-colors tap-press"
              title="GitHub Repository"
            >
              <GitBranch className="w-4 h-4" />
            </a>
          )}
          {demoLink && (
            <a
              href={demoLink}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary transition-colors tap-press"
              title="Live Demo"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
        </div>
      </div>
    </motion.div>
  );
}
