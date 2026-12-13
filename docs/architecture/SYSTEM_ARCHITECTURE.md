# ProjectHive 🐝 — Master System Architecture & Technical Specifications

> **Status:** Repository architecture overview; production configuration has not been independently verified.
> **Target Environment:** University Campus Collaboration, Team Incubation & Hackathon Operating System  
> **Core Stack:** Next.js 16 App Router · React 19 · Node.js/Express 4.18 · Supabase PostgreSQL · LiveKit Cloud SFU · HiveMind AI Cascade  

---

## 1. Master System Topology & Infrastructure Blueprint

ProjectHive is structured as a Next.js web client, an Express API with Socket.IO, and Supabase persistence. Optional provider integrations are configured separately. This diagram describes intended integration points, not measured performance, provider availability, or production topology.

```mermaid
graph TD
    %% ─────────────────────────────────────────────────────────────
    %% CLIENT LAYER
    %% ─────────────────────────────────────────────────────────────
    subgraph Client_Ecosystem ["Client Ecosystem (Next.js 16 App Router / React 19)"]
        WebUser["Student / Team Lead (Desktop & Mobile Browser)"]
        AdminUser["System Administrator (SecOps Workstation)"]

        subgraph Client_Engines ["Client-Side Subsystems"]
            Zustand["Global Zustand Stores (Auth, UI, Call, Socket)"]
            BrandEngine["Centralized Brand Engine & Dynamic Logo Tokens (brandConfig.ts)"]
            WorkspaceEngine["Interactive Workspace Engine (Squad Hub, Kanban, LiveKit, AI)"]
            ThemeEngine["Theme Auto-Sync Engine (OS MatchMedia + FOUC Guard)"]
            LiveKitSDK["LiveKit WebRTC Client SDK (Dynacast / Simulcast)"]
            SocketClient["Socket.IO Client (Bi-directional Signaling)"]
            SpeechEngine["Web Speech API (Zero-Cost Voice Synthesis / STT)"]
        end

        WebUser --> Zustand
        WebUser --> WorkspaceEngine
        WebUser --> BrandEngine
        AdminUser --> Zustand
    end

    %% ─────────────────────────────────────────────────────────────
    %% EDGE & SECURITY GATEWAY
    %% ─────────────────────────────────────────────────────────────
    subgraph Edge_Security ["Edge Gateway & Traffic Security"]
        Cloudflare["Cloudflare Edge Network & DDoS Shield"]
        Turnstile["Cloudflare Turnstile (Bot & Anti-Abuse Guard)"]
        VercelCDN["Vercel Global Edge (Static Assets & Server Components)"]
    end

    Client_Ecosystem --> Cloudflare
    Cloudflare --> VercelCDN
    Cloudflare --> Turnstile

    %% ─────────────────────────────────────────────────────────────
    %% BACKEND SERVICES LAYER
    %% ─────────────────────────────────────────────────────────────
    subgraph Backend_Gateway ["Backend Application Runtime (Node.js / Express on Render)"]
        ExpressRouter["Express.js 4.18 API Gateway"]
        SecurityGuards["Security Middleware (Helmet, CORS, RateLimiters, sanitizeInputMiddleware)"]
        AuthGuards["KeySigner Crypto & JWT Verifier (Bearer / Admin Gate)"]
        SocketServer["Socket.IO 4.7 Real-Time Event Hub"]
        CircuitBreakers["Autonomous Circuit Breakers (AI, SMTP, LiveKit)"]

        ExpressRouter --> SecurityGuards
        SecurityGuards --> AuthGuards
        AuthGuards --> CircuitBreakers
    end

    Cloudflare --> ExpressRouter
    SocketClient <-->|"WSS (WebSocket Engine.IO v4)"| SocketServer

    %% ─────────────────────────────────────────────────────────────
    %% PERSISTENCE & STORAGE TIER
    %% ─────────────────────────────────────────────────────────────
    subgraph Persistence_Tier ["Data Persistence & Storage (Supabase Cloud)"]
        PostgreSQL["PostgreSQL 15 Database (RLS Enforced)"]
        PgBouncer["Connection Pooler (Transaction Mode)"]
        StorageBuckets["Supabase Storage S3 Buckets (Avatars, Attachments, Wikis)"]
        AuditLedger["Immutable Security Audit Log Engine"]

        PgBouncer --> PostgreSQL
        PostgreSQL --> AuditLedger
    end

    Backend_Gateway --> PgBouncer
    Backend_Gateway --> StorageBuckets

    %% ─────────────────────────────────────────────────────────────
    %% REAL-TIME MEDIA (LIVEKIT SFU)
    %% ─────────────────────────────────────────────────────────────
    subgraph Media_SFU ["Real-Time Media SFU (LiveKit Cloud)"]
        LiveKitCore["LiveKit Cloud SFU (wss://projecthive-atoyao1h.livekit.cloud)"]
        STUN_TURN["Coturn / Metered.ca (NAT Traversal Relay)"]
        KeySigner["Backend Token Mint (HMAC-SHA256 VideoGrant Token)"]

        KeySigner -->|"Issues Ephemeral JWT"| ExpressRouter
        LiveKitCore -.->|"Firewall Fallback"| STUN_TURN
    end

    LiveKitSDK <-->|"WebRTC RTP Media Streams (Simulcast Video / Audio)"| LiveKitCore
    ExpressRouter --> KeySigner

    %% ─────────────────────────────────────────────────────────────
    %% MULTIMODAL AI CASCAFE
    %% ─────────────────────────────────────────────────────────────
    subgraph AI_Engine ["HiveMind AI Multi-Tier Cascade Router"]
        AIRouter["Cascade Fallback Engine with Circuit Breaker"]
        Groq["Tier 1: Groq Cloud (Llama 3.3 70B Versatile @ 300 tps)"]
        Gemini["Tier 2: Google Gemini (gemini-2.5-flash / Pro)"]
        OpenRouter["Tier 3: OpenRouter Free Models Pool"]

        AIRouter --> Groq
        Groq -.->|"Failover on RateLimit/5xx"| Gemini
        Gemini -.->|"Failover"| OpenRouter
    end

    Backend_Gateway --> AIRouter

    subgraph Translation_Provider ["Optional Voice Translation Provider"]
        VUI["VUI Labs Live Interpretation"]
    end

    Backend_Gateway -.->|"WSS + X-API-Key"| VUI

    %% ─────────────────────────────────────────────────────────────
    %% NOTIFICATIONS & MESSAGING
    %% ─────────────────────────────────────────────────────────────
    subgraph Communications ["Outbound Communication Tier"]
        BrevoSMTP["Brevo SMTP Relay (Transactional Auth Emails & Invites)"]
        InAppNotif["In-App Push Dispatcher (WebSocket Realtime)"]
    end

    Backend_Gateway --> BrevoSMTP
    Backend_Gateway --> InAppNotif
```

