// Project workspace: tasks, milestones, calendar, files, docs, feedback, activity and analytics.
// loadProject() has already set req.project and req.membership and checked the required capability.

import crypto from 'crypto';
import { supabaseAdmin } from '../config/supabase.js';
import { capabilitiesOf, projectCan } from '../authz/projects.js';
import { notify, notifyMany } from '../services/notification.service.js';
import { memberIds, track } from '../services/projectEvents.js';
import { nextStatuses } from '../services/projectLifecycle.js';
import { HttpError, h, paging, unwrap } from '../utils/http.js';
import { toColumns } from '../validation/projects.js';

const PERSON = 'id, first_name, last_name, avatar, avatar_color';
const TASK = `*, assignee:users!tasks_assigned_to_fkey(${PERSON}), dependencies:task_dependencies!task_dependencies_task_id_fkey(depends_on_id), comments:task_comments(count)`;
const MILESTONE = `*, assignee:users!milestones_assigned_to_fkey(${PERSON})`;
const present = (t) => ({ ...t, dependencies: (t.dependencies || []).map((d) => d.depends_on_id), comment_count: t.comments?.[0]?.count || 0, comments: undefined });
const board = (req, taskId) => `/projects/${req.project.id}/workspace?tab=board&task=${taskId}`;

/** A row addressed through this project must belong to it, whatever id the caller supplies. */
async function owned(req, table, id, label, columns = '*') {
  const row = id && unwrap(await supabaseAdmin.from(table).select(columns).eq('id', id).eq('project_id', req.project.id).maybeSingle());
  if (!row) throw new HttpError(404, `${label} not found`);
  return row;
}

async function checkReferences(req, { assignedTo, milestoneId, parentTaskId }) {
  if (assignedTo) {
    const member = unwrap(await supabaseAdmin.from('project_members').select('role').eq('project_id', req.project.id).eq('user_id', assignedTo).maybeSingle());
    if (!member || member.role === 'mentor') throw new HttpError(400, 'Work can only be assigned to project members.');
  }
  if (milestoneId) await owned(req, 'milestones', milestoneId, 'Milestone', 'id');
  if (parentTaskId) {
    const parent = await owned(req, 'tasks', parentTaskId, 'Parent task', 'id, parent_task_id');
    if (parent.parent_task_id) throw new HttpError(400, 'Subtasks cannot have their own subtasks.');
  }
}

// ── Overview ────────────────────────────────────────────────────────────────

export const getOverview = h(async (req, res) => {
  const { project, membership } = req;
  const [members, tasks, milestones, activity] = await Promise.all([
    supabaseAdmin.from('project_members').select(`user_id, role, title, joined_at, user:user_id(${PERSON}, university, skills, online_status)`).eq('project_id', project.id).order('joined_at').then(unwrap),
    supabaseAdmin.from('tasks').select('id, title, status, priority, due_date, assigned_to').eq('project_id', project.id).is('deleted_at', null).then(unwrap),
    supabaseAdmin.from('milestones').select('id, title, status, due_date').eq('project_id', project.id).order('due_date', { nullsFirst: false }).then(unwrap),
    supabaseAdmin.from('project_activity').select(`id, action, entity_type, details, created_at, actor:actor_id(${PERSON})`).eq('project_id', project.id).order('created_at', { ascending: false }).limit(8).then(unwrap),
  ]);
  const now = new Date();
  const openTasks = tasks.filter((t) => t.status !== 'done');
  res.json({
    project,
    role: membership.role,
    capabilities: capabilitiesOf(membership.role),
    nextStatuses: membership.role === 'leader' ? nextStatuses(project) : [],
    members,
    milestones,
    activity,
    stats: {
      tasks: tasks.length,
      done: tasks.length - openTasks.length,
      overdue: openTasks.filter((t) => t.due_date && new Date(t.due_date) < now).length,
      progress: tasks.length ? Math.round(((tasks.length - openTasks.length) / tasks.length) * 100) : 0,
    },
    myTasks: openTasks.filter((t) => t.assigned_to === req.user.id).sort((a, b) => (a.due_date || '9').localeCompare(b.due_date || '9')).slice(0, 6),
  });
});

