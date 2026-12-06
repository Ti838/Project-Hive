-- Remove overly broad direct client RLS policies on sensitive tables.
-- Express endpoints access Supabase exclusively with service_role (which bypasses RLS
-- and enforces route-level authorization), so direct anon/authenticated PostgREST access
-- to user records, private messages, call rooms, and friend links must stay restricted.

DROP POLICY IF EXISTS "authenticated_select_users" ON "public"."users";
DROP POLICY IF EXISTS "authenticated_select_own_user" ON "public"."users";
CREATE POLICY "authenticated_select_own_user" ON "public"."users"
  FOR SELECT TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "authenticated_select_conversations" ON "public"."conversations";
DROP POLICY IF EXISTS "authenticated_insert_conversations" ON "public"."conversations";
DROP POLICY IF EXISTS "authenticated_select_messages" ON "public"."messages";

DROP POLICY IF EXISTS "auth_call_sessions" ON "public"."call_sessions";
DROP POLICY IF EXISTS "auth_call_participants" ON "public"."call_participants";

DROP POLICY IF EXISTS "auth_read_friends" ON "public"."friends";