---

## 2. Interactive Workspace Architecture & Zero-Hardcoded Brand System

The interface includes collaboration and branding features inspired by common workspace products. The diagram summarizes selected frontend components; it does not certify complete feature behavior or prove every view uses the shared branding configuration.

```mermaid
flowchart TD
    subgraph Hero_Workspace ["Interactive Landing Preview (Hero.tsx)"]
        WorkspaceStage["Dynamic 4-Mode Interactive Canvas"]
        SquadHub["Squad Hub: Live Capstone Roster (BUET CSE 499) & Recruitment Drawer"]
        KanbanBoard["Sprint Kanban: Interactive Story Points, Priorities & Task Toggles"]
        LiveKitStage["LiveKit calling UI and screen-share integration"]
        HiveMindStudio["HiveMind AI Copilot: PRD & Architecture Spec Generator"]

        WorkspaceStage --> SquadHub
        WorkspaceStage --> KanbanBoard
        WorkspaceStage --> LiveKitStage
        WorkspaceStage --> HiveMindStudio
    end

    subgraph Brand_Engine ["Centralized Branding Architecture (brandConfig.ts)"]
        Config["BRAND_CONFIG Single Source of Truth"]
        LogoComponent["Reusable <BrandLogo /> Component"]
        Tokens["Tokens: App Name, Highlight, Tagline, Favicon, Org Credits"]

        Config --> Tokens
        Tokens --> LogoComponent
        LogoComponent -->|"Dynamic Rendering"| AuthPages["Auth Portals (/login, /register)"]
        LogoComponent -->|"Dynamic Rendering"| UserApp["Student Dashboard & Topbar"]
        LogoComponent -->|"Dynamic Rendering"| AdminPortal["SecOps Admin Console"]
    end
```

