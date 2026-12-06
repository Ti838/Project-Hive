import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import bcryptjs from 'bcryptjs';
import jwt from 'jsonwebtoken';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'projecthive-unit-test-secret-that-is-never-used-in-production';
process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_ANON_KEY = 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
delete process.env.JWT_PRIVATE_KEY;
delete process.env.JWT_PUBLIC_KEY;
delete process.env.ENCLAVE_ENABLED;
delete process.env.ENCLAVE_RPC_URL;

const [
  { generateAccessToken, verifyAccessToken },
  { requireAdminToken },
  { hasAdminRole, adminAuthMiddleware },
  { normalizeBranding, sanitizeBrandAssetUrl, computeSecurityPostureScore },
  { isRestrictedAdminAccount },
] = await Promise.all([
  import('../../utils/jwt.utils.js'),
  import('../../controllers/admin.auth.controller.js'),
  import('../../middleware/adminAuth.js'),
  import('../../controllers/admin.shared.js'),
  import('../../controllers/auth.shared.js'),
]);

const { cacheService } = await import('../../services/cache.service.js');
const { invalidatePublicStats } = await import('../../services/stats.service.js');

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('password hashes use bcrypt cost 12 and verify the original password', async () => {
  const password = 'StrongPassword!2026';
  const hash = await bcryptjs.hash(password, 12);

  assert.match(hash, /^\$2[ab]\$12\$/);
  assert.equal(await bcryptjs.compare(password, hash), true);
  assert.equal(await bcryptjs.compare('WrongPassword!2026', hash), false);
});

test('access tokens reject tampering and expired signatures', () => {
  const payload = {
    id: 'test-user-uuid-1234',
    email: 'secops-test@projecthive.app',
    role: 'student',
  };
  const token = generateAccessToken(payload.id, payload.email, payload.role);
  const decoded = verifyAccessToken(token);

  assert.equal(decoded.id, payload.id);
  assert.equal(decoded.email, payload.email);
  assert.throws(() => verifyAccessToken(`${token.slice(0, -6)}abcdef`), /invalid/i);

  const expiredToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '-1s' });
  assert.throws(() => verifyAccessToken(expiredToken), /expired/i);
});

