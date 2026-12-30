# ProjectHive 🐝 — Local Development & Cloud Deployment Guide

> **Platforms:** Vercel (Frontend Next.js) · Render (Backend Express + WebSockets) · Supabase (PostgreSQL & Storage) · LiveKit Cloud (WebRTC SFU)  

---

## 1. Quickstart (Local Development)

### 1.1 Prerequisites
- **Node.js:** v20.x or higher
- **npm:** v10.x or higher
- **Git**

### 1.2 Repository Setup & Installation
```bash
# Clone the repository
git clone https://github.com/Ti838/Project-Hive.git
cd Project-Hive

# Install frontend dependencies
npm --prefix frontend install

# Install backend dependencies
npm --prefix server install
```

### 1.3 Environment Configuration
Create local `.env` files based on the project configuration:

1. **Backend Environment (`server/.env`):**
   ```ini
   PORT=5000
   NODE_ENV=development
   # CORS / App URLs
   CLIENT_URL=http://localhost:3000
   FRONTEND_URL_PROD=https://your-frontend.vercel.app
   APP_URL_PROD=https://your-backend.onrender.com

   # JWT / KeySigner (HMAC HS256 fallback uses JWT_SECRET; optional RS256 keys)
   JWT_SECRET=your_super_secret_jwt_key_at_least_32_chars
   # JWT_PRIVATE_KEY=...
   # JWT_PUBLIC_KEY=...

   # Optional Admin Bootstrap Promotion on matching account login
   # ADMIN_EMAIL=admin@example.com
   # ADMIN_PASSWORD=...
   
   # Supabase Persistence
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
   SUPABASE_ANON_KEY=your_anon_key
   
   # LiveKit Real-Time SFU
   LIVEKIT_URL=wss://your-livekit.livekit.cloud
   LIVEKIT_API_KEY=your_livekit_api_key
   LIVEKIT_API_SECRET=your_livekit_api_secret

   # Optional: VUI Labs API for user-requested voice-note and call translation
   # Create an international project key at https://www.vuilabs.ai/en/developer/projects.
   LUNA_API_KEY=your_luna_api_key
   # Optional override; defaults to wss://api.vuilabs.ai/v1/interpret/stream
   LUNA_WS_URL=wss://api.vuilabs.ai/v1/interpret/stream
   
   # AI Cascade Engine
   GROQ_API_KEY=your_groq_api_key
   GEMINI_API_KEY=your_gemini_api_key
   OPENROUTER_API_KEY=your_openrouter_api_key
   
   # Optional Redis (Socket.IO adapter & cache)
   # REDIS_URL=redis://...

   # Transactional Email (Brevo API/SMTP)
   BREVO_API_KEY=your_brevo_api_key
   SMTP_HOST=smtp-relay.brevo.com
   SMTP_PORT=587
   SMTP_USER=your_brevo_login
   SMTP_PASS=your_brevo_master_smtp_key
   ```

2. **Frontend Environment (`frontend/.env.local`):**
   ```ini
   NEXT_PUBLIC_API_URL=http://localhost:5000
   NEXT_PUBLIC_SOCKET_URL=http://localhost:5000
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
   NEXT_PUBLIC_LIVEKIT_URL=wss://your-livekit.livekit.cloud
   ```

