// Social feed posts, reactions, comments, polls, notifications, and story types.

import type { User } from './user';

export type ReactionType =
  | 'like'
  | 'love'
  | 'care'
  | 'haha'
  | 'wow'
  | 'sad'
  | 'angry'
  | 'celebrate'
  | 'insightful'
  | 'fire'
  | 'support';

export interface PollOption {
  id: string;
  text: string;
  votes: number | string[];
  voted?: boolean;
}

export interface PostReaction {
  id: string;
  post_id: string;
  user_id: string;
  type: ReactionType;
  user?: User;
}

export interface PostComment {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  created_at: string;
  updated_at?: string;
  parent_comment_id?: string | null;
  author?: User;
  replies?: PostComment[];
}

export interface Post {
  id: string;
  author_id: string;
  content: string;
  type: 'update' | 'achievement' | 'poll' | 'project' | 'general' | 'project_update' | 'looking_for_team';
  post_type?: string;
  image_url?: string | null;
  images?: string[];
  media_urls?: string[];
  code_snippet?: { code: string; language: string; title?: string } | null;
  poll_data?: { question: string; options: Array<{ id: string; text: string; votes: string[] }>; expiresAt?: string } | null;
  poll_options?: PollOption[];
  mentions?: string[];
  created_at: string;
  updated_at?: string;
  author?: User;
  reactions?: PostReaction[] | Record<string, number>;
  reaction_counts?: Record<string, number>;
  comments?: PostComment[];
  reaction_count?: number;
  comment_count?: number;
  comments_count?: number;
  user_reaction?: ReactionType | null;
  my_reaction?: ReactionType | null;
}
