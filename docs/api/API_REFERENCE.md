# ProjectHive — RESTful API Contracts & Specification

> **Source of truth:** `server/routes/*.js` and `server/controllers/*.js`  
> **Base URL:** Configured via `NEXT_PUBLIC_API_URL` (Local default: `http://localhost:5000`)  
> **Authentication:** Bearer JWT in `Authorization` header (with HTTP-only cookie support for browser sessions)

---

## 1. Response & Error Conventions

ProjectHive routes return JSON objects tailored per endpoint family rather than a single global `{ success, data }` wrapper:

- Auth endpoints typically return `{ message, user, accessToken, refreshToken, ... }`.
- AI endpoints and calls endpoints typically include `{ ok: true, ... }` or `{ success: true, ... }`.
- Collection endpoints typically return named keys (`{ teams, pagination }`, `{ posts, ... }`, `{ conversations }`).
- Error responses use `{ error: "..." }` (sometimes with `code`, `message`, or `details`).

| HTTP Status | Semantic Meaning |
| :--- | :--- |
| `200 OK` | Request succeeded |
| `201 Created` | Resource successfully created |
| `400 Bad Request` | Validation failure or malformed payload |
| `401 Unauthorized` | Missing or invalid authentication token |
| `403 Forbidden` | Authenticated, but lacks required role or permission |
| `404 Not Found` | Requested resource does not exist |
| `429 Too Many Requests` | Rate limit threshold exceeded |
| `500 Server Error` | Unhandled backend exception (details omitted when `NODE_ENV=production`) |

---

## 2. Authentication Endpoints (`/api/auth`)

### `POST /api/auth/register`
Creates a new student account (or refreshes a pending email verification token for an unverified account).
- **Rate Limit (`authLimiter`):** 20 attempts / 15 minutes (`skipSuccessfulRequests: true`)
- **Request Body:** Accepts camelCase (`firstName`, `lastName`, `yearOfStudy`) or snake_case aliases (`first_name`, `last_name`, `department`, `year_of_study`):
  ```json
  {
    "email": "student@university.edu",
    "password": "SecurePassword123!",
    "firstName": "Rahim",
    "lastName": "Chowdhury",
    "university": "BUET",
    "major": "CSE",
    "yearOfStudy": 3
  }
  ```
- **Response (`201`):**
  ```json
  {
    "message": "Account created! Please check your email and click the verification link.",
    "emailSent": true,
    "requiresVerification": true,
    "user": {
      "id": "uuid",
      "firstName": "Rahim",
      "lastName": "Chowdhury",
      "email": "student@university.edu",
      "university": "BUET",
      "isVerified": false
    }
  }
  ```

### `POST /api/auth/login`
Authenticates a user, updates `user_sessions` metadata, sets auth cookies, and returns tokens.
- **Rate Limit (`authLimiter`):** 20 failed attempts / 15 minutes (`skipSuccessfulRequests: true`)
- **Request Body:**
  ```json
  {
    "email": "student@university.edu",
    "password": "SecurePassword123!"
  }
  ```
- **Response (`200`):**
  ```json
  {
    "message": "Login successful",
    "user": {
      "id": "uuid",
      "first_name": "Rahim",
      "last_name": "Chowdhury",
      "firstName": "Rahim",
      "lastName": "Chowdhury",
      "email": "student@university.edu",
      "role": "student",
      "isVerified": true
    },
    "accessToken": "eyJhbGciOi...",
    "refreshToken": "eyJhbGciOi...",
    "emailVerified": true
  }
  ```

---

## 3. Real-Time Media & Calls Endpoints (`/api/calls`)

### `POST /api/calls/token`
Generates an ephemeral LiveKit SFU JWT (`ttl: "4h"`) after verifying squad/project membership when `scope` is `'team'` or `'project'`.
- **Headers:** `Authorization: Bearer <token>`
- **Request Body:**
  ```json
  {
    "scope": "team",
    "targetId": "team-uuid",
    "callType": "video",
    "roomName": "ph-team-optional"
  }
  ```
- **Response (`200`):**
  ```json
  {
    "success": true,
    "token": "eyJhbGciOi...",
    "roomName": "ph-team-uuid",
    "livekitUrl": "wss://<configured-LIVEKIT_URL>",
    "callType": "video",
    "scope": "team",
    "caller": {
      "id": "uuid",
      "name": "Rahim Chowdhury",
      "avatar": null
    }
  }
  ```

---

## 4. HiveMind AI Endpoints (`/api/ai`)

### `POST /api/ai/translate-voice`

