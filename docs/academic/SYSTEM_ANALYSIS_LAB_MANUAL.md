# ProjectHive — System Analysis & Design Lab Brief

> **Evidence snapshot:** 2026-12-06. This is an academic overview of the
> repository, not a penetration-test report, legal opinion, or production
> readiness certification. A route or component in source does not prove its
> complete user journey or external service is working in production.

## 1. Project overview

ProjectHive is a web application intended to bring student discovery, team
collaboration, project tracking, messaging, and related workflows into one
platform. The product goal is to reduce tool fragmentation during academic
projects. Claims about improved outcomes or eliminating free-riding require
user research and must not be presented as measured results.

## 2. Verified technology snapshot

| Layer | Repository implementation |
| :--- | :--- |
| Web client | Next.js 16.4.5, React 19.2.8, TypeScript |
| Styling | Tailwind CSS 4 and project styles |
| API | Node.js 18+, Express 4 |
| Realtime | Socket.IO |
| Persistence | Supabase PostgreSQL |
| Authentication | JWT and bcryptjs |
| Optional integrations | LiveKit, SMTP email, configured AI providers, and VUI Labs voice translation |

Version numbers come from the checked-in package manifests. Optional services
need valid deployment configuration and were not all exercised in this
verification.

## 3. System context

```mermaid
flowchart LR
    Student["Student / Admin browser"]
    Web["Next.js application"]
    API["Express API and Socket.IO"]
    DB[("Supabase PostgreSQL")]
    Providers["Optional email, AI, and LiveKit services"]

    Student --> Web
    Web -->|HTTP and realtime events| API
    API --> DB
    API --> Providers
    Student -.->|Media connection when configured| Providers
```

The backend owns protected database operations. For the actual public tables,
foreign keys, and source-level RLS state, see the
[`Database Schema & RLS Status`](../architecture/DATA_MODELS_AND_ERD.md).

## 4. Route inventory

The local production build on the evidence date emitted 41 route outputs,
including static icon outputs and dynamic routes. This is a build inventory,
not a count of completed or end-to-end-tested features. Main route groups
include:

- Public and account: `/`, `/login`, `/register`, `/forgot-password`,
  `/reset-password`, `/verify-email`, `/terms`, `/privacy`
- Collaboration: `/dashboard`, `/teams`, `/teams/[id]`, `/teams/create`,
  `/projects`, `/projects/[id]/development`, `/messages`, `/feed`,
  `/people`, `/friends`, `/notifications`, `/profile`, `/settings`
- Other application areas: `/generator`, `/help`, `/saved`, `/showcase`
- Administration: `/admin` and its dashboard, users, teams, projects,
  moderation, support, audit, security, and system routes

Check the current build output before using this inventory in a presentation.

## 5. Data and security boundaries

- The checked-in schema defines 36 tables in `public` and enables RLS on each
  table definition. This is a source-level invariant only; it does not prove
  deployed policy correctness or row isolation.
- The backend uses a Supabase service-role client, which bypasses RLS.
  Authorization must therefore also be enforced in API middleware and
  controllers.
- Admin middleware verifies a signed token and checks the account's live
  database role. The accepted roles are `admin` and `super_admin`.
- The schema does not seed a fixed administrator. Registration with the
  configured `ADMIN_EMAIL` assigns the `admin` role; the deployment must
  protect the corresponding environment values.
- Production database state, external provider credentials, and full
  authorization behavior have not been independently verified.

## 6. Local verification snapshot

| Check | Result | What it does not establish |
| :--- | :--- | :--- |
| Backend unit tests | 6 passed | No live database or provider integration |
| Backend ESLint | 0 errors, 74 warnings | Warnings remain and are not an acceptance test |
| Frontend production build | Passed; Next.js listed 41 route outputs | No browser automation, accessibility audit, or device matrix |
| Frontend TypeScript | Passed as part of the production build | No runtime correctness guarantee |
| Changed frontend files lint | 0 errors, 1 hook-dependency warning | Warning requires review before claiming a clean lint result |
| Public endpoint probe | Frontend returned HTTP 200 once; backend root and `/api` probes timed out once | Not a monitoring history or proof of service outage |

The security ledger records outstanding checks in
[`AUDIT_REPORT.md`](../security/AUDIT_REPORT.md). Dependency audit results
should be refreshed after dependency changes and before release.

## 7. Requirements to validate

Treat these as project goals, not verified guarantees:

1. Users can register, authenticate, recover access, and revoke sessions.
2. Team membership and ownership checks prevent unauthorized project actions.
3. Messaging and notifications behave correctly across reconnects and multiple
   devices.
4. Video and AI integrations fail clearly when provider configuration or
   service availability is missing.
5. Administrative actions are authorized, auditable, and tested against
   current database roles.
6. Privacy notices and terms accurately describe collected data and its use.

Required follow-up includes isolated database integration tests, browser
end-to-end coverage, accessibility review, dependency advisory triage,
provider health checks, and legal review of privacy and terms language.

## 8. Presentation notes

Use the actual running application for a live demonstration and describe only
flows that work during rehearsal. Do not claim 100% uptime, zero-trust
isolation, measured latency, complete legal compliance, or production
readiness without independent evidence.

**English summary:** “ProjectHive is a student collaboration web application
built with Next.js, Express, Socket.IO, and Supabase. The local build and
focused backend tests pass, while database integration, external services,
legal review, and production health still need separate verification.”

**বাংলা সারাংশ:** “ProjectHive হলো শিক্ষার্থীদের সহযোগিতার জন্য তৈরি একটি
ওয়েব অ্যাপ, যার প্রযুক্তির মধ্যে Next.js, Express, Socket.IO এবং Supabase
রয়েছে। লোকাল build ও backend-এর focused test পাস করেছে; তবে database
integration, বাইরের service, legal review এবং production health আলাদাভাবে
যাচাই করা এখনো বাকি।”
