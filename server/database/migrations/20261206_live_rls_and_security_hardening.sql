-- Live Supabase security, RLS, and performance hardening migration.
-- Verified against live ProjectHive schema (iekfvgjxkmgduxdvkuxf).
-- Safe for Express backend: all backend routes use supabaseAdmin (service_role).

-- 1. Enable RLS on every unprotected public table (0007 / 0013 errors)
ALTER TABLE "public"."friends" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."friend_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."join_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."skills" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."user_sessions" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "auth_read_skills" ON "public"."skills";
CREATE POLICY "auth_read_skills" ON "public"."skills"
  FOR SELECT TO authenticated, anon USING (true);

-- 2. Restrict direct client reads on sensitive tables
DROP POLICY IF EXISTS "authenticated_select_users" ON "public"."users";
DROP POLICY IF EXISTS "authenticated_select_own_user" ON "public"."users";
CREATE POLICY "authenticated_select_own_user" ON "public"."users"
  FOR SELECT TO authenticated USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS "authenticated_update_users" ON "public"."users";
CREATE POLICY "authenticated_update_users" ON "public"."users"
  FOR UPDATE TO authenticated USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "authenticated_select_conversations" ON "public"."conversations";
DROP POLICY IF EXISTS "authenticated_insert_conversations" ON "public"."conversations";
DROP POLICY IF EXISTS "authenticated_select_messages" ON "public"."messages";
DROP POLICY IF EXISTS "read dm_requests" ON "public"."dm_requests";
DROP POLICY IF EXISTS "auth_call_sessions" ON "public"."call_sessions";
DROP POLICY IF EXISTS "auth_call_participants" ON "public"."call_participants";
DROP POLICY IF EXISTS "auth_read_friends" ON "public"."friends";

-- 3. Harden database functions against search_path mutation & direct RPC execution
ALTER FUNCTION "public"."update_updated_at"() SET search_path = public;
REVOKE EXECUTE ON FUNCTION "public"."enforce_user_immutability"() FROM PUBLIC, anon, authenticated;

-- 4. Fix auth_rls_initplan (wrap auth.uid() in SELECT) & duplicate permissive tasks policy
DROP POLICY IF EXISTS "auth_user_settings_all" ON "public"."user_settings";
CREATE POLICY "auth_user_settings_all" ON "public"."user_settings"
  FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "authenticated_insert_teams" ON "public"."teams";
CREATE POLICY "authenticated_insert_teams" ON "public"."teams"
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = leader_id);

DROP POLICY IF EXISTS "authenticated_update_teams" ON "public"."teams";
CREATE POLICY "authenticated_update_teams" ON "public"."teams"
  FOR UPDATE TO authenticated USING ((select auth.uid()) = leader_id) WITH CHECK ((select auth.uid()) = leader_id);

DROP POLICY IF EXISTS "authenticated_delete_teams" ON "public"."teams";
CREATE POLICY "authenticated_delete_teams" ON "public"."teams"
  FOR DELETE TO authenticated USING ((select auth.uid()) = leader_id);

DROP POLICY IF EXISTS "authenticated_insert_team_members" ON "public"."team_members";
CREATE POLICY "authenticated_insert_team_members" ON "public"."team_members"
  FOR INSERT TO authenticated
  WITH CHECK ((select auth.uid()) = user_id OR EXISTS (SELECT 1 FROM "public"."teams" WHERE id = team_id AND leader_id = (select auth.uid())));

DROP POLICY IF EXISTS "authenticated_delete_team_members" ON "public"."team_members";
CREATE POLICY "authenticated_delete_team_members" ON "public"."team_members"
  FOR DELETE TO authenticated
  USING ((select auth.uid()) = user_id OR EXISTS (SELECT 1 FROM "public"."teams" WHERE id = team_id AND leader_id = (select auth.uid())));

DROP POLICY IF EXISTS "authenticated_insert_projects" ON "public"."projects";
CREATE POLICY "authenticated_insert_projects" ON "public"."projects"
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = owner_id);

DROP POLICY IF EXISTS "authenticated_update_projects" ON "public"."projects";
CREATE POLICY "authenticated_update_projects" ON "public"."projects"
  FOR UPDATE TO authenticated USING ((select auth.uid()) = owner_id) WITH CHECK ((select auth.uid()) = owner_id);

