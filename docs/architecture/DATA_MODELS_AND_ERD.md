# ProjectHive Database Schema & RLS Status

> **Source of truth:** [`server/database/schema.sql`](../../server/database/schema.sql)
> **Scope:** Repository schema definitions only. This document does not certify that a deployed Supabase database matches them.

## Schema overview

The schema defines 35 tables in the `public` schema. The diagram below shows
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
    users ||--o{ call_sessions : host_id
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
    users o|--o{ notifications : actor_id
    users ||--o{ support_tickets : user_id
    users ||--o{ content_reports : reporter_id
    users ||--o{ user_strikes : user_id
    users o|--o{ user_strikes : admin_id
    users o|--o{ admin_audit_logs : admin_id
```

## Table inventory

| Domain | Tables |
| :--- | :--- |
| Identity and platform | `users`, `user_settings`, `user_sessions`, `system_flags` |
| Teams and projects | `teams`, `team_members`, `join_requests`, `projects`, `project_likes`, `saved_projects`, `tasks` |
| Messaging and calls | `conversations`, `messages`, `message_reactions`, `conversation_pins`, `dm_requests`, `call_sessions`, `call_participants` |
| Feed and discovery | `posts`, `post_comments`, `post_reactions`, `saved_posts`, `friends`, `friend_requests`, `follows`, `blocks`, `stories`, `story_views`, `skills`, `skill_endorsements` |
| Operations and moderation | `notifications`, `support_tickets`, `content_reports`, `user_strikes`, `admin_audit_logs` |

## Row-level security

- The schema explicitly enables RLS on all 35 public table definitions. A
  backend unit test checks this source-level invariant.
- That check verifies RLS enablement and source guards on sensitive client
  policies; it does not verify live database grants or runtime behavior.
- Backend database access uses the Supabase service-role client, which bypasses
  RLS. Server-side authentication and authorization checks therefore remain
  essential; RLS must not be presented as the only access-control layer.
- `user_sessions` contains device and session metadata. Direct anon and
  authenticated access is not intended; the schema and the
  [`20261206_enable_user_sessions_rls.sql`](../../server/database/migrations/20261206_enable_user_sessions_rls.sql)
  migration enable RLS without adding client policies.
- [`20261206_harden_client_rls_policies.sql`](../../server/database/migrations/20261206_harden_client_rls_policies.sql)
  and `schema.sql` drop permissive `anon` / `USING (true)` client policies on
  `users` (scoped to `auth.uid() = id` for `authenticated`), `conversations`,
  `messages`, `call_sessions`, `call_participants`, and `friends`. Public
  discovery tables (`teams`, `team_members`, `projects`, `tasks`, `posts`,
  `post_comments`, `system_flags`, `skills`, and active `stories`) retain
  read policies in `schema.sql`.
- No production database was changed or inspected during this repository work.
  Apply targeted migrations only through the approved database change
  process, then verify the deployed policy state.

## Known schema vs. controller drift (unverified against live DB)

Static source inspection shows column-name differences between `schema.sql`
and several backend controllers (no live Supabase instance was inspected to
confirm which schema revision runs in production):

- `friends`: `schema.sql` defines `(user1_id, user2_id)`, while
  `server/controllers/friends.graph.controller.js` queries `user_id` and
  `friend_id`.
- `friend_requests`: `schema.sql` defines `(sender_id, receiver_id)`, while
  `server/controllers/friends.requests.controller.js` queries `from_user_id`
  and `to_user_id`.
- `call_sessions`: `schema.sql` defines `(room_name, host_id, type)`, while
  `server/controllers/calls.controller.js` queries `initiator_id`,
  `recipient_id`, `call_type`, and `team_id`.

Do not run `schema.sql` blindly against a live environment before reconciling
these columns against the deployed schema.

## Safe schema operations

`schema.sql` is a bootstrap and compatibility script, not a migration runner.
Do not paste the whole file into an existing or production database without
review, a backup, and a tested rollout plan. Future database changes should use
small, ordered, idempotent migrations and be tested against a dedicated
Supabase test project.

The schema does not seed a fixed administrator account. Configure `ADMIN_EMAIL`
and `ADMIN_PASSWORD` outside version control, register the account using the
configured email, and verify the resulting role before using the admin console.
