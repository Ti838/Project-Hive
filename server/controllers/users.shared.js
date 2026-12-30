// Shared user helpers: profile serializer, search sanitizer, storage upload, and IP masking.

import { supabaseAdmin } from '../config/supabase.js';
import { computeRelationshipState } from './friends.controller.js';

const SENSITIVE_USER_FIELDS = [
  'password_hash',
  'refresh_tokens',
  'email_verification_token',
  'email_verification_expires',
  'password_reset_token',
  'password_reset_expires',
  'sessions_valid_after',
];

export const DEFAULT_USER_SETTINGS = {
  emailNotifications: true,
  chatSounds: true,
  theme: 'dark',
  twoFactorPrompt: false,
  translationEnabled: false,
  translationSourceLanguage: 'zh',
  translationTargetLanguage: 'en',
};

// Sanitize search input to prevent Supabase PostgREST filter injection
export function sanitizeSearch(input) {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/[%_(),.;'"\\=<>!#|&\-[\]{}^~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 100);
}

// Strip sensitive credential and token fields before serializing a user record
export function sanitizeUser(user) {
  if (!user) return null;
  const safe = { ...user };
  for (const field of SENSITIVE_USER_FIELDS) {
    delete safe[field];
  }
  return safe;
}

// Convert snake_case DB fields to the canonical dual snake/camel format expected by clients
export function camelizeUser(user) {
  if (!user) return null;
  const result = { ...user };
  result.firstName = user.firstName || user.first_name || '';
  result.lastName = user.lastName || user.last_name || '';
  result.first_name = user.first_name || user.firstName || '';
  result.last_name = user.last_name || user.lastName || '';
  result.avatar = user.avatar || null;
  result.avatar_color = user.avatar_color || user.avatarColor || '#6366F1';
  result.avatarColor = user.avatarColor || user.avatar_color || '#6366F1';
  result.banner = user.banner || user.banner_image || user.bannerImage || null;
  result.banner_image = user.banner_image || user.bannerImage || user.banner || null;
  result.bannerImage = user.bannerImage || user.banner_image || user.banner || null;
  result.github = user.github || user.github_url || null;
  result.github_url = user.github_url || user.github || null;
  result.linkedin = user.linkedin || user.linkedin_url || null;
  result.linkedin_url = user.linkedin_url || user.linkedin || null;
  result.portfolio = user.portfolio || user.portfolio_url || null;
  result.portfolio_url = user.portfolio_url || user.portfolio || null;

  const skillsList = Array.isArray(user.skills) ? user.skills : [];
  const fields = [
    Boolean(user.first_name || user.firstName),
    Boolean(user.last_name || user.lastName),
    Boolean(user.avatar || user.avatar_color || user.avatarColor),
    Boolean(user.bio && String(user.bio).trim().length > 5),
    Boolean(user.university),
    Boolean(user.major || user.department),
    Boolean(user.year_of_study || user.yearOfStudy),
    Boolean(skillsList.length > 0),
    Boolean(user.github || user.github_url || user.linkedin || user.linkedin_url || user.portfolio || user.portfolio_url),
  ];
  const calculatedPercent = Math.round((fields.filter(Boolean).length / fields.length) * 100);
  const finalCompletion = (user.completion_percentage && user.completion_percentage > 0)
    ? user.completion_percentage
    : (user.profile_completion && user.profile_completion > 0)
    ? user.profile_completion
    : calculatedPercent;

  result.completion_percentage = finalCompletion;
  result.profile_completion = finalCompletion;
  result.profileCompletion = finalCompletion;
  result.online_status = user.online_status || user.onlineStatus || 'offline';
  result.onlineStatus = user.onlineStatus || user.online_status || 'offline';
  result.is_public = user.is_public ?? user.isPublic ?? true;
  result.isPublic = user.isPublic ?? user.is_public ?? true;
  result.is_verified = user.is_verified ?? user.isVerified ?? false;
  result.isVerified = user.isVerified ?? user.is_verified ?? false;
  result.is_banned = user.is_banned ?? user.isBanned ?? false;
  result.isBanned = user.isBanned ?? user.is_banned ?? false;
  result.hours_per_week = user.hours_per_week ?? user.hoursPerWeek ?? 10;
  result.hoursPerWeek = user.hoursPerWeek ?? user.hours_per_week ?? 10;
  result.created_at = user.created_at || user.createdAt || new Date().toISOString();
  result.createdAt = user.createdAt || user.created_at || new Date().toISOString();
  result.updated_at = user.updated_at || user.updatedAt || new Date().toISOString();
  result.updatedAt = user.updatedAt || user.updated_at || new Date().toISOString();
  result.settings = (user.settings && typeof user.settings === 'object')
    ? { ...DEFAULT_USER_SETTINGS, ...user.settings }
    : { ...DEFAULT_USER_SETTINGS };
  return result;
}

export const toClient = (user) => camelizeUser(sanitizeUser(user));

/** Fields that belong to the account holder and must never appear on someone else's screen. */
const OWNER_ONLY = [
  'email', 'google_id', 'auth_provider', 'settings', 'terms_accepted_at', 'strikes', 'is_banned', 'isBanned', 'location_lat', 'location_lng',
  'last_login_ip', 'last_login_country', 'last_login_city', 'last_login_device_model', 'last_login_os', 'last_login_browser', 'last_login_at',
];
export function toPublicClient(user) {
  const safe = toClient(user);
  if (!safe) return null;
  // Showing an email address is the owner's choice, off by default.
  const showEmail = user.settings?.showEmail === true ? user.email : undefined;
  for (const field of OWNER_ONLY) delete safe[field];
  return showEmail ? { ...safe, email: showEmail } : safe;
}

export async function uploadBase64ToStorage(base64Str, bucketName, userId, prefix) {
  if (!base64Str || typeof base64Str !== 'string' || !base64Str.startsWith('data:image/')) {
    return base64Str;
  }
  try {
    const matches = base64Str.match(/^data:([A-Za-z-+/]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) return base64Str;
    const contentType = matches[1];
    // SVG can carry scripts, and anything else is not an image we serve.
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'].includes(contentType)) return base64Str;
    const buffer = Buffer.from(matches[2], 'base64');
    const ext = contentType.split('/')[1] || 'png';
    const filePath = `${userId}/${prefix}_${Date.now()}.${ext}`;

    const { error } = await supabaseAdmin.storage
      .from(bucketName)
      .upload(filePath, buffer, {
        contentType,
        upsert: true,
      });

    if (error) {
      console.warn(`[Supabase Storage] Failed to upload to ${bucketName}:`, error.message);
      return base64Str;
    }

    const { data: publicUrlData } = supabaseAdmin.storage
      .from(bucketName)
      .getPublicUrl(filePath);

    return publicUrlData?.publicUrl || base64Str;
  } catch (err) {
    console.error('[Supabase Storage] Upload error:', err);
    return base64Str;
  }
}

export function maskIp(ip) {
  if (!ip) return '127.0.0.1';
  const parts = ip.split('.');
  if (parts.length === 4) return `${parts[0]}.${parts[1]}.***.***`;
  return ip.substring(0, Math.min(ip.length, 12)) + '***';
}

export async function fetchUserProfileCounts(userId) {
  const [
    { count: friendCount },
    { count: followerCount },
    { count: followingCount },
    { count: projectCount },
    { count: postCount },
    { data: teamMemberRows },
  ] = await Promise.all([
    supabaseAdmin.from('friends').select('id', { count: 'exact', head: true }).eq('user_id', userId).then(r => r, () => ({ count: 0 })),
    supabaseAdmin.from('follows').select('id', { count: 'exact', head: true }).eq('following_id', userId).then(r => r, () => ({ count: 0 })),
    supabaseAdmin.from('follows').select('id', { count: 'exact', head: true }).eq('follower_id', userId).then(r => r, () => ({ count: 0 })),
    supabaseAdmin.from('projects').select('id', { count: 'exact', head: true }).eq('owner_id', userId).then(r => r, () => ({ count: 0 })),
    supabaseAdmin.from('posts').select('id', { count: 'exact', head: true }).eq('author_id', userId).then(r => r, () => ({ count: 0 })),
    supabaseAdmin.from('team_members').select('team:team_id(id, category)').eq('user_id', userId).then(r => r, () => ({ data: [] })),
  ]);

  const joinedTeams = (teamMemberRows || []).map(r => r.team).filter(Boolean);
  const teamsCount = joinedTeams.filter(t => !t.category?.startsWith('community:')).length;
  const communitiesCount = joinedTeams.filter(t => t.category?.startsWith('community:')).length;

  return {
    friendCount: friendCount || 0,
    followerCount: followerCount || 0,
    followingCount: followingCount || 0,
    projectCount: projectCount || 0,
    postCount: postCount || 0,
    teamsCount: teamsCount || 0,
    communitiesCount: communitiesCount || 0,
  };
}

export async function checkProfileAccess(requesterId, targetId) {
  const rel = await computeRelationshipState(requesterId, targetId);
  if (rel === 'BLOCKED' || rel === 'BLOCKED_BY_OTHER') {
    return { allowed: false, status: 403, error: 'Blocked' };
  }

  const { data: user } = await supabaseAdmin.from('users').select('is_public').eq('id', targetId).single();
  if (!user?.is_public && rel !== 'FRIEND' && rel !== 'SELF') {
    return { allowed: false, status: 403, error: 'Profile is private' };
  }

  return { allowed: true, relationship: rel };
}
