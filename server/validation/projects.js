// Request schemas for projects and their workspaces.

import { z } from 'zod';
import { INITIAL_STATUSES } from '../services/projectLifecycle.js';

export const PROJECT_CATEGORIES = [
  'Software Development', 'Artificial Intelligence', 'Machine Learning', 'Data Science', 'Cybersecurity', 'Robotics', 'IoT',
  'Networking', 'Web Development', 'Mobile Development', 'Research', 'Engineering', 'Business', 'Design', 'Agriculture',
  'Healthcare', 'Education', 'Environmental Technology', 'Social Innovation', 'Other',
];
export const EXPERIENCE_LEVELS = ['beginner', 'intermediate', 'advanced'];

const blankToNull = (v) => (v === '' ? null : v);
const text = (max) => z.preprocess(blankToNull, z.string().trim().max(max).nullable());
const date = z.preprocess(blankToNull, z.iso.date('must be a date').nullable());
const uuid = z.preprocess(blankToNull, z.uuid().nullable());
const link = z.preprocess(blankToNull, z.url({ protocol: /^https?$/, message: 'must be a full http(s) link' }).max(2000).nullable());
const tags = (max = 20) => z.array(z.string().trim().min(1).max(60)).max(max).transform((l) => [...new Set(l)]);

/** Accepts the snake_case names some clients send for fields the API documents in camelCase. */
const ALIASES = {
  tech_stack: 'techStack', demo_url: 'demoURL', repo_url: 'githubURL', github_url: 'githubURL', image_url: 'thumbnail',
  required_skills: 'requiredSkills', max_members: 'maxMembers',
};
const withAliases = (body) => {
  if (!body || typeof body !== 'object') return body;
  const out = { ...body };
  for (const [from, to] of Object.entries(ALIASES)) if (out[from] !== undefined && out[to] === undefined) out[to] = out[from];
  return out;
};

const fields = {
  title: z.string().trim().min(3).max(200),
  summary: text(300),
  description: z.string().trim().max(20_000),
  problemStatement: text(10_000),
  proposedSolution: text(10_000),
  goals: text(10_000),
  deliverables: text(10_000),
  eligibility: text(2000),
  category: z.string().trim().max(100),
  tags: tags(),
  techStack: tags(30),
  requiredSkills: tags(30),
  requiredRoles: tags(15),
  experienceLevel: z.preprocess(blankToNull, z.enum(EXPERIENCE_LEVELS).nullable()),
  durationWeeks: z.number().int().min(1).max(260).nullable(),
  startDate: date,
  deadline: date,
  applicationDeadline: date,
  maxMembers: z.number().int().min(1).max(50),
  visibility: z.enum(['public', 'university', 'private']),
  lookingForMembers: z.boolean(),
  demoURL: link,
  githubURL: link,
  thumbnail: z.preprocess(blankToNull, z.union([
    z.url({ protocol: /^https?$/ }).max(2000),
    z.string().regex(/^data:image\/(png|jpe?g|webp);base64,/, 'must be a PNG, JPEG or WebP image').max(7_000_000),
  ]).nullable()),
};

const chronological = (d, ctx) => {
  if (d.startDate && d.deadline && d.deadline < d.startDate) {
    ctx.addIssue({ code: 'custom', path: ['deadline'], message: 'must be after the start date' });
  }
};
const partial = z.object(fields).partial();

export const createProjectSchema = z.preprocess(withAliases, partial.extend({
  title: fields.title,
  description: fields.description.min(10, 'must be at least 10 characters'),
  status: z.enum(INITIAL_STATUSES).default('published'),
}).superRefine(chronological));
export const updateProjectSchema = z.preprocess(withAliases, partial.superRefine(chronological));
export const statusSchema = z.object({ status: z.string() });

