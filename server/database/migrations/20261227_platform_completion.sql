-- ProjectHive platform completion migration.
--
-- Additive and idempotent: it never drops a table or column and never deletes rows, so it is safe
-- to run on a database that already holds users. Run it after schema.sql (fresh installs) or on
-- its own (existing installs). Widened CHECK constraints are added NOT VALID so legacy rows cannot
-- block the migration.
--
--   1. Reconciles columns the API already uses but schema.sql never declared.
--   2. Adds universities, project workspace, invitations, notifications, AI and announcement tables.
--   3. Adds transactional functions for operations that were previously racy multi-step writes.
--   4. Locks the new tables and functions to service_role and removes over-broad client policies.

BEGIN;

-- ── Helper: drop every CHECK constraint that mentions a column, whatever it was named ───────────
CREATE OR REPLACE FUNCTION pg_temp.drop_checks(p_table text, p_column text) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT con.conname FROM pg_constraint con
    JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = ANY (con.conkey)
    WHERE con.contype = 'c' AND con.conrelid = format('public.%I', p_table)::regclass AND a.attname = p_column
  LOOP
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', p_table, c.conname);
  END LOOP;
END $$;

-- ════════════════════════════════════════════════════════════════════════════
-- 1. RECONCILE EXISTING TABLES WITH THE API
-- ════════════════════════════════════════════════════════════════════════════
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS country VARCHAR(100),
  ADD COLUMN IF NOT EXISTS academic_level VARCHAR(50),
  ADD COLUMN IF NOT EXISTS university_id UUID,
  ADD COLUMN IF NOT EXISTS department_id UUID,
  ADD COLUMN IF NOT EXISTS university_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS collaboration_preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS sessions_valid_after TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS major VARCHAR(255),
  ADD COLUMN IF NOT EXISTS department VARCHAR(255);
SELECT pg_temp.drop_checks('users', 'role');
ALTER TABLE public.users ADD CONSTRAINT users_role_check
  CHECK (role IN ('user', 'mentor', 'university_admin', 'moderator', 'admin', 'super_admin')) NOT VALID;

ALTER TABLE public.user_sessions ADD COLUMN IF NOT EXISTS previous_token_hash TEXT;
CREATE INDEX IF NOT EXISTS idx_user_sessions_token ON public.user_sessions (session_token_hash);

ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS max_members INTEGER DEFAULT 6,
  ADD COLUMN IF NOT EXISTS max_size INTEGER,
  ADD COLUMN IF NOT EXISTS is_open BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS banner_url TEXT,
  ADD COLUMN IF NOT EXISTS type VARCHAR(20) NOT NULL DEFAULT 'team',
  ADD COLUMN IF NOT EXISTS required_skills JSONB NOT NULL DEFAULT '[]'::jsonb;
UPDATE public.teams SET max_size = COALESCE(max_members, 5) WHERE max_size IS NULL;
ALTER TABLE public.teams ALTER COLUMN max_size SET DEFAULT 5;

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS repo_url TEXT,
  ADD COLUMN IF NOT EXISTS github_url TEXT,
  ADD COLUMN IF NOT EXISTS thumbnail TEXT,
  ADD COLUMN IF NOT EXISTS looking_for_members BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS summary VARCHAR(300),
  ADD COLUMN IF NOT EXISTS problem_statement TEXT,
  ADD COLUMN IF NOT EXISTS proposed_solution TEXT,
  ADD COLUMN IF NOT EXISTS goals TEXT,
  ADD COLUMN IF NOT EXISTS deliverables TEXT,
  ADD COLUMN IF NOT EXISTS eligibility TEXT,
  ADD COLUMN IF NOT EXISTS required_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS required_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS experience_level VARCHAR(20),
  ADD COLUMN IF NOT EXISTS duration_weeks INTEGER,
  ADD COLUMN IF NOT EXISTS start_date DATE,
  ADD COLUMN IF NOT EXISTS deadline DATE,
  ADD COLUMN IF NOT EXISTS application_deadline DATE,
  ADD COLUMN IF NOT EXISTS max_members INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) NOT NULL DEFAULT 'public',
  ADD COLUMN IF NOT EXISTS university_id UUID,
  ADD COLUMN IF NOT EXISTS resume_status VARCHAR(50),
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS moderation_reason TEXT,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID;
UPDATE public.projects SET github_url = repo_url WHERE github_url IS NULL AND repo_url IS NOT NULL;
SELECT pg_temp.drop_checks('projects', 'status');
ALTER TABLE public.projects ADD CONSTRAINT projects_status_check CHECK (status IN (
  'idea', 'published', 'team_formation', 'active', 'under_review', 'completed', 'paused', 'cancelled', 'archived',
  'planning', 'showcase')) NOT VALID;
