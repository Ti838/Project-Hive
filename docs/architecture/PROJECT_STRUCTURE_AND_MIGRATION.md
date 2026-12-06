# ProjectHive — Project Structure & Architecture Migration

> **Status:** Proposed target architecture; implementation must proceed incrementally.
> This document distinguishes observed repository state from the target. It does not
> certify that every documented feature or production integration currently works.

## 1. Verified Repository Baseline

- The frontend is a Next.js App Router application using TypeScript, React, and
  feature-oriented component directories.
- The frontend build completed and generated 41 routes. The `src/app` inventory
  contains 44 TypeScript route/layout/error files.
- The backend is an Express 4 ESM application. It already has route, controller,
  service, middleware, and configuration directories.
- `server/config/db.js` connects to Supabase. `server/database/schema.sql`
  contains 35 `CREATE TABLE` statements.
- Messaging and profile UI have initial feature boundaries: messages now delegates
  socket events and voice recording to messaging hooks, while profile actions,
  uploads, identity, tabs, and loading states have separate modules. These are
  incremental refactors, not a complete frontend architecture migration.
- The admin HTTP handlers are split across domain-specific controller modules;
  `admin.controller.js` remains a compatibility re-export boundary for existing
  route and application imports.
- The user HTTP handlers are split across `users.profile.controller.js`,
  `users.discovery.controller.js`, `users.skills.controller.js`,
  `users.account.controller.js`, and `users.shared.js`, with
  `users.controller.js` preserved as a compatibility re-export facade.
- The feed/posts HTTP handlers are split across `posts.feed.controller.js`,
  `posts.engagement.controller.js`, `posts.metadata.controller.js`, and
  `posts.shared.js`, with `posts.controller.js` preserved as a compatibility
  re-export facade.
- Authentication handlers are split across `auth.local.controller.js`,
  `auth.password.controller.js`, `auth.oauth.controller.js`, and
  `auth.shared.js` behind `auth.controller.js`; AI provider cascade and
  capability prompts live in `ai.providers.js` and `ai.capabilities.js` behind
  `ai.controller.js`.
- Messaging, social graph, and squad handlers are split across domain modules
  (`messages.conversations.controller.js`, `messages.direct.controller.js`,
  `messages.shared.js`; `friends.graph.controller.js`,
  `friends.requests.controller.js`, `friends.social.controller.js`;
  `teams.crud.controller.js`, `teams.membership.controller.js`, `teams.shared.js`)
  behind compatibility facades (`messages.controller.js`,
  `friends.controller.js`, `teams.controller.js`).
- Shared frontend domain types (`src/types/{user,team,messaging,feed,ai,github,admin}.ts`)
  and the shared API transport/client modules (`src/lib/api-client/*`) are
  split by domain behind compatibility barrels (`src/types/index.ts`,
  `src/lib/api.ts`).
- Team workspace (`src/app/(app)/teams/[id]/page.tsx`) and user settings
  (`src/app/(app)/settings/page.tsx`) delegate tab/drawer views to modular
  components under `src/features/teams/components/` and
  `src/features/settings/components/`.
- Landing hero (`src/components/landing/Hero.tsx`) delegates its 4-stage
  workspace preview to `src/components/landing/HeroWorkspacePreview.tsx`, and
  registration (`src/app/register/page.tsx`) composes components under
  `src/features/auth/components/`.
- Student discovery (`src/app/(app)/people/page.tsx`) and social feed
  (`src/app/(app)/feed/page.tsx`) delegate filtering, relationship sync,
  stories, and post state to `src/features/people/` and `src/features/feed/`.
- Teams directory (`src/app/(app)/teams/page.tsx`) extracts its directory card to
  `src/features/teams/components/TeamHubCard.tsx`; project showcase
  (`src/app/(app)/projects/page.tsx`) extracts `ProjectShowcaseCard.tsx` and
  `ProjectSubmitModal.tsx` under `src/features/projects/components/`; and user
  security settings (`src/components/settings/UserSecurityCenter.tsx`) extracts
  2FA/deletion dialogs to `src/features/settings/components/SecurityModals.tsx`.
