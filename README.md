<p align="center">
  <img src="frontend/public/logo.png" width="130" alt="ProjectHive Logo" />
  &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://bita-studio.vercel.app/" target="_blank">
    <img src="frontend/public/bita-logo.png" width="90" alt="BITA Logo" />
  </a>
</p>

<h1 align="center">ProjectHive </h1>

<p align="center">
  <strong>A Flagship Product of <a href="https://bita-studio.vercel.app/" target="_blank">BITA</a></strong><br />
  <em>The Next-Generation University Project Incubation, Teammate Discovery & Real-Time Collaboration Ecosystem</em>
</p>

<p align="center">
  <a href="https://bita-studio.vercel.app/"><img src="https://img.shields.io/badge/Organization-BITA-0066FF?style=for-the-badge&logo=vercel&logoColor=white" alt="BITA Official Website" /></a>
  <a href="https://projecthive-bd.vercel.app"><img src="https://img.shields.io/badge/Frontend-Next.js%2016%20App%20Router-black?style=for-the-badge&logo=nextdotjs" alt="Next.js 16" /></a>
  <a href="https://react.dev"><img src="https://img.shields.io/badge/React-19.2.8-61DAFB?style=for-the-badge&logo=react" alt="React 19.2.8" /></a>
  <a href="https://projecthive-backend.onrender.com"><img src="https://img.shields.io/badge/Backend-Node.js%20%2B%20Express-46E3B7?style=for-the-badge&logo=node.js" alt="Node.js Express" /></a>
  <a href="https://supabase.com"><img src="https://img.shields.io/badge/Database-Supabase%20PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase" alt="Supabase PostgreSQL" /></a>
  <a href="https://socket.io"><img src="https://img.shields.io/badge/Realtime-Socket.IO%204.x-010101?style=for-the-badge&logo=socketdotio" alt="Socket.IO" /></a>
  <a href="https://livekit.io"><img src="https://img.shields.io/badge/SFU%20Calling-LiveKit%20Cloud-2088FF?style=for-the-badge&logo=webrtc" alt="LiveKit Cloud SFU" /></a>
  <a href="https://groq.com"><img src="https://img.shields.io/badge/AI%20Engine-Groq%20%2B%20Gemini-F55036?style=for-the-badge&logo=openai" alt="Cascading AI" /></a>
    <a href="https://www.vuilabs.ai/"><img src="https://img.shields.io/badge/Voice%20Translation-VUI%20Labs-7C3AED?style=for-the-badge" alt="VUI Labs Translation" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge" alt="MIT License" /></a>
</p>

---