Translates an on-demand voice-note recording through the server-side VUI Labs
session. This endpoint requires a valid JWT and requires the account's saved
translation settings to be enabled.

- **Headers:** `Authorization: Bearer <token>`
- **Rate Limit:** 30 voice translation requests per user per check window
- **Request Body:**
  ```json
  {
    "pcmBase64": "<mono 16 kHz PCM16 base64>",
    "sourceLanguage": "zh",
    "targetLanguage": "en"
  }
  ```
- **Success (`200`):**
  ```json
  {
    "ok": true,
    "translation": "Translated text",
    "requestId": "provider-request-id",
    "provider": "luna"
  }
  ```
- **Important errors:** `403` when the setting or saved language pair differs,
  `400` for unsupported or identical languages, `413` for audio over the 45-second
  limit, `503` when `LUNA_API_KEY` is missing, and `502` for provider failures.

The provider key is not accepted in request bodies and must remain in
`LUNA_API_KEY` on the backend. A successful `/health` response does not verify
that the provider key is valid.

### `POST /api/ai/chat` and `POST /api/ai/execute`
Invokes the configured AI provider cascade via `server/controllers/ai.controller.js`.
- **Headers:** `Authorization: Bearer <token>`
- **Rate Limits:** `aiLimiter` (30 requests/minute per IP on `/api/ai`) plus controller in-memory quota (`checkLimit`: 60 requests/hour per user on `/chat` and `/execute`).
- **Chat Request Body (`POST /api/ai/chat`):**
  ```json
  {
    "message": "Break down our smart campus IoT project into a 4-week sprint plan.",
    "context": {
      "currentRoute": "/ai-studio",
      "teamId": "optional-uuid",
      "projectId": "optional-uuid"
    }
  }
  ```
- **Chat Response (`200`):**
  ```json
  {
    "ok": true,
    "reply": "### 4-Week Sprint Plan...",
    "provider": "Hive AI",
    "model": "Hive AI",
    "security": {},
    "timestamp": "2026-12-06T00:00:00.000Z"
  }
  ```
- **Capability Execution (`POST /api/ai/execute`):** Accepts `{ capability, prompt, parameters, context, imageBase64, mimeType }` and returns `{ ok: true, capability, output, provider: "Hive AI", model: "Hive AI", security, timestamp, metadata }`.

---

## 5. Team & Squad Endpoints (`/api/teams`)

### `GET /api/teams`
Lists searchable squads/communities with pagination.
- **Query Params:** `?skip=0&limit=20&page=1&search=ai&category=Engineering&type=all&isOpen=true`
- **Response (`200`):**
  ```json
  {
    "teams": [
      {
        "id": "uuid",
        "name": "Neural Pioneers",
        "memberCount": 3,
        "maxMembers": 5,
        "tags": ["ai", "python", "fastapi"]
      }
    ],
    "pagination": {
      "total": 1,
      "skip": 0,
      "limit": 20,
      "page": 1,
      "pages": 1,
      "hasMore": false
    }
  }
  ```

### `POST /api/teams`
Creates a new squad (`leader_id` = `req.user.id`).
- **Request Body:** Accepts `name`, `description`, `maxMembers`, `category`, `tags`, `isOpen`, `avatarUrl`, `bannerUrl`, `type`, `rules`.
- **Response (`201`):** `{ "message": "Team created successfully", "team": { ... } }`

---

## 6. Administrative Endpoints (`/api/admin`)

*All routes in `server/routes/admin.routes.js` require a Bearer token verified by `adminAuthMiddleware` against a live database role lookup (`admin` or `super_admin`).*

### `GET /api/admin/health`
Returns server uptime, process memory usage, DB connectivity check (`ping`), active call count, and configured AI/email/LiveKit service indicators.
- **Response (`200`):** `{ "timestamp": "...", "uptimeSeconds": 120, "memory": { "rssMb": 95, "heapUsedMb": 52 }, "services": [ ... ] }`

### User & Content Moderation Routes
- `PATCH /api/admin/users/:id/ban` — Suspend/ban or unban a user account (`banUser`)
- `PATCH /api/admin/users/:id/role` — Update user role (`changeRole`)
- `DELETE /api/admin/users/:id` — Delete user account (`deleteUser`)
- `POST /api/admin/users/:id/strikes` — Issue a moderation strike (`issueStrike`)
- `PATCH /api/admin/reports/:id/resolve` — Resolve a content report (`resolveReport`)
- `PATCH /api/admin/flags` — Update persisted system flags (`updateFlags`)

