// Central notification engine: preferences -> persist (idempotent by event key) -> realtime -> email with retries.

import { supabaseAdmin } from '../config/supabase.js';
import { getFrontendUrl } from '../config/origins.js';
import { unwrap } from '../utils/http.js';
import { broadcastNotification, getIo } from './socket.service.js';
import { emailConfigured, sendNotificationEmail } from './email.service.js';

/** Categories a user may mute. Security, moderation and verification events are always delivered. */
export const CATEGORIES = {
  invitations: 'Invitations and join requests',
  applications: 'Project applications',
  tasks: 'Task assignments, updates and deadlines',
  comments: 'Comments and mentions',
  milestones: 'Milestones and project completion',
  mentoring: 'Mentor feedback',
  team: 'Team membership changes',
  announcement: 'Platform announcements',
};
const MAX_ATTEMPTS = 5;

/**
 * @param {object} n
 * @param {string} [n.eventKey] Stable id for the underlying event; the same key never notifies a user twice.
 * @returns {Promise<object|null>} the stored notification, or null when muted or already delivered
 */
export async function notify({ userId, actorId = null, type, title, message, link = null, data = {}, eventKey = null }) {
  if (!userId || userId === actorId) return null;
  try {
    const prefs = unwrap(await supabaseAdmin.from('notification_preferences')
      .select('muted_categories, email_categories').eq('user_id', userId).maybeSingle());
    if (CATEGORIES[type] && prefs?.muted_categories?.includes(type)) return null;
    const rows = unwrap(await supabaseAdmin.from('notifications')
      .upsert(
        { user_id: userId, actor_id: actorId, type, title, message: String(message).slice(0, 1000), link, data, event_key: eventKey },
        { onConflict: 'user_id,event_key', ignoreDuplicates: true },
      ).select('*'));
    const row = rows?.[0];
    if (!row) return null;
    broadcastNotification(getIo(), userId, { ...row, metadata: row.data });
    if (emailConfigured() && prefs?.email_categories?.includes(type)) {
      unwrap(await supabaseAdmin.from('notification_deliveries').insert({ notification_id: row.id, channel: 'email' }));
    }
    return row;
  } catch (err) {
    // A notification failure must never undo the action that caused it.
    console.error(`[Notifications] ${type} for ${userId} failed:`, err.message);
    return null;
  }
}

export function notifyMany(userIds, payload) {
  return Promise.all([...new Set(userIds)].filter(Boolean).map((userId) => notify({ ...payload, userId })));
}

/** Sends due email deliveries. Each row is claimed first so two workers never send the same email. */
export async function processDeliveries(send = sendNotificationEmail) {
  const now = new Date();
  const due = unwrap(await supabaseAdmin.from('notification_deliveries')
    .select('id, attempts, notification:notification_id(title, message, link, user:users!notifications_user_id_fkey(email, first_name))')
    .in('status', ['pending', 'failed']).lt('attempts', MAX_ATTEMPTS).lte('next_attempt_at', now.toISOString()).limit(25));
  let sent = 0;
  for (const d of due) {
    const attempts = d.attempts + 1;
    const claimed = unwrap(await supabaseAdmin.from('notification_deliveries')
      .update({ attempts, next_attempt_at: new Date(now.getTime() + 60_000 * 2 ** attempts).toISOString(), updated_at: now.toISOString() })
      .eq('id', d.id).eq('attempts', d.attempts).select('id'));
    if (!claimed.length) continue;
    const n = d.notification;
    let result;
    try {
      result = n?.user
        ? await send({ to: n.user.email, firstName: n.user.first_name, title: n.title, message: n.message, url: `${getFrontendUrl()}${n.link || '/notifications'}` })
        : { ok: false, error: 'recipient missing' };
    } catch (err) {
      result = { ok: false, error: err.message };
    }
    unwrap(await supabaseAdmin.from('notification_deliveries')
      .update({ status: result.ok ? 'sent' : 'failed', last_error: result.ok ? null : String(result.error || 'send failed').slice(0, 500) })
      .eq('id', d.id));
    if (result.ok) sent += 1;
  }
  return { due: due.length, sent };
}

/** Deadline reminders. Event keys include the due date, so a task reminds once per deadline. */
export async function scanDeadlines(now = new Date()) {
  const day = 24 * 3600_000;
  const tasks = unwrap(await supabaseAdmin.from('tasks').select('id, title, due_date, assigned_to, project_id')
    .is('deleted_at', null).neq('status', 'done').not('assigned_to', 'is', null)
    .lte('due_date', new Date(now.getTime() + day).toISOString())
    .gte('due_date', new Date(now.getTime() - 7 * day).toISOString()).limit(500));
  for (const t of tasks) {
    const overdue = new Date(t.due_date) < now;
    await notify({
      userId: t.assigned_to,
      type: 'tasks',
      title: overdue ? 'Task overdue' : 'Deadline approaching',
      message: overdue ? `"${t.title}" is past its due date.` : `"${t.title}" is due within 24 hours.`,
      link: `/projects/${t.project_id}/workspace?tab=board&task=${t.id}`,
      data: { taskId: t.id, projectId: t.project_id },
      eventKey: `task:${overdue ? 'overdue' : 'due-soon'}:${t.id}:${t.due_date}`,
    });
  }
  return tasks.length;
}

export function startNotificationWorkers() {
  const guard = (name, fn) => () => fn().catch((e) => console.error(`[Notifications] ${name} failed:`, e.message));
  const timers = [setInterval(guard('deadline scan', () => scanDeadlines()), 15 * 60_000)];
  if (emailConfigured()) timers.push(setInterval(guard('email delivery', () => processDeliveries()), 60_000));
  timers.forEach((t) => t.unref?.());
  guard('deadline scan', () => scanDeadlines())();
}