### 1.4 Running the Development Servers
In two separate terminal sessions:
```bash
# Terminal 1: Backend Express + Socket.IO Server
npm --prefix server run dev

# Terminal 2: Frontend Next.js Dev Server
npm --prefix frontend run dev
```
Open [http://localhost:3000](http://localhost:3000) to access the application.

---

## 2. Cloud Deployment Architecture

```mermaid
flowchart TD
    subgraph Vercel_Deployment ["Frontend: Vercel Cloud"]
        VercelRepo["Git Push origin/main"] --> VercelBuild["Next.js 16 Webpack / App Router Build"]
        VercelBuild --> VercelEdge["Global Edge Delivery"]
    end

    subgraph Render_Deployment ["Backend: Render.com Web Service"]
        RenderRepo["Git Push origin/main"] --> DockerBuild["Node.js 20 Linux Container"]
        DockerBuild --> RenderRuntime["Express + Socket.IO (Persistent WebSocket Daemon)"]
    end

    subgraph External_Managed ["Managed Cloud Services"]
        SupabaseDB["Supabase Managed PostgreSQL + S3 Storage"]
        LiveKitSFU["LiveKit Cloud Managed WebRTC SFU"]
        BrevoRelay["Brevo Transactional SMTP Relay"]
        VUILabs["VUI Labs Live Interpretation"]
    end

    VercelEdge <-->|"HTTPS API & Dynamic Proxy"| RenderRuntime
    RenderRuntime <-->|"Supabase HTTPS API (@supabase/supabase-js)"| SupabaseDB
    RenderRuntime <-->|"LiveKit REST / Token Signing"| LiveKitSFU
    RenderRuntime -->|"Brevo API / SMTP"| BrevoRelay
    RenderRuntime -.->|"WSS X-API-Key"| VUILabs
```

---

## 3. Production Deployment Checklist

1. **Frontend (Vercel):**
   - Root Directory: `frontend`
   - Build Command: `npm run build`
   - Output Directory: `.next`
   - Environment Variables: Add `NEXT_PUBLIC_*` variables from `frontend/.env.local`.

2. **Backend (Render):**
   - Root Directory: `server`
   - Environment: `Node`
   - Build Command: `npm install`
   - Start Command: `node server.js`
   - Health Check Path: `/health`
   - Set `LUNA_API_KEY` in the Render Environment section, not in `render.yaml`.
   - Set `LUNA_WS_URL=wss://api.vuilabs.ai/v1/interpret/stream`.
   - Do not place the provider key in Vercel variables or frontend source.

3. **CORS & Cookies:**
   - Ensure backend `CLIENT_URL` is set to the production frontend domain (e.g. `https://projecthive.app`).

4. **VUI Labs voice translation:**
   - Create a project key in the VUI Labs global developer portal.
   - Enable Live Interpretation/API access for that project.
   - Add the key to the backend environment as `LUNA_API_KEY`.
   - Restart/redeploy the backend and verify `/health` plus the application logs.
   - Test one supported voice-note translation using a supported source/target pair.
   - Test live call captions separately; a 200 backend health response proves
     liveness only, not provider authentication or quota.


## Platform Completion Migration, Backup, Rollback & Deploy Order

Deploy strictly in this order when releasing the platform completion update:

1. **Database Backup**: Take a full snapshot/backup of Supabase PostgreSQL (`pg_dump` or Supabase Dashboard backup) before applying any schema changes.
2. **Apply Migration**: Run `server/database/migrations/20261227_platform_completion.sql` against the target database. It is additive and idempotent (re-running is safe; legacy rows are preserved; RLS and `service_role`-only grants are enforced).
3. **Deploy Backend (`server/`)**: Ensure `RATE_LIMIT_MAX_REQUESTS=1500`, `TRUST_PROXY_HOPS`, `CORS_PREVIEW_PATTERN`, `AI_DAILY_QUOTA`, `GEMINI_MODELS`, `AI_COMPATIBLE_*`, `GITHUB_WEBHOOK_SECRET`, and your email/AI/LiveKit/OAuth secrets are configured. Verify `/api/health/ready`.
4. **Deploy Frontend (`frontend/`) immediately after**: Keep frontend and backend aligned so registration (`termsAccepted`, `country`, `university`, `department`, `academicLevel`), `/auth/refresh` rotation, password-confirmed account deletion, and RBAC admin menus match the backend contracts.

### Rollback Procedure
- **Frontend / Backend**: Roll back to the previous Vercel/Render deployment. Because the migration is additive and preserves legacy columns, older code continues to function safely.
- **Database**: Prefer forward fixes. For university imports, use `POST /api/universities/admin/imports/:importId/rollback` (removes only unused/unverified imported rows). Only restore the pre-migration backup snapshot if a catastrophic issue requires reverting data.

### Local Verification Commands
- Unit tests (no database required): `cd server && npm test`
- Integration tests (local embedded Postgres + PostgREST v12.2.12): `cd server && POSTGREST_BIN=<path> npm run test:integration:local`
- Backend lint: `cd server && npm run lint`
- Frontend typecheck & build: `cd frontend && npx tsc --noEmit && npm run build`
