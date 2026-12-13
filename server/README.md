# ProjectHive — Backend Server

## Quick Start

```bash
cd server
npm ci
# Copy .env.example to .env using your shell.
# Set the required Supabase and JWT values in .env before starting.
npm run dev      # Development
npm start        # Production
```

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `SUPABASE_URL` | Yes | — | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | — | Server-side Supabase service-role key; never expose to the frontend |
| `SUPABASE_ANON_KEY` | No | service-role client fallback | Supabase public key for the server's public client |
| `JWT_SECRET` | Production | ephemeral key in development | HMAC signing secret; production may instead use an RSA key pair |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin login | — | Admin login configuration; register the account with the configured email |
| `PORT` | No | `5000` | Server port |
| `NODE_ENV` | No | `development` | Environment |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Calls | — | LiveKit token and media configuration |
| `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY` | AI | — | Optional AI provider credentials |
| `LUNA_API_KEY` | Voice translation | — | VUI Labs global project key with Live Interpretation access and quota; create it at https://www.vuilabs.ai/en/developer/projects |
| `LUNA_WS_URL` | Voice translation | `wss://api.vuilabs.ai/v1/interpret/stream` | Optional VUI Labs global WebSocket endpoint override |
| `REDIS_URL` | No | — | Optional Redis for shared cache and Socket.IO scaling |

See [`.env.example`](./.env.example) for the complete variable template. Do not
commit real credentials.

## Current Backend Layout

```
server/
├── server.js             # HTTP and Socket.IO bootstrap
├── app.js                # Express middleware and route registration
├── config/               # Supabase, Redis, and provider setup
├── controllers/          # HTTP request handlers
├── database/schema.sql   # PostgreSQL schema
├── middleware/           # Authentication, rate limits, validation, errors
├── routes/               # Feature routers
├── services/             # Business and integration services
├── integration/          # Opt-in tests requiring a dedicated Supabase test project
└── test/unit/            # Tests that run without external services
```

The backend is a modular Express application backed by Supabase PostgreSQL. There
is no MongoDB or in-memory database fallback in the current implementation.

## VUI Labs Voice Translation

```mermaid
sequenceDiagram
    participant Browser
    participant API as Express/Socket.IO
    participant VUI as VUI Labs WSS

    Browser->>API: Authenticated voice note or call audio
    API->>API: Verify saved opt-in settings and language pair
    API->>VUI: WSS connect with X-API-Key
    VUI-->>API: Translation events
    API-->>Browser: Text translation or local caption
```

Voice notes use `POST /api/ai/translate-voice` and are limited to 45 seconds of
16 kHz mono PCM16. Live calls use `luna:stream:*` Socket.IO events and local
captions. The translated text is not rebroadcast to other call participants.
Bengali is not currently an allowlisted source or target language.

## Validation

```bash
npm test             # Unit tests; no Supabase credentials required
npm run test:integration
npm run lint
```

Integration tests require `TEST_SUPABASE_URL` and
`TEST_SUPABASE_SERVICE_ROLE_KEY` for an isolated test database. Local Supabase
URLs are allowed by default. To use a dedicated remote test project, also set
`ALLOW_REMOTE_TEST_SUPABASE=true`; never point these variables at production.
See the [WebSocket event contract](../docs/api/WEBSOCKET_EVENTS.md) for the
documented Socket.IO protocol.

The target folder boundaries and incremental migration rules are described in
the [Project Structure & Migration Map](../docs/architecture/PROJECT_STRUCTURE_AND_MIGRATION.md).
