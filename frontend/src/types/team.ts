// Squads, team members, join requests, showcase projects, and Kanban task types.

import type { User } from './user';

export interface Team {
  id: string;
  name: string;
  description?: string;
  category?: string;
  status: 'recruiting' | 'active' | 'completed';
  leader_id: string;
  max_members?: number;
  required_skills?: string[];
  avatar?: string;
  avatar_color?: string;
  is_private?: boolean;
  privacy?: 'public' | 'private' | string;
  created_at: string;
  member_count?: number;
  open_roles?: number | any[];
  is_member?: boolean;
  is_leader?: boolean;
  has_pending_request?: boolean;
  avatar_url?: string | null;
  banner_url?: string | null;
  type?: 'team' | 'community';
  rules?: string | null;
  isMember?: boolean;
  isLeader?: boolean;
  hasPendingRequest?: boolean;
  team_members?: any[];
  members?: any[];
}

export interface TeamMember {
  id: string;
  team_id: string;
  user_id: string;
  role: 'leader' | 'member' | 'moderator';
  joined_at: string;
  user?: User;
}

export interface Project {
  id: string;
  title: string;
  description?: string;
  team_id?: string;
  creator_id?: string;
  owner_id?: string;
  owner?: User;
  creator?: User;
  collaborators?: User[];
  category?: string;
  tags?: string[];
  thumbnail?: string;
  tech_stack?: string[];
  techStack?: string[];
  demo_url?: string;
  demoURL?: string;
  repo_url?: string;
  github_url?: string;
  githubURL?: string;
  image_url?: string;
  is_featured?: boolean;
  likes?: number;
  likes_count?: number;
  upvotes?: number;
  upvote_count?: number;
  is_liked?: boolean;
  isLiked?: boolean;
  is_upvoted?: boolean;
  isUpvoted?: boolean;
  views?: number;
  status?: string;
  looking_for_members?: boolean;
  created_at: string;
}

export interface Stats {
  users: number;
  teams: number;
  projects: number;
  universities: number;
}

export interface ApiResponse<T = unknown> {
  data?: T;
  error?: string;
  message?: string;
  status?: number;
  ok?: boolean;
}