// ── Tasks ───────────────────────────────────────────────────────────────────

export const listTasks = h(async (req, res) => {
  let q = supabaseAdmin.from('tasks').select(TASK).eq('project_id', req.project.id).order('position').order('created_at').limit(2000);
  q = req.query.deleted === 'true' ? q.not('deleted_at', 'is', null) : q.is('deleted_at', null);
  res.json({ tasks: unwrap(await q).map(present) });
});

async function notifyAssignee(req, task, title) {
  await notify({
    userId: task.assigned_to, actorId: req.user.id, type: 'tasks', title, message: `"${task.title}" in ${req.project.title}`,
    link: board(req, task.id), data: { taskId: task.id, projectId: req.project.id }, eventKey: `task-assigned:${task.id}:v${task.version}`,
  });
}

export const createTask = h(async (req, res) => {
  const input = req.valid.body;
  await checkReferences(req, input);
  const status = input.status || 'todo';
  const [last] = unwrap(await supabaseAdmin.from('tasks').select('position').eq('project_id', req.project.id).eq('status', status).order('position', { ascending: false }).limit(1));
  const task = present(unwrap(await supabaseAdmin.from('tasks').insert({
    ...toColumns(input), status, project_id: req.project.id, created_by: req.user.id, position: (last?.position || 0) + 1024,
    completed_at: status === 'done' ? new Date().toISOString() : null,
  }).select(TASK).single()));
  await track(req, 'task_created', { entityType: 'task', entityId: task.id, details: { title: task.title } });
  await notifyAssignee(req, task, 'Task assigned to you');
  res.status(201).json({ task });
});

export const updateTask = h(async (req, res) => {
  const { version, ...input } = req.valid.body;
  const before = await owned(req, 'tasks', req.params.taskId, 'Task');
  if (before.deleted_at) throw new HttpError(409, 'This task is in the trash. Restore it first.');
  await checkReferences(req, input);

  if (input.status === 'done' && before.status !== 'done') {
    const links = unwrap(await supabaseAdmin.from('task_dependencies').select('blocker:tasks!task_dependencies_depends_on_id_fkey(title, status, deleted_at)').eq('task_id', before.id));
    const open = links.map((l) => l.blocker).filter((b) => b && !b.deleted_at && b.status !== 'done');
    if (open.length) throw new HttpError(409, `Finish "${open[0].title}" first${open.length > 1 ? ` (and ${open.length - 1} more)` : ''}.`, 'TASK_BLOCKED');
  }
  const patch = { ...toColumns(input), version: version + 1, updated_at: new Date().toISOString() };
  if (input.status && input.status !== before.status) patch.completed_at = input.status === 'done' ? patch.updated_at : null;

  // Optimistic locking: the update only applies to the version the user was looking at.
  const [row] = unwrap(await supabaseAdmin.from('tasks').update(patch).eq('id', before.id).eq('version', version).select(TASK));
  if (!row) {
    const current = present(unwrap(await supabaseAdmin.from('tasks').select(TASK).eq('id', before.id).single()));
    return res.status(409).json({ error: 'Someone else changed this task. The latest version has been loaded.', code: 'VERSION_CONFLICT', task: current });
  }
  const task = present(row);
  const changes = Object.fromEntries(Object.keys(toColumns(input)).filter((k) => k !== 'position' && String(before[k] ?? '') !== String(row[k] ?? ''))
    .map((k) => [k, k === 'description' ? true : { from: before[k], to: row[k] }]));
  if (Object.keys(changes).length) {
    await track(req, changes.status ? 'task_moved' : 'task_updated', { entityType: 'task', entityId: task.id, details: { title: task.title, changes } });
  } else {
    await track(req, 'task_reordered', { entityType: 'task', entityId: task.id, details: { title: task.title } });
  }
  if (changes.assigned_to && task.assigned_to) await notifyAssignee(req, task, before.assigned_to ? 'Task reassigned to you' : 'Task assigned to you');
  else if (changes.status || changes.due_date || changes.priority) {
    await notify({
      userId: task.assigned_to, actorId: req.user.id, type: 'tasks', title: 'Task updated', message: `"${task.title}" was updated in ${req.project.title}`,
      link: board(req, task.id), data: { taskId: task.id, projectId: req.project.id }, eventKey: `task-updated:${task.id}:v${task.version}`,
    });
  }
  return res.json({ task });
});