SELECT pg_temp.drop_checks('projects', 'visibility');
ALTER TABLE public.projects ADD CONSTRAINT projects_visibility_check
  CHECK (visibility IN ('public', 'university', 'private')) NOT VALID;
SELECT pg_temp.drop_checks('projects', 'max_members');
ALTER TABLE public.projects ADD CONSTRAINT projects_max_members_check CHECK (max_members BETWEEN 1 AND 50) NOT VALID;

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS type VARCHAR(20) NOT NULL DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS reply_to UUID,
  ADD COLUMN IF NOT EXISTS reply_to_content TEXT,
  ADD COLUMN IF NOT EXISTS reply_to_sender TEXT,
  ADD COLUMN IF NOT EXISTS is_edited BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS client_id VARCHAR(64);
CREATE UNIQUE INDEX IF NOT EXISTS uq_messages_client ON public.messages (sender_id, client_id) WHERE client_id IS NOT NULL;

ALTER TABLE public.posts
  ADD COLUMN IF NOT EXISTS post_type VARCHAR(50) NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS link_metadata JSONB;

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS link TEXT,
  ADD COLUMN IF NOT EXISTS event_key VARCHAR(200);
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_event ON public.notifications (user_id, event_key);

ALTER TABLE public.content_reports
  ADD COLUMN IF NOT EXISTS resolution_notes TEXT,
  ADD COLUMN IF NOT EXISTS resolved_by UUID;
SELECT pg_temp.drop_checks('content_reports', 'status');
ALTER TABLE public.content_reports ADD CONSTRAINT content_reports_status_check
  CHECK (status IN ('pending', 'reviewed', 'investigating', 'actioned', 'resolved', 'dismissed', 'appealed')) NOT VALID;
SELECT pg_temp.drop_checks('content_reports', 'target_type');
ALTER TABLE public.content_reports ADD CONSTRAINT content_reports_target_type_check
  CHECK (target_type IN ('user', 'post', 'comment', 'team', 'project', 'message')) NOT VALID;

ALTER TABLE public.user_strikes
  ADD COLUMN IF NOT EXISTS issued_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS severity VARCHAR(20) NOT NULL DEFAULT 'warning';

ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS message TEXT,
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS related_team_id UUID,
  ADD COLUMN IF NOT EXISTS related_project_id UUID;
ALTER TABLE public.support_tickets ALTER COLUMN description DROP NOT NULL;
ALTER TABLE public.support_tickets ALTER COLUMN message DROP NOT NULL;
SELECT pg_temp.drop_checks('support_tickets', 'status');
ALTER TABLE public.support_tickets ADD CONSTRAINT support_tickets_status_check CHECK (lower(status) IN
  ('open', 'in_progress', 'in progress', 'waiting for admin', 'waiting for user', 'resolved', 'closed')) NOT VALID;
SELECT pg_temp.drop_checks('support_tickets', 'priority');
ALTER TABLE public.support_tickets ADD CONSTRAINT support_tickets_priority_check
  CHECK (lower(priority) IN ('low', 'normal', 'medium', 'high', 'urgent')) NOT VALID;

