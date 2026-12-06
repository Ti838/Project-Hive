# ProjectHive Database Schema & RLS Status

> **Source of truth:** [`server/database/schema.sql`](../../server/database/schema.sql) and live Supabase project `ProjectHive` (`iekfvgjxkmgduxdvkuxf`)  
> **Scope:** Schema definitions verified against live production PostgreSQL metadata on 2026-12-06 via Supabase CLI (`db query` / `db advisors`).

## Schema overview

The schema defines 36 tables in the `public` schema. The diagram below shows
selected foreign-key relationships; it is not an exhaustive column-level ERD.
For exact columns, constraints, indexes, policies, and triggers, use the SQL
source as authoritative.

```mermaid
erDiagram
    users ||--|| user_settings : user_id
    users ||--o{ user_sessions : user_id
    users ||--o{ teams : leader_id
    users ||--o{ team_members : user_id
    teams ||--o{ team_members : team_id
    users ||--o{ join_requests : user_id
    teams ||--o{ join_requests : team_id
    users ||--o{ projects : owner_id
    teams o|--o{ projects : team_id
    projects ||--o{ tasks : project_id
    users o|--o{ tasks : assigned_to
    conversations ||--o{ messages : conversation_id
    users ||--o{ messages : sender_id
    messages ||--o{ message_reactions : message_id
    users ||--o{ message_reactions : user_id
    users ||--o{ call_sessions : initiator_id
    users o|--o{ call_sessions : recipient_id
    teams o|--o{ call_sessions : team_id
    call_sessions ||--o{ call_participants : call_id
    users ||--o{ call_participants : user_id
    users ||--o{ posts : author_id
    posts ||--o{ post_comments : post_id
    users ||--o{ post_comments : author_id
    post_comments o|--o{ post_comments : parent_comment_id
    posts ||--o{ post_reactions : post_id
    users ||--o{ post_reactions : user_id
    posts ||--o{ saved_posts : post_id
    users ||--o{ saved_posts : user_id
    users ||--o{ notifications : user_id
    users ||--o{ support_tickets : user_id
    users ||--o{ content_reports : reporter_id
    users ||--o{ user_strikes : user_id
    users o|--o{ user_strikes : admin_id
    users o|--o{ admin_audit_logs : admin_id
```

## Table inventory

| Domain | Tables |
| :--- | :--- |
| Identity and platform | `users`, `user_settings`, `user_sessions`, `system_flags`, `system_configuration` |
| Teams and projects | `teams`, `team_members`, `join_requests`, `projects`, `project_likes`, `saved_projects`, `tasks` |
| Messaging and calls | `conversations`, `messages`, `message_reactions`, `conversation_pins`, `dm_requests`, `call_sessions`, `call_participants` |
| Feed and discovery | `posts`, `post_comments`, `post_reactions`, `saved_posts`, `friends`, `friend_requests`, `follows`, `blocks`, `stories`, `story_views`, `skills`, `skill_endorsements` |
| Operations and moderation | `notifications`, `support_tickets`, `content_reports`, `user_strikes`, `admin_audit_logs` |

## Row-level security

- Live inspection and migration ([`20261206_live_rls_and_security_hardening.sql`](../../server/database/migrations/20261206_live_rls_and_security_hardening.sql)) enabled RLS across all **36** public tables on `ProjectHive` (`iekfvgjxkmgduxdvkuxf`), including previously unprotected `friends`, `friend_requests`, `join_requests`, and `skills`.
- Unit tests in `server/test/unit/security.test.js` guard `schema.sql` RLS enablement and client-policy restrictions in source.
- Backend database access uses the Supabase service-role client, which bypasses RLS. Server-side authentication and authorization checks therefore remain essential; RLS must not be presented as the only access-control layer.
- `user_sessions` contains device and session metadata. Direct anon and authenticated access is disabled via RLS without client policies (`20261206_enable_user_sessions_rls.sql`).
- [`20261206_live_rls_and_security_hardening.sql`](../../server/database/migrations/20261206_live_rls_and_security_hardening.sql) removed broad `anon` / `USING (true)` client policies on `users` (scoped to `(select auth.uid()) = id`), `conversations`, `messages`, `dm_requests`, `call_sessions`, `call_participants`, and `friends`; locked down `enforce_user_immutability()` RPC execution; fixed `update_updated_at()` `search_path`; and wrapped `auth.uid()` in `(select auth.uid())` across policies.
- Post-migration `supabase db advisors --remote=iekfvgjxkmgduxdvkuxf` returned **0 security/performance SQL errors or warnings**, leaving only the Supabase Auth dashboard setting `auth_leaked_password_protection`.

## Reconciled live schema alignment

Live `information_schema.columns` inspection on `iekfvgjxkmgduxdvkuxf` confirmed the backend controllers match the live database (`friends` uses `user_id, friend_id`; `friend_requests` uses `from_user_id, to_user_id`; `call_sessions` uses `initiator_id, recipient_id, call_type, team_id`; `dm_requests` uses `from_user_id, to_user_id, room_id, status`; `system_configuration` is present). `schema.sql` has been updated to match these live table definitions.

## Safe schema operations

`schema.sql` is a bootstrap and compatibility script, not a migration runner.
Do not paste the whole file into an existing or production database without
review, a backup, and a tested rollout plan. Future database changes should use
small, ordered, idempotent migrations and be tested against a dedicated
Supabase test project.

The schema does not seed a fixed administrator account. Configure `ADMIN_EMAIL`
and `ADMIN_PASSWORD` outside version control, register the account using the
configured email, and verify the resulting role before using the admin console.
