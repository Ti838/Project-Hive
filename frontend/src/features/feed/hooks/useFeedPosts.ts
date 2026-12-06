'use client';

// Social feed hook: paginated posts, stories, comments, polls, reactions, and saves.

import { useEffect, useState, useRef, useCallback } from 'react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { useSocket } from '@/hooks/useSocket';
import type { Post, ReactionType } from '@/types';

export type FeedFilter = 'all' | 'achievements' | 'updates' | 'code' | 'polls';

export function useFeedPosts() {
  const { user } = useAuthStore();
  const [posts, setPosts] = useState<Post[]>([]);
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loaderRef = useRef<HTMLDivElement>(null);

  const fetchPosts = useCallback(async (p: number) => {
    setError(null);
    try {
      const res = await api.posts.list(p, 10);
      if (res.ok && res.posts) {
        setPosts((prev) => (p === 1 ? res.posts! : [...prev, ...res.posts!]));
        setHasMore(res.posts.length === 10);
      } else if (!res.ok) {
        setError(res.error || 'Failed to load feed posts.');
      }
    } catch {
      setError('Unable to load feed. Please check your network connection.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPosts(1);
  }, [fetchPosts]);

  useSocket({
    onPostNew: (data) => {
      if (data.post) {
        setPosts((prev) => {
          if (prev.some((p) => p.id === data.postId)) return prev;
          return [data.post!, ...prev];
        });
      }
    },
    onPostReacted: (data) => {
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== data.postId) return p;
          const isMe = data.userId === user?.id;
          return {
            ...p,
            reaction_counts: data.reactionCounts,
            reaction_count: data.reactionCounts?.total ?? p.reaction_count,
            user_reaction: isMe ? data.type : p.user_reaction,
          };
        })
      );
    },
    onPostComment: (data) => {
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== data.postId) return p;
          const newCount = (p.comment_count ?? p.comments_count ?? 0) + 1;
          return { ...p, comment_count: newCount, comments_count: newCount };
        })
      );
    },
    onPostCommentDeleted: (data) => {
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== data.postId) return p;
          const newCount = Math.max(0, (p.comment_count ?? p.comments_count ?? 1) - 1);
          return { ...p, comment_count: newCount, comments_count: newCount };
        })
      );
    },
    onPostDeleted: (data) => {
      setPosts((prev) => prev.filter((p) => p.id !== data.postId));
    },
    onPostPollVoted: (data) => {
      setPosts((prev) =>
        prev.map((p) => (p.id === data.postId ? { ...p, poll_data: data.pollData } : p))
      );
    },
  });

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading && !error) {
          const next = page + 1;
          setPage(next);
          fetchPosts(next);
        }
      },
      { threshold: 0.5 }
    );
    if (loaderRef.current) obs.observe(loaderRef.current);
    return () => obs.disconnect();
  }, [hasMore, loading, page, error, fetchPosts]);

  const handleReact = async (postId: string, type: ReactionType) => {
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const alreadySame = p.user_reaction === type;
        const currentCounts = { ...(p.reaction_counts || {}) };

        if (alreadySame) {
          currentCounts[type] = Math.max(0, (currentCounts[type] || 1) - 1);
          return {
            ...p,
            user_reaction: null,
            reaction_counts: currentCounts,
            reaction_count: Math.max(0, (p.reaction_count ?? 1) - 1),
          };
        }
        if (p.user_reaction && currentCounts[p.user_reaction]) {
          currentCounts[p.user_reaction] = Math.max(0, currentCounts[p.user_reaction] - 1);
        }
        currentCounts[type] = (currentCounts[type] || 0) + 1;
        return {
          ...p,
          user_reaction: type,
          reaction_counts: currentCounts,
          reaction_count: (p.reaction_count ?? 0) + (p.user_reaction ? 0 : 1),
        };
      })
    );

    try {
      const res = await api.posts.react(postId, type);
      if (res.ok && res.reactionCounts) {
        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  user_reaction: res.type,
                  reaction_counts: res.reactionCounts,
                  reaction_count: res.reactionCounts?.total,
                }
              : p
          )
        );
      }
    } catch {
      fetchPosts(1);
    }
  };

  const handleVotePoll = async (postId: string, optionId: string) => {
    try {
      const res = await api.posts.votePoll(postId, optionId);
      if (res.ok && res.pollData) {
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, poll_data: res.pollData } : p))
        );
      }
    } catch (err) {
      console.error('Failed to vote in poll:', err);
    }
  };

  const handleDelete = async (postId: string) => {
    const res = await api.posts.delete(postId);
    if (res.ok) setPosts((prev) => prev.filter((p) => p.id !== postId));
  };

  const handleCommentCountChange = (postId: string, delta: number) => {
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const updated = Math.max(0, (p.comment_count ?? p.comments_count ?? 0) + delta);
        return { ...p, comment_count: updated, comments_count: updated };
      })
    );
  };

  const displayedPosts = posts.filter((p) => {
    if (filter === 'achievements') return p.type === 'achievement';
    if (filter === 'updates') return p.type === 'general' || p.type === 'update';
    if (filter === 'code') return Boolean(p.code_snippet?.code);
    if (filter === 'polls') return Boolean(p.poll_data?.options?.length);
    return true;
  });

  return {
    user,
    posts,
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
  };
}
