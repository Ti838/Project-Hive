# ProjectHive — LiveKit SFU Setup & Media Troubleshooting

> **Service:** LiveKit WebRTC Selective Forwarding Unit (SFU)  
> **Server Endpoint:** Configured via `LIVEKIT_URL` (`NEXT_PUBLIC_LIVEKIT_URL` fallback, local default `ws://127.0.0.1:7880`)

---

## 1. SFU Media Routing Overview

ProjectHive utilizes LiveKit Cloud SFU rather than peer-to-peer mesh. In this architecture:
1. Each client publishes their camera, microphone, or screen share track to the SFU once.
2. The SFU forwards incoming tracks to subscribers using adaptive stream delivery (**Dynacast** and **Simulcast** when supported by the room/client).
3. Client uplink fanout avoids peer-to-peer $O(N^2)$ mesh uploads, though real capacity limits depend on the provisioned LiveKit server/tier and were not load-tested in this repo.

```mermaid
graph TD
    subgraph Client_A ["Student A (Publisher)"]
        CamA["Camera 1080p"]
        MicA["Audio 48kHz"]
    end

    subgraph LiveKit_SFU ["LiveKit Cloud SFU Core"]
        Transcoder["Adaptive Simulcast Engine"]
        HighTier["High: 1080p @ 30fps"]
        MedTier["Medium: 720p @ 30fps"]
        LowTier["Low: 360p @ 15fps"]

        Transcoder --> HighTier
        Transcoder --> MedTier
        Transcoder --> LowTier
    end

    subgraph Client_B ["Student B (High-Speed Fiber)"]
        ScreenB["Receives High Tier"]
    end

    subgraph Client_C ["Student C (Mobile 4G / Congested)"]
        ScreenC["Receives Low Tier"]
    end

    CamA & MicA -->|"Single WebRTC Stream"| Transcoder
    HighTier --> ScreenB
    LowTier --> ScreenC
```

---

## 2. Ephemeral Token Minting Implementation

The backend issues short-lived LiveKit access tokens in [`server/services/livekit.service.js`](../../server/services/livekit.service.js) via `keySigner.signLiveKitGrant(...)`, called by [`server/controllers/calls.controller.js`](../../server/controllers/calls.controller.js) (`POST /api/calls/token`, `ttl: '4h'`, defaulting to `'2h'` in the helper):

```javascript
// server/services/livekit.service.js
import { keySigner } from './crypto/keySigner.service.js';

export async function createLiveKitToken({
  identity,
  name,
  roomName,
  metadata = {},
  canPublish = true,
  canSubscribe = true,
  ttl = '2h',
}) {
  return await keySigner.signLiveKitGrant({
    identity,
    name,
    roomName,
    metadata,
    canPublish,
    canSubscribe,
    ttl,
  });
}
```

---

## 3. WebRTC Diagnostics & NAT Traversal

If students experience connection timeouts on restricted university firewalls or mobile cellular networks:
1. **STUN Resolution:** Standard Google STUN (`stun:stun.l.google.com:19302`) resolves public IP and UDP port mappings.
2. **TURN Fallback:** If symmetric NAT blocks direct UDP transmission, LiveKit routes encrypted traffic through TLS TURN relay over TCP port 443.