DROP POLICY IF EXISTS "authenticated_delete_projects" ON "public"."projects";
CREATE POLICY "authenticated_delete_projects" ON "public"."projects"
  FOR DELETE TO authenticated USING ((select auth.uid()) = owner_id);

DROP POLICY IF EXISTS "authenticated_tasks_modify" ON "public"."tasks";
DROP POLICY IF EXISTS "authenticated_tasks_insert" ON "public"."tasks";
CREATE POLICY "authenticated_tasks_insert" ON "public"."tasks"
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM "public"."projects" WHERE id = project_id AND owner_id = (select auth.uid())));

DROP POLICY IF EXISTS "authenticated_tasks_update" ON "public"."tasks";
CREATE POLICY "authenticated_tasks_update" ON "public"."tasks"
  FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM "public"."projects" WHERE id = project_id AND owner_id = (select auth.uid())))
  WITH CHECK (EXISTS (SELECT 1 FROM "public"."projects" WHERE id = project_id AND owner_id = (select auth.uid())));

DROP POLICY IF EXISTS "authenticated_tasks_delete" ON "public"."tasks";
CREATE POLICY "authenticated_tasks_delete" ON "public"."tasks"
  FOR DELETE TO authenticated
  USING (EXISTS (SELECT 1 FROM "public"."projects" WHERE id = project_id AND owner_id = (select auth.uid())));

DROP POLICY IF EXISTS "authenticated_insert_messages" ON "public"."messages";
CREATE POLICY "authenticated_insert_messages" ON "public"."messages"
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = sender_id);

DROP POLICY IF EXISTS "authenticated_update_messages" ON "public"."messages";
CREATE POLICY "authenticated_update_messages" ON "public"."messages"
  FOR UPDATE TO authenticated USING ((select auth.uid()) = sender_id) WITH CHECK ((select auth.uid()) = sender_id);

DROP POLICY IF EXISTS "authenticated_delete_messages" ON "public"."messages";
CREATE POLICY "authenticated_delete_messages" ON "public"."messages"
  FOR DELETE TO authenticated USING ((select auth.uid()) = sender_id);

DROP POLICY IF EXISTS "authenticated_insert_posts" ON "public"."posts";
CREATE POLICY "authenticated_insert_posts" ON "public"."posts"
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = author_id);

DROP POLICY IF EXISTS "authenticated_update_posts" ON "public"."posts";
CREATE POLICY "authenticated_update_posts" ON "public"."posts"
  FOR UPDATE TO authenticated USING ((select auth.uid()) = author_id) WITH CHECK ((select auth.uid()) = author_id);

DROP POLICY IF EXISTS "authenticated_delete_posts" ON "public"."posts";
CREATE POLICY "authenticated_delete_posts" ON "public"."posts"
  FOR DELETE TO authenticated USING ((select auth.uid()) = author_id);

DROP POLICY IF EXISTS "authenticated_insert_post_comments" ON "public"."post_comments";
CREATE POLICY "authenticated_insert_post_comments" ON "public"."post_comments"
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = author_id);

DROP POLICY IF EXISTS "auth_notifications_all" ON "public"."notifications";
CREATE POLICY "auth_notifications_all" ON "public"."notifications"
  FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_select_own_support_tickets" ON "public"."support_tickets";
CREATE POLICY "user_select_own_support_tickets" ON "public"."support_tickets"
  FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_insert_own_support_tickets" ON "public"."support_tickets";
CREATE POLICY "user_insert_own_support_tickets" ON "public"."support_tickets"
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_update_own_support_tickets" ON "public"."support_tickets";
CREATE POLICY "user_update_own_support_tickets" ON "public"."support_tickets"
  FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "users_manage_own_pins" ON "public"."conversation_pins";
DROP POLICY IF EXISTS "auth_manage_pins" ON "public"."conversation_pins";
CREATE POLICY "users_manage_own_pins" ON "public"."conversation_pins"
  FOR ALL TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "users_create_reports" ON "public"."content_reports";
DROP POLICY IF EXISTS "auth_create_reports" ON "public"."content_reports";
CREATE POLICY "users_create_reports" ON "public"."content_reports"
  FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = reporter_id);