export const deleteTask = h(async (req, res) => {
  const task = await owned(req, 'tasks', req.params.taskId, 'Task');
  if (task.created_by !== req.user.id && !projectCan(req.membership, 'lead')) throw new HttpError(403, 'Only the task creator or a project lead can delete it.');
  const now = new Date().toISOString();
  unwrap(await supabaseAdmin.from('tasks').update({ deleted_at: now }).or(`id.eq.${task.id},parent_task_id.eq.${task.id}`).is('deleted_at', null));
  await track(req, 'task_deleted', { entityType: 'task', entityId: task.id, details: { title: task.title } });
  res.json({ message: 'Task moved to trash' });
});

export const restoreTask = h(async (req, res) => {
  const task = await owned(req, 'tasks', req.params.taskId, 'Task');
  if (!task.deleted_at) throw new HttpError(409, 'This task is not in the trash.');
  // Restores only the subtasks that were removed together with it.
  unwrap(await supabaseAdmin.from('tasks').update({ deleted_at: null }).or(`id.eq.${task.id},parent_task_id.eq.${task.id}`).eq('deleted_at', task.deleted_at));
  await track(req, 'task_restored', { entityType: 'task', entityId: task.id, details: { title: task.title } });
  res.json({ message: 'Task restored' });
});

export const getTaskDetail = h(async (req, res) => {
  const task = await owned(req, 'tasks', req.params.taskId, 'Task', TASK);
  const [comments, history, files] = await Promise.all([
    supabaseAdmin.from('task_comments').select(`*, author:author_id(${PERSON})`).eq('task_id', task.id).order('created_at').then(unwrap),
    supabaseAdmin.from('project_activity').select(`id, action, details, created_at, actor:actor_id(${PERSON})`).eq('entity_id', task.id).neq('action', 'task_reordered').order('created_at', { ascending: false }).limit(50).then(unwrap),
    supabaseAdmin.from('project_files').select('id, file_name, mime_type, size_bytes, created_at').eq('task_id', task.id).then(unwrap),
  ]);
  res.json({ task: present(task), comments, history, files });
});

/** Adding A -> B is refused when B already depends on A, directly or through other tasks. */
export const addDependency = h(async (req, res) => {
  const { dependsOnId } = req.valid.body;
  const task = await owned(req, 'tasks', req.params.taskId, 'Task', 'id');
  await owned(req, 'tasks', dependsOnId, 'Task', 'id');
  if (task.id === dependsOnId) throw new HttpError(400, 'A task cannot depend on itself.');
  const edges = unwrap(await supabaseAdmin.from('task_dependencies').select('task_id, depends_on_id, task:tasks!task_dependencies_task_id_fkey!inner(project_id)').eq('task.project_id', req.project.id));
  const queue = [dependsOnId];
  const seen = new Set();
  while (queue.length) {
    const id = queue.pop();
    if (id === task.id) throw new HttpError(409, 'This would create a circular dependency.');
    if (seen.has(id)) continue;
    seen.add(id);
    edges.filter((e) => e.task_id === id).forEach((e) => queue.push(e.depends_on_id));
  }
  unwrap(await supabaseAdmin.from('task_dependencies').upsert({ task_id: task.id, depends_on_id: dependsOnId }, { ignoreDuplicates: true, onConflict: 'task_id,depends_on_id' }));
  await track(req, 'dependency_added', { entityType: 'task', entityId: task.id });
  res.status(201).json({ message: 'Dependency added' });
});