test('admin token middleware verifies tokens through the configured key signer', () => {
  const token = generateAccessToken('admin-test-id', 'admin@example.test', 'admin');
  const req = { headers: { authorization: `Bearer ${token}` } };
  const res = createResponse();
  let nextCalled = false;

  requireAdminToken(req, res, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(req.user.role, 'admin');

  const studentResponse = createResponse();
  const studentReq = {
    headers: {
      authorization: `Bearer ${generateAccessToken('student-test-id', 'student@example.test', 'student')}`,
    },
  };
  let studentNextCalled = false;

  requireAdminToken(studentReq, studentResponse, () => {
    studentNextCalled = true;
  });

  assert.equal(studentNextCalled, false);
  assert.equal(studentResponse.statusCode, 403);
});

test('database-backed admin authorization accepts only configured admin roles', () => {
  assert.equal(hasAdminRole('admin'), true);
  assert.equal(hasAdminRole('super_admin'), true);
  assert.equal(hasAdminRole('moderator'), true);
  assert.equal(hasAdminRole('student'), false);
  assert.equal(hasAdminRole('user'), false);
});

test('adminAuthMiddleware allows verified root .env admin tokens and blocks forged admin tokens', async () => {
  const prevAdminEmail = process.env.ADMIN_EMAIL;
  process.env.ADMIN_EMAIL = 'root-admin@projecthive.edu';
  try {
    const validToken = jwt.sign(
      { id: 'admin', email: 'root-admin@projecthive.edu', role: 'admin', type: 'admin_access' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    const req = { headers: { authorization: `Bearer ${validToken}` } };
    const res = createResponse();
    let nextCalled = false;

    await adminAuthMiddleware(req, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.equal(req.user.email, 'root-admin@projecthive.edu');
    assert.equal(req.user.role, 'admin');

    const forgedToken = jwt.sign(
      { id: 'admin', email: 'attacker@example.com', role: 'admin', type: 'admin_access' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    const forgedReq = { headers: { authorization: `Bearer ${forgedToken}` } };
    const forgedRes = createResponse();
    let forgedNextCalled = false;

    await adminAuthMiddleware(forgedReq, forgedRes, () => {
      forgedNextCalled = true;
    });

    assert.equal(forgedNextCalled, false);
    assert.equal(forgedRes.statusCode, 403);
  } finally {
    if (prevAdminEmail === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = prevAdminEmail;
  }
});

test('CORS allowedHeaders permit admin device telemetry headers', () => {
  const appSource = readFileSync(new URL('../../app.js', import.meta.url), 'utf8');
  assert.match(appSource, /'x-device-model'/);
  assert.match(appSource, /'x-device-gpu'/);
});

test('cacheService delPattern("*") clears cached admin/public keys', async () => {
  await cacheService.set('stats:public', { ok: true }, 60);
  await cacheService.set('projects:public:test', { projects: [] }, 60);
  await cacheService.delPattern('*');
  assert.equal(await cacheService.get('stats:public'), null);
  assert.equal(await cacheService.get('projects:public:test'), null);
});

test('every public table in the schema explicitly enables row-level security', () => {
  const schema = readFileSync(new URL('../../database/schema.sql', import.meta.url), 'utf8');
  const tables = [...schema.matchAll(/^CREATE TABLE IF NOT EXISTS "public"\."([^"]+)"/gm)]
    .map(([, table]) => table);
  const rlsEnabled = new Set(
    [...schema.matchAll(/^ALTER TABLE "public"\."([^"]+)" ENABLE ROW LEVEL SECURITY;/gm)]
      .map(([, table]) => table)
  );
  const unprotectedTables = tables.filter((table) => !rlsEnabled.has(table));

  assert.ok(tables.length > 0, 'schema should define public tables');
  assert.deepEqual(unprotectedTables, []);
});

test('schema does not seed a hard-coded administrator account', () => {
  const schema = readFileSync(new URL('../../database/schema.sql', import.meta.url), 'utf8');

  assert.doesNotMatch(schema, /INSERT INTO "public"\."users"/i);
});

test('schema and migration do not grant broad anon/authenticated read policies on sensitive tables', () => {
  const schema = readFileSync(new URL('../../database/schema.sql', import.meta.url), 'utf8');
  const migration = readFileSync(
    new URL('../../database/migrations/20261206_harden_client_rls_policies.sql', import.meta.url),
    'utf8'
  );
  const liveMigration = readFileSync(
    new URL('../../database/migrations/20261206_live_rls_and_security_hardening.sql', import.meta.url),
    'utf8'
  );

  // users table holds password_hash and token fields, so anon/all-rows select must not exist
  assert.doesNotMatch(
    schema,
    /CREATE POLICY "authenticated_select_users" ON "public"\."users"[\s\S]*?USING\s*\(true\)/i
  );
  assert.match(
    schema,
    /CREATE POLICY "authenticated_select_own_user" ON "public"\."users"\s+FOR SELECT TO authenticated USING \(\(?(?:select )?auth\.uid\(\)\)? = id\)/i
  );

  // Private messaging, calls, and friends tables must not expose USING (true) client policies
  for (const table of ['conversations', 'messages', 'dm_requests', 'call_sessions', 'call_participants', 'friends']) {
    const createBroadPolicyPattern = new RegExp(
      `CREATE POLICY "[^"]+" ON "public"\\."${table}"[^;]*(?:USING|WITH CHECK)\\s*\\(true\\)`,
      'i'
    );
    assert.doesNotMatch(schema, createBroadPolicyPattern, `${table} must not define broad true policy`);
  }

  for (const droppedPolicy of [
    'authenticated_select_users',
    'authenticated_select_conversations',
    'authenticated_insert_conversations',
    'authenticated_select_messages',
    'auth_call_sessions',
    'auth_call_participants',
    'auth_read_friends',
  ]) {
    assert.match(migration, new RegExp(`DROP POLICY IF EXISTS "${droppedPolicy}"`, 'i'));
    assert.match(liveMigration, new RegExp(`DROP POLICY IF EXISTS "${droppedPolicy}"`, 'i'));
  }

  assert.match(liveMigration, /DROP POLICY IF EXISTS "read dm_requests" ON "public"\."dm_requests"/i);
  assert.match(schema, /REVOKE EXECUTE ON FUNCTION "public"\."enforce_user_immutability"\(\) FROM PUBLIC, anon, authenticated/i);
  assert.match(liveMigration, /REVOKE EXECUTE ON FUNCTION "public"\."enforce_user_immutability"\(\) FROM PUBLIC, anon, authenticated/i);
});

test('branding sanitization rejects unsafe asset URLs and preserves customized brand fields', () => {
  assert.equal(sanitizeBrandAssetUrl('javascript:alert(1)', '/logo.png'), '/logo.png');
  assert.equal(sanitizeBrandAssetUrl('data:image/svg+xml;base64,PHN2Zz4=', '/logo.png'), '/logo.png');
  assert.equal(sanitizeBrandAssetUrl('https://cdn.example.com/logo.png', '/logo.png'), 'https://cdn.example.com/logo.png');

  const normalized = normalizeBranding({
    name: 'CampusForge',
    nameHighlight: 'Forge',
    dashboardBadge: 'Research Workspace',
    logo: 'https://cdn.example.com/custom.png',
    orgUrl: 'javascript:alert(1)',
  });

  assert.equal(normalized.name, 'CampusForge');
  assert.equal(normalized.nameHighlight, 'Forge');
  assert.equal(normalized.dashboardBadge, 'Research Workspace');
  assert.equal(normalized.logo, 'https://cdn.example.com/custom.png');
  assert.equal(normalized.orgUrl, 'https://bita-studio.vercel.app/');
});

test('isRestrictedAdminAccount isolates admin roles and configured ADMIN_EMAIL from student login', () => {
  const prevAdminEmail = process.env.ADMIN_EMAIL;
  process.env.ADMIN_EMAIL = 'boss@projecthive.edu';
  try {
    assert.equal(isRestrictedAdminAccount({ email: 'boss@projecthive.edu', role: 'user' }), true);
    assert.equal(isRestrictedAdminAccount({ email: 'mod@projecthive.edu', role: 'admin' }), true);
    assert.equal(isRestrictedAdminAccount({ email: 'mod@projecthive.edu', role: 'super_admin' }), true);
    assert.equal(isRestrictedAdminAccount({ email: 'mod@projecthive.edu', role: 'moderator' }), true);
    assert.equal(isRestrictedAdminAccount({ email: 'student@university.ac.bd', role: 'user' }), false);
  } finally {
    if (prevAdminEmail === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = prevAdminEmail;
  }
});

test('computeSecurityPostureScore reflects flags, banned users, and pending reports dynamically', () => {
  const baseline = computeSecurityPostureScore({
    flags: { emailVerification: false, rateLimitStrict: false },
    bannedUsers: 0,
    pendingReportsCount: 0,
  });
  assert.equal(baseline.score, 85);
  assert.equal(baseline.postureStatus, 'GUARDED');

  const hardened = computeSecurityPostureScore({
    flags: { emailVerification: true, rateLimitStrict: true },
    bannedUsers: 0,
    pendingReportsCount: 0,
  });
  assert.equal(hardened.score, 95);
  assert.equal(hardened.postureStatus, 'OPTIMAL');

  const penalized = computeSecurityPostureScore({
    flags: { emailVerification: false, rateLimitStrict: false },
    bannedUsers: 3,
    pendingReportsCount: 8,
  });
  assert.equal(penalized.score, 74);
  assert.equal(penalized.postureStatus, 'ELEVATED RISK');
});

test('invalidatePublicStats evicts cached public stats immediately', async () => {
  await cacheService.set('stats:public', { ok: true, users: 1 }, 60);
  assert.ok(await cacheService.get('stats:public'));
  await invalidatePublicStats({ section: 'users' });
  assert.equal(await cacheService.get('stats:public'), null);
});