---

## 3. Theme & Appearance Auto-Sync Subsystem

The application includes theme initialization and a theme provider. Cross-browser appearance and prevention of all flashes or layout shifts have not been independently tested.

```mermaid
flowchart LR
    OS["Operating System Theme (Light / Dark)"] -->|"prefers-color-scheme media query"| MQListener["Real-Time Window Listener"]
    InlineScript["layout.tsx: themeInitScript (Synchronous Execution)"] -->|"Runs Before React Hydration"| HTMLTag["<html class='dark'> or <html class=''>"]

    UserAction["User Toggles Theme (Topbar / Navbar / Settings)"] -->|"setTheme('light' | 'dark' | 'system')"| ThemeCtx["ThemeProvider (ThemeContext.tsx)"]
    ThemeCtx -->|"document.documentElement.classList"| HTMLTag
    ThemeCtx -->|"localStorage.setItem('ph-theme')"| LocalStorage["Browser LocalStorage"]
    ThemeCtx -->|"api.users.updateSettings({ theme })"| BackendAPI["Express Settings Endpoint"]
    BackendAPI -->|"UPDATE users SET settings->'theme'"| PostgresDB["Supabase PostgreSQL"]

    MQListener -->|"If theme === 'system'"| ThemeCtx
```

---

## 4. Real-Time Media SFU & Video Calling Pipeline

ProjectHive eliminates peer-to-peer connection degradation using a server-authoritative Selective Forwarding Unit (LiveKit Cloud).

```mermaid
sequenceDiagram
    autonumber
    actor Alice as Student A (Caller)
    participant ClientA as Web App A (Next.js)
    participant Backend as Express Calls Gateway
    participant LiveKit as LiveKit Cloud SFU
    participant ClientB as Web App B (Next.js)
    actor Bob as Student B (Callee)

    Alice->>ClientA: Click "Start Squad Call" (/teams/[id])
    ClientA->>Backend: POST /api/calls/token { roomName: "squad_alpha", user }
    Backend->>Backend: Sign HMAC-SHA256 Token (LiveKit VideoGrant: canPublish, canSubscribe)
    Backend-->>ClientA: 200 OK { token, liveKitUrl }

    ClientA->>LiveKit: Connect via WSS with Signed JWT
    LiveKit-->>ClientA: Room Connected: "squad_alpha"
    ClientA->>LiveKit: Publish Local Camera & Mic Tracks

    Backend->>ClientB: Socket.IO Event: "call:incoming" { roomName: "squad_alpha", caller }
    Bob->>ClientB: Accept Call
    ClientB->>Backend: POST /api/calls/token { roomName: "squad_alpha", user }
    Backend-->>ClientB: 200 OK { token, liveKitUrl }
    ClientB->>LiveKit: Connect via WSS & Subscribe to Alice's Tracks

    Note over ClientA, ClientB: Dynacast active: Video quality adapts automatically to bandwidth

    alt Minimized Call Mode (Picture-in-Picture)
        Alice->>ClientA: Click "Minimize Call Widget"
        ClientA->>ClientA: Mounts MinimizedCallWidget (Draggable dock)
        Note over ClientA: Audio and video continue streaming in background
    end
```

## 4A. Opt-In Voice and Call Translation Pipeline

Translation is disabled by default. The backend re-reads the authenticated
user's saved settings and only opens a VUI Labs session after verifying the
selected source and target languages.

```mermaid
flowchart TD
    User["Authenticated user"]
    Settings["Translation settings"]
    Voice["Voice note or call microphone"]
    Browser["Browser PCM16 conversion"]
    Backend["Express / Socket.IO backend"]
    Luna["VUI Labs WebSocket interpretation"]
    Caption["Text translation / captions"]
    TTS["Optional browser speech synthesis"]

    User --> Settings
    Voice --> Browser
    Settings --> Backend
    Browser -->|"JWT-authenticated HTTP or Socket.IO"| Backend
    Backend -->|"X-API-Key over WSS"| Luna
    Luna -->|"Translation events"| Backend
    Backend -->|"Translation text"| Caption
    Caption -->|"Voice-note result only"| TTS
```

### Voice-note flow