## 📑 Table of Contents
1. [Documentation Portal & Architecture Specs (`docs/`)](#-documentation-portal--technical-specifications)
2. [Executive Overview](#-executive-overview)
3. [Deployment Targets & Observed Availability](#-deployment-targets--observed-availability)
4. [Master System Architecture](#-master-system-architecture)
5. [Database Entity-Relationship Architecture (36 Schema Tables)](#database-entity-relationship-architecture-36-schema-tables)
6. [Security and Row-Level Security (RLS) Status](#security-and-row-level-security-rls-status)
7. [LiveKit WebRTC Call State Machine](#-livekit-webrtc-call-state-machine)
8. [Cascading Multimodal AI Engine](#-cascading-multimodal-ai-engine)
9. [Two-Way Helpline & Support Management](#-two-way-helpline--support-management)
10. [Frontend Application Map (41 Routes)](#-frontend-application-map-41-routes)
11. [Backend REST & WebSocket API Reference](#-backend-rest--websocket-api-reference)
12. [Quickstart & Local Environment Setup](#-quickstart--local-environment-setup)
13. [Verification & Health Auditing](#-verification--health-auditing)
14. [License](#-license)

---

## 📚 Documentation Portal & Technical Specifications

Detailed engineering blueprints, API references, security threat models, and setup guides are maintained in the [`docs/`](./docs/README.md) directory:

| Section | Focus Area | Master Document |
| :--- | :--- | :--- |
| 🏛️ **Architecture** | Master Topology, 3D WebGL, SFU Calling & Sequence Diagrams | [docs/architecture/SYSTEM_ARCHITECTURE.md](./docs/architecture/SYSTEM_ARCHITECTURE.md) |
| 🗄️ **Database** | PostgreSQL Schemas, RLS Policies, ERD & Indexing | [docs/architecture/DATA_MODELS_AND_ERD.md](./docs/architecture/DATA_MODELS_AND_ERD.md) |
| 🛡️ **Security** | Defense-in-Depth, Admin Isolation, RBAC & Audit Report | [docs/security/SECURITY_ARCHITECTURE.md](./docs/security/SECURITY_ARCHITECTURE.md) |
| 🔌 **REST API** | Endpoint Contracts, JSON Envelope & Error Codes | [docs/api/API_REFERENCE.md](./docs/api/API_REFERENCE.md) |
| ⚡ **WebSockets** | Socket.IO Events, Room Lifecycle & Signaling Protocol | [docs/api/WEBSOCKET_EVENTS.md](./docs/api/WEBSOCKET_EVENTS.md) |
| 🚀 **Deployment** | Vercel, Render, Supabase & Cloudflare Setup | [docs/setup/DEPLOYMENT_AND_SETUP.md](./docs/setup/DEPLOYMENT_AND_SETUP.md) |
| 🎙️ **LiveKit SFU** | Managed WebRTC Calling, Dynacast & NAT Traversal | [docs/setup/LIVEKIT_SFU_GUIDE.md](./docs/setup/LIVEKIT_SFU_GUIDE.md) |
| 🎨 **Design System**| Obsidian Slate & Amber Tokens, 3D Physics & Auto-Sync | [docs/ui-ux/DESIGN_SYSTEM.md](./docs/ui-ux/DESIGN_SYSTEM.md) |
| 🎓 **Academic** | University Presentation Dossier & Defense Scripts | [docs/academic/SYSTEM_ANALYSIS_LAB_MANUAL.md](./docs/academic/SYSTEM_ANALYSIS_LAB_MANUAL.md) |

---

## 🌟 Executive Overview

**ProjectHive** is a full-stack collaboration application for student teams. The
repository contains a Next.js web client, an Express API, Socket.IO features,
and Supabase database integration. Its route inventory includes account,
profile, team, project, messaging, feed, support, and admin areas.

These routes and integrations describe checked-in implementation, not verified
production capabilities. Real-time messaging, video, AI, email, and database
flows require configured services and end-to-end testing before they can be
claimed as operational.

---

## 🌐 Deployment Targets & Observed Availability

| Tier | Component | Environment | Endpoint | Observed status (2026-12-13) |
|:---|:---|:---|:---|:---:|
| 🌐 **Client** | Next.js 16 App Router | Vercel Edge | [projecthive-bd.vercel.app](https://projecthive-bd.vercel.app) | Homepage returned HTTP 200 |
| 👑 **Admin** | Super Admin Command Center | Vercel Edge | [projecthive-bd.vercel.app/admin/login](https://projecthive-bd.vercel.app/admin/login) | Not independently probed |
| ⚙️ **API Gateway** | Express 4 REST Engine | Render.com | [projecthive-backend.onrender.com](https://projecthive-backend.onrender.com) | `/health` returned HTTP 200 |
| 🔌 **WebSocket** | Socket.IO Event Hub | Render.com | `wss://projecthive-backend.onrender.com` | Live deployment available; end-to-end user audio test not yet supplied |
| 🗄️ **Database** | Supabase PostgreSQL | Supabase | Configured through environment | Service health and region not verified |
| 🎙️ **Media SFU** | LiveKit integration | External provider | Configured through environment | Not tested |
| 📧 **Mail Relay** | Transactional SMTP | External provider | `smtp-relay.brevo.com:587` | Not tested |
| 🎙️ **Voice Translation** | VUI Labs live interpretation | External provider | `wss://api.vuilabs.ai/v1/interpret/stream` | Backend configured; provider key validity requires a real translation |

These are single probes from the current environment, not continuous monitoring. A timeout does not by itself prove a service outage; verify provider dashboards and logs before making an operational claim.

---

## 📐 Master System Architecture

ProjectHive is built on an asynchronous, event-driven topology separating static edge delivery from stateful real-time processing and managed cloud persistence:

```mermaid
graph TD
    %% Client Tier
    subgraph Client_Ecosystem ["Client Ecosystem (Next.js 16 App Router / React 19)"]
        BrowserDesktop["Desktop Workstation (>= 1024px)"]
        BrowserMobile["Mobile Client (< 640px)"]
        AppShell["Global AppShell (Topbar, Sidebar, BottomNav)"]
        HiveAICopilot["HiveMind AI Copilot (Voice, Vision & Code)"]
        LiveKitWidget["MinimizedCallWidget (PiP Ambient Dock)"]
        SocketHook["useSocket Singleton Client Hook"]
        ZustandStores["Zustand State Stores (Auth, Socket, UI, Call)"]
    end

    %% Edge Network
    subgraph Edge_Infrastructure ["Edge Tier (Vercel Global Network)"]
        VercelCDN["Vercel Global Edge CDN & Cache"]
        NextServer["Next.js SSR & Server Actions Runtime"]
    end

    %% Backend Gateway
    subgraph Backend_Gateway ["Backend Gateway (Render.com Node.js Engine)"]
        ExpressRouter["Express 4 REST API Gateway"]
        AuthMiddleware["JWT Authentication & KeySigner Guard"]
        RateLimiter["express-rate-limit (OWASP Top 10)"]
        SocketCluster["Socket.IO 4.x WebSocket Hub"]
        LiveKitTokenService["LiveKit AccessToken Minting Engine"]
        DBConnector["Supabase Client (supabaseAdmin / service_role)"]
    end

    %% AI Cluster
    subgraph AI_Inference_Cluster ["Multi-Provider AI Services (usage limits and pricing vary)"]
        GroqTier["Tier 1: Groq Cloud (Llama-3.3-70B-versatile)"]
        GeminiTier["Tier 2: Google Gemini 2.5 Flash (Vision & Text)"]
        OpenRouterTier["Tier 3: OpenRouter Free Failover Pool"]
        WebSpeechTier["Tier 4: Browser Web Speech API (Client STT/TTS)"]
        VUILabs["VUI Labs Live Interpretation"]
    end

    %% Persistence & Media
    subgraph Persistence_Media ["Cloud Infrastructure & Real-Time Media"]
        PostgresCluster[("Supabase PostgreSQL (region not verified)")]
        StorageBuckets["Supabase S3 Buckets (avatars, banners, attachments, resumes)"]
        LiveKitCloud["LiveKit Cloud SFU Media Server"]
        BrevoSMTP["Brevo SMTP Transactional Mailer"]
    end

    %% Connections
    BrowserDesktop --> VercelCDN
    BrowserMobile --> VercelCDN
    VercelCDN --> NextServer
    NextServer --> AppShell
    AppShell --> ZustandStores
    ZustandStores --> SocketHook

    AppShell -->|HTTPS REST API| ExpressRouter
    SocketHook <-->|WSS Bi-Directional Events| SocketCluster

    ExpressRouter --> AuthMiddleware
    AuthMiddleware --> RateLimiter
    RateLimiter --> DBConnector

    DBConnector --> PostgresCluster
    DBConnector --> StorageBuckets
    SocketCluster --> PostgresCluster
    ExpressRouter --> BrevoSMTP

    ExpressRouter --> LiveKitTokenService
    LiveKitTokenService -->|Minted Video Grant JWT| LiveKitWidget
    LiveKitWidget <-->|WebRTC Media Tracks| LiveKitCloud

    ExpressRouter --> GroqTier
    ExpressRouter -.->|WSS, X-API-Key| VUILabs
    GroqTier -.->|Failover on 429| GeminiTier
    GeminiTier -.->|Failover on 503| OpenRouterTier
    HiveAICopilot <--> WebSpeechTier
```

---

## Database Entity-Relationship Architecture (36 Schema Tables)

The repository schema defines 36 public tables. See the [database schema and RLS status](./docs/architecture/DATA_MODELS_AND_ERD.md) for the table inventory, selected foreign keys, and limitations. The SQL source is [`server/database/schema.sql`](./server/database/schema.sql); production database state has not been independently verified.

---

## Security and Row-Level Security (RLS) Status

The schema enables RLS on all 36 public table definitions, and a backend unit test checks this source-level invariant. Policy semantics and deployed grants are not independently verified. The backend uses a Supabase service-role client, which bypasses RLS, so server-side authentication and ownership checks remain essential. Do not treat RLS activation alone as proof of row isolation or compliance.

```mermaid
flowchart LR
    Browser["Browser client"] -->|HTTP / Socket.IO| API["Express API"]
    API --> Auth["JWT and route authorization"]
    Auth --> ServiceClient["Supabase service-role client"]
    ServiceClient --> DB[("PostgreSQL; service role bypasses RLS")]
    DirectClient["Direct Supabase client, if enabled"] --> RLS["RLS policies declared in schema"]
    RLS --> DB
```

This describes repository access paths, not a live security assessment. Review policies and deployed database state before release.

---

## 🎙️ LiveKit WebRTC Call State Machine

The diagram shows intended client call states. It is not proof of provider availability, automatic recovery, or complete session cleanup:

```mermaid
stateDiagram-v2
    [*] --> IDLE
    
    IDLE --> CALLING: startCall() initiated by caller
    IDLE --> RINGING: call:incoming received by callee
    
    CALLING --> CONNECTING: Peer emits call:accept
    CALLING --> REJECTED: Peer emits call:decline
    CALLING --> MISSED: Dialing timeout (30s)
    
    RINGING --> CONNECTING: Callee clicks 'Accept Call'
    RINGING --> REJECTED: Callee clicks 'Decline'
    
    CONNECTING --> CONNECTED: LiveKit SFU room joined & tracks published
    CONNECTING --> FAILED: Token invalid or SFU timeout
    
    CONNECTED --> RECONNECTING: Network drop / RoomEvent.Reconnecting
    RECONNECTING --> CONNECTED: Network restored / RoomEvent.Reconnected
    RECONNECTING --> FAILED: Reconnect timeout exceeded
    
    CONNECTED --> ENDED: Participant clicks 'Hang Up' (call:hangup)
    
    ENDED --> IDLE: Teardown tracks & resetCallState()
    REJECTED --> IDLE: resetCallState()
    MISSED --> IDLE: resetCallState()
    FAILED --> IDLE: resetCallState()
```

---

## 🤖 Cascading Multimodal AI Engine

The AI integration can be configured with multiple providers. Response time, provider fallback behavior, availability, and pricing depend on code paths, credentials, quotas, and provider health; no latency or uptime guarantee is made:

```mermaid
flowchart LR
    UserInput([User Prompt / Code / Image]) --> ContentType{Payload Type}

    ContentType -->|Image / Screenshot| GeminiTier[Google Gemini 2.5 Flash]
    ContentType -->|Text / Code Debug| GroqTier[Groq Cloud: Llama 3.3 70B]

    GroqTier -->|"Success (< 500ms)"| Response([Synthesized Response])
    GroqTier -.->|Rate Limit / 429| GeminiTier

    GeminiTier -->|Success| Response
    GeminiTier -.->|Unavailable / 503| OpenRouterTier[OpenRouter Free Tier Failover Pool]

    OpenRouterTier -->|Success| Response
    OpenRouterTier -.->|All Exhausted| LocalFallback[Local Fallback Heuristics]

    Response --> WebSpeech[Browser Web Speech API: Voice Synthesis Readback]
```

---

## 🎫 Two-Way Helpline & Support Management

The helpline links the public student interface (`/help`) with the administrator investigation terminal (`/admin/support`), providing complete two-way resolution workflows:

```mermaid
sequenceDiagram
    autonumber
    actor Student as Student (/help)
    participant Backend as Express API (/api/support)
    participant Database as Supabase (support_tickets)
    actor Admin as Administrator (/admin/support)

    Student->>Backend: POST /api/support/tickets (subject, category, message, attachments)
    Backend->>Database: INSERT into support_tickets (ticket_number, user_id, status: 'Open')
    Database-->>Backend: Created Ticket (e.g. PH-2026-104921)
    Backend-->>Student: Ticket Reference & Real-Time Notification
    
    Admin->>Backend: GET /api/support/admin/tickets (filter by status, category, priority)
    Backend->>Database: SELECT with user profile join
    Database-->>Admin: Populated Ticket Queue

    Admin->>Backend: POST /api/support/admin/tickets/:id/reply (message, is_internal: false)
    Backend->>Database: UPDATE support_tickets (append to messages JSONB, status: 'Waiting for User')
    Backend->>Student: Dispatch in-app Notification & Socket Alert
    
    Student->>Backend: POST /api/support/tickets/:id/reply (user response)
    Backend->>Database: UPDATE support_tickets (append to messages JSONB, status: 'Waiting for Admin')
    Backend->>Admin: Queue status badge dynamically switches to 'Waiting for Admin'

    Admin->>Backend: PATCH /api/support/admin/tickets/:id/status (status: 'Resolved')
    Backend->>Database: UPDATE status = 'Resolved', updated_at = NOW()
    Backend->>Student: Ticket resolved notification & satisfaction rating prompt
```

---

## 📱 Frontend Application Map (41 Routes)

The Next.js 16 App Router application compiles into **41 optimized production routes** categorized into three primary zones:

```text
frontend/src/app/
├── (app)/                          # Authenticated Student Zone
│   ├── dashboard/                  # Personalized student feed, task list, squad status
│   ├── feed/                       # Campus social feed, interactive polls, code snippets
│   ├── friends/                    # Peer connections and collaboration requests
│   ├── generator/                  # AI sprint task and project idea generator
│   ├── help/                       # Two-way student assistance helpline & ticket tracker
│   ├── messages/                   # Socket.IO direct & team chat with delivery receipts
│   ├── notifications/              # In-app real-time notification center
│   ├── people/                     # Student directory and skill-based teammate finder
│   ├── profile/                    # Personal portfolio, verified badges, academic credentials
│   │   ├── [id]/                   # Public peer portfolio inspection
│   │   └── view/                   # Self profile preview mode
│   ├── projects/                   # Incubation project directory & filtering
│   │   └── [id]/development/       # Project sprint Kanban task board & repo workspace
│   ├── saved/                      # Bookmarked projects, squads, and posts
│   ├── settings/                   # Theme toggle, notification channels, privacy controls
│   ├── showcase/                   # University product showcase & hackathon pitches
│   └── teams/                      # Squad discovery & recruitment
│       ├── [id]/                   # Discord-grade squad workspace (roster, chat, applicants)
│       └── create/                 # Squad creation wizard
│
├── admin/                          # Super Admin Control Center
│   ├── /                           # Real-time SecOps overview, telemetry, latency & audit feed
│   ├── login/                      # Dedicated administrative authentication terminal
│   ├── dashboard/                  # Canonical redirect to admin command center
│   ├── audit/                      # Terminal-style immutable audit trail viewer
│   ├── moderation/                 # Content moderation (reported posts, attachment scans)
│   ├── projects/                   # Platform project governance & repository inspection
│   ├── security/                   # SecOps Posture Score, policy toggles & break-glass switch
│   ├── support/                    # Helpline administration, ticket queues, staff notes
│   ├── system/                     # Feature kill switches (maintenance mode, registration)
│   ├── teams/                      # University-wide squad governance & dispute mediation
│   └── users/                      # User management (disciplinary strikes, bans, role changes)
│
└── public/                         # Public & Authentication Landing Zone
    ├── /                           # High-converting landing page with 4-stage workspace preview
    ├── auth/callback/              # OAuth callback handler (Google & GitHub authentication)
    ├── login/                      # Student authentication (email/password, Google OAuth)
    ├── register/                   # Student registration & university credential intake
    ├── forgot-password/            # Password recovery dispatch
    ├── reset-password/             # Secure token-based password reset
    ├── verify-email/               # Email verification callback handler
    ├── privacy/                    # Platform privacy information (legal review pending)
    └── terms/                      # Platform terms of service
```

---

## 🔌 Backend REST & WebSocket API Reference

The Express 4 backend powers **14 modular route controllers** accessible under the `/api` prefix:

| Controller Module | Route Prefix | Primary Endpoints | Access Control |
|:---|:---|:---|:---:|
| **Authentication** | `/api/auth` | `/register`, `/login`, `/google`, `/refresh`, `/logout`, `/verify-email` | Public |
| **Admin Authentication** | `/api/admin/auth` | `/login`, `/me`, `/logout` | Super Admin |
| **Admin Management** | `/api/admin` | `/stats`, `/users`, `/teams`, `/audit-logs`, `/system-flags`, `/ban` | Admin / Super Admin |
| **Users & Profiles** | `/api/users` | `/me`, `/profile/:id`, `/update`, `/skills`, `/badges` | Authenticated |
| **Teams & Squads** | `/api/teams` | `/`, `/:id`, `/create`, `/:id/join`, `/:id/applicants`, `/:id/leave` | Authenticated |
| **Projects & Showcase** | `/api/projects` | `/`, `/:id`, `/create`, `/:id/upvote`, `/showcase` | Authenticated / Public |
| **Kanban Tasks** | `/api/tasks` | `/:projectId`, `/create`, `/:id/status`, `/:id/assign` | Team Members |
| **Conversations** | `/api/conversations`| `/`, `/:id/messages`, `/direct/:userId` | Authenticated |
| **Messages & Chat** | `/api/messages` | `/send`, `/room/:roomId`, `/react`, `/pin`, `/read` | Authenticated |
| **Audio/Video Calls** | `/api/calls` | `/token`, `/room/:roomName`, `/session`, `/end` | Authenticated |
| **Campus Feed** | `/api/posts` | `/`, `/:id`, `/create`, `/:id/comment`, `/:id/upvote` | Authenticated / Public |
| **Notifications** | `/api/notifications`| `/`, `/:id/read`, `/mark-all-read` | Authenticated |
| **Support Helpline** | `/api/support` | `/tickets`, `/tickets/:id`, `/tickets/:id/reply`, `/admin/*` | Authenticated / Admin |
| **HiveMind AI** | `/api/ai` | `/chat`, `/analyze-image`, `/generate-tasks`, `/pitch` | Authenticated |

---

## 🛠️ Quickstart & Local Environment Setup

### Prerequisites
- **Node.js**: v18.17.0 or higher
- **npm**: v9.0.0 or higher
- **Supabase Account**: (Free tier PostgreSQL database & Storage)
- **LiveKit Cloud Account**: (Free tier WebRTC SFU)
- **Groq & Google Gemini API Keys**: (Free tier AI inference)

### 1. Clone & Install
```bash
git clone https://github.com/Ti838/Project-Hive.git
cd Project-Hive
```

### 2. Configure Environment Variables

**Backend (`server/.env`):**
```env
PORT=5000
NODE_ENV=development
SUPABASE_URL=https://your-supabase-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
JWT_SECRET=your-super-secure-jwt-secret-key-32-chars-min
# Use placeholders here; set real values only in the ignored server/.env file.
ADMIN_EMAIL=admin@example.test
ADMIN_PASSWORD=replace-with-a-unique-secret
GROQ_API_KEY=your-groq-api-key
GEMINI_API_KEY=your-gemini-api-key
BREVO_API_KEY=your-brevo-api-key
```

**Frontend (`frontend/.env.local`):**
```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
NEXT_PUBLIC_SOCKET_URL=http://localhost:5000
NEXT_PUBLIC_LIVEKIT_URL=wss://your-livekit-project.livekit.cloud
```

### 3. Deploy Master Database Schema
1. Open the **[Supabase Dashboard](https://supabase.com/dashboard)** $\rightarrow$ **SQL Editor**.
2. Review [`server/database/schema.sql`](./server/database/schema.sql).
3. Apply it only to a new, dedicated test database first and verify the resulting schema and policies.
4. The file defines 36 public tables and enables RLS for each. It does not create an administrator account; register using the address configured in `ADMIN_EMAIL` to create the account that the admin authorization middleware verifies. Do not run the schema wholesale against an existing or production database; use reviewed migrations.

### 4. Start Development Servers

**Start Backend (Terminal 1):**
```bash
cd server
npm install
npm run dev
```

**Start Frontend (Terminal 2):**
```bash
cd frontend
npm install
npm run dev
```

Visit `http://localhost:3000` to access the student platform, or `http://localhost:3000/admin/login` to access the Super Administrator Command Center.

---

## 🧪 Verification & Health Auditing

Automated CLI verification scripts ensure platform health before any deployment:

```bash
# 1. Verify Supabase Database & Security Policies
node --env-file=server/.env -e "import('./server/config/db.js').then(m => m.connectDB())"

# 2. Test Express Backend Application Loading
node --env-file=server/.env -e "import('./server/app.js').then(() => console.log('✅ Backend Loaded'))"

# 3. Test Full Next.js 16 Production Build
npm run build --prefix frontend
```

---

## 📜 License

ProjectHive is licensed under the **[MIT License](LICENSE)**.

Copyright (c) 2025-2026 ProjectHive Contributors. All rights reserved.