/** Maps validated camelCase input to database columns, skipping fields that were not sent. */
const COLUMNS = {
  problemStatement: 'problem_statement', proposedSolution: 'proposed_solution', techStack: 'tech_stack', requiredSkills: 'required_skills',
  requiredRoles: 'required_roles', experienceLevel: 'experience_level', durationWeeks: 'duration_weeks', startDate: 'start_date',
  applicationDeadline: 'application_deadline', maxMembers: 'max_members', lookingForMembers: 'looking_for_members',
  demoURL: 'demo_url', githubURL: 'github_url',
  milestoneId: 'milestone_id', assignedTo: 'assigned_to', dueDate: 'due_date', parentTaskId: 'parent_task_id', startsAt: 'starts_at', endsAt: 'ends_at',
};
export function toColumns(input) {
  return Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined).map(([k, v]) => [COLUMNS[k] || k, v]));
}

export const applicationSchema = z.object({ role: text(100).optional(), message: text(2000).optional() });
export const invitationSchema = z.object({
  userId: z.uuid(), role: z.enum(['member', 'co_leader', 'mentor']).default('member'), message: text(1000).optional(),
});
export const memberSchema = z.object({ role: z.enum(['co_leader', 'member', 'mentor']).optional(), title: text(100).optional() });
export const leadershipSchema = z.object({ userId: z.uuid() });

const taskFields = {
  title: z.string().trim().min(1).max(255),
  description: text(20_000),
  status: z.enum(['backlog', 'todo', 'in_progress', 'review', 'done']),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  assignedTo: uuid,
  milestoneId: uuid,
  dueDate: z.preprocess(blankToNull, z.union([z.iso.date(), z.iso.datetime({ offset: true })]).nullable()),
  labels: tags(10),
};
export const createTaskSchema = z.object(taskFields).partial().extend({ title: taskFields.title, parentTaskId: uuid.optional() });
export const updateTaskSchema = z.object(taskFields).partial().extend({ version: z.number().int().min(1), position: z.number().finite().optional() });
export const commentSchema = z.object({ content: z.string().trim().min(1).max(5000) });
export const dependencySchema = z.object({ dependsOnId: z.uuid() });

const milestoneFields = {
  title: z.string().trim().min(1).max(200),
  description: text(10_000),
  assignedTo: uuid,
  dueDate: date,
  status: z.enum(['planned', 'in_progress', 'in_review', 'completed']),
};
export const createMilestoneSchema = z.object(milestoneFields).partial().extend({ title: milestoneFields.title });
export const updateMilestoneSchema = z.object(milestoneFields).partial();

export const eventSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: text(5000).optional(),
  kind: z.enum(['event', 'meeting']).default('event'),
  location: text(500).optional(),
  startsAt: z.iso.datetime({ offset: true }),
  endsAt: z.preprocess(blankToNull, z.iso.datetime({ offset: true }).nullable()).optional(),
}).refine((e) => !e.endsAt || new Date(e.endsAt) >= new Date(e.startsAt), { path: ['endsAt'], message: 'must be after the start' });

export const docSchema = z.object({ title: z.string().trim().min(1).max(200), content: z.string().max(200_000).default('') });
export const updateDocSchema = docSchema.partial().extend({ version: z.number().int().min(1) });
export const feedbackSchema = z.object({
  content: z.string().trim().min(1).max(10_000),
  verdict: z.enum(['comment', 'approved', 'changes_requested']).default('comment'),
  milestoneId: uuid.optional(),
});
export const fileSchema = z.object({
  fileName: z.string().trim().min(1).max(255), mimeType: z.string().max(100), dataBase64: z.string().min(1), taskId: uuid.optional(),
});

export const planSchema = z.object({
  milestones: z.array(z.object({
    title: z.string().trim().min(1).max(200),
    description: text(10_000).optional(),
    dueDate: date.optional(),
    tasks: z.array(z.object({
      title: z.string().trim().min(1).max(255), description: text(20_000).optional(), priority: taskFields.priority.optional(),
    })).max(20).default([]),
  })).min(1).max(12),
});
