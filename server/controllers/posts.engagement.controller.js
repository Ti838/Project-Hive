// Post engagement controller: reactions, threaded comments, saves, shares, and polls.

import { supabaseAdmin } from '../config/supabase.js';
import { getIo, broadcastNotification } from '../services/socket.service.js';
import {
  POST_SELECT_FIELDS,
  REACTION_EMOJIS,
  VALID_REACTION_TYPES,
  formatComment,
  normPost,
} from './posts.shared.js';

export async function reactToPost(req, res, next) {
  try {
    const { type } = req.body;
    if (!VALID_REACTION_TYPES.includes(type)) return res.status(400).json({ error: 'Invalid reaction type' });

    const postId = req.params.id;
    const userId = req.user.id;

    const { data: existing } = await supabaseAdmin
      .from('post_reactions').select('id, type').eq('post_id', postId).eq('user_id', userId).maybeSingle();

    let action = 'added';
    let currentType = type;

    if (existing) {
      if (existing.type === type) {
        await supabaseAdmin.from('post_reactions').delete().eq('id', existing.id);
        action = 'removed';
        currentType = null;
      } else {
        await supabaseAdmin.from('post_reactions').update({ type }).eq('id', existing.id);
        action = 'switched';
        currentType = type;
      }
    } else {
      await supabaseAdmin.from('post_reactions').insert({ post_id: postId, user_id: userId, type });
      action = 'added';
      currentType = type;
    }

    const { data: allReactions } = await supabaseAdmin
      .from('post_reactions')
      .select('type')
      .eq('post_id', postId);

    const reactionCounts = {
      like: 0,
      love: 0,
      care: 0,
      haha: 0,
      wow: 0,
      sad: 0,
      angry: 0,
      celebrate: 0,
      insightful: 0,
      fire: 0,
      support: 0,
      total: 0,
    };
    (allReactions || []).forEach((r) => {
      if (reactionCounts[r.type] !== undefined) {
        reactionCounts[r.type]++;
      }
      reactionCounts.total++;
    });

    try {
      getIo()?.emit('post:reacted', {
        postId,
        type: currentType,
        action,
        userId,
        reactionCounts,
      });
    } catch { /* non-fatal socket broadcast */ }

    if (action !== 'removed') {
      try {
        const { data: post } = await supabaseAdmin.from('posts').select('author_id, content').eq('id', postId).single();
        if (post && post.author_id !== userId) {
          const { data: reactor } = await supabaseAdmin.from('users').select('first_name, last_name').eq('id', userId).single();
          const reactorName = reactor ? `${reactor.first_name} ${reactor.last_name}`.trim() : 'Someone';
          const notifMsg = `${reactorName} reacted ${REACTION_EMOJIS[type] || ''} to your post`;
          broadcastNotification(getIo(), post.author_id, {
            type: 'friend',
            title: 'New Reaction',
            message: notifMsg,
            metadata: { postId },
          });
        }
      } catch { /* non-fatal notification */ }
    }

    res.json({ action, type: currentType, reaction: currentType, reactionCounts });
  } catch (err) {
    next(err);
  }
}

export async function getPostReactions(req, res, next) {
  try {
    const { id: postId } = req.params;
    const { data: reactions, error } = await supabaseAdmin
      .from('post_reactions')
      .select(`
        id, type, created_at, user_id,
        user:users!user_id(id, first_name, last_name, avatar, avatar_color, university, role, department, major)
      `)
      .eq('post_id', postId)
      .order('created_at', { ascending: false });

    if (error) throw error;

    const formatted = (reactions || []).map(r => ({
      id: r.id,
      type: r.type,
      createdAt: r.created_at,
      user: r.user ? {
        id: r.user.id,
        firstName: r.user.first_name,
        lastName: r.user.last_name,
        first_name: r.user.first_name,
        last_name: r.user.last_name,
        avatar: r.user.avatar,
        avatarColor: r.user.avatar_color,
        avatar_color: r.user.avatar_color,
        university: r.user.university,
        role: r.user.role,
        department: r.user.department,
        major: r.user.major,
      } : null,
    })).filter(r => r.user);

    res.json({ reactions: formatted, total: formatted.length });
  } catch (err) {
    next(err);
  }
}

export async function getComments(req, res, next) {
  try {
    const { data: comments, error } = await supabaseAdmin
      .from('post_comments')
      .select(`
        id, content, created_at, updated_at, parent_comment_id,
        author:users!author_id(id, first_name, last_name, avatar, avatar_color, university, role, online_status)
      `)
      .eq('post_id', req.params.id)
      .order('created_at', { ascending: true });

    if (error) throw error;

    const commentMap = new Map();
    const topLevelComments = [];

    (comments || []).forEach(c => {
      commentMap.set(c.id, formatComment(c));
    });

    commentMap.forEach(comment => {
      if (comment.parent_comment_id && commentMap.has(comment.parent_comment_id)) {
        commentMap.get(comment.parent_comment_id).replies.push(comment);
      } else {
        topLevelComments.push(comment);
      }
    });

    res.json({ comments: topLevelComments, total: (comments || []).length });
  } catch (err) {
    next(err);
  }
}

