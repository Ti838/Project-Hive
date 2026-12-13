# ProjectHive — WebSocket & Real-Time Event Protocol Specification

> **Source of truth:** [`server/server.js`](../../server/server.js) and [`server/services/socket.service.js`](../../server/services/socket.service.js)  
> **Engine:** Socket.IO v4 (`['websocket', 'polling']`)  
> **Auth Handshake:** JWT passed via `auth.token` (or header) and verified by `socketAuthMiddleware`

---

## 1. Connection & Authentication Handshake

```mermaid
sequenceDiagram
    autonumber
    participant Client as Next.js Client (SocketContext)
    participant Server as Socket.IO Hub (server.js)
    participant Auth as socketAuthMiddleware

    Client->>Server: Connect { auth: { token: "jwt_bearer" } }
    Server->>Auth: Verify JWT Signature & Expiration
    alt Valid Token
        Auth-->>Server: socket.userId, socket.user
        Server->>Server: Join personal room `user_${id}`
        Server-->>Client: Event: "connect"
        Server-->>Client: Broadcast "status:update" & "user:status_changed"
    else Invalid / Expired Token
        Auth-->>Server: Error: Authentication failed
        Server-->>Client: Event: "connect_error"
    end
```

Clients also join chat rooms via `join:room` (`{ roomId }` or `"roomId"`), receiving `room:joined` (`{ roomId, onlineUsers }`), and leave via `leave:room`.

---

## 2. Real-Time Chat & Messaging Events

### `message:send` (Client $\rightarrow$ Server)
Dispatched when a user sends a message to a room (`roomId` or `teamId`), subject to per-socket burst rate limiting (10 messages / 2s) and 50,000 character cap.
```json
{
  "roomId": "userA_userB",
  "content": "Updated the circuit diagram in our wiki!",
  "type": "text",
  "media_url": "https://...",
  "voice_url": null,
  "voice_duration": null
}
```

### `message:received` (Server $\rightarrow$ Client)
Broadcast to `roomId` and dual-dispatched to `user_${recipientId}` (alongside `conversation:new_message` `{ roomId, message }`).
```json
{
  "id": "uuid",
  "content": "Updated the circuit diagram in our wiki!",
  "type": "text",
  "sender": {
    "id": "uuid",
    "first_name": "Rahim",
    "last_name": "Chowdhury",
    "avatar": null,
    "avatar_color": "#6366F1"
  },
  "roomId": "userA_userB",
  "createdAt": "2026-12-06T01:20:00.000Z",
  "status": "sent",
  "media_url": "https://..."
}
```

### Additional Messaging Listeners & Broadcasts
- `typing:start` / `typing:stop` $\rightarrow$ emits `user:typing` / `user:stopped_typing`
- `message:react` (`{ messageId, roomId, emoji }`) $\rightarrow$ emits `message:reaction`
- `message:read` (`{ roomId, friendId, messageIds }`) $\rightarrow$ emits `message:read_receipt` (`{ roomId, readBy, messageIds, timestamp }`)
- `message:ack_delivered` / `message:delivered` $\rightarrow$ emits `message:delivered`

---

## 3A. Opt-In Live Translation Events

These events are available only after the authenticated user enables translation
and saves a supported language pair in account settings. Each participant starts
a separate backend-owned provider stream.

```mermaid
sequenceDiagram
    participant UI as Call participant UI
    participant Socket as Socket.IO backend
    participant Luna as VUI Labs WSS

    UI->>Socket: luna:stream:start { streamId, sourceLanguage, targetLanguage }
    Socket->>Socket: Verify settings and language pair
    Socket->>Luna: Connect with X-API-Key
    Luna-->>Socket: Session started event
    Socket-->>UI: luna:stream:ready { streamId }
    loop Captured PCM16 frames
        UI->>Socket: luna:stream:audio { streamId, audio }
        Socket->>Luna: Binary PCM16 frame
        Luna-->>Socket: translation text event
        Socket-->>UI: luna:stream:caption { streamId, text, isFinal }
    end
    UI->>Socket: luna:stream:stop { streamId }
    Socket->>Luna: finish action
    Luna-->>Socket: completed event
    Socket-->>UI: luna:stream:ended { streamId }
```

| Event | Direction | Payload / purpose |
| :--- | :--- | :--- |
| `luna:stream:start` | Client to server | Stream ID plus source and target language |
| `luna:stream:ready` | Server to client | Provider session is ready |
| `luna:stream:audio` | Client to server | Binary PCM16 frame |
| `luna:stream:caption` | Server to client | Partial or final caption text |
| `luna:stream:error` | Server to client | Validation, provider, or stream error |
| `luna:stream:stop` | Client to server | Ends one stream or all stream sessions |
| `luna:stream:ended` | Server to client | Provider completion acknowledged |

The provider response is rendered as a local on-screen caption. It is not mixed
into the LiveKit call track or broadcast to other participants.

---

## 3. Squad Calling & SFU Signaling Events

### `call:initiate` (Client $\rightarrow$ Server)
Caller triggers a direct call notification (`socket.service.js` verifies friendship and emits `call:error` if offline or not friends). Also supported: `call:accept`, `call:decline`, `call:hangup`, `call:group`.
```json
{
  "roomId": "ph-dm-uuidA_dm_uuidB",
  "targetId": "recipient-user-uuid",
  "callerName": "Rahim Chowdhury",
  "isWebRTC": true,
  "isVoiceOnly": false
}
```

### `call:incoming` (Server $\rightarrow$ Client)
Sent to `user_${targetId}` and active target sockets.
```json
{
  "roomId": "ph-dm-uuidA_dm_uuidB",
  "callerName": "Rahim Chowdhury",
  "callerId": "caller-user-uuid",
  "isWebRTC": true,
  "isVoiceOnly": false
}
```

---

## 4. Administrative, Support & Notification Events

Emitted by backend controllers (`admin.shared.js`, `admin.system.controller.js`, `admin.support.controller.js`, `users.account.controller.js`, `socket.service.js`):

- `notification:new` — Targeted notification sent to `user_${recipientId}` via `broadcastNotification(...)`
- `admin:activity` — Real-time admin action feed entry (`{ time, action, details, admin }`)
- `admin:reload` — Prompts connected admin clients to refresh sections (`{ section }`)
- `flags:update` — Broadcasts updated runtime `system_flags`
- `ticket:new`, `ticket:update`, `ticket:delete`, `support:admin_update` — Real-time support ticket creation and resolution updates
- `system:emergency_alert` — Platform-wide emergency alert emitted by break-glass / emergency admin controls

