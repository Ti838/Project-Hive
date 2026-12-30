/**
 * ProjectHive Production Security Audit Test Suite
 * Conforms to OWASP ASVS 5.0.0 Level 2 & NIST SP 800-207 Zero-Trust Architecture
 */

import 'dotenv/config';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';

const testSupabaseUrl = process.env.TEST_SUPABASE_URL;
const testSupabaseServiceRoleKey = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY;

if (!testSupabaseUrl || !testSupabaseServiceRoleKey) {
  throw new Error(
    'Integration tests require TEST_SUPABASE_URL and TEST_SUPABASE_SERVICE_ROLE_KEY for a dedicated test database.'
  );
}

const testSupabaseHost = new URL(testSupabaseUrl).hostname;
const isLocalTestDatabase = ['localhost', '127.0.0.1', '::1'].includes(testSupabaseHost);
if (!isLocalTestDatabase && process.env.ALLOW_REMOTE_TEST_SUPABASE !== 'true') {
  throw new Error(
    'Remote integration databases are disabled by default. Set ALLOW_REMOTE_TEST_SUPABASE=true only for a dedicated test project.'
  );
}

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = testSupabaseUrl;
process.env.SUPABASE_SERVICE_ROLE_KEY = testSupabaseServiceRoleKey;
process.env.SUPABASE_ANON_KEY = process.env.TEST_SUPABASE_ANON_KEY || testSupabaseServiceRoleKey;
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
delete process.env.JWT_PRIVATE_KEY;
delete process.env.JWT_PUBLIC_KEY;
delete process.env.ENCLAVE_ENABLED;
delete process.env.ENCLAVE_RPC_URL;

const [{ supabaseAdmin }, { generateAccessToken }, { default: app }] = await Promise.all([
  import('../config/supabase.js'),
  import('../utils/jwt.utils.js'),
  import('../app.js'),
]);

let testServer;
let baseUrl;
let testUserId;
let testSessionId;
let testUserToken;

before(async () => {
  await new Promise((resolve, reject) => {
    testServer = app.listen(0, '127.0.0.1', () => {
      const { port } = testServer.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
    testServer.once('error', reject);
  });

  // Create a real user and live session so authMiddleware's live session/ban checks succeed.
  const email = `sec-suite-${crypto.randomUUID()}@example.test`;
  const { data: user, error: uErr } = await supabaseAdmin.from('users').insert({
    email,
    password_hash: 'not-used-in-token-test',
    first_name: 'Sec',
    last_name: 'Tester',
    role: 'user',
    is_verified: true,
    is_banned: false,
  }).select('id, email, role').single();
  if (uErr) throw uErr;
  testUserId = user.id;

  const { data: session, error: sErr } = await supabaseAdmin.from('user_sessions').insert({
    user_id: user.id,
    device_category: 'desktop',
    os_name: 'TestOS',
    browser_name: 'NodeTest',
    is_current: true,
  }).select('id').single();
  if (sErr) throw sErr;
  testSessionId = session.id;

  testUserToken = generateAccessToken(user.id, user.email, user.role, session.id);
});

after(async () => {
  if (testSessionId) {
    await supabaseAdmin.from('user_sessions').delete().eq('id', testSessionId);
  }
  if (testUserId) {
    await supabaseAdmin.from('users').delete().eq('id', testUserId);
  }
  if (testServer) {
    if (typeof testServer.closeAllConnections === 'function') {
      testServer.closeAllConnections();
    }
    await new Promise((resolve) => testServer.close(resolve));
  }
});

test('Security integration — non-admin users are blocked from admin routes', async () => {
  const res = await fetch(`${baseUrl}/api/admin/security/posture`, {
    headers: { 'Authorization': `Bearer ${testUserToken}` },
  });

  assert.equal(res.status, 403, 'Non-admin token must receive HTTP 403 Forbidden on admin routes');
  const data = await res.json();
  assert.ok(data.error, 'Response must return explicit security error message');
});

test('Security integration — protected endpoints reject unauthenticated requests', async () => {
  const res = await fetch(`${baseUrl}/api/users/me`);
  assert.equal(res.status, 401, 'Request without Authorization header must return HTTP 401');
});

test('Security integration — users cannot delete another user account', async () => {
  const victimId = '00000000-0000-0000-0000-000000000002';
  const res = await fetch(`${baseUrl}/api/users/${victimId}`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${testUserToken}` },
  });

  assert.equal(res.status, 403, 'User attempting to delete another user account must receive 403 Forbidden');
});

test('Security integration — search safely handles SQL-like input', async () => {
  const maliciousSearch = "'; DROP TABLE users; --";
  const res = await fetch(`${baseUrl}/api/users/search?q=${encodeURIComponent(maliciousSearch)}`);

  assert.equal(res.status, 200, 'Search input with SQL injection payload must be safely handled');
  const data = await res.json();
  assert.ok(data && (Array.isArray(data.users) || Array.isArray(data)), 'Sanitized response must return safe array');
});

test('Security integration — audit records persist in the dedicated test database', async () => {
  const testAction = 'TEST_SECOPS_INTEGRITY_CHECK';
  const testId = crypto.randomUUID();
  let auditTestFailure;

  try {
    const { data, error } = await supabaseAdmin.from('admin_audit_logs').insert([{
      admin_id: 'a0000000-0000-0000-0000-000000000001',
      admin_email: 'secops@projecthive.app',
      action: testAction,
      target_type: 'automated_test',
      target_id: testId,
      details: { passed: true, engine: 'ASVS_L2' },
      created_at: new Date().toISOString(),
    }]).select().single();

    assert.equal(error, null, 'Audit log insert must succeed');
    assert.equal(data.action, testAction, 'Audit record action must match');

    const { data: retrieved, error: retrievalError } = await supabaseAdmin
      .from('admin_audit_logs')
      .select('id, action, target_id')
      .eq('target_id', testId)
      .single();

    assert.equal(retrievalError, null, 'Audit record must be retrievable');
    assert.equal(retrieved.action, testAction);
  } catch (error) {
    auditTestFailure = error;
  }

  const { error: cleanupError } = await supabaseAdmin
    .from('admin_audit_logs')
    .delete()
    .eq('target_id', testId);
  if (auditTestFailure) throw auditTestFailure;
  if (cleanupError) throw cleanupError;
});
