// User account, profile, session, settings, discovery filter, and friend types.

export interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  username?: string;
  avatar?: string;
  avatar_color?: string;
  avatarColor?: string;
  banner?: string;
  banner_image?: string;
  bannerImage?: string;
  bio?: string;
  university?: string;
  department?: string;
  major?: string;
  city?: string;
  country?: string;
  location_city?: string;
  location_country?: string;
  location_lat?: number;
  location_lng?: number;
  student_id?: string;
  year_of_study?: number;
  yearOfStudy?: number;
  skills?: Array<{ id: string; name: string; endorsements?: number } | string>;
  interests?: string[];
  github?: string;
  github_url?: string;
  linkedin?: string;
  linkedin_url?: string;
  portfolio?: string;
  portfolio_url?: string;
  online_status?: 'online' | 'offline' | 'away';
  onlineStatus?: 'online' | 'offline' | 'away';
  last_seen?: string;
  lastSeen?: string;
  is_verified: boolean;
  isVerified?: boolean;
  is_banned?: boolean;
  isBanned?: boolean;
  is_public?: boolean;
  isPublic?: boolean;
  hours_per_week?: number;
  hoursPerWeek?: number;
  role?: 'user' | 'admin' | 'student' | 'moderator' | 'super_admin';
  profile_completion?: number;
  profileCompletion?: number;
  completion_percentage?: number;
  created_at: string;
  createdAt?: string;
  settings?: UserSettings;
  friendshipStatus?: RelationshipState;
  isLocked?: boolean;
  friendCount?: number;
  followerCount?: number;
  followingCount?: number;
  projectCount?: number;
  postCount?: number;
  teamsCount?: number;
  communitiesCount?: number;
  mutualCount?: number;
  mutualFriends?: Array<{
    id: string;
    firstName?: string;
    lastName?: string;
    first_name?: string;
    last_name?: string;
    name?: string;
    avatar?: string;
    avatarColor?: string;
    avatar_color?: string;
    university?: string;
    major?: string;
  }>;
}

export type RelationshipState =
  | 'SELF'
  | 'FRIEND'
  | 'REQUEST_SENT'
  | 'REQUEST_RECEIVED'
  | 'NOT_FRIEND'
  | 'BLOCKED'
  | 'BLOCKED_BY_OTHER'
  | 'FOLLOWING'
  | 'FOLLOWER'
  | 'none';

export interface UserSettings {
  emailNotifications?: boolean;
  chatSounds?: boolean;
  theme?: 'dark' | 'light' | 'system';
  twoFactorPrompt?: boolean;
  directMessageAlerts?: boolean;
  mentionPings?: boolean;
  translationEnabled?: boolean;
  translationSourceLanguage?: string;
  translationTargetLanguage?: string;
  [key: string]: any;
}

export interface FriendRequest {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: 'pending' | 'accepted' | 'rejected';
  created_at: string;
  sender?: User;
  receiver?: User;
}

export interface StatusUpdate {
  userId: string;
  status: 'online' | 'offline';
  lastSeen: string;
}

export interface UserSession {
  id: string;
  user_id?: string;
  device_category: 'desktop' | 'mobile' | 'tablet';
  device_model: string;
  os_name: string;
  os_version?: string;
  browser_name: string;
  browser_version?: string;
  ip_address: string;
  country?: string;
  city?: string;
  is_current?: boolean;
  last_active_at: string;
  created_at: string;
  revoked_at?: string | null;
}