- Domain feature modules, shared API clients, shared TypeScript type files, and
  backend controllers include concise single-line top purpose comments for fast
  codebase navigation.
- Remaining single-purpose route files (such as `admin/page.tsx`) can be split
  incrementally only when new feature complexity warrants it.

## 2. Architecture Decisions

### ADR-001: Use a modular monolith

Keep one frontend application and one backend application, with explicit domain
modules. Do not split services or add infrastructure until measured scaling or
reliability needs justify the operational cost.

### ADR-002: Preserve the deployed stack during structural refactoring

Keep Next.js App Router and TypeScript on the frontend, and Express ESM JavaScript
on the backend for the first migration. A backend TypeScript migration, framework
upgrade, or database replacement requires a separate proposal, tests, and rollout
plan.

### ADR-003: Migrate one vertical feature at a time

Each change must preserve current route URLs and API behavior unless a versioned,
tested change is explicitly approved. Move a feature's UI, request validation,
business logic, and persistence boundary together where practical.

### ADR-004: Keep authorization server-authoritative

Frontend route guards are for user experience only. The backend must enforce
authentication, authorization, input validation, and resource ownership for every
protected operation. Database policies must be verified against the actual schema
and access path before documentation claims full RLS coverage.

### ADR-005: Keep comments meaningful

Use names, types, tests, and module boundaries to explain ordinary code. Add
comments only for non-obvious business rules, security invariants, lifecycle
constraints, or external-service behavior.

## 3. Target Frontend Structure

Next.js owns URL routing and layouts in `src/app`. Route files should compose
feature screens and shared layout rather than contain a complete feature
implementation.

```text
frontend/src/
  app/                         # Next.js routes, layouts, loading/error boundaries
  features/
    auth/
      api/
      components/
      hooks/
      schemas/
      types.ts
    teams/
    projects/
    messaging/
    calls/
    feed/
    people/
    admin/
  components/
    ui/                        # Accessible, domain-neutral primitives
    layout/
    brand/
  lib/
    api/                       # Shared transport, auth headers, error mapping
    config/                    # Validated public/runtime configuration
    utils/
  stores/                      # App-wide state only; domain state stays local
  types/                       # Shared cross-feature contracts
```

### Frontend boundary rules

1. `app/` may import feature entry points and shared layout; feature modules must
   not import from route files.
2. `components/ui` contains reusable primitives, not business workflows.
3. API transport concerns belong in the shared client; endpoint calls and
   feature-specific response types belong with their feature.
4. Avoid a global store for state used by only one screen or feature.
5. Split a large page when it has multiple independent responsibilities; do not
   split files mechanically just to satisfy an arbitrary line limit.

## 4. Target Backend Structure

Keep the current Express application entry points stable while modules are moved.
Only introduce a `src/` boundary after Render, test, and start commands are updated
and verified together.

```text
server/
  server.js                    # Process startup, sockets, graceful shutdown
  app.js                       # Express app and middleware composition
  config/                      # Validated environment and provider clients
  middleware/                  # Authentication, authorization, validation, errors
  modules/
    auth/
      auth.routes.js
      auth.controller.js
      auth.service.js
      auth.repository.js
      auth.schemas.js
    users/
    teams/
    projects/
    messaging/
    notifications/
    feed/
    admin/
    ai/
    calls/
    github/
    support/
  realtime/                    # Socket.IO lifecycle and event contracts
  integrations/                # Supabase, LiveKit, AI, email, GitHub adapters
  shared/
    errors/
    logging/
    validation/
  database/
    migrations/
    schema.sql
  test/
    unit/
    integration/
    contracts/
```

### Backend boundary rules

