import test from 'node:test';
import assert from 'node:assert/strict';
import { errorHandler } from '../../middleware/errorHandler.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'projecthive-unit-test-secret-that-is-never-used-in-production';
process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_ANON_KEY = 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const [
  { sanitizeUser },
  { register, login, refresh },
  { resetPassword },
  authControllerFacade,
  { cleanAIOutput, checkLimit },
  { buildCapabilityPrompt, CAPABILITY_CONFIGS },
  aiControllerFacade,
] = await Promise.all([
  import('../../controllers/auth.shared.js'),
  import('../../controllers/auth.local.controller.js'),
  import('../../controllers/auth.password.controller.js'),
  import('../../controllers/auth.controller.js'),
  import('../../controllers/ai.providers.js'),
  import('../../controllers/ai.capabilities.js'),
  import('../../controllers/ai.controller.js'),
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

test('auth.controller preserves its full exported handler surface', () => {
  const expected = [
    'register',
    'verifyEmail',
    'resendVerification',
    'login',
    'refresh',
    'logout',
    'forgotPassword',
    'resetPassword',
    'getMe',
    'googleInitiate',
    'googleCallback',
    'googleCodeExchange',
  ];

  for (const name of expected) {
    assert.equal(typeof authControllerFacade[name], 'function', `Expected ${name} export`);
  }
});

test('auth sanitizeUser removes credential and token secrets', () => {
  const cleaned = sanitizeUser({
    id: 'u1',
    email: 'a@b.edu',
    password_hash: 'hash',
    refresh_tokens: ['r1'],
    email_verification_token: 'evt',
    email_verification_expires: '2026-01-01',
    password_reset_token: 'prt',
    password_reset_expires: '2026-01-01',
  });

  assert.equal(cleaned.email, 'a@b.edu');
  assert.equal('password_hash' in cleaned, false);
  assert.equal('refresh_tokens' in cleaned, false);
  assert.equal('email_verification_token' in cleaned, false);
  assert.equal('password_reset_token' in cleaned, false);
});

test('auth input validation enforces required fields, password lengths, and refresh token presence', async () => {
  const regMissing = createResponse();
  await register({ body: { email: 'a@b.edu' } }, regMissing, (err) => errorHandler(err, {}, regMissing));
  assert.equal(regMissing.statusCode, 400);

  const regShort = createResponse();
  await register({ body: { firstName: 'A', lastName: 'B', email: 'a@b.edu', password: '123' } }, regShort, (err) => errorHandler(err, {}, regShort));
  assert.equal(regShort.statusCode, 400);

  const loginMissing = createResponse();
  await login({ body: { email: 'a@b.edu' } }, loginMissing, (err) => errorHandler(err, {}, loginMissing));
  assert.equal(loginMissing.statusCode, 400);

  const refreshMissing = createResponse();
  await refresh({ body: {}, cookies: {} }, refreshMissing, (err) => errorHandler(err, {}, refreshMissing));
  assert.equal(refreshMissing.statusCode, 401);
  assert.equal(refreshMissing.body.code, 'TOKEN_MISSING');

  const resetShort = createResponse();
  await resetPassword({ body: { token: 'tok', password: 'short' } }, resetShort, (err) => errorHandler(err, {}, resetShort));
  assert.equal(resetShort.statusCode, 400);
});

test('ai.controller preserves its full exported handler surface including callAI', () => {
  const expected = [
    'callAI',
    'generateProjectIdeas',
    'generateProjectIdeasPublic',
    'chatWithAI',
    'executeHiveAICapability',
  ];

  for (const name of expected) {
    assert.equal(typeof aiControllerFacade[name], 'function', `Expected ${name} export`);
  }
});

test('cleanAIOutput strips reasoning tags and extracts final answer', () => {
  assert.equal(cleanAIOutput('<think>internal steps</think>Hello world'), 'Hello world');
  assert.equal(cleanAIOutput('Draft\n### Final Answer\nClean answer'), 'Clean answer');
});

test('buildCapabilityPrompt includes capability metadata and context', () => {
  assert.equal(Object.keys(CAPABILITY_CONFIGS).length, 11);
  const prompt = buildCapabilityPrompt({
    capability: 'architecture_design',
    prompt: 'Design a chat backend',
    context: { currentRoute: '/teams/1', projectName: 'Hive' },
  });
  assert.match(prompt, /Hive AI Architecture & System Designer/);
  assert.match(prompt, /Current Workspace: \/teams\/1/);
  assert.match(prompt, /Design a chat backend/);
});

test('checkLimit enforces per-key quota in isolated store', () => {
  const store = new Map();
  assert.equal(checkLimit('k1', 2, store), true);
  assert.equal(checkLimit('k1', 2, store), true);
  assert.equal(checkLimit('k1', 2, store), false);
});
