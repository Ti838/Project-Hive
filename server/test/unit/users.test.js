import test from 'node:test';
import assert from 'node:assert/strict';
import { errorHandler } from '../../middleware/errorHandler.js';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'projecthive-unit-test-secret-that-is-never-used-in-production';
process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_ANON_KEY = 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const [
  { sanitizeSearch, sanitizeUser, toClient, maskIp },
  { deleteOwnAccount, changePassword },
  { endorseSkill, addSkill },
  usersControllerFacade,
] = await Promise.all([
  import('../../controllers/users.shared.js'),
  import('../../controllers/users.account.controller.js'),
  import('../../controllers/users.skills.controller.js'),
  import('../../controllers/users.controller.js'),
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

test('users.controller preserves its full exported handler surface', () => {
  const expectedExports = [
    'getCurrentUser',
    'listUsers',
    'getRecommendedUsers',
    'getUserProfile',
    'updateProfile',
    'updateSettings',
    'searchUsers',
    'updateSkills',
    'addSkill',
    'removeSkill',
    'changePassword',
    'globalSearch',
    'endorseSkill',
    'deleteOwnAccount',
    'createSupportTicket',
    'getUserFriends',
    'getUserFollowers',
    'getUserFollowing',
    'getUserSessions',
    'revokeUserSession',
    'revokeOtherSessions',
  ];

  for (const name of expectedExports) {
    assert.equal(typeof usersControllerFacade[name], 'function', `Expected ${name} export`);
  }
});

test('sanitizeUser and toClient strip secret fields and normalize user shape', () => {
  const raw = {
    id: 'user-1',
    first_name: 'Ada',
    last_name: 'Lovelace',
    password_hash: 'secret-hash',
    refresh_tokens: ['tok-1'],
    email_verification_token: 'ev-tok',
    email_verification_expires: '2026-01-01',
    password_reset_token: 'pr-tok',
    password_reset_expires: '2026-01-01',
    skills: [{ name: 'TypeScript' }],
  };

  const sanitized = sanitizeUser(raw);
  assert.equal('password_hash' in sanitized, false);
  assert.equal('refresh_tokens' in sanitized, false);
  assert.equal('email_verification_token' in sanitized, false);
  assert.equal('password_reset_token' in sanitized, false);

  const client = toClient(raw);
  assert.equal(client.firstName, 'Ada');
  assert.equal(client.lastName, 'Lovelace');
  assert.equal(client.settings.theme, 'dark');
  assert.equal('password_hash' in client, false);
});

test('sanitizeSearch removes PostgREST filter characters and caps length', () => {
  assert.equal(sanitizeSearch("'; DROP TABLE users; -- %_(),"), 'DROP TABLE users');
  assert.equal(sanitizeSearch('a'.repeat(150)).length, 100);
  assert.equal(sanitizeSearch(null), '');
});

test('maskIp obscures trailing IPv4 octets', () => {
  assert.equal(maskIp('192.168.10.42'), '192.168.***.***');
  assert.equal(maskIp(''), '127.0.0.1');
});

test('deleteOwnAccount rejects deleting another user with HTTP 403', async () => {
  const req = { user: { id: 'user-a' }, params: { id: 'user-b' } };
  const res = createResponse();
  let nextErr = null;

  await deleteOwnAccount(req, res, (err) => {
    nextErr = err;
  });

  assert.equal(nextErr, null);
  assert.equal(res.statusCode, 403);
  assert.match(res.body.error, /only delete your own account/i);
});

test('endorseSkill rejects self-endorsement with HTTP 400', async () => {
  const req = { user: { id: 'user-a' }, params: { userId: 'user-a', skillId: 'skill-1' } };
  const res = createResponse();
  let nextErr = null;

  await endorseSkill(req, res, (err) => {
    nextErr = err;
  });

  assert.equal(nextErr, null);
  assert.equal(res.statusCode, 400);
});

test('changePassword validates missing and short passwords with HTTP 400', async () => {
  const resMissing = createResponse();
  await changePassword({ user: { id: 'u1' }, body: { currentPassword: 'old' } }, resMissing, (err) => errorHandler(err, {}, resMissing));
  assert.equal(resMissing.statusCode, 400);

  const resShort = createResponse();
  await changePassword({ user: { id: 'u1' }, body: { currentPassword: 'old', newPassword: 'short' } }, resShort, (err) => errorHandler(err, {}, resShort));
  assert.equal(resShort.statusCode, 400);
});

test('addSkill rejects missing or whitespace skill name with HTTP 400', async () => {
  const res = createResponse();
  await addSkill({ user: { id: 'u1' }, body: { name: '   ' } }, res, (err) => errorHandler(err, {}, res));
  assert.equal(res.statusCode, 400);
  assert.match(res.body.error, /skill name is required/i);
});

test('endorseSkill rejects blank skillId with HTTP 404', async () => {
  const res = createResponse();
  await endorseSkill({ user: { id: 'u1' }, params: { userId: 'u2', skillId: '   ' } }, res, (err) => errorHandler(err, {}, res));
  assert.equal(res.statusCode, 404);
});