export const removeDependency = h(async (req, res) => {
  await owned(req, 'tasks', req.params.taskId, 'Task', 'id');
  unwrap(await supabaseAdmin.from('task_dependencies').delete().eq('task_id', req.params.taskId).eq('depends_on_id', req.params.dependsOnId));
  await track(req, 'dependency_removed', { entityType: 'task', entityId: req.params.taskId });
  res.json({ message: 'Dependency removed' });
});

export const addComment = h(async (req, res) => {
  const { content } = req.valid.body;
  const task = await owned(req, 'tasks', req.params.taskId, 'Task', 'id, title, assigned_to, created_by');
  const comment = unwrap(await supabaseAdmin.from('task_comments').insert({ task_id: task.id, author_id: req.user.id, content }).select(`*, author:author_id(${PERSON})`).single());
  await track(req, 'task_commented', { entityType: 'task', entityId: task.id, details: { title: task.title } });

  // @First or @FirstLast mentions, resolved only against this project's members.
  const members = unwrap(await supabaseAdmin.from('project_members').select('user_id, user:user_id(first_name, last_name)').eq('project_id', req.project.id));
  const handles = new Set((content.match(/@[\p{L}\p{N}_.-]+/gu) || []).map((m) => m.slice(1).toLowerCase()));
  const squash = (s) => (s || '').toLowerCase().replace(/\s+/g, '');
  const mentioned = members.filter(({ user }) => handles.has(squash(user?.first_name)) || handles.has(squash(`${user?.first_name}${user?.last_name}`))).map((m) => m.user_id);
  const base = { actorId: req.user.id, type: 'comments', link: board(req, task.id), data: { taskId: task.id, projectId: req.project.id }, eventKey: `comment:${comment.id}` };
  await notifyMany(mentioned, { ...base, title: 'You were mentioned', message: `${comment.author.first_name}: ${content.slice(0, 140)}` });
  // Same event key: someone both mentioned and assigned gets one notification.
  await notifyMany([task.assigned_to, task.created_by], { ...base, title: 'New comment', message: `${comment.author.first_name} commented on "${task.title}"` });
  res.status(201).json({ comment });
});

export const deleteComment = h(async (req, res) => {
  await owned(req, 'tasks', req.params.taskId, 'Task', 'id');
  const comment = unwrap(await supabaseAdmin.from('task_comments').select('id, author_id').eq('id', req.params.commentId).eq('task_id', req.params.taskId).maybeSingle());
  if (!comment) throw new HttpError(404, 'Comment not found');
  if (comment.author_id !== req.user.id && !projectCan(req.membership, 'lead')) throw new HttpError(403, 'You can only delete your own comments.');
  unwrap(await supabaseAdmin.from('task_comments').delete().eq('id', comment.id));
  await track(req, 'comment_deleted', { entityType: 'task', entityId: req.params.taskId });
  res.json({ message: 'Comment deleted' });
});

// ── Milestones ──────────────────────────────────────────────────────────────

export const listMilestones = h(async (req, res) => {
  const [milestones, tasks, feedback] = await Promise.all([
    supabaseAdmin.from('milestones').select(MILESTONE).eq('project_id', req.project.id).order('due_date', { nullsFirst: false }).order('created_at').then(unwrap),
    supabaseAdmin.from('tasks').select('milestone_id, status').eq('project_id', req.project.id).is('deleted_at', null).not('milestone_id', 'is', null).then(unwrap),
    supabaseAdmin.from('project_feedback').select('milestone_id, verdict, created_at').eq('project_id', req.project.id).not('milestone_id', 'is', null).order('created_at', { ascending: false }).then(unwrap),
  ]);
  res.json({
    milestones: milestones.map((m) => {
      const own = tasks.filter((t) => t.milestone_id === m.id);
      return { ...m, task_count: own.length, done_count: own.filter((t) => t.status === 'done').length, latest_verdict: feedback.find((f) => f.milestone_id === m.id)?.verdict || null };
    }),
  });
});

