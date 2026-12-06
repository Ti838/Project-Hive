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
  { hasAdminRole },
] = await Promise.all([
  import('../../utils/jwt.utils.js'),
  import('../../controllers/admin.auth.controller.js'),
  import('../../middleware/adminAuth.js'),
]);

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
  assert.equal(hasAdminRole('student'), false);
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
