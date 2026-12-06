# ProjectHive Security Verification Ledger

> **Status:** Partial repository verification, not a penetration test, security certification, or production sign-off.
> **Last updated:** 2026-12-06

Earlier statements that all findings were resolved or that no high-severity
issues remained are withdrawn. The checks below describe only evidence
available from this repository and the current execution environment.

## Verified locally

| Area | Evidence | Limitation |
| :--- | :--- | :--- |
| Admin token validation | Unit coverage verifies signature handling and role checks | Does not exercise a live Supabase account lookup |
| Schema & RLS policy guards | Unit tests verify explicit RLS enablement across all 35 public tables, no hard-coded admin insert, and source-level removal of permissive `anon`/`USING (true)` client policies on `users`, `conversations`, `messages`, `call_sessions`, `call_participants`, and `friends` (mirrored in `20261206_harden_client_rls_policies.sql`) | Source-only checks; does not validate deployed Supabase policies, grants, or schema vs. controller column drift (`DATA_MODELS_AND_ERD.md`) |
| Frontend build & lint | `npm run build` (`41/41` routes), `npx tsc --noEmit --pretty false` (0 errors), and `npm run lint` (0 errors, 253 warnings) pass | No full browser, accessibility, or end-to-end pass |
| Backend unit suite & lint | 29/29 unit tests pass (`npm test`) across 5 suites and `npm run lint` passes (0 errors, 36 warnings) | Integration suite (`security-suite.js`) has not been run without a dedicated isolated test database |
| Dependency advisories | `npm audit` reports 0 vulnerabilities for root (`54` deps), `frontend` (`536` deps), and `server` production deps (`147` deps via `--omit=dev`) | Full `server` audit reports 5 moderate dev-only advisories in ESLint's `glob`/`rimraf` chain (fixed only by breaking major upgrade to `eslint@10.16.0`, not applied) |
| Public service probe | Prior ledger recorded frontend HTTP 200 and backend 15s timeout on 2026-12-06 | Not re-probed without approved production monitoring access; timeout is not proof of outage |

## Outstanding verification

1. Review each deployed database policy, column layout, and grant for least
   privilege. The backend uses a service-role client that bypasses RLS, so every
   API authorization path must continue to be checked in Express controllers.
2. Apply `20261206_enable_user_sessions_rls.sql` and
   `20261206_harden_client_rls_policies.sql`, reconcile any schema vs. controller
   column differences, and run `npm run test:integration` only against a
   dedicated isolated Supabase test/staging database (never production).
3. Verify live backend health, Socket.IO connectivity, LiveKit SFU, AI
   providers (Groq/Gemini/OpenRouter), and Brevo SMTP using approved monitoring
   access and test credentials.
4. Track ESLint toolchain upgrade (`eslint` major v10) in a separate dev-tooling
   update if desired to clear the 5 moderate dev-only advisories.
5. Test security-sensitive user journeys end-to-end and obtain qualified legal
   review of `/terms` and `/privacy` before claiming release or compliance
   readiness.

## Credential handling

A credential-like admin secret was previously included in a tracked README. The
working-tree copy has been replaced with placeholders and the fixed bootstrap
account was removed from the schema. Rotate any affected deployed credentials.
This change does not erase prior Git history or remote copies; history cleanup
requires an explicit repository-owner decision.

Admin login still depends on `ADMIN_EMAIL` and `ADMIN_PASSWORD` being configured
outside version control. The corresponding account must be registered with the
configured email so the database-backed admin middleware can verify its role.
