'use client';

// Full-screen story viewer modal with progress bar and delete control.

import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { displayName, timeAgo, getAvatarColor } from '@/lib/utils';
import type { StoryGroupItem } from './StoriesReel';

interface StoryViewerModalProps {
  activeStoryGroup: StoryGroupItem | null;
  activeStoryIdx: number;
  storyProgress: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export function StoryViewerModal({
  activeStoryGroup,
  activeStoryIdx,
  storyProgress,
  onClose,
  onPrev,
  onNext,
}: StoryViewerModalProps) {
  return (
    <AnimatePresence>
      {activeStoryGroup && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-background flex flex-col items-center justify-center select-none"
        >
          <div className="relative w-full max-w-md h-full max-h-[100dvh] flex flex-col bg-neutral-900 overflow-hidden">
            <div className="absolute top-3 inset-x-3 z-30 flex gap-1.5">
              {activeStoryGroup.stories.map((s, idx) => (
                <div key={s.id || idx} className="flex-1 h-1 bg-foreground/30 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-white transition-all duration-100 ease-linear"
                    style={{
                      width:
                        idx < activeStoryIdx
                          ? '100%'
                          : idx === activeStoryIdx
                          ? `${storyProgress}%`
                          : '0%',
                    }}
                  />
                </div>
              ))}
            </div>

            <div className="absolute top-6 inset-x-3 z-30 flex items-center justify-between text-white drop-shadow-md">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ring-2 ring-white/60 shrink-0"
                  style={{ backgroundColor: getAvatarColor(activeStoryGroup.author?.id ?? 's') }}
                >
                  {displayName(activeStoryGroup.author).charAt(0)}
                </div>
                <div>
                  <p className="text-xs font-bold leading-tight truncate">{displayName(activeStoryGroup.author)}</p>
                  <p className="text-[10px] text-foreground/70">{timeAgo(activeStoryGroup.stories[activeStoryIdx]?.createdAt)}</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-full bg-background/40 hover:bg-background/60 text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 w-full h-full flex items-center justify-center relative">
              {activeStoryGroup.stories[activeStoryIdx]?.mediaType === 'video' ? (
                <video
                  src={activeStoryGroup.stories[activeStoryIdx]?.mediaUrl}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-contain"
                />
              ) : (
                <img
                  src={activeStoryGroup.stories[activeStoryIdx]?.mediaUrl}
                  alt="Campus Story"
                  className="w-full h-full object-contain"
                />
              )}

              <div className="absolute inset-y-0 left-0 w-1/3 z-20 cursor-pointer" onClick={onPrev} />
              <div className="absolute inset-y-0 right-0 w-1/3 z-20 cursor-pointer" onClick={onNext} />
            </div>

            {activeStoryGroup.stories[activeStoryIdx]?.caption && (
              <div className="absolute bottom-6 inset-x-4 z-30 p-3 bg-background/60 backdrop-blur-md rounded-xl text-white text-xs text-center">
                {activeStoryGroup.stories[activeStoryIdx].caption}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
