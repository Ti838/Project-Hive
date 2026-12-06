// Social feed controller: paginated posts, single post detail, create, update, and delete.

import { supabaseAdmin } from '../config/supabase.js';
import { getIo } from '../services/socket.service.js';
import { POST_SELECT_FIELDS, hydratePosts, normPost } from './posts.shared.js';

export async function getFeed(req, res, next) {
  try {
    const userId = req.user?.id || null;
    const { page = 1, limit = 20, sortBy = 'recent' } = req.query;
    const offset = (page - 1) * limit;

    let friendIds = [];
    if (userId) {
      const { data: friendships } = await supabaseAdmin
        .from('friends')
        .select('friend_id')
        .eq('user_id', userId);
      friendIds = (friendships || []).map(f => f.friend_id);
    }

    const authorIds = userId ? [userId, ...friendIds] : [];

    let posts = [];
    if (authorIds.length > 0) {
      const { data: friendPosts, error } = await supabaseAdmin
        .from('posts')
        .select(POST_SELECT_FIELDS)
        .in('author_id', authorIds)
        .order('created_at', { ascending: false })
        .range(offset, offset + +limit - 1);

      if (error) throw error;
      posts = friendPosts || [];
    }

    if (posts.length < 5 && offset === 0) {
      let q = supabaseAdmin
        .from('posts')
        .select(POST_SELECT_FIELDS);

      if (authorIds.length > 0) {
        q = q.not('author_id', 'in', `(${authorIds.join(',')})`);
      }

      const { data: allPosts } = await q
        .order('created_at', { ascending: false })
        .limit(+limit - posts.length);

      posts = [...posts, ...(allPosts || [])].sort(
        (a, b) => new Date(b.created_at) - new Date(a.created_at)
      );
    }

    let result = await hydratePosts(posts, userId);

    if (sortBy === 'popular') {
      result = result.sort((a, b) => {
        const aTotal = Object.values(a.reactions || {}).reduce((s, v) => s + v, 0);
        const bTotal = Object.values(b.reactions || {}).reduce((s, v) => s + v, 0);
        return bTotal - aTotal;
      });
    }

    res.json({ posts: result, page: +page, limit: +limit, total: result.length });
  } catch (err) {
    next(err);
  }
}

export async function createPost(req, res, next) {
  try {
    const {
      content,
      postType,
      post_type,
      type,
      imageUrl,
      image_url,
      mediaUrls,
      media_urls,
      images,
      codeSnippet,
      code_snippet,
      pollData,
      poll_data,
      poll_options,
      linkMetadata,
      link_metadata,
    } = req.body;

    if (!content?.trim()) return res.status(400).json({ error: 'Content is required' });

    const rawType = postType || post_type || type || 'general';
    const typeMapping = {
      update: 'general',
      general: 'general',
      achievement: 'achievement',
      project_update: 'project_update',
      project: 'project_update',
      looking_for_team: 'looking_for_team',
      poll: 'poll',
    };
    const resolvedType = typeMapping[rawType] || 'general';

    let resolvedMedia = [];
    if (Array.isArray(media_urls) && media_urls.length > 0) resolvedMedia = media_urls;
    else if (Array.isArray(mediaUrls) && mediaUrls.length > 0) resolvedMedia = mediaUrls;
    else if (Array.isArray(images) && images.length > 0) resolvedMedia = images;
    else if (imageUrl || image_url) resolvedMedia = [imageUrl || image_url];

    const resolvedCode = code_snippet || codeSnippet || null;

    let resolvedPoll = poll_data || pollData || null;
    if (!resolvedPoll && Array.isArray(poll_options) && poll_options.length > 0) {
      resolvedPoll = {
        question: content.trim(),
        options: poll_options.map((opt, i) => ({
          id: typeof opt === 'object' && opt.id ? opt.id : `opt_${i + 1}`,
          text: typeof opt === 'object' ? opt.text : String(opt),
          votes: [],
        })),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      };
    }

    const insertData = {
      author_id: req.user.id,
      content: content.trim(),
      post_type: resolvedType,
      image_url: resolvedMedia[0] || null,
      media_urls: resolvedMedia,
      code_snippet: resolvedCode,
      poll_data: resolvedPoll,
      link_metadata: linkMetadata || link_metadata || null,
    };

    const { data: post, error } = await supabaseAdmin
      .from('posts')
      .insert(insertData)
      .select(POST_SELECT_FIELDS)
      .single();

    if (error) throw error;
    const result = normPost({ ...post, reactions: {}, comments_count: 0, my_reaction: null });

    try {
      const io = getIo();
      io?.emit('post:new', { post: result, postId: result.id, authorId: req.user.id });
      io?.emit('admin:reload', { section: 'posts' });
    } catch { /* non-fatal socket broadcast */ }

    res.status(201).json({ post: result });
  } catch (err) {
    next(err);
  }
}