1. Routes define HTTP paths and middleware; controllers translate HTTP input and
   output; services own use cases; repositories own persistence queries.
2. A module must not reach into another module's repository. Share a service
   contract or a narrowly scoped integration instead.
3. External providers are called through adapters, so tests can substitute
   controlled fakes without connecting to production.
4. Keep API paths and response shapes compatible until contract tests cover the
   replacement. Publish breaking changes deliberately.
5. Keep Socket.IO event names and payloads versioned/documented as contracts.

## 5. System Context

```mermaid
flowchart LR
    Browser["Browser"]
    Frontend["Next.js App Router<br/>UI and route composition"]
    Backend["Express modular monolith<br/>REST, auth, business rules"]
    Realtime["Socket.IO<br/>events and presence"]
    Database[("Supabase PostgreSQL<br/>schema and access policies")]
    Media["LiveKit Cloud<br/>audio/video media"]
    Providers["AI, email, and GitHub providers"]

    Browser --> Frontend
    Frontend -->|"HTTPS API"| Backend
    Browser <-->|"WebSocket"| Realtime
    Backend --> Realtime
    Backend --> Database
    Backend --> Media
    Browser <-->|"WebRTC"| Media
    Backend --> Providers
```

This diagram is a target boundary map, not proof that each edge is currently
configured or healthy in production. Phase 0 found that the public frontend
responded successfully, while backend health probes did not return within the
check window.

## 6. Naming and File Conventions

- Keep Next.js special filenames (`page.tsx`, `layout.tsx`, `loading.tsx`,
  `error.tsx`) unchanged.
- Use PascalCase for React component files and component symbols.
- Use camelCase for hooks, utilities, services, and ordinary functions; hooks
  retain the `use` prefix.
- Name backend files by domain and responsibility, such as
  `teams.routes.js`, `teams.controller.js`, and `teams.service.js`.
- Put shared types at the narrowest boundary that owns them; promote them to
  `src/types` only when multiple features genuinely share the contract.
- Avoid generic names such as `helpers.ts`, `common.js`, or `manager.js` when a
  domain-specific name is clearer.

## 7. Migration Order and Safety Gates

1. Reconcile current-state documentation, package/runtime versions, environment
   requirements, and production service status.
2. Establish independent frontend and backend lint/type/test/build gates.
3. Choose one low-risk vertical slice and document its current behavior and
   API/data contracts.
4. Move that slice into the target boundaries without changing URL or behavior.
5. Add unit, contract, and end-to-end coverage before migrating the next slice.
6. Migrate authentication and authorization-sensitive features only after the
   test environment can exercise them safely.
7. Update diagrams and operating documentation in the same change as the
   corresponding architecture change.
8. Roll out to staging, run smoke tests, and verify rollback before production.

## 8. Documentation Reconciliation Items

The following are known mismatches to resolve before treating existing
documentation as an operational source of truth:

- The root `README.md` and academic system manual previously described Express 5,
  while `server/package.json` specifies Express 4.x; those documents are now
  corrected.
- The root and frontend Next.js versions and `eslint-config-next` were aligned
  to 16.4.5 on 2026-12-06. Root and frontend clean installs and a frontend
  production build passed on that date.
- `docs/api/API_REFERENCE.md` and `docs/api/WEBSOCKET_EVENTS.md` were reconciled
  against `server/routes/*.js`, `server/controllers/*.js`, `server/server.js`,
  and `server/services/socket.service.js`; legacy frontend callers still expect
  endpoint-specific JSON shapes rather than a uniform envelope.
- `docs/PROJECTHIVE_MASTER_ROADMAP.md` and `docs/security/AUDIT_REPORT.md` now
  track verified local test/lint/build/audit checks separately from unverified
  production, integration-database, and legal claims.

Resolve each mismatch from source code, deployed configuration, and tests; do not
silently choose whichever document appears newest.