1. The browser validates that a recording is no longer than 45 seconds.
2. The browser decodes and downmixes the recording to mono 16 kHz PCM16.
3. `POST /api/ai/translate-voice` sends the base64-encoded PCM payload.
4. The backend verifies saved settings and streams binary frames to VUI Labs.
5. The translated text is returned to the browser; browser text-to-speech is optional.

### Live-call flow

1. The user enables translation in account settings and starts **Live Translate**.
2. `luna:stream:start` creates an authenticated backend-owned stream.
3. The browser captures call audio and sends PCM16 frames through Socket.IO.
4. VUI Labs returns caption events through the backend.
5. Captions are rendered only for the local participant. The call's audio is not
   replaced or rebroadcast in a translated language.

The provider key never leaves the backend. Supported source and target pairs
are allowlisted in server code and must differ. Call streams are capped by
duration and frame limits, and provider availability or key validity is not
proved by the `/health` endpoint.

---

## 5. Security Lifecycle & Administrative Isolation

ProjectHive enforces strict segregation between student operations and administrative governance.

```mermaid
sequenceDiagram
    autonumber
    actor Client as User / Admin Browser
    participant Cloudflare as Cloudflare WAF & Turnstile
    participant Express as Express Security Middleware
    participant AuthGuard as JWT & KeySigner Guard
    participant AdminGate as Admin Role Verifier (DB Check)
    participant Controller as Application Controller
    participant DB as PostgreSQL Database
    participant AuditLog as Audit Logger

    Client->>Cloudflare: HTTP Request (GET / POST / PUT)
    Cloudflare->>Cloudflare: Inspect IP reputation, WAF rules & Bot Turnstile token
    Cloudflare->>Express: Forward Request (CF-Connecting-IP, X-Forwarded-For)

    Express->>Express: Helmet Security Headers + CORS Validation + Rate Limiter Check
    Express->>Express: Strip dangerous HTML/script patterns from request body (sanitizeInputMiddleware)

    alt Protected User Route (/api/*)
        Express->>AuthGuard: Verify Bearer JWT
        AuthGuard->>AuthGuard: Check Expiration & Signature
        AuthGuard->>Controller: Route to Business Logic
    end

    alt Dedicated Admin Route (/api/admin/*)
        Express->>AuthGuard: Verify Bearer JWT
        AuthGuard->>AdminGate: Verify Role Authority
        AdminGate->>DB: Query `users` WHERE id = token.id AND role IN ('admin', 'super_admin')
        Note over AdminGate, DB: Real-time DB lookup prevents token privilege desynchronization
        DB-->>AdminGate: Verified Role: 'admin'
        AdminGate->>Controller: Permit Administrative Execution
        Controller->>AuditLog: Record Action { admin_id, action, target_id, ip, timestamp }
        AuditLog->>DB: INSERT INTO admin_audit_logs
    end

    Controller->>DB: Execute Query / Mutation
    DB-->>Controller: Return Data
    Controller-->>Client: 200 OK (Clean JSON Response)
```

---

## 6. Database Entity-Relationship Architecture

> **Source of truth:** [`server/database/schema.sql`](../../server/database/schema.sql) and [`DATA_MODELS_AND_ERD.md`](./DATA_MODELS_AND_ERD.md)

The PostgreSQL schema defines 36 tables in the `public` schema. The diagram below summarizes core entities and foreign-key relationships present in `schema.sql` (see `DATA_MODELS_AND_ERD.md` for the full 36-table inventory and RLS status):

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
    users ||--o{ call_sessions : initiator_id
    call_sessions ||--o{ call_participants : call_id
    users ||--o{ posts : author_id
    posts ||--o{ post_comments : post_id
    users ||--o{ notifications : user_id
    users ||--o{ support_tickets : user_id
    users o|--o{ admin_audit_logs : admin_id
```

---

## 7. Architecture Characteristics & Verification Status

- **Build & Type Checking:** Frontend TypeScript (`tsc --noEmit`) and Express/Next.js code compile cleanly in local checks; full end-to-end runtime benchmarks have not been executed.
- **Unverified Runtime Metrics:** Concurrency, WebRTC latency, AI time-to-first-token, and production database query latency figures are not measured or certified in this repository. Production service availability must be verified through approved observability and staging/production checks.