export async function deletePost(req, res, next) {
  try {
    const { data: post } = await supabaseAdmin.from('posts').select('author_id').eq('id', req.params.id).single();
    if (!post) return res.status(404).json({ error: 'Post not found' });
    if (post.author_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    await supabaseAdmin.from('posts').delete().eq('id', req.params.id);

    try {
      const io = getIo();
      io?.emit('post:deleted', { postId: req.params.id });
      io?.emit('admin:reload', { section: 'posts' });
    } catch { /* non-fatal socket broadcast */ }

    res.json({ message: 'Post deleted' });
  } catch (err) {
    next(err);
  }
}

export async function getPostById(req, res, next) {
  try {
    const postId = req.params.id;
    const userId = req.user?.id || null;

    const { data: post, error } = await supabaseAdmin
      .from('posts')
      .select(POST_SELECT_FIELDS)
      .eq('id', postId)
      .maybeSingle();

    if (error || !post) return res.status(404).json({ error: 'Post not found' });

    const [hydrated] = await hydratePosts([post], userId);
    res.json({ post: hydrated });
  } catch (err) {
    next(err);
  }
}

export async function getUserPosts(req, res, next) {
  try {
    const { userId } = req.params;
    const { limit = 6 } = req.query;

    const { data: posts, error } = await supabaseAdmin
      .from('posts')
      .select(POST_SELECT_FIELDS)
      .eq('author_id', userId)
      .order('created_at', { ascending: false })
      .limit(+limit);

    if (error) throw error;

    const result = await hydratePosts(posts, null);
    res.json({ posts: result });
  } catch (err) {
    next(err);
  }
}

export async function editPost(req, res, next) {
  try {
    const { content, codeSnippet, code_snippet } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: 'Content is required' });

    const { data: post } = await supabaseAdmin.from('posts').select('author_id').eq('id', req.params.id).single();
    if (!post) return res.status(404).json({ error: 'Post not found' });
    if (post.author_id !== req.user.id) return res.status(403).json({ error: 'Not authorized' });

    const updatePayload = { content: content.trim() };
    if (code_snippet !== undefined || codeSnippet !== undefined) {
      updatePayload.code_snippet = code_snippet || codeSnippet || null;
    }

    const { data: updated, error } = await supabaseAdmin
      .from('posts')
      .update(updatePayload)
      .eq('id', req.params.id)
      .select(POST_SELECT_FIELDS)
      .single();

    if (error) throw error;
    res.json({ post: normPost({ ...updated, reactions: {}, comments_count: 0, my_reaction: null }) });
  } catch (err) {
    next(err);
  }
}

export async function savePost(req, res, next) {
  try {
    const { id: postId } = req.params;
    const userId = req.user.id;

    const { data: existing } = await supabaseAdmin
      .from('saved_posts').select('id').eq('post_id', postId).eq('user_id', userId).maybeSingle();

    if (existing) {
      await supabaseAdmin.from('saved_posts').delete().eq('id', existing.id);
      return res.json({ saved: false, message: 'Post unsaved' });
    }

    await supabaseAdmin.from('saved_posts').insert({ post_id: postId, user_id: userId });
    res.json({ saved: true, message: 'Post saved' });
  } catch (err) {
    next(err);
  }
}

export async function getSavedPosts(req, res, next) {
  try {
    const userId = req.user.id;
    const { page = 1, limit = 20 } = req.query;
    const offset = (+page - 1) * +limit;

    const { data: saved, error, count } = await supabaseAdmin
      .from('saved_posts')
      .select(`
        post:post_id(
          id, content, post_type, created_at, updated_at, image_url, media_urls, code_snippet, poll_data, link_metadata,
          author:users!author_id(id, first_name, last_name, avatar, avatar_color, university, role, online_status, last_seen)
        )
      `, { count: 'exact' })
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(offset, offset + +limit - 1);

    if (error) throw error;

    const posts = (saved || []).map(s => s.post).filter(Boolean);
    const result = await hydratePosts(posts, userId);

    res.json({ posts: result, total: count || 0, page: +page, limit: +limit });
  } catch (err) {
    next(err);
  }
}
