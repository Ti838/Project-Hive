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
| Schema RLS activation | Unit test checks every public table definition for an explicit RLS enable statement | Does not validate deployed grants or policy semantics |
| Frontend | Production build and TypeScript check completed | No full browser, accessibility, or end-to-end pass |
| Backend | Isolated unit tests and lint are available through the server package scripts | Integration suite has not been run against a dedicated test database |
| Public service probe | Frontend homepage returned HTTP 200; backend root and `/api` probes timed out after 15 seconds on 2026-12-06 | Single environment-specific probes; not proof of outage or availability |

## Outstanding verification

1. Review each database policy and grant for least privilege. The backend uses a
   service-role client that bypasses RLS, so every API authorization path must
   be checked separately.
2. Apply and verify database migrations only through a dedicated test/staging
   workflow. Do not use production credentials for integration tests.
3. Recheck backend health, WebSocket connectivity, and external providers using
   provider dashboards and authorized test credentials.
4. Complete dependency advisory triage and record the exact affected package
   paths and remediation decisions. Current `npm audit` reports no
   vulnerabilities for root/frontend dependencies or backend production
   dependencies. The backend development dependency tree reports five moderate
   findings through ESLint's `glob`/`rimraf` chain; `npm audit fix --force`
   proposes a breaking ESLint upgrade and was not applied.
5. Test security-sensitive user journeys, including admin bootstrap, account
   recovery, session revocation, and ownership checks, before claiming release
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
