// Notification center: history, read state, and delivery preferences.

import { supabaseAdmin } from '../config/supabase.js';
import { emailConfigured } from '../services/email.service.js';
import { CATEGORIES } from '../services/notification.service.js';
import { HttpError, h, isUuid, paging, unwrap } from '../utils/http.js';

export const getNotifications = h(async (req, res) => {
  const { skip, to, meta } = paging(req.query);
  let q = supabaseAdmin.from('notifications').select('*', { count: 'exact' }).eq('user_id', req.user.id);
  if (req.query.unreadOnly === 'true') q = q.eq('is_read', false);
  if (typeof req.query.type === 'string' && req.query.type) q = q.eq('type', req.query.type);
  const { data, error, count } = await q.order('created_at', { ascending: false }).range(skip, to);
  if (error) throw error;
  const unread = await supabaseAdmin.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', req.user.id).eq('is_read', false);
  if (unread.error) throw unread.error;
  res.json({ notifications: data, unreadCount: unread.count || 0, pagination: meta(count) });
});

export const markAsRead = h(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(404, 'Notification not found');
  const notification = unwrap(await supabaseAdmin.from('notifications').update({ is_read: true })
    .eq('id', req.params.id).eq('user_id', req.user.id).select('*').maybeSingle());
  if (!notification) throw new HttpError(404, 'Notification not found');
  res.json({ message: 'Marked as read', notification });
});

export const markAllAsRead = h(async (req, res) => {
  unwrap(await supabaseAdmin.from('notifications').update({ is_read: true }).eq('user_id', req.user.id).eq('is_read', false));
  res.json({ message: 'All notifications marked as read' });
});

export const deleteNotification = h(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(404, 'Notification not found');
  const rows = unwrap(await supabaseAdmin.from('notifications').delete().eq('id', req.params.id).eq('user_id', req.user.id).select('id'));
  if (!rows.length) throw new HttpError(404, 'Notification not found');
  res.json({ message: 'Notification deleted' });
});

export const getPreferences = h(async (req, res) => {
  const row = unwrap(await supabaseAdmin.from('notification_preferences').select('muted_categories, email_categories').eq('user_id', req.user.id).maybeSingle());
  res.json({
    emailAvailable: emailConfigured(),
    categories: Object.entries(CATEGORIES).map(([id, label]) => ({
      id, label, inApp: !row?.muted_categories?.includes(id), email: Boolean(row?.email_categories?.includes(id)),
    })),
  });
});

export const updatePreferences = h(async (req, res) => {
  const known = (list) => (Array.isArray(list) ? [...new Set(list)].filter((c) => Object.hasOwn(CATEGORIES, c)) : []);
  const { muted, email } = req.body || {};
  if (!Array.isArray(muted) || !Array.isArray(email)) throw new HttpError(400, 'muted and email must be lists of categories.');
  unwrap(await supabaseAdmin.from('notification_preferences').upsert({
    user_id: req.user.id, muted_categories: known(muted), email_categories: known(email), updated_at: new Date().toISOString(),
  }));
  res.json({ message: 'Notification preferences saved' });
});
