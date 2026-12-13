# ProjectHive Technology Stack

> This reference describes the checked-in application and its expected runtime
> dependencies. It does not certify external accounts, production deployment,
> uptime, or provider configuration.

## Architecture

```mermaid
flowchart LR
    Browser["Browser"]
    Web["Next.js App Router<br/>React + TypeScript"]
    API["Express API<br/>Socket.IO"]
    DB[("Supabase PostgreSQL")]
    Video["LiveKit"]
    AI["Configured AI provider(s)"]
    Mail["Configured SMTP provider"]
    Luna["VUI Labs live interpretation"]

    Browser --> Web
    Web -->|HTTP / Socket.IO| API
    API --> DB
    Browser <-->|WebRTC| Video
    API --> AI
    API --> Mail
    API -.-> Luna
```

The browser application and API are separate runtime projects. Their local
development, build, and test commands are documented below. Production
connectivity depends on environment configuration and provider availability.

## Runtime components

| Layer | Technology | Repository evidence / responsibility |
| :--- | :--- | :--- |
| Web application | Next.js 16.4.5, React 19.2.8, TypeScript | App Router pages and layouts in `frontend/src/app`; feature modules under `frontend/src/features` |
| UI styling | Tailwind CSS 4 and project CSS | Frontend dependencies and stylesheets |
| API | Node.js 18+, Express 4 | REST routes, middleware, and controllers under `server/` |
| Realtime | Socket.IO 4.x | Messaging and presence transport between web client and API |
| Database | Supabase PostgreSQL | SQL schema in `server/database/schema.sql`; server-side Supabase clients in `server/config` |
| Authentication | JWT and bcryptjs | Token and password handling in backend utilities/controllers |
| Video | LiveKit client and server SDK | Browser calling integration; requires configured LiveKit credentials |
| Email | Nodemailer / SMTP | Backend mail delivery; requires a configured SMTP provider |
| AI | Google Generative AI SDK | Backend AI integration; model access requires provider credentials |

Dependency versions are recorded in the root, frontend, and server package
manifests and lockfiles. The application may use other optional integrations;
verify their implementation and configuration before describing them as
available in a particular deployment.

## Source layout

```text
frontend/
  src/app/              Route entry points and layouts
  src/features/         Feature-oriented UI and behavior
  src/components/       Shared presentation components
  public/               Static assets
server/
  config/               Database and provider clients
  controllers/          HTTP request handlers
  middleware/           Authentication and request middleware
  routes/               API route registration
  services/             Shared backend services
  database/             Schema and targeted migrations
  test/                 Isolated unit tests
docs/                   Architecture, setup, and project references
```

The tree is an overview, not an exhaustive listing. Follow the source tree when
adding new code; keep route files focused and place reusable feature behavior
with its owning feature.

## Local development and checks

From the repository root:

```powershell
npm ci
npm --prefix frontend ci
npm --prefix frontend run dev
```

Run the API in a second terminal:

```powershell
npm --prefix server ci
npm --prefix server run dev
```

The root `postinstall` also installs server dependencies. If dependencies are
already installed, use the relevant package command rather than reinstalling
everything.

Available verification commands:

```powershell
npm --prefix frontend run build
npm --prefix frontend exec -- tsc --noEmit
npm --prefix server test
npm --prefix server run lint
```

The backend integration suite is separate and requires an isolated test
database. Never point it at production.

## Configuration and secrets

Configure required values through local environment files or the hosting
provider's secret manager. Keep real values out of source control, screenshots,
documentation, and logs. At minimum, deployments may require:

- Supabase project URL and server-side keys
- JWT signing configuration
- `ADMIN_EMAIL` and `ADMIN_PASSWORD`
- AI provider credentials
- SMTP credentials
- LiveKit server URL and API credentials
- `LUNA_API_KEY` and optional `LUNA_WS_URL` for voice/call translation
- Frontend API origin and any public provider configuration

Use the variable names expected by the code and validate configuration at
startup. The admin account must be registered with the configured
`ADMIN_EMAIL`; registration matching that address assigns the `admin` role,
which the API then checks against the database. Do not use shared or
placeholder values in a live deployment.

## Database and security notes

The repository schema defines 36 public tables and enables RLS on each table
definition. This source-level check is not proof of deployed policy correctness
or data isolation. Backend service-role access bypasses RLS, so authorization
must also be enforced in server routes and controllers.

`server/database/schema.sql` is not a production migration runner. Review and
apply targeted migrations through an approved staging/production process, then
verify the deployed database state independently.

## Deployment status

Deployment URLs and provider names may be listed elsewhere in the repository,
but this document does not assert that they are currently healthy. On
2026-12-06, a probe from the development environment received HTTP 200 from the
frontend homepage; backend root and `/api` probes timed out after 15 seconds.
This limited observation is not a production availability assessment.
