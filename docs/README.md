# ProjectHive 🐝 — Documentation Portal & Architectural Index

Welcome to the official technical documentation repository for **ProjectHive**, the university collaboration, squad recruitment, and capstone project incubation operating system.

---

## 📚 Master Documentation Directory

```mermaid
graph TD
    DocsRoot["docs/ (ProjectHive Documentation)"]

    DocsRoot --> Arch["1. Architecture & Design"]
    DocsRoot --> Sec["2. Security & Compliance"]
    DocsRoot --> API["3. API & Protocols"]
    DocsRoot --> Setup["4. Setup & Deployment"]
    DocsRoot --> UIUX["5. Design System & UI/UX"]
    DocsRoot --> Acad["6. Academic & Defense"]

    Arch --> Arch1["SYSTEM_ARCHITECTURE.md"]
    Arch --> Arch2["DATA_MODELS_AND_ERD.md"]
    Arch --> Arch3["PROJECT_STRUCTURE_AND_MIGRATION.md"]

    Sec --> Sec1["SECURITY_ARCHITECTURE.md"]
    Sec --> Sec2["AUDIT_REPORT.md"]

    API --> API1["API_REFERENCE.md"]
    API --> API2["WEBSOCKET_EVENTS.md"]

    Setup --> Set1["DEPLOYMENT_AND_SETUP.md"]
    Setup --> Set2["LIVEKIT_SFU_GUIDE.md"]
    Setup --> Set3["Server & Luna Configuration"]

    UIUX --> UI1["DESIGN_SYSTEM.md"]
    UIUX --> UI2["3D_AND_AUTH_EXPERIENCE.md (Workspace & Auth Report)"]

    Acad --> Acad1["SYSTEM_ANALYSIS_LAB_MANUAL.md"]
```

---

## 🗂️ Document Catalog

### 1. Architecture & System Design
- [**System Architecture Blueprint**](./architecture/SYSTEM_ARCHITECTURE.md): Complete system topologies, interactive workspace engine, real-time media SFU calling, cascading AI router, and request lifecycle diagrams.
- [**Data Models & ERD Specifications**](./architecture/DATA_MODELS_AND_ERD.md): PostgreSQL entity-relationship diagrams, schema definitions, Row Level Security (RLS) policies, and performance indexes.
- [**Project Structure & Migration Map**](./architecture/PROJECT_STRUCTURE_AND_MIGRATION.md): Verified current state, proposed feature boundaries, naming rules, and safe incremental migration gates.
- [**Implementation Roadmap & Verification Ledger**](./PROJECTHIVE_MASTER_ROADMAP.md): Current test evidence, known blockers, and phased work that remains.

### 2. Security & Compliance
- [**Security Architecture & RBAC Matrix**](./security/SECURITY_ARCHITECTURE.md): Defense-in-depth model, administrative physical boundary, live database privilege checks, and STRIDE threat mitigation.
- [**Security Audit & Forensic Report**](./security/AUDIT_REPORT.md): Vulnerability remediation ledger, verification commands, and test pass evidence.

### 3. API & Protocol Specifications
- [**RESTful API Reference**](./api/API_REFERENCE.md): Comprehensive request and response contracts for Auth, Users, Teams, Calls, AI, and Admin operations.
- [**WebSocket & Real-Time Event Protocol**](./api/WEBSOCKET_EVENTS.md): Socket.IO event directory, connection handshakes, messaging rooms, and incoming call signaling.

### 4. Setup, Deployment & Infrastructure
- [**Local Development & Cloud Deployment Guide**](./setup/DEPLOYMENT_AND_SETUP.md): Step-by-step installation, environment variables checklist, Vercel frontend and Render backend configuration.
- **Voice Translation Operations:** Keep `LUNA_API_KEY` in the backend secret manager only. Configure `LUNA_WS_URL` to `wss://api.vuilabs.ai/v1/interpret/stream` and verify through a real user audio flow rather than a health endpoint.
- [**LiveKit Cloud SFU Setup Guide**](./setup/LIVEKIT_SFU_GUIDE.md): Managed WebRTC SFU configuration, token minting implementation, dynacast, and NAT traversal.

### 5. Design System & Visual Experience
- [**Design System Specifications**](./ui-ux/DESIGN_SYSTEM.md): Obsidian dark slate and amber color tokens, centralized brand architecture, dynamic `<BrandLogo />` tokens, and zero-FOUC theme mechanics.
- [**Workspace & Auth Experience Report**](./ui-ux/3D_AND_AUTH_EXPERIENCE.md): Reference-based design matrix (Linear, Slack, LiveKit), 4-mode workspace preview, and student vs admin portal isolation.

### 6. Academic Research & Defense
- [**System Analysis & Design Lab Manual**](./academic/SYSTEM_ANALYSIS_LAB_MANUAL.md): Complete academic presentation slides, defense scripts in English & Bengali, competitor breakdown, and Work Breakdown Structure (WBS).
