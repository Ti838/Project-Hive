'use client';

// Horizontal campus stories strip with add-story upload trigger.

import { useRef } from 'react';
import { Plus } from 'lucide-react';
import { displayName, getAvatarColor, cn } from '@/lib/utils';

export interface StoryGroupItem {
  author: any;
  stories: Array<{
    id: string;
    mediaUrl: string;
    mediaType: string;
    caption?: string;
    createdAt: string;
    hasViewed: boolean;
  }>;
  hasUnviewed: boolean;
}

interface StoriesReelProps {
  storyGroups: StoryGroupItem[];
  uploadingStory: boolean;
  onUploadStory: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onSelectGroup: (group: StoryGroupItem) => void;
}

export function StoriesReel({
  storyGroups,
  uploadingStory,
  onUploadStory,
  onSelectGroup,
}: StoriesReelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="surface-glass border border-foreground/10 rounded-3xl p-4 shadow-xl">
      <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-1">
        <div className="flex flex-col items-center gap-1.5 shrink-0">
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingStory}
            className="relative w-14 h-14 rounded-full border-2 border-dashed border-primary/60 flex items-center justify-center bg-primary/10 text-primary tap-press hover:bg-primary/20 transition-all cursor-pointer"
            title="Add 24h Campus Story"
          >
            {uploadingStory ? (
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            ) : (
              <Plus className="w-6 h-6 text-primary" />
            )}
          </button>
          <span className="text-[11px] font-semibold text-foreground max-w-[60px] truncate text-center">
            Your Story
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={onUploadStory}
          />
        </div>

        {storyGroups.map((group) => {
          const author = group.author;
          const authorName = displayName(author);
          return (
            <button
              key={author?.id}
              onClick={() => onSelectGroup(group)}
              className="flex flex-col items-center gap-1.5 shrink-0 tap-press text-center cursor-pointer"
            >
              <div
                className={cn(
                  'w-14 h-14 rounded-full p-0.5 transition-transform duration-200',
                  group.hasUnviewed
                    ? 'bg-gradient-to-tr from-amber-500 via-rose-500 to-primary p-[2.5px] animate-pulse'
                    : 'border-2 border-border/80'
                )}
              >
                <div className="w-full h-full rounded-full overflow-hidden bg-muted flex items-center justify-center">
                  {author?.avatar ? (
                    <img src={author.avatar} alt={authorName} className="w-full h-full object-cover" />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center text-white text-xs font-bold"
                      style={{ backgroundColor: getAvatarColor(author?.id ?? 's') }}
                    >
                      {authorName.charAt(0)}
                    </div>
                  )}
                </div>
              </div>
              <span className="text-[11px] font-medium text-foreground max-w-[64px] truncate">
                {authorName.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