export const createMilestone = h(async (req, res) => {
  await checkReferences(req, req.valid.body);
  const milestone = unwrap(await supabaseAdmin.from('milestones').insert({ ...toColumns(req.valid.body), project_id: req.project.id, created_by: req.user.id }).select(MILESTONE).single());
  await track(req, 'milestone_created', { entityType: 'milestone', entityId: milestone.id, details: { title: milestone.title } });
  await notify({
    userId: milestone.assigned_to, actorId: req.user.id, type: 'milestones', title: 'Milestone assigned to you', message: `"${milestone.title}" in ${req.project.title}`,
    link: `/projects/${req.project.id}/workspace?tab=milestones`,
  });
  res.status(201).json({ milestone });
});

export const updateMilestone = h(async (req, res) => {
  const before = await owned(req, 'milestones', req.params.milestoneId, 'Milestone');
  await checkReferences(req, req.valid.body);
  const patch = { ...toColumns(req.valid.body), updated_at: new Date().toISOString() };
  const { status } = patch;
  if (status && status !== before.status) {
    patch.completed_at = status === 'completed' ? patch.updated_at : null;
    if (status === 'completed') {
      const { count, error } = await supabaseAdmin.from('tasks').select('id', { count: 'exact', head: true }).eq('milestone_id', before.id).is('deleted_at', null).neq('status', 'done');
      if (error) throw error;
      if (count) throw new HttpError(409, `${count} linked task${count === 1 ? ' is' : 's are'} still open.`, 'TASKS_OPEN');
    }
  }
  const milestone = unwrap(await supabaseAdmin.from('milestones').update(patch).eq('id', before.id).select(MILESTONE).single());
  const changed = status && status !== before.status;
  await track(req, changed ? `milestone_${status}` : 'milestone_updated', { entityType: 'milestone', entityId: milestone.id, details: { title: milestone.title } });
  if (changed && ['completed', 'in_review'].includes(status)) {
    // Reviews concern mentors and leads; completion concerns everyone.
    await notifyMany(await memberIds(req.project.id, status === 'in_review' ? ['mentor', 'leader', 'co_leader'] : null), {
      actorId: req.user.id, type: 'milestones', title: status === 'completed' ? 'Milestone completed' : 'Milestone ready for review',
      message: `"${milestone.title}" in ${req.project.title}`, link: `/projects/${req.project.id}/workspace?tab=milestones`, data: { projectId: req.project.id, milestoneId: milestone.id },
    });
  }
  res.json({ milestone });
});

export const deleteMilestone = h(async (req, res) => {
  const milestone = await owned(req, 'milestones', req.params.milestoneId, 'Milestone', 'id, title');
  unwrap(await supabaseAdmin.from('milestones').delete().eq('id', milestone.id));
  await track(req, 'milestone_deleted', { entityType: 'milestone', details: { title: milestone.title } });
  res.json({ message: 'Milestone deleted. Its tasks were kept.' });
});

/** Applies a plan the user has reviewed. This is the only route by which AI output becomes project data. */
export const applyPlan = h(async (req, res) => {
  let tasks = 0;
  let position = 1024;
  for (const m of req.valid.body.milestones) {
    const milestone = unwrap(await supabaseAdmin.from('milestones')
      .insert({ project_id: req.project.id, title: m.title, description: m.description || null, due_date: m.dueDate || null, created_by: req.user.id }).select('id').single());
    if (m.tasks.length) {
      unwrap(await supabaseAdmin.from('tasks').insert(m.tasks.map((t) => ({
        project_id: req.project.id, milestone_id: milestone.id, title: t.title, description: t.description || null,
        priority: t.priority || 'medium', status: 'backlog', created_by: req.user.id, position: (position += 1024),
      }))));
      tasks += m.tasks.length;
    }
  }
  const milestones = req.valid.body.milestones.length;
  await track(req, 'plan_applied', { entityType: 'milestone', details: { milestones, tasks } });
  res.status(201).json({ message: `Added ${milestones} milestones and ${tasks} tasks`, milestones, tasks });
});

// ── Calendar ────────────────────────────────────────────────────────────────

