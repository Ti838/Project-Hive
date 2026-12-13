# ProjectHive Security Verification Ledger

> **Status:** Partial repository verification, not a penetration test, security certification, or production sign-off.
> **Last updated:** 2026-12-13

Earlier statements that all findings were resolved or that no high-severity
issues remained are withdrawn. The checks below describe only evidence
available from this repository and the current execution environment.

## Verified locally

| Area | Evidence | Limitation |
| :--- | :--- | :--- |
| Admin token validation | Unit coverage verifies signature handling and role checks | Does not exercise a live Supabase account lookup |
| Schema & RLS policy guards | Live `ProjectHive` (`iekfvgjxkmgduxdvkuxf`) verified and hardened via [`20261206_live_rls_and_security_hardening.sql`](../../server/database/migrations/20261206_live_rls_and_security_hardening.sql) (all 36 tables have RLS enabled, permissive client policies removed, 0 SQL/RLS `db advisors` errors/warnings); `schema.sql` reconciled with live columns and guarded by unit tests | External Auth setting `auth_leaked_password_protection` remains disabled; API routes still rely on Express authorization because `service_role` bypasses RLS |
| Frontend build & lint | `npm run build` (`41/41` routes), `npx tsc --noEmit --pretty false` (0 errors), and `npm run lint` (0 errors, 102 warnings) pass | No full browser, accessibility, or end-to-end pass |
| Backend unit suite & lint | 41/41 unit tests pass (`npm test`) across the Luna and existing unit suites; `npm run lint` passes | Integration suite (`security-suite.js`) is blocked from production use and requires an isolated test database |
| Luna translation integration | `/health` returned HTTP 200 and the global WSS endpoint is configured in Render | Unit tests use mocks only; provider key validity, quota, and real voice/call output remain unverified |
| Dependency advisories | `npm audit` reports 0 vulnerabilities for root (`54` deps), `frontend` (`536` deps), and `server` production deps (`147` deps via `--omit=dev`) | Full `server` audit reports 5 moderate dev-only advisories in ESLint's `glob`/`rimraf` chain (fixed only by breaking major upgrade to `eslint@10.16.0`, not applied) |
| Live Vercel & backend probes | Live Vercel `projecthive` (`https://projecthive-bd.vercel.app`) and live Render `/health` returned HTTP 200 | Authenticated provider flows (Socket.IO auth, LiveKit SFU, AI keys, VUI Labs, Brevo SMTP), interactive browser E2E, and Dashboard-only Supabase Auth settings remain unverified |

## Outstanding verification

1. Enable Supabase Auth leaked password protection (`auth_leaked_password_protection`) in the Supabase Auth dashboard (if supported on plan).
2. Create or link a dedicated isolated Supabase test project (`TEST_SUPABASE_URL` / `TEST_SUPABASE_SERVICE_ROLE_KEY`) and run `npm run test:integration` without touching production data.
3. Verify authenticated Socket.IO connectivity, LiveKit SFU room join, AI providers (Groq/Gemini/OpenRouter), Brevo SMTP, Supabase Dashboard Auth leaked-password protection, and interactive browser E2E using an isolated test environment and test credentials, plus run `npm run test:integration` against an isolated Docker/separate-org Supabase project.
4. Perform real VUI Labs voice-note and live-call tests after setting `LUNA_API_KEY` in Render. Verify key status, quota, supported language behavior, and no translated audio rebroadcast.
5. Track ESLint toolchain upgrade (`eslint` major v10) in a separate dev-tooling update if desired to clear the 5 moderate dev-only advisories.
6. Test security-sensitive user journeys end-to-end and obtain qualified legal review of `/terms` and `/privacy` before claiming release or compliance readiness.

## Credential handling

A credential-like admin secret was previously included in a tracked README. The
working-tree copy has been replaced with placeholders and the fixed bootstrap
account was removed from the schema. Rotate any affected deployed credentials.
This change does not erase prior Git history or remote copies; history cleanup
requires an explicit repository-owner decision.

Any VUI Labs key shared outside an approved secret manager should be treated as
exposed: revoke it in the VUI Labs project, create a replacement, and set only
`LUNA_API_KEY` in the backend environment.

Admin login still depends on `ADMIN_EMAIL` and `ADMIN_PASSWORD` being configured
outside version control. The corresponding account must be registered with the
configured email so the database-backed admin middleware can verify its role.
