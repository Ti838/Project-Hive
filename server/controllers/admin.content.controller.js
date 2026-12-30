// Admin content moderation: reports queue, report resolution, and post removal.

import { supabaseAdmin } from '../config/supabase.js';
import { authorizeRoom } from '../authz/rooms.js';
import { notify } from '../services/notification.service.js';
import { isUuid, unwrap } from '../utils/http.js';
import { ADMIN_ROOM, getIo } from '../services/socket.service.js';
import { sanitizeSearch, broadcastAdminUpdate, logAdminAction } from './admin.shared.js';

export async function getAdminPosts(req, res, next) {
  try {
    const { skip = 0, limit = 200, search = '' } = req.query;
    let q = supabaseAdmin
      .from('posts')
      .select(`
        id, content, post_type, created_at, image_url, link_metadata,
        author:users!author_id(id, first_name, last_name, email, university)
      `, { count: 'exact' });
    const s = sanitizeSearch(search);
    if (s) q = q.ilike('content', `%${s}%`);
    const { data: posts, error, count } = await q
      .range(+skip, +skip + +limit - 1)
      .order('created_at', { ascending: false });
    if (error) throw error;
    const result = (posts || []).map(p => ({
      id: p.id,
      content: p.content,
      postType: p.post_type,
      createdAt: p.created_at,
      imageUrl: p.image_url || null,
      linkMetadata: p.link_metadata || null,
      author: p.author ? {
        id: p.author.id,
        firstName: p.author.first_name,
        lastName: p.author.last_name,
        email: p.author.email,
        university: p.author.university,
      } : null,
    }));
    res.json({ posts: result, total: count || 0 });
  } catch (err) { next(err); }
}

export async function deleteAdminPost(req, res, next) {
  try {
    await supabaseAdmin.from('posts').delete().eq('id', req.params.id);

    broadcastAdminUpdate('DELETE_POST', 'Post ID: ' + req.params.id, { admin: req.user.email });
    await logAdminAction({
      adminId: req.user.id,
      email: req.user.email,
      action: 'DELETE_POST',
      targetType: 'post',
      targetId: req.params.id,
      details: { postId: req.params.id },
      req,
    });
    const io = getIo();
    if (io) io.to(ADMIN_ROOM).emit('admin:reload', { section: 'posts' });

    res.json({ message: 'Post deleted' });
  } catch (err) { next(err); }
}

export async function getModerationQueue(req, res, next) {
  try {
    const { status = 'pending', target_type = '', skip = 0, limit = 50 } = req.query;
    let q = supabaseAdmin
      .from('content_reports')
      .select(`
        id, target_type, target_id, reason, details, status, resolution_notes, created_at,
        reporter:reporter_id(id, first_name, last_name, email, avatar, avatar_color)
      `, { count: 'exact' });

    if (status && status !== 'all') {
      q = q.eq('status', status);
    }
    if (target_type && target_type !== 'all') {
      q = q.eq('target_type', target_type);
    }

    const { data: reports, error, count } = await q
      .range(+skip, +skip + +limit - 1)
      .order('created_at', { ascending: false });

    if (error) {
      if (error.message?.includes('does not exist')) return res.json({ reports: [], total: 0 });
      throw error;
    }

    // Hydrate targets (posts, users, teams) for rich preview in moderation matrix
    const hydrated = await Promise.all((reports || []).map(async (rep) => {
      let targetEntity = null;
      try {
        if (rep.target_type === 'post') {
          const { data: post } = await supabaseAdmin.from('posts').select('id, content, author_id, author:author_id(id, first_name, last_name, email, avatar)').eq('id', rep.target_id).maybeSingle();
          targetEntity = post;
        } else if (rep.target_type === 'user') {
          const { data: usr } = await supabaseAdmin.from('users').select('id, first_name, last_name, email, role, is_banned, avatar').eq('id', rep.target_id).maybeSingle();
          targetEntity = usr;
        } else if (rep.target_type === 'team') {
          const { data: team } = await supabaseAdmin.from('teams').select('id, name, description, category').eq('id', rep.target_id).maybeSingle();
          targetEntity = team;
        } else if (rep.target_type === 'project') {
          const { data: project } = await supabaseAdmin.from('projects').select('id, title, summary, status, deleted_at').eq('id', rep.target_id).maybeSingle();
          targetEntity = project;
        } else if (rep.target_type === 'comment') {
          const { data: comment } = await supabaseAdmin.from('post_comments').select('id, content, author:author_id(id, first_name, last_name)').eq('id', rep.target_id).maybeSingle();
          targetEntity = comment;
        } else if (rep.target_type === 'message') {
          // Only the reported message is shown, not the conversation around it.
          const { data: message } = await supabaseAdmin.from('messages').select('id, content, type, sender:sender_id(id, first_name, last_name)').eq('id', rep.target_id).maybeSingle();
          targetEntity = message;
        }
      } catch {
        /* non-fatal target preview */
      }

      return {
        ...rep,
        target: targetEntity,
      };
    }));

    res.json({ reports: hydrated, total: count || 0 });
  } catch (err) {
    next(err);
  }
}

