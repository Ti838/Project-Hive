// Shared social post normalizers, comment/reaction hydration, and SSRF URL validator.

import { supabaseAdmin } from '../config/supabase.js';

export const POST_SELECT_FIELDS = `
  id, content, post_type, created_at, updated_at, author_id, image_url, media_urls, code_snippet, poll_data, link_metadata,
  author:users!author_id(id, first_name, last_name, avatar, avatar_color, university, role, online_status, last_seen)
`;

export const VALID_REACTION_TYPES = [
  'like',
  'love',
  'care',
  'haha',
  'wow',
  'sad',
  'angry',
  'celebrate',
  'insightful',
  'fire',
  'support',
];

export const REACTION_EMOJIS = {
  like: '👍',
  love: '❤️',
  care: '🥰',
  haha: '😆',
  wow: '😮',
  sad: '😢',
  angry: '😡',
  celebrate: '🎉',
  insightful: '💡',
  fire: '🔥',
  support: '🤝',
};

export function normPost(p) {
  if (!p) return null;

  const reactionCount = p.reactions && typeof p.reactions === 'object' && !Array.isArray(p.reactions)
    ? Object.values(p.reactions).reduce((a, b) => a + (typeof b === 'number' ? b : 1), 0)
    : (Array.isArray(p.reactions) ? p.reactions.length : (p.reaction_count || p.reactionCount || 0));

  const authorObj = p.author ? {
    id: p.author.id,
    first_name: p.author.first_name || p.author.firstName || '',
    last_name: p.author.last_name || p.author.lastName || '',
    firstName: p.author.first_name || p.author.firstName || '',
    lastName: p.author.last_name || p.author.lastName || '',
    avatar: p.author.avatar || null,
    avatar_color: p.author.avatar_color || p.author.avatarColor || '#6366F1',
    avatarColor: p.author.avatarColor || p.author.avatar_color || '#6366F1',
    university: p.author.university || '',
    role: p.author.role || 'student',
    online_status: p.author.online_status || p.author.onlineStatus || 'offline',
    onlineStatus: p.author.online_status || p.author.onlineStatus || 'offline',
    last_seen: p.author.last_seen || p.author.lastSeen || null,
    lastSeen: p.author.last_seen || p.author.lastSeen || null,
  } : null;

  const mediaUrls = Array.isArray(p.media_urls) && p.media_urls.length > 0
    ? p.media_urls
    : (Array.isArray(p.images) && p.images.length > 0
      ? p.images
      : (p.image_url ? [p.image_url] : (p.imageUrl ? [p.imageUrl] : [])));

  const pollData = p.poll_data || p.pollData || (p.link_metadata?.isPoll ? p.link_metadata : null);

  return {
    id: p.id,
    author_id: p.author_id || p.authorId || (p.author ? p.author.id : null),
    authorId: p.author_id || p.authorId || (p.author ? p.author.id : null),
    content: p.content || '',
    type: p.post_type || p.type || p.postType || 'general',
    post_type: p.post_type || p.type || p.postType || 'general',
    postType: p.post_type || p.type || p.postType || 'general',
    created_at: p.created_at || p.createdAt || new Date().toISOString(),
    createdAt: p.created_at || p.createdAt || new Date().toISOString(),
    updated_at: p.updated_at || p.updatedAt,
    updatedAt: p.updated_at || p.updatedAt,
    image_url: mediaUrls[0] || p.image_url || null,
    imageUrl: mediaUrls[0] || p.image_url || null,
    images: mediaUrls,
    media_urls: mediaUrls,
    mediaUrls: mediaUrls,
    code_snippet: p.code_snippet || p.codeSnippet || null,
    codeSnippet: p.code_snippet || p.codeSnippet || null,
    poll_data: pollData,
    pollData: pollData,
    poll_options: pollData?.options || p.poll_options || p.pollOptions || null,
    link_metadata: p.link_metadata || p.linkMetadata || null,
    linkMetadata: p.link_metadata || p.linkMetadata || null,
    author: authorObj,
    reactions: p.reactions || {},
    reaction_counts: p.reactions || {},
    reactionCounts: p.reactions || {},
    reaction_count: reactionCount,
    reactionCount: reactionCount,
    comments_count: p.comments_count || p.commentsCount || p.comment_count || 0,
    comment_count: p.comments_count || p.commentsCount || p.comment_count || 0,
    commentsCount: p.comments_count || p.commentsCount || p.comment_count || 0,
    my_reaction: p.my_reaction || p.myReaction || p.user_reaction || null,
    myReaction: p.my_reaction || p.myReaction || p.user_reaction || null,
    user_reaction: p.my_reaction || p.myReaction || p.user_reaction || null,
  };
}