export const getCalendar = h(async (req, res) => {
  const { from, to } = req.query;
  const range = [from, to].map((d) => (typeof d === 'string' && !Number.isNaN(Date.parse(d)) ? new Date(d).toISOString() : null));
  if (!range[0] || !range[1]) throw new HttpError(400, 'from and to dates are required.');
  const within = (q, column) => q.eq('project_id', req.project.id).gte(column, range[0]).lte(column, range[1]);
  const [events, tasks, milestones] = await Promise.all([
    within(supabaseAdmin.from('project_events').select('*'), 'starts_at').order('starts_at').then(unwrap),
    within(supabaseAdmin.from('tasks').select('id, title, status, due_date').is('deleted_at', null), 'due_date').then(unwrap),
    within(supabaseAdmin.from('milestones').select('id, title, status, due_date'), 'due_date').then(unwrap),
  ]);
  res.json({ events, tasks, milestones });
});

export const createEvent = h(async (req, res) => {
  const event = unwrap(await supabaseAdmin.from('project_events').insert({ ...toColumns(req.valid.body), project_id: req.project.id, created_by: req.user.id }).select('*').single());
  await track(req, 'event_created', { entityType: 'event', entityId: event.id, details: { title: event.title }, section: 'calendar' });
  await notifyMany(await memberIds(req.project.id), {
    actorId: req.user.id, type: 'team', title: event.kind === 'meeting' ? 'Meeting scheduled' : 'New project event', message: `"${event.title}" in ${req.project.title}`,
    link: `/projects/${req.project.id}/workspace?tab=calendar`, eventKey: `event:${event.id}`,
  });
  res.status(201).json({ event });
});

export const deleteEvent = h(async (req, res) => {
  const event = await owned(req, 'project_events', req.params.eventId, 'Event');
  if (event.created_by !== req.user.id && !projectCan(req.membership, 'lead')) throw new HttpError(403, 'Only the organiser or a project lead can delete this event.');
  unwrap(await supabaseAdmin.from('project_events').delete().eq('id', event.id));
  await track(req, 'event_deleted', { entityType: 'event', details: { title: event.title }, section: 'calendar' });
  res.json({ message: 'Event deleted' });
});

// ── Files ───────────────────────────────────────────────────────────────────

