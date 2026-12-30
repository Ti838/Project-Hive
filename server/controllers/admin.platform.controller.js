// Admin views over AI usage and notification delivery, plus platform announcements.

import { supabaseAdmin } from '../config/supabase.js';
import { isGeminiReady, isGroqReady, isOpenRouterReady } from '../config/gemini.js';
import { emailConfigured } from '../services/email.service.js';
import { emitToAdmins, getIo } from '../services/socket.service.js';
import { HttpError, h, isUuid, unwrap } from '../utils/http.js';
import { logAdminAction } from './admin.shared.js';

const audit = (req, action, targetId, details) => logAdminAction({
  adminId: req.user.id, email: req.user.email, action, targetType: 'announcement', targetId, details, req,
});

export const getAiUsage = h(async (req, res) => {
  const days = Math.min(90, Math.max(1, parseInt(req.query.days, 10) || 14));
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const { data, error, count } = await supabaseAdmin.from('ai_usage')
    .select('user_id, feature, provider, input_tokens, output_tokens, latency_ms, status, created_at', { count: 'exact' })
    .gte('created_at', since).order('created_at', { ascending: false }).limit(5000);
  if (error) throw error;

  const byDay = {};
  const byFeature = {};
  const byProvider = {};
  let tokens = 0;
  let errors = 0;
  let latency = 0;
  let timed = 0;
  for (const u of data) {
    const day = u.created_at.slice(0, 10);
    byDay[day] = (byDay[day] || 0) + 1;
    byFeature[u.feature] = (byFeature[u.feature] || 0) + 1;
    if (u.provider) byProvider[u.provider] = (byProvider[u.provider] || 0) + 1;
    tokens += (u.input_tokens || 0) + (u.output_tokens || 0);
    if (u.status === 'error') errors += 1;
    if (u.latency_ms) { latency += u.latency_ms; timed += 1; }
  }
  res.json({
    days,
    providers: { groq: isGroqReady(), gemini: isGeminiReady(), openrouter: isOpenRouterReady() },
    requests: count || 0,
    sampled: data.length,
    errors,
    tokens,
    averageLatencyMs: timed ? Math.round(latency / timed) : null,
    users: new Set(data.map((u) => u.user_id).filter(Boolean)).size,
    byDay, byFeature, byProvider,
  });
});

export const getNotificationHealth = h(async (req, res) => {
  const total = async (table, filter = (q) => q) => {
    const { count, error } = await filter(supabaseAdmin.from(table).select('id', { count: 'exact', head: true }));
    if (error) throw error;
    return count || 0;
  };
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const [created24h, unread, pending, sent, failed, recentFailures] = await Promise.all([
    total('notifications', (q) => q.gte('created_at', since)),
    total('notifications', (q) => q.eq('is_read', false)),
    total('notification_deliveries', (q) => q.eq('status', 'pending')),
    total('notification_deliveries', (q) => q.eq('status', 'sent')),
    total('notification_deliveries', (q) => q.eq('status', 'failed')),
    supabaseAdmin.from('notification_deliveries').select('id, attempts, last_error, updated_at').eq('status', 'failed')
      .order('updated_at', { ascending: false }).limit(10).then(unwrap),
  ]);
  res.json({ emailConfigured: emailConfigured(), created24h, unread, email: { pending, sent, failed }, recentFailures });
});

export const listAnnouncements = h(async (req, res) => {
  const announcements = unwrap(await supabaseAdmin.from('announcements')
    .select('*, university:university_id(id, name)').order('created_at', { ascending: false }).limit(100));
  res.json({ announcements });
});

export const createAnnouncement = h(async (req, res) => {
  const { title, body, audience = 'all', universityId = null, expiresAt = null } = req.body || {};
  if (typeof title !== 'string' || !title.trim() || typeof body !== 'string' || !body.trim()) throw new HttpError(400, 'Title and message are required.');
  if (!['all', 'mentors', 'university'].includes(audience)) throw new HttpError(400, 'Unknown audience.');
  if (audience === 'university' && !isUuid(universityId)) throw new HttpError(400, 'Choose a university for this audience.');
  if (expiresAt && Number.isNaN(Date.parse(expiresAt))) throw new HttpError(400, 'Invalid expiry date.');

  const announcement = unwrap(await supabaseAdmin.from('announcements').insert({
    title: title.trim().slice(0, 200),
    body: body.trim().slice(0, 1000),
    audience,
    university_id: audience === 'university' ? universityId : null,
    expires_at: expiresAt,
    created_by: isUuid(req.user.id) ? req.user.id : null,
  }).select('*').single());
  const recipients = unwrap(await supabaseAdmin.rpc('ph_publish_announcement', { p_announcement: announcement.id }));
  await audit(req, 'PUBLISH_ANNOUNCEMENT', announcement.id, { title: announcement.title, audience, recipients });
  // Content is not included: clients refetch their own list, which applies audience and mute rules.
  getIo()?.emit('notifications:refresh');
  emitToAdmins('admin:reload', { section: 'announcements' });
  res.status(201).json({ announcement, recipients });
});

export const updateAnnouncement = h(async (req, res) => {
  if (!isUuid(req.params.id)) throw new HttpError(404, 'Announcement not found');
  const [announcement] = unwrap(await supabaseAdmin.from('announcements').update({ is_active: req.body?.isActive === true }).eq('id', req.params.id).select('*'));
  if (!announcement) throw new HttpError(404, 'Announcement not found');
  await audit(req, announcement.is_active ? 'ACTIVATE_ANNOUNCEMENT' : 'RETIRE_ANNOUNCEMENT', announcement.id, { title: announcement.title });
  res.json({ announcement });
});