export async function resolveReport(req, res, next) {
  try {
    const { id } = req.params;
    const {
      status = 'resolved',
      resolutionNotes,
      resolution_notes,
      actionTaken,
      action_taken,
      deleteTarget = false,
    } = req.body || {};
    const finalNotes = resolutionNotes ?? resolution_notes ?? '';
    const finalAction = actionTaken ?? action_taken ?? null;

    const { data: rep } = await supabaseAdmin.from('content_reports').select('*').eq('id', id).single();
    if (!rep) return res.status(404).json({ error: 'Report not found' });

    // Optional target deletion
    if ((deleteTarget || finalAction === 'delete_content') && rep.target_id) {
      if (rep.target_type === 'post') {
        unwrap(await supabaseAdmin.from('posts').delete().eq('id', rep.target_id));
      } else if (rep.target_type === 'comment') {
        unwrap(await supabaseAdmin.from('post_comments').delete().eq('id', rep.target_id));
      } else if (rep.target_type === 'message') {
        unwrap(await supabaseAdmin.from('messages').delete().eq('id', rep.target_id));
      } else if (rep.target_type === 'project') {
        unwrap(await supabaseAdmin.from('projects').update({ deleted_at: new Date().toISOString(), moderation_reason: finalNotes || rep.reason }).eq('id', rep.target_id));
      } else {
        return res.status(400).json({ error: `A ${rep.target_type} cannot be removed from a report. Use its own management page.` });
      }
    }

    const { data: updated, error } = await supabaseAdmin
      .from('content_reports')
      .update({
        status,
        resolution_notes: finalNotes,
        resolved_by: req.user.id && req.user.id !== 'admin' ? req.user.id : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    if (status !== 'investigating') {
      await notify({
        userId: rep.reporter_id, type: 'moderation', title: 'Your report was reviewed',
        message: status === 'dismissed' ? 'We reviewed your report and found no violation.' : 'We reviewed your report and took action. Thank you.', eventKey: `report:${id}:${status}`,
      });
    }

    broadcastAdminUpdate('RESOLVE_REPORT', `Report ${id} -> ${status}`, { admin: req.user.email });
    await logAdminAction({
      adminId: req.user.id,
      email: req.user.email,
      action: 'RESOLVE_REPORT',
      targetType: rep.target_type,
      targetId: rep.target_id,
      details: { reportId: id, status, resolutionNotes: finalNotes, actionTaken: finalAction, deleteTarget },
      req,
    });

    const io = getIo();
    if (io) io.to(ADMIN_ROOM).emit('admin:reload', { section: 'moderation' });

    res.json({ message: `Report marked as ${status}`, report: updated });
  } catch (err) {
    next(err);
  }
}

export async function createReport(req, res, next) {
  try {
    const reporterId = req.user?.id || null;
    const body = req.body || {};
    const finalType = body.targetType ?? body.target_type;
    const finalId = body.targetId ?? body.target_id;
    const reason = body.reason;
    const details = body.details || '';

    if (!finalType || !isUuid(finalId) || typeof reason !== 'string' || !reason.trim()) {
      return res.status(400).json({ error: 'targetType, targetId, and reason are required' });
    }
    if (!['user', 'post', 'comment', 'team', 'project', 'message'].includes(finalType)) {
      return res.status(400).json({ error: 'This cannot be reported.' });
    }
    if (finalType === 'message') {
      const { data: message } = await supabaseAdmin.from('messages').select('room_id').eq('id', finalId).maybeSingle();
      if (!message || !(await authorizeRoom(reporterId, message.room_id))) return res.status(404).json({ error: 'Message not found' });
    }
    const open = unwrap(await supabaseAdmin.from('content_reports').select('id').eq('reporter_id', reporterId).eq('target_id', finalId).eq('status', 'pending'));
    if (open.length) return res.status(409).json({ error: 'You already reported this. We are looking into it.' });

    const { data: report, error } = await supabaseAdmin
      .from('content_reports')
      .insert({
        reporter_id: reporterId,
        target_type: finalType,
        target_id: finalId,
        reason: reason.trim().slice(0, 100),
        details: String(details).slice(0, 2000),
        status: 'pending',
      })
      .select()
      .single();

    if (error) throw error;

    const io = getIo();
    if (io) io.to(ADMIN_ROOM).emit('admin:reload', { section: 'moderation' });

    res.status(201).json({
      success: true,
      message: 'Report submitted for administrative review',
      report,
      reportId: report.id,
    });
  } catch (err) {
    next(err);
  }
}