const BUCKET = 'attachments';
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const startsWith = (...bytes) => (b) => bytes.every((v, i) => b[i] === v);
const isText = (b) => !b.subarray(0, 8000).includes(0);
/** Allowed types with a check of the actual bytes, because the declared MIME type is only a claim. */
const FILE_TYPES = {
  'image/png': ['png', startsWith(0x89, 0x50, 0x4e, 0x47)],
  'image/jpeg': ['jpg', startsWith(0xff, 0xd8, 0xff)],
  'image/webp': ['webp', (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'],
  'application/pdf': ['pdf', startsWith(0x25, 0x50, 0x44, 0x46)],
  'application/zip': ['zip', startsWith(0x50, 0x4b)],
  'text/plain': ['txt', isText],
  'text/markdown': ['md', isText],
};

export const listFiles = h(async (req, res) => {
  const files = unwrap(await supabaseAdmin.from('project_files').select(`id, file_name, mime_type, size_bytes, created_at, task_id, uploader:uploaded_by(${PERSON})`)
    .eq('project_id', req.project.id).order('created_at', { ascending: false }).limit(500));
  res.json({ files });
});

export const uploadFile = h(async (req, res) => {
  const { fileName, mimeType, dataBase64, taskId } = req.valid.body;
  if (!Object.hasOwn(FILE_TYPES, mimeType)) throw new HttpError(415, 'Allowed files: PNG, JPEG, WebP, PDF, ZIP, plain text and Markdown.');
  const [extension, matches] = FILE_TYPES[mimeType];
  const buffer = Buffer.from(dataBase64, 'base64');
  if (!buffer.length) throw new HttpError(400, 'The file is empty.');
  if (buffer.length > MAX_FILE_BYTES) throw new HttpError(413, 'Files can be up to 10 MB.');
  if (!matches(buffer)) throw new HttpError(415, 'The file contents do not match its type.');
  if (taskId) await owned(req, 'tasks', taskId, 'Task', 'id');

  // The stored name is random; the original is display text only.
  const path = `projects/${req.project.id}/${crypto.randomUUID()}.${extension}`;
  const { error } = await supabaseAdmin.storage.from(BUCKET).upload(path, buffer, { contentType: mimeType, upsert: false });
  if (error) {
    console.error('[Files] Upload failed:', error.message);
    throw Object.assign(new Error('storage'), { status: 502, publicMessage: 'File storage is unavailable. Please try again.' });
  }
  const saved = await supabaseAdmin.from('project_files').insert({
    project_id: req.project.id, task_id: taskId || null, uploaded_by: req.user.id, mime_type: mimeType, size_bytes: buffer.length, storage_path: path,
    file_name: [...fileName].filter((c) => c.charCodeAt(0) > 31 && !'\\/:*?"<>|'.includes(c)).join('').slice(0, 255) || `file.${extension}`,
  }).select('id, file_name, mime_type, size_bytes, created_at, task_id').single();
  if (saved.error) {
    await supabaseAdmin.storage.from(BUCKET).remove([path]);
    throw saved.error;
  }
  await track(req, 'file_uploaded', { entityType: 'file', entityId: saved.data.id, details: { name: saved.data.file_name } });
  res.status(201).json({ file: saved.data });
});

/** Returns a link that expires in one minute; the storage path itself is never exposed. */
export const getFileLink = h(async (req, res) => {
  const file = await owned(req, 'project_files', req.params.fileId, 'File');
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(file.storage_path, 60, { download: file.file_name });
  if (error) throw new HttpError(404, 'This file is no longer available.');
  res.json({ url: data.signedUrl, expiresIn: 60 });
});

export const deleteFile = h(async (req, res) => {
  const file = await owned(req, 'project_files', req.params.fileId, 'File');
  if (file.uploaded_by !== req.user.id && !projectCan(req.membership, 'lead')) throw new HttpError(403, 'Only the uploader or a project lead can delete this file.');
  const { error } = await supabaseAdmin.storage.from(BUCKET).remove([file.storage_path]);
  if (error) throw Object.assign(new Error('storage'), { status: 502, publicMessage: 'The file could not be deleted. Please try again.' });
  unwrap(await supabaseAdmin.from('project_files').delete().eq('id', file.id));
  await track(req, 'file_deleted', { entityType: 'file', details: { name: file.file_name } });
  res.json({ message: 'File deleted' });
});

// ── Documentation ───────────────────────────────────────────────────────────

export const listDocs = h(async (req, res) => {
  const docs = unwrap(await supabaseAdmin.from('project_docs').select(`id, title, content, version, updated_at, editor:updated_by(${PERSON})`).eq('project_id', req.project.id).order('title'));
  res.json({ docs });
});

export const createDoc = h(async (req, res) => {
  const doc = unwrap(await supabaseAdmin.from('project_docs').insert({ ...req.valid.body, project_id: req.project.id, updated_by: req.user.id }).select('*').single());
  await track(req, 'doc_created', { entityType: 'doc', entityId: doc.id, details: { title: doc.title } });
  res.status(201).json({ doc });
});

export const updateDoc = h(async (req, res) => {
  const { version, ...patch } = req.valid.body;
  await owned(req, 'project_docs', req.params.docId, 'Document', 'id');
  const [doc] = unwrap(await supabaseAdmin.from('project_docs').update({ ...patch, version: version + 1, updated_by: req.user.id, updated_at: new Date().toISOString() })
    .eq('id', req.params.docId).eq('version', version).select('*'));
  if (!doc) throw new HttpError(409, 'Someone else saved this document. Copy your changes, reload, and try again.', 'VERSION_CONFLICT');
  await track(req, 'doc_updated', { entityType: 'doc', entityId: doc.id, details: { title: doc.title } });
  res.json({ doc });
});

export const deleteDoc = h(async (req, res) => {
  const doc = await owned(req, 'project_docs', req.params.docId, 'Document', 'id, title');
  unwrap(await supabaseAdmin.from('project_docs').delete().eq('id', doc.id));
  await track(req, 'doc_deleted', { entityType: 'doc', details: { title: doc.title } });
  res.json({ message: 'Document deleted' });
});

// ── Mentor feedback, activity, analytics ────────────────────────────────────

export const listFeedback = h(async (req, res) => {
  const feedback = unwrap(await supabaseAdmin.from('project_feedback').select(`*, mentor:mentor_id(${PERSON}), milestone:milestone_id(id, title)`)
    .eq('project_id', req.project.id).order('created_at', { ascending: false }).limit(200));
  res.json({ feedback });
});

export const createFeedback = h(async (req, res) => {
  const { content, verdict, milestoneId } = req.valid.body;
  if (milestoneId) await owned(req, 'milestones', milestoneId, 'Milestone', 'id');
  const feedback = unwrap(await supabaseAdmin.from('project_feedback').insert({ project_id: req.project.id, mentor_id: req.user.id, content, verdict, milestone_id: milestoneId || null })
    .select(`*, mentor:mentor_id(${PERSON}), milestone:milestone_id(id, title)`).single());
  await track(req, 'feedback_added', { entityType: 'feedback', entityId: feedback.id, details: { verdict } });
  await notifyMany(await memberIds(req.project.id), {
    actorId: req.user.id, type: 'mentoring', title: 'Mentor feedback', message: `${feedback.mentor.first_name} reviewed ${feedback.milestone?.title || req.project.title}`,
    link: `/projects/${req.project.id}/workspace?tab=milestones`, eventKey: `feedback:${feedback.id}`,
  });
  res.status(201).json({ feedback });
});

export const listActivity = h(async (req, res) => {
  const { skip, to, meta } = paging(req.query, { fallback: 30 });
  const { data, error, count } = await supabaseAdmin.from('project_activity').select(`id, action, entity_type, entity_id, details, created_at, actor:actor_id(${PERSON})`, { count: 'exact' })
    .eq('project_id', req.project.id).neq('action', 'task_reordered').order('created_at', { ascending: false }).range(skip, to);
  if (error) throw error;
  res.json({ activity: data, pagination: meta(count) });
});

export async function computeAnalytics(projectId) {
  const [tasks, members] = await Promise.all([
    supabaseAdmin.from('tasks').select('id, title, status, priority, due_date, assigned_to, created_at, completed_at, updated_at').eq('project_id', projectId).is('deleted_at', null).then(unwrap),
    supabaseAdmin.from('project_members').select(`user_id, role, user:user_id(${PERSON})`).eq('project_id', projectId).then(unwrap),
  ]);
  const now = Date.now();
  const week = 7 * 86_400_000;
  const open = tasks.filter((t) => t.status !== 'done');
  return {
    byStatus: Object.fromEntries(['backlog', 'todo', 'in_progress', 'review', 'done'].map((s) => [s, tasks.filter((t) => t.status === s).length])),
    overdue: open.filter((t) => t.due_date && Date.parse(t.due_date) < now).map(({ id, title, due_date, assigned_to }) => ({ id, title, due_date, assigned_to })),
    stalled: open.filter((t) => ['in_progress', 'review'].includes(t.status) && now - Date.parse(t.updated_at) > week).map(({ id, title, status, updated_at }) => ({ id, title, status, updated_at })),
    unassigned: open.filter((t) => !t.assigned_to).length,
    workload: members.filter((m) => m.role !== 'mentor').map((m) => ({
      user: m.user, open: open.filter((t) => t.assigned_to === m.user_id).length, done: tasks.filter((t) => t.status === 'done' && t.assigned_to === m.user_id).length,
    })),
    completedPerWeek: Array.from({ length: 8 }, (_, i) => {
      const end = now - (7 - i) * week;
      return { weekEnding: new Date(end).toISOString().slice(0, 10), completed: tasks.filter((t) => t.completed_at && Date.parse(t.completed_at) > end - week && Date.parse(t.completed_at) <= end).length };
    }),
    total: tasks.length,
  };
}

export const getAnalytics = h(async (req, res) => res.json(await computeAnalytics(req.project.id)));
