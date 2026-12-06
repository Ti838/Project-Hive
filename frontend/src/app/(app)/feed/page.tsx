'use client';

import { useEffect, useState, useCallback } from 'react';
import { Rss, RefreshCw, AlertCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { PostComposerModal } from '@/components/feed/PostComposerModal';
import { PostCard } from '@/components/feed/PostCard';
import { PostComposerTrigger, PostCardSkeleton } from '@/components/feed/PostComposerTrigger';
import { StoriesReel, type StoryGroupItem } from '@/features/feed/components/StoriesReel';
import { StoryViewerModal } from '@/features/feed/components/StoryViewerModal';
import { useFeedPosts, type FeedFilter } from '@/features/feed/hooks/useFeedPosts';
import type { Post } from '@/types';

export default function FeedPage() {
  const {
    user,
    setPosts,
    displayedPosts,
    filter,
    setFilter,
    page,
    loading,
    setLoading,
    error,
    loaderRef,
    fetchPosts,
    handleReact,
    handleVotePoll,
    handleDelete,
    handleCommentCountChange,
  } = useFeedPosts();

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<Post | null>(null);

  const [storyGroups, setStoryGroups] = useState<StoryGroupItem[]>([]);
  const [activeStoryGroup, setActiveStoryGroup] = useState<StoryGroupItem | null>(null);
  const [activeStoryIdx, setActiveStoryIdx] = useState(0);
  const [storyProgress, setStoryProgress] = useState(0);
  const [uploadingStory, setUploadingStory] = useState(false);

  const fetchStories = useCallback(async () => {
    try {
      const res = await api.stories.list();
      if (res.ok && res.groups) setStoryGroups(res.groups);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    fetchStories();
  }, [fetchStories]);

  useEffect(() => {
    if (!activeStoryGroup) return;
    const currentStory = activeStoryGroup.stories[activeStoryIdx];
    if (currentStory) {
      api.stories.view(currentStory.id);
    }

    const interval = setInterval(() => {
      setStoryProgress((prev) => {
        if (prev >= 100) {
          if (activeStoryIdx + 1 < activeStoryGroup.stories.length) {
            setActiveStoryIdx((i) => i + 1);
            return 0;
          }
          setActiveStoryGroup(null);
          return 0;
        }
        return prev + 2;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [activeStoryGroup, activeStoryIdx]);

  const handleUploadStory = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingStory(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const base64 = reader.result as string;
        const res = await api.stories.create({
          mediaUrl: base64,
          mediaType: file.type.startsWith('video') ? 'video' : 'image',
          caption: 'Campus Story',
        });
        if (res.ok) await fetchStories();
      } catch (err) {
        console.error('Failed to upload story', err);
      } finally {
        setUploadingStory(false);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="p-4 sm:p-6 max-w-2xl mx-auto space-y-5">
      <StoriesReel
        storyGroups={storyGroups}
        uploadingStory={uploadingStory}
        onUploadStory={handleUploadStory}
        onSelectGroup={(group) => {
          setActiveStoryGroup(group);
          setActiveStoryIdx(0);
          setStoryProgress(0);
        }}
      />

      <PostComposerTrigger onOpen={() => setComposerOpen(true)} />

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        {[
          { id: 'all', label: 'All Posts' },
          { id: 'achievements', label: '🏆 Achievements' },
          { id: 'updates', label: '📢 Updates' },
          { id: 'code', label: '💻 Code Snippets' },
          { id: 'polls', label: '📊 Campus Polls' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setFilter(item.id as FeedFilter)}
            className={cn(
              'tap-press px-4 py-2 rounded-2xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer',
              filter === item.id
                ? 'bg-primary text-primary-foreground shadow-md shadow-primary/25 scale-[1.02]'
                : 'bg-card/80 dark:bg-muted/60 border border-border/60 dark:border-foreground/10 text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="bg-destructive/10 border border-destructive/20 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-destructive">
          <div className="flex items-center gap-2.5 text-sm">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={() => {
              setLoading(true);
              fetchPosts(1);
            }}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-1.5 rounded-xl bg-destructive text-destructive-foreground text-xs font-semibold hover:bg-destructive/90 tap-press transition-colors shrink-0 shadow-xs cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Try Again
          </button>
        </div>
      )}

      {loading && page === 1 ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, i) => (
            <PostCardSkeleton key={i} />
          ))}
        </div>
      ) : displayedPosts.length === 0 ? (
        <div className="text-center py-16 px-4 bg-card/70 border border-dashed border-border/60 rounded-3xl text-muted-foreground space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
            <Rss className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="font-bold text-base text-foreground">
              {filter === 'all' ? 'The feed is quiet' : `No ${filter} found`}
            </h3>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">
              {filter === 'all'
                ? 'Be the first to post a project update, code snippet, or poll!'
                : 'Switch filters or share a new post using the composer above.'}
            </p>
          </div>
        </div>
      ) : (
        displayedPosts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            currentUserId={user?.id ?? ''}
            onReact={handleReact}
            onEdit={(p) => setEditingPost(p)}
            onDelete={handleDelete}
            onVotePoll={handleVotePoll}
            onCommentCountChange={handleCommentCountChange}
          />
        ))
      )}

      <div ref={loaderRef} className="h-8 flex items-center justify-center">
        {loading && page > 1 && (
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        )}
      </div>

      <PostComposerModal
        isOpen={composerOpen || Boolean(editingPost)}
        editPost={editingPost}
        onClose={() => {
          setComposerOpen(false);
          setEditingPost(null);
        }}
        onCreated={(newPost) => setPosts((prev) => [newPost, ...prev])}
        onUpdated={(updatedPost) =>
          setPosts((prev) => prev.map((p) => (p.id === updatedPost.id ? { ...p, ...updatedPost } : p)))
        }
      />

      <StoryViewerModal
        activeStoryGroup={activeStoryGroup}
        activeStoryIdx={activeStoryIdx}
        storyProgress={storyProgress}
        onClose={() => {
          setActiveStoryGroup(null);
          setStoryProgress(0);
        }}
        onPrev={() => {
          if (activeStoryIdx > 0) {
            setActiveStoryIdx((i) => i - 1);
            setStoryProgress(0);
          }
        }}
        onNext={() => {
          if (activeStoryGroup && activeStoryIdx + 1 < activeStoryGroup.stories.length) {
            setActiveStoryIdx((i) => i + 1);
            setStoryProgress(0);
          } else {
            setActiveStoryGroup(null);
            setStoryProgress(0);
          }
        }}
      />
    </div>
  );
}