-- ════════════════════════════════════════════════════════════════════════════
-- 2. UNIVERSITY DIRECTORY
-- ════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.university_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(200) NOT NULL UNIQUE,
  url TEXT,
  license VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.university_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES public.university_sources(id) ON DELETE RESTRICT,
  format VARCHAR(10) NOT NULL CHECK (format IN ('csv', 'json')),
  status VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('running', 'completed', 'failed', 'rolled_back')),
  total_rows INTEGER NOT NULL DEFAULT 0,
  inserted_rows INTEGER NOT NULL DEFAULT 0,
  duplicate_rows INTEGER NOT NULL DEFAULT 0,
  failed_rows INTEGER NOT NULL DEFAULT 0,
  errors JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rolled_back_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.universities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  normalized_name VARCHAR(255) NOT NULL,
  short_name VARCHAR(50),
  country_code CHAR(2) NOT NULL,
  country VARCHAR(100) NOT NULL,
  region VARCHAR(120),
  city VARCHAR(120),
  website TEXT,
  email_domains TEXT[] NOT NULL DEFAULT '{}',
  institution_type VARCHAR(50),
  ownership VARCHAR(20) CHECK (ownership IN ('public', 'private')),
  description TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'rejected', 'inactive')),
  verification_status VARCHAR(20) NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('unverified', 'verified')),
  verification_evidence TEXT,
  verified_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  last_verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  source_id UUID REFERENCES public.university_sources(id) ON DELETE SET NULL,
  import_id UUID REFERENCES public.university_imports(id) ON DELETE SET NULL,
  submitted_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (normalized_name, country_code),
  CONSTRAINT universities_verified_needs_evidence CHECK (
    verification_status <> 'verified' OR (verification_evidence IS NOT NULL AND last_verified_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_universities_country ON public.universities (status, country_code, name);
CREATE INDEX IF NOT EXISTS idx_universities_import ON public.universities (import_id);
CREATE INDEX IF NOT EXISTS idx_universities_domains ON public.universities USING GIN (email_domains);

CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  university_id UUID NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
  faculty VARCHAR(200),
  name VARCHAR(200) NOT NULL,
  discipline VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_departments_name ON public.departments (university_id, lower(name));

CREATE TABLE IF NOT EXISTS public.programs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  degree_level VARCHAR(50),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_programs_name ON public.programs (department_id, lower(name));

CREATE TABLE IF NOT EXISTS public.university_admins (
  university_id UUID NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  granted_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (university_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.university_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  university_id UUID NOT NULL REFERENCES public.universities(id) ON DELETE CASCADE,
  method VARCHAR(20) NOT NULL DEFAULT 'email' CHECK (method IN ('email', 'manual')),
  email VARCHAR(255),
  token_hash TEXT,
  note TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected', 'expired')),
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_university_verification_pending ON public.university_verifications (user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_university_verifications_queue ON public.university_verifications (university_id, status);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_university_id_fkey') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_university_id_fkey FOREIGN KEY (university_id) REFERENCES public.universities(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_department_id_fkey') THEN
    ALTER TABLE public.users ADD CONSTRAINT users_department_id_fkey FOREIGN KEY (department_id) REFERENCES public.departments(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projects_university_id_fkey') THEN
    ALTER TABLE public.projects ADD CONSTRAINT projects_university_id_fkey FOREIGN KEY (university_id) REFERENCES public.universities(id) ON DELETE SET NULL;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_users_university_id ON public.users (university_id);

-- ════════════════════════════════════════════════════════════════════════════
-- 3. PROJECT MEMBERSHIP, APPLICATIONS, INVITATIONS AND WORKSPACE
-- ════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.project_members (
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL DEFAULT 'member' CHECK (role IN ('leader', 'co_leader', 'member', 'mentor')),
  title VARCHAR(100),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (project_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_project_members_user ON public.project_members (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_project_single_leader ON public.project_members (project_id) WHERE role = 'leader';

INSERT INTO public.project_members (project_id, user_id, role)
  SELECT id, owner_id, 'leader' FROM public.projects p
  WHERE owner_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.project_members m WHERE m.project_id = p.id)
  ON CONFLICT DO NOTHING;
UPDATE public.projects p SET max_members = LEAST(50, GREATEST(p.max_members,
  (SELECT count(*) FROM public.team_members tm WHERE tm.team_id = p.team_id)))
  WHERE p.team_id IS NOT NULL;
INSERT INTO public.project_members (project_id, user_id, role)
  SELECT p.id, tm.user_id, 'member' FROM public.projects p JOIN public.team_members tm ON tm.team_id = p.team_id
  ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS public.project_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role VARCHAR(100),
  message TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'withdrawn')),
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_project_application_pending ON public.project_applications (project_id, user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_project_applications_user ON public.project_applications (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.project_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  invitee_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  invited_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'member' CHECK (role IN ('co_leader', 'member', 'mentor')),
  message TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_project_invitation_pending ON public.project_invitations (project_id, invitee_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_project_invitations_invitee ON public.project_invitations (invitee_id, status);

CREATE TABLE IF NOT EXISTS public.milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  assigned_to UUID REFERENCES public.users(id) ON DELETE SET NULL,
  due_date DATE,
  status VARCHAR(20) NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'in_progress', 'in_review', 'completed')),
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_milestones_project ON public.milestones (project_id, due_date);

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS parent_task_id UUID REFERENCES public.tasks(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS milestone_id UUID REFERENCES public.milestones(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS labels TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS position DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_tasks_board ON public.tasks (project_id, status, position) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_tasks_assignee_due ON public.tasks (assigned_to, due_date) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.task_dependencies (
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  depends_on_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, depends_on_id),
  CHECK (task_id <> depends_on_id)
);

CREATE TABLE IF NOT EXISTS public.task_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_task_comments_task ON public.task_comments (task_id, created_at);

CREATE TABLE IF NOT EXISTS public.project_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  kind VARCHAR(20) NOT NULL DEFAULT 'event' CHECK (kind IN ('event', 'meeting')),
  location TEXT,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at IS NULL OR ends_at >= starts_at)
);
CREATE INDEX IF NOT EXISTS idx_project_events ON public.project_events (project_id, starts_at);

CREATE TABLE IF NOT EXISTS public.project_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  uploaded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  storage_path TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_project_files_project ON public.project_files (project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.project_docs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  updated_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_project_docs_project ON public.project_docs (project_id);

CREATE TABLE IF NOT EXISTS public.project_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  milestone_id UUID REFERENCES public.milestones(id) ON DELETE CASCADE,
  mentor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  verdict VARCHAR(20) NOT NULL DEFAULT 'comment' CHECK (verdict IN ('comment', 'approved', 'changes_requested')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_project_feedback ON public.project_feedback (project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.project_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  action VARCHAR(60) NOT NULL,
  entity_type VARCHAR(30),
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_project_activity ON public.project_activity (project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_project_activity_entity ON public.project_activity (entity_id, created_at DESC);

-- ════════════════════════════════════════════════════════════════════════════
-- 4. NOTIFICATIONS, AI AND ANNOUNCEMENTS
-- ════════════════════════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  muted_categories TEXT[] NOT NULL DEFAULT '{}',
  email_categories TEXT[] NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.notification_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id UUID NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  channel VARCHAR(20) NOT NULL CHECK (channel IN ('email')),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (notification_id, channel)
);
CREATE INDEX IF NOT EXISTS idx_notification_deliveries_due ON public.notification_deliveries (status, next_attempt_at);

CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  capability VARCHAR(50) NOT NULL DEFAULT 'copilot_chat',
  title VARCHAR(200) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ai_conversations_user ON public.ai_conversations (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  role VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation ON public.ai_messages (conversation_id, created_at);

CREATE TABLE IF NOT EXISTS public.ai_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  feature VARCHAR(50) NOT NULL,
  provider VARCHAR(30),
  model VARCHAR(100),
  input_tokens INTEGER,
  output_tokens INTEGER,
  latency_ms INTEGER,
  status VARCHAR(20) NOT NULL CHECK (status IN ('success', 'error')),
  error_code VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_user ON public.ai_usage (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON public.ai_usage (created_at DESC);

CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  audience VARCHAR(30) NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'mentors', 'university')),
  university_id UUID REFERENCES public.universities(id) ON DELETE CASCADE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_announcements_active ON public.announcements (is_active, created_at DESC);

-- ════════════════════════════════════════════════════════════════════════════
-- 5. TRANSACTIONAL OPERATIONS
-- Errors use SQLSTATE PTxxx, which both PostgREST and the API error handler map to HTTP xxx.
-- ════════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.ph_create_project(p_owner UUID, p_data JSONB) RETURNS UUID
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_id UUID;
BEGIN
  INSERT INTO projects (owner_id, title, description, status)
    VALUES (p_owner, p_data->>'title', COALESCE(p_data->>'description', ''), p_data->>'status') RETURNING id INTO v_id;
  INSERT INTO project_members (project_id, user_id, role) VALUES (v_id, p_owner, 'leader');
  UPDATE users SET projects_posted = COALESCE(projects_posted, 0) + 1 WHERE id = p_owner;
  RETURN v_id;
END $$;

-- Locks the project row so two concurrent accepts can never exceed max_members.
CREATE OR REPLACE FUNCTION public.ph_add_project_member(p_project UUID, p_user UUID, p_role TEXT, p_title TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_max INTEGER; v_count INTEGER;
BEGIN
  SELECT max_members INTO v_max FROM projects WHERE id = p_project AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project not found' USING ERRCODE = 'PT404'; END IF;
  IF EXISTS (SELECT 1 FROM project_members WHERE project_id = p_project AND user_id = p_user) THEN
    RAISE EXCEPTION 'This person is already a project member' USING ERRCODE = 'PT409';
  END IF;
  IF p_role <> 'mentor' THEN
    SELECT count(*) INTO v_count FROM project_members WHERE project_id = p_project AND role <> 'mentor';
    IF v_count >= v_max THEN RAISE EXCEPTION 'The project team is full' USING ERRCODE = 'PT409'; END IF;
  END IF;
  INSERT INTO project_members (project_id, user_id, role, title) VALUES (p_project, p_user, p_role, p_title);
END $$;

CREATE OR REPLACE FUNCTION public.ph_resolve_application(p_project UUID, p_application UUID, p_reviewer UUID, p_accept BOOLEAN)
RETURNS UUID LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_app project_applications%ROWTYPE;
BEGIN
  SELECT * INTO v_app FROM project_applications WHERE id = p_application AND project_id = p_project FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Application not found' USING ERRCODE = 'PT404'; END IF;
  IF v_app.status <> 'pending' THEN RAISE EXCEPTION 'This application was already %', v_app.status USING ERRCODE = 'PT409'; END IF;
  IF p_accept THEN
    PERFORM ph_add_project_member(p_project, v_app.user_id, 'member', v_app.role);
    UPDATE project_invitations SET status = 'accepted', resolved_at = NOW()
      WHERE project_id = p_project AND invitee_id = v_app.user_id AND status = 'pending';
  END IF;
  UPDATE project_applications SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END,
    reviewed_by = p_reviewer, resolved_at = NOW() WHERE id = p_application;
  RETURN v_app.user_id;
END $$;

CREATE OR REPLACE FUNCTION public.ph_respond_invitation(p_invitation UUID, p_user UUID, p_accept BOOLEAN)
RETURNS TABLE (project_id UUID, invited_by UUID) LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_inv project_invitations%ROWTYPE;
BEGIN
  SELECT * INTO v_inv FROM project_invitations i WHERE i.id = p_invitation AND i.invitee_id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invitation not found' USING ERRCODE = 'PT404'; END IF;
  IF v_inv.status <> 'pending' THEN RAISE EXCEPTION 'This invitation was already %', v_inv.status USING ERRCODE = 'PT409'; END IF;
  IF p_accept THEN
    PERFORM ph_add_project_member(v_inv.project_id, p_user, v_inv.role::text);
    UPDATE project_applications a SET status = 'accepted', resolved_at = NOW()
      WHERE a.project_id = v_inv.project_id AND a.user_id = p_user AND a.status = 'pending';
  END IF;
  UPDATE project_invitations i SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END, resolved_at = NOW()
    WHERE i.id = p_invitation;
  RETURN QUERY SELECT v_inv.project_id, v_inv.invited_by;
END $$;

CREATE OR REPLACE FUNCTION public.ph_transfer_project_leadership(p_project UUID, p_from UUID, p_to UUID)
RETURNS VOID LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  PERFORM 1 FROM projects WHERE id = p_project FOR UPDATE;
  IF NOT EXISTS (SELECT 1 FROM project_members WHERE project_id = p_project AND user_id = p_from AND role = 'leader') THEN
    RAISE EXCEPTION 'Only the project leader can transfer leadership' USING ERRCODE = 'PT403';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM project_members WHERE project_id = p_project AND user_id = p_to AND role IN ('member', 'co_leader')) THEN
    RAISE EXCEPTION 'The new leader must already be a project member' USING ERRCODE = 'PT400';
  END IF;
  UPDATE project_members SET role = 'co_leader' WHERE project_id = p_project AND user_id = p_from;
  UPDATE project_members SET role = 'leader' WHERE project_id = p_project AND user_id = p_to;
  UPDATE projects SET owner_id = p_to, updated_at = NOW() WHERE id = p_project;
END $$;

CREATE OR REPLACE FUNCTION public.ph_remove_project_member(p_project UUID, p_user UUID)
RETURNS VOID LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_role TEXT;
BEGIN
  SELECT role INTO v_role FROM project_members WHERE project_id = p_project AND user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Member not found' USING ERRCODE = 'PT404'; END IF;
  IF v_role = 'leader' THEN
    RAISE EXCEPTION 'Transfer leadership before removing the leader' USING ERRCODE = 'PT409';
  END IF;
  UPDATE tasks SET assigned_to = NULL, version = version + 1, updated_at = NOW() WHERE project_id = p_project AND assigned_to = p_user;
  DELETE FROM project_members WHERE project_id = p_project AND user_id = p_user;
END $$;

-- Team roster operations (existing teams feature)
CREATE OR REPLACE FUNCTION public.ph_add_team_member(p_team UUID, p_user UUID) RETURNS VOID
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_team teams%ROWTYPE; v_count INTEGER;
BEGIN
  SELECT * INTO v_team FROM teams WHERE id = p_team FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Team not found' USING ERRCODE = 'PT404'; END IF;
  IF EXISTS (SELECT 1 FROM team_members WHERE team_id = p_team AND user_id = p_user) THEN
    RAISE EXCEPTION 'User is already a member of this team' USING ERRCODE = 'PT409';
  END IF;
  IF v_team.type <> 'community' AND v_team.category NOT LIKE 'community:%' THEN
    SELECT count(*) INTO v_count FROM team_members WHERE team_id = p_team;
    IF v_count >= COALESCE(v_team.max_size, 5) THEN
      RAISE EXCEPTION 'Team is already at maximum capacity' USING ERRCODE = 'PT409';
    END IF;
  END IF;
  INSERT INTO team_members (team_id, user_id, role) VALUES (p_team, p_user, 'member');
  UPDATE users SET teams_joined = COALESCE(teams_joined, 0) + 1 WHERE id = p_user;
END $$;

CREATE OR REPLACE FUNCTION public.ph_resolve_team_request(p_team UUID, p_request UUID, p_accept BOOLEAN) RETURNS UUID
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_req join_requests%ROWTYPE;
BEGIN
  SELECT * INTO v_req FROM join_requests WHERE id = p_request AND team_id = p_team FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Join request not found' USING ERRCODE = 'PT404'; END IF;
  IF v_req.status <> 'pending' THEN RAISE EXCEPTION 'This request was already %', v_req.status USING ERRCODE = 'PT409'; END IF;
  IF p_accept THEN PERFORM ph_add_team_member(p_team, v_req.user_id); END IF;
  UPDATE join_requests SET status = CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END WHERE id = p_request;
  RETURN v_req.user_id;
END $$;

CREATE OR REPLACE FUNCTION public.ph_transfer_team_leadership(p_team UUID, p_from UUID, p_to UUID) RETURNS VOID
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  PERFORM 1 FROM teams WHERE id = p_team AND leader_id = p_from FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Only the current team leader can transfer leadership' USING ERRCODE = 'PT403'; END IF;
  IF NOT EXISTS (SELECT 1 FROM team_members WHERE team_id = p_team AND user_id = p_to) THEN
    RAISE EXCEPTION 'Target user is not a member of this team' USING ERRCODE = 'PT404';
  END IF;
  UPDATE team_members SET role = 'member' WHERE team_id = p_team AND user_id = p_from;
  UPDATE team_members SET role = 'leader' WHERE team_id = p_team AND user_id = p_to;
  UPDATE teams SET leader_id = p_to WHERE id = p_team;
END $$;

-- Deleting a user cascades to everything they lead, so shared work is handed over first.
-- Leadership goes to the most senior remaining member; work nobody else shares is removed with the account.
CREATE OR REPLACE FUNCTION public.ph_delete_account(p_user UUID) RETURNS VOID
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE r RECORD; v_next UUID;
BEGIN
  PERFORM 1 FROM users WHERE id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account not found' USING ERRCODE = 'PT404'; END IF;
  FOR r IN SELECT id FROM teams WHERE leader_id = p_user FOR UPDATE LOOP
    SELECT user_id INTO v_next FROM team_members WHERE team_id = r.id AND user_id <> p_user ORDER BY joined_at LIMIT 1;
    IF v_next IS NOT NULL THEN
      UPDATE team_members SET role = 'leader' WHERE team_id = r.id AND user_id = v_next;
      UPDATE teams SET leader_id = v_next WHERE id = r.id;
    END IF;
  END LOOP;
  FOR r IN SELECT id FROM projects WHERE owner_id = p_user FOR UPDATE LOOP
    SELECT user_id INTO v_next FROM project_members WHERE project_id = r.id AND user_id <> p_user AND role <> 'mentor'
      ORDER BY (role = 'co_leader') DESC, joined_at LIMIT 1;
    IF v_next IS NOT NULL THEN
      DELETE FROM project_members WHERE project_id = r.id AND user_id = p_user;
      UPDATE project_members SET role = 'leader' WHERE project_id = r.id AND user_id = v_next;
      UPDATE projects SET owner_id = v_next WHERE id = r.id;
    END IF;
  END LOOP;
  DELETE FROM users WHERE id = p_user;
END $$;

CREATE OR REPLACE FUNCTION public.ph_toggle_project_like(p_project UUID, p_user UUID)
RETURNS TABLE (liked BOOLEAN, likes INTEGER) LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_liked BOOLEAN; v_likes INTEGER;
BEGIN
  PERFORM 1 FROM projects WHERE id = p_project AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project not found' USING ERRCODE = 'PT404'; END IF;
  DELETE FROM project_likes l WHERE l.project_id = p_project AND l.user_id = p_user;
  v_liked := NOT FOUND;
  IF v_liked THEN INSERT INTO project_likes (project_id, user_id) VALUES (p_project, p_user); END IF;
  SELECT count(*) INTO v_likes FROM project_likes l WHERE l.project_id = p_project;
  UPDATE projects p SET likes = v_likes WHERE p.id = p_project;
  RETURN QUERY SELECT v_liked, v_likes;
END $$;

CREATE OR REPLACE FUNCTION public.ph_increment_project_views(p_project UUID) RETURNS VOID
LANGUAGE sql SET search_path = public AS $$ UPDATE projects SET views = COALESCE(views, 0) + 1 WHERE id = p_project $$;

-- Rolls an import back without touching records people already rely on.
CREATE OR REPLACE FUNCTION public.ph_rollback_university_import(p_import UUID)
RETURNS TABLE (removed INTEGER, kept INTEGER) LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_removed INTEGER; v_kept INTEGER;
BEGIN
  PERFORM 1 FROM university_imports WHERE id = p_import AND status = 'completed' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Import not found or already rolled back' USING ERRCODE = 'PT409'; END IF;
  DELETE FROM universities u WHERE u.import_id = p_import AND u.verification_status = 'unverified'
    AND NOT EXISTS (SELECT 1 FROM users x WHERE x.university_id = u.id)
    AND NOT EXISTS (SELECT 1 FROM projects x WHERE x.university_id = u.id)
    AND NOT EXISTS (SELECT 1 FROM departments x WHERE x.university_id = u.id)
    AND NOT EXISTS (SELECT 1 FROM university_admins x WHERE x.university_id = u.id);
  GET DIAGNOSTICS v_removed = ROW_COUNT;
  SELECT count(*) INTO v_kept FROM universities WHERE import_id = p_import;
  UPDATE university_imports SET status = 'rolled_back', rolled_back_at = NOW() WHERE id = p_import;
  RETURN QUERY SELECT v_removed, v_kept;
END $$;

CREATE OR REPLACE FUNCTION public.ph_university_countries()
RETURNS TABLE (country_code CHAR(2), country VARCHAR, total BIGINT) LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT u.country_code, min(u.country)::varchar, count(*) FROM universities u WHERE u.status = 'active'
  GROUP BY u.country_code ORDER BY 2
$$;

-- Fan an announcement out in one statement; the unique event key makes retries harmless.
CREATE OR REPLACE FUNCTION public.ph_publish_announcement(p_announcement UUID) RETURNS INTEGER
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_a announcements%ROWTYPE; v_n INTEGER;
BEGIN
  SELECT * INTO v_a FROM announcements WHERE id = p_announcement;
  IF NOT FOUND THEN RAISE EXCEPTION 'Announcement not found' USING ERRCODE = 'PT404'; END IF;
  INSERT INTO notifications (user_id, type, title, message, data, event_key)
    SELECT u.id, 'announcement', v_a.title, v_a.body, jsonb_build_object('announcementId', v_a.id), 'announcement:' || v_a.id
    FROM users u
    WHERE u.is_banned = FALSE
      AND (v_a.audience = 'all' OR (v_a.audience = 'mentors' AND u.role = 'mentor')
        OR (v_a.audience = 'university' AND u.university_id = v_a.university_id))
      AND NOT EXISTS (SELECT 1 FROM notification_preferences np WHERE np.user_id = u.id AND 'announcement' = ANY (np.muted_categories))
    ON CONFLICT (user_id, event_key) DO NOTHING;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END $$;

-- ════════════════════════════════════════════════════════════════════════════
-- 6. ACCESS CONTROL
-- The browser never talks to these tables directly; Express uses service_role.
-- ════════════════════════════════════════════════════════════════════════════
DO $$
DECLARE t TEXT; f REGPROCEDURE;
BEGIN
  FOREACH t IN ARRAY ARRAY['university_sources', 'university_imports', 'universities', 'departments', 'programs',
    'university_admins', 'university_verifications', 'project_members', 'project_applications', 'project_invitations',
    'milestones', 'task_dependencies', 'task_comments', 'project_events', 'project_files', 'project_docs',
    'project_feedback', 'project_activity', 'notification_preferences', 'notification_deliveries',
    'ai_conversations', 'ai_messages', 'ai_usage', 'announcements']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'service_role_all_' || t, t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', 'service_role_all_' || t, t);
  END LOOP;
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname LIKE 'ph\_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

-- Private projects now exist, so the old "everyone can read everything" client policies must go.
DROP POLICY IF EXISTS "authenticated_select_projects" ON public.projects;
CREATE POLICY "authenticated_select_projects" ON public.projects
  FOR SELECT TO authenticated, anon USING (visibility = 'public' AND deleted_at IS NULL AND status <> 'idea');
DROP POLICY IF EXISTS "authenticated_tasks_select" ON public.tasks;
-- These let a client add itself to any team, or post into any room, bypassing the API checks.
DROP POLICY IF EXISTS "authenticated_insert_team_members" ON public.team_members;
DROP POLICY IF EXISTS "authenticated_insert_messages" ON public.messages;
DROP POLICY IF EXISTS "authenticated_update_messages" ON public.messages;
-- Any signed-in Supabase user could read every private attachment and resume.
DROP POLICY IF EXISTS "auth_read_attachments" ON storage.objects;
CREATE POLICY "auth_read_attachments" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'attachments' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "auth_read_resumes" ON storage.objects;
CREATE POLICY "auth_read_resumes" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'resumes' AND (storage.foldername(name))[1] = auth.uid()::text);

COMMIT;

-- Ask PostgREST to pick up the new tables and functions immediately.
NOTIFY pgrst, 'reload schema';