export async function hydratePosts(posts, userId = null) {
  const list = posts || [];
  const postIds = list.map(p => p.id);
  const reactionsMap = {};
  const commentsMap = {};
  const myReactions = {};

  if (postIds.length > 0) {
    const queries = [
      supabaseAdmin.from('post_reactions').select('post_id, type, user_id').in('post_id', postIds).then(r => r, () => ({ data: [] })),
      supabaseAdmin.from('post_comments').select('post_id').in('post_id', postIds).then(r => r, () => ({ data: [] })),
    ];

    if (userId) {
      queries.push(
        supabaseAdmin.from('post_reactions').select('post_id, type').in('post_id', postIds).eq('user_id', userId).then(r => r, () => ({ data: [] }))
      );
    }

    const [reactionsRes, commentsRes, mineRes] = await Promise.all(queries);
    const reactions = reactionsRes?.data || [];
    const comments = commentsRes?.data || [];
    const mine = mineRes?.data || [];

    reactions.forEach(r => {
      if (!reactionsMap[r.post_id]) reactionsMap[r.post_id] = {};
      reactionsMap[r.post_id][r.type] = (reactionsMap[r.post_id][r.type] || 0) + 1;
    });

    comments.forEach(c => {
      commentsMap[c.post_id] = (commentsMap[c.post_id] || 0) + 1;
    });

    mine.forEach(r => {
      myReactions[r.post_id] = r.type;
    });
  }

  return list.map(p => normPost({
    ...p,
    reactions: reactionsMap[p.id] || {},
    comments_count: commentsMap[p.id] || 0,
    my_reaction: myReactions[p.id] || null,
  }));
}

export function formatComment(c) {
  return {
    id: c.id,
    content: c.content,
    createdAt: c.created_at,
    created_at: c.created_at,
    updatedAt: c.updated_at,
    updated_at: c.updated_at,
    parent_comment_id: c.parent_comment_id || null,
    parentCommentId: c.parent_comment_id || null,
    author: c.author ? {
      id: c.author.id,
      firstName: c.author.first_name,
      lastName: c.author.last_name,
      first_name: c.author.first_name,
      last_name: c.author.last_name,
      avatar: c.author.avatar,
      avatarColor: c.author.avatar_color,
      avatar_color: c.author.avatar_color,
      university: c.author.university,
      role: c.author.role,
      onlineStatus: c.author.online_status,
    } : null,
    replies: [],
  };
}

export function validateScrapeTargetUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, error: 'URL is required' };
  }

  let targetUrl = rawUrl.trim();
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(targetUrl)) {
    targetUrl = 'https://' + targetUrl;
  }

  try {
    const parsed = new URL(targetUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { valid: false, error: 'Only HTTP/HTTPS URLs are allowed' };
    }
    const hostname = parsed.hostname.toLowerCase();
    const blockedPatterns = [
      /^localhost$/i,
      /^127\.\d+\.\d+\.\d+$/,
      /^10\.\d+\.\d+\.\d+$/,
      /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/,
      /^192\.168\.\d+\.\d+$/,
      /^0\.0\.0\.0$/,
      /^169\.254\.\d+\.\d+$/,
      /^\[?::1\]?$/,
      /^\[?fe80:/i,
      /^\[?fc00:/i,
      /^\[?fd/i,
      /\.local$/i,
      /\.internal$/i,
      /\.onrender\.com$/i,
    ];
    if (blockedPatterns.some(p => p.test(hostname))) {
      return { valid: false, error: 'Cannot scrape internal or private URLs' };
    }
    if (/^0\d/.test(hostname)) {
      return { valid: false, error: 'Invalid URL format' };
    }
    return { valid: true, targetUrl, hostname };
  } catch {
    return { valid: false, error: 'Invalid URL' };
  }
}