export async function addComment(req, res, next) {
  try {
    const { content, parentCommentId, parent_comment_id } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: 'Content is required' });

    const parentId = parentCommentId || parent_comment_id || null;

    const { data: comment, error } = await supabaseAdmin
      .from('post_comments')
      .insert({
        post_id: req.params.id,
        author_id: req.user.id,
        content: content.trim(),
        parent_comment_id: parentId,
      })
      .select(`
        id, content, created_at, updated_at, parent_comment_id,
        author:users!author_id(id, first_name, last_name, avatar, avatar_color, university, role, online_status)
      `)
      .single();

    if (error) throw error;
    const result = formatComment(comment);

    try {
      getIo()?.emit('post:comment', {
        postId: req.params.id,
        comment: result,
        parentCommentId: result.parent_comment_id,
        authorId: req.user.id,
      });
    } catch { /* non-fatal socket broadcast */ }

    try {
      const { data: post } = await supabaseAdmin.from('posts').select('author_id').eq('id', req.params.id).single();
      if (post && post.author_id !== req.user.id) {
        const commenterName = `${comment.author.first_name} ${comment.author.last_name}`.trim();
        const notifMsg = `${commenterName} commented on your post`;
        await supabaseAdmin.from('notifications').insert({
          user_id: post.author_id,
          type: 'message',
          title: 'New Comment',
          message: notifMsg,
          data: { postId: req.params.id },
          is_read: false,
        });
        broadcastNotification(getIo(), post.author_id, {
          type: 'message',
          title: 'New Comment',
          message: notifMsg,
          metadata: { postId: req.params.id },
        });
      }
    } catch { /* non-fatal notification */ }

    res.status(201).json({ comment: result });
  } catch (err) {
    next(err);
  }
}

export async function editComment(req, res, next) {
  try {
    const { content } = req.body;
    if (!content?.trim()) return res.status(400).json({ error: 'Content is required' });

    const { data: comment } = await supabaseAdmin.from('post_comments').select('author_id').eq('id', req.params.cid).single();
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    if (comment.author_id !== req.user.id) return res.status(403).json({ error: 'Not authorized' });

    const { data: updated, error } = await supabaseAdmin
      .from('post_comments')
      .update({ content: content.trim(), updated_at: new Date().toISOString() })
      .eq('id', req.params.cid)
      .select(`
        id, content, created_at, updated_at, parent_comment_id,
        author:users!author_id(id, first_name, last_name, avatar, avatar_color, university, role, online_status)
      `)
      .single();

    if (error) throw error;
    const formatted = formatComment(updated);
    delete formatted.replies;
    res.json({ comment: formatted });
  } catch (err) {
    next(err);
  }
}

export async function deleteComment(req, res, next) {
  try {
    const { data: comment } = await supabaseAdmin
      .from('post_comments').select('author_id').eq('id', req.params.cid).single();
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    if (comment.author_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    await supabaseAdmin.from('post_comments').delete().eq('id', req.params.cid);

    try {
      getIo()?.emit('post:comment-deleted', { postId: req.params.id, commentId: req.params.cid });
    } catch { /* non-fatal socket broadcast */ }

    res.json({ message: 'Comment deleted' });
  } catch (err) {
    next(err);
  }
}

export async function votePoll(req, res, next) {
  try {
    const postId = req.params.id;
    const userId = req.user.id;
    const { optionId, optionText } = req.body;

    if (!optionId && !optionText) {
      return res.status(400).json({ error: 'Option ID or Option Text is required' });
    }

    const { data: post, error: fetchErr } = await supabaseAdmin
      .from('posts')
      .select('id, poll_data, link_metadata, author_id, content, post_type, created_at, image_url, media_urls, code_snippet')
      .eq('id', postId)
      .single();

    if (fetchErr || !post) return res.status(404).json({ error: 'Post not found' });

    let poll = post.poll_data;
    let isLegacyMetadata = false;

    if (!poll && post.link_metadata?.isPoll) {
      poll = post.link_metadata;
      isLegacyMetadata = true;
    }

    if (!poll || !Array.isArray(poll.options)) {
      return res.status(400).json({ error: 'Post does not contain an active poll' });
    }

    if (poll.expiresAt && new Date(poll.expiresAt).getTime() < Date.now()) {
      return res.status(400).json({ error: 'This poll has ended' });
    }

    poll.options.forEach(opt => {
      if (!Array.isArray(opt.votes)) opt.votes = [];
      const userIdx = opt.votes.indexOf(userId);
      const isTarget = (optionId && opt.id === optionId) || (optionText && opt.text === optionText) || opt.text === optionId;

      if (isTarget) {
        if (userIdx === -1) {
          opt.votes.push(userId);
        } else {
          opt.votes.splice(userIdx, 1);
        }
      } else if (userIdx !== -1) {
        opt.votes.splice(userIdx, 1);
      }
    });

    const updatePayload = isLegacyMetadata ? { link_metadata: poll } : { poll_data: poll };

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('posts')
      .update(updatePayload)
      .eq('id', postId)
      .select(POST_SELECT_FIELDS)
      .single();

    if (updateErr) throw updateErr;

    try {
      getIo()?.emit('post:poll-voted', { postId, pollData: poll });
    } catch { /* non-fatal socket broadcast */ }

    res.json({ post: normPost({ ...updated, reactions: {}, comments_count: 0, my_reaction: null }), pollData: poll });
  } catch (err) {
    next(err);
  }
}
