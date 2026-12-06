-- user_sessions contains device and session metadata and is accessed through the
-- backend service-role client. No direct anon/authenticated policies are granted.
ALTER TABLE "public"."user_sessions" ENABLE ROW LEVEL SECURITY;
