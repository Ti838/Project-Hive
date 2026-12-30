// Comprehensive end-to-end integration test suite against the disposable local stack:
// real PostgreSQL + PostgREST + Auth/Storage shim + Express + Socket.IO.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { createRequire } from 'node:module';
import { Server } from 'socket.io';
import { startLocalStack } from './stack/localStack.js';

const require = createRequire(import.meta.url);
const { io: ioClient } = require('../../frontend/node_modules/socket.io-client');

let stack;
let server;
let io;
let baseUrl;
let app;
let supabaseAdmin;
let hashToken;
let generateAccessToken;
let notify;
let processDeliveries;
let scanDeadlines;
let setIo;
let registerUserSocket;
let unregisterUserSocket;
let handleJoinRoom;
let handleLeaveRoom;
let handleSendMessage;
let safely;
let socketAuthMiddleware;

async function api(path, { method = 'GET', token, body, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  return { status: res.status, json, headers: res.headers };
}

async function createAndLogin({ email, password = 'StrongPassword123!', firstName = 'Test', lastName = 'User', role = 'user' }) {
  const reg = await api('/api/auth/register', {
    method: 'POST',
    body: {
      firstName, lastName, email, password, termsAccepted: true,
      country: 'Bangladesh', university: 'BUET', department: 'CSE', academicLevel: 'Undergraduate',
    },
  });
  assert.equal(reg.status, 201, `register failed for ${email}: ${JSON.stringify(reg.json)}`);
  const userId = reg.json.user.id;
  await stack.sql('UPDATE users SET is_verified = true, role = $2 WHERE id = $1', [userId, role]);
  if (['moderator', 'admin', 'super_admin'].includes(role)) {
    const sess = (await stack.sql(
      "INSERT INTO user_sessions (user_id, device_category, os_name, browser_name, is_current) VALUES ($1, 'desktop', 'TestOS', 'NodeTest', true) RETURNING id",
      [userId],
    )).rows[0].id;
    return { id: userId, email, password, accessToken: generateAccessToken(userId, email, role, sess), refreshToken: null };
  }
  const login = await api('/api/auth/login', {
    method: 'POST',
    body: { email, password, remember: true },
  });
  assert.equal(login.status, 200, `login failed for ${email}: ${JSON.stringify(login.json)}`);
  return { id: userId, email, password, accessToken: login.json.accessToken, refreshToken: login.json.refreshToken };
}

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const s = ioClient(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      timeout: 5000,
    });
    const timer = setTimeout(() => { s.disconnect(); reject(new Error('socket connect timeout')); }, 5000);
    s.once('connect', () => { clearTimeout(timer); resolve(s); });
    s.once('connect_error', (err) => { clearTimeout(timer); s.disconnect(); reject(err); });
  });
}

function waitForEvent(socket, event, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (data) => { clearTimeout(timer); resolve(data); });
  });
}

before(async () => {
  stack = await startLocalStack();

  process.env.NODE_ENV = 'test';
  process.env.SUPABASE_URL = stack.url;
  process.env.SUPABASE_SERVICE_ROLE_KEY = stack.serviceKey;
  process.env.SUPABASE_ANON_KEY = stack.anonKey;
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  process.env.RATE_LIMIT_MAX_REQUESTS = '5000';
  process.env.EMAIL_RATE_LIMIT_MAX = '1000';
  process.env.AUTH_RATE_LIMIT_MAX = '1000';
  delete process.env.JWT_PRIVATE_KEY;
  delete process.env.JWT_PUBLIC_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GROQ_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  delete process.env.AI_COMPATIBLE_API_KEY;
  delete process.env.RESEND_API_KEY;
  delete process.env.BREVO_API_KEY;
  delete process.env.SMTP_HOST;

  const mods = await Promise.all([
    import('../app.js'),
    import('../config/supabase.js'),
    import('../services/session.service.js'),
    import('../services/notification.service.js'),
    import('../services/socket.service.js'),
    import('../middleware/socketAuth.js'),
    import('../utils/jwt.utils.js'),
  ]);
  app = mods[0].default;
  supabaseAdmin = mods[1].supabaseAdmin;
  hashToken = mods[2].hashToken;
  notify = mods[3].notify;
  processDeliveries = mods[3].processDeliveries;
  scanDeadlines = mods[3].scanDeadlines;
  setIo = mods[4].setIo;
  registerUserSocket = mods[4].registerUserSocket;
  unregisterUserSocket = mods[4].unregisterUserSocket;
  handleJoinRoom = mods[4].handleJoinRoom;
  handleLeaveRoom = mods[4].handleLeaveRoom;
  handleSendMessage = mods[4].handleSendMessage;
  safely = mods[4].safely;
  generateAccessToken = mods[6].generateAccessToken;
  socketAuthMiddleware = mods[5].socketAuthMiddleware;

  server = http.createServer(app);
  io = new Server(server, {
    cors: { origin: true, credentials: true },
    transports: ['websocket', 'polling'],
  });
  setIo(io);
  io.use(socketAuthMiddleware);
  io.on('connection', (socket) => {
    const on = (event, handler) => socket.on(event, safely(socket, handler));
    registerUserSocket(socket).catch(() => {});
    on('join:room', (d) => handleJoinRoom(socket, d));
    on('leave:room', (d) => handleLeaveRoom(socket, d));
    on('message:send', (d) => handleSendMessage(socket, d));
    socket.on('disconnect', () => {
      handleLeaveRoom(socket);
      unregisterUserSocket(socket);
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (io) await new Promise((r) => io.close(r));
  if (server) {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
  if (stack) await stack.stop();
});

test('1. auth lifecycle: register, verify, login, refresh rotation, logout, password reset', async () => {
  const email = 'lifecycle@example.test';
  const bad = await api('/api/auth/register', {
    method: 'POST',
    body: { firstName: 'A', lastName: 'B', email, password: 'short', termsAccepted: true },
  });
  assert.equal(bad.status, 400);

  const noTerms = await api('/api/auth/register', {
    method: 'POST',
    body: { firstName: 'A', lastName: 'B', email, password: 'StrongPassword123!' },
  });
  assert.equal(noTerms.status, 400);

  const reg = await api('/api/auth/register', {
    method: 'POST',
    body: {
      firstName: 'Life', lastName: 'Cycle', email, password: 'StrongPassword123!',
      termsAccepted: true, country: 'Bangladesh', university: 'BUET', department: 'CSE', academicLevel: 'Undergraduate',
    },
  });
  assert.equal(reg.status, 201);
  const userId = reg.json.user.id;

  // Set a known verification token hash and verify
  const verifyToken = crypto.randomBytes(24).toString('hex');
  await stack.sql('UPDATE users SET email_verification_token = $2, email_verification_expires = NOW() + INTERVAL \'1 day\' WHERE id = $1', [userId, hashToken(verifyToken)]);
  const ver = await api(`/api/auth/verify-email?token=${verifyToken}`);
  assert.equal(ver.status, 200);

  const login = await api('/api/auth/login', { method: 'POST', body: { email, password: 'StrongPassword123!', remember: true } });
  assert.equal(login.status, 200);
  const { accessToken, refreshToken } = login.json;
  assert.ok(accessToken && refreshToken);

  // Refresh rotation issues new accessToken & refreshToken; reusing old refresh token fails and revokes session
  const ref1 = await api('/api/auth/refresh', { method: 'POST', body: { refreshToken } });
  assert.equal(ref1.status, 200);
  assert.ok(ref1.json.accessToken);
  const activeToken = ref1.json.accessToken;
  const activeRefresh = ref1.json.refreshToken || refreshToken;

  if (ref1.json.refreshToken) {
    // Inside 30s grace window: concurrent tab gets accessToken only (no new refreshToken)
    const grace = await api('/api/auth/refresh', { method: 'POST', body: { refreshToken } });
    assert.equal(grace.status, 200);
    assert.ok(grace.json.accessToken);
    assert.equal(grace.json.refreshToken, undefined);

    // After grace window expires: replay must fail with 401 and revoke the entire session
    await stack.sql("UPDATE user_sessions SET last_active_at = NOW() - INTERVAL '31 seconds' WHERE user_id = $1", [userId]);
    const reuse = await api('/api/auth/refresh', { method: 'POST', body: { refreshToken } });
    assert.equal(reuse.status, 401);
    const afterReuse = await api('/api/auth/me', { token: activeToken });
    assert.equal(afterReuse.status, 401, 'reusing a rotated refresh token after grace must revoke the session');
  }

  // Fresh login then logout revokes session
  const login2 = await api('/api/auth/login', { method: 'POST', body: { email, password: 'StrongPassword123!' } });
  assert.equal(login2.status, 200);
  const out = await api('/api/auth/logout', { method: 'POST', token: login2.json.accessToken, body: { refreshToken: activeRefresh } });
  assert.equal(out.status, 200);
  const meAfterLogout = await api('/api/auth/me', { token: login2.json.accessToken });
  assert.equal(meAfterLogout.status, 401);

  // Password reset works and revokes old sessions
  const login3 = await api('/api/auth/login', { method: 'POST', body: { email, password: 'StrongPassword123!' } });
  const resetToken = crypto.randomBytes(24).toString('hex');
  await stack.sql('UPDATE users SET password_reset_token = $2, password_reset_expires = NOW() + INTERVAL \'1 hour\' WHERE id = $1', [userId, hashToken(resetToken)]);
  const forgot = await api('/api/auth/forgot-password', { method: 'POST', body: { email: 'nonexistent@example.test' } });
  assert.equal(forgot.status, 200);
  const reset = await api('/api/auth/reset-password', { method: 'POST', body: { token: resetToken, password: 'NewStrongPassword456!' } });
  assert.equal(reset.status, 200);
  assert.equal((await api('/api/auth/me', { token: login3.json.accessToken })).status, 401);
  assert.equal((await api('/api/auth/login', { method: 'POST', body: { email, password: 'NewStrongPassword456!' } })).status, 200);
});

test('2. forged Google OAuth login is rejected and verified OAuth works', async () => {
  const noTok = await api('/api/auth/oauth/callback', {
    method: 'POST',
    body: { email: 'forged@example.test', googleId: 'fake-123', firstName: 'Evil' },
  });
  assert.equal(noTok.status, 400);

  const badTok = await api('/api/auth/oauth/callback', {
    method: 'POST',
    body: { supabaseAccessToken: 'not-a-valid-supabase-token' },
  });
  assert.equal(badTok.status, 401);

  // Unverified provider email rejected
  stack.authUsers.set('unverified-google', {
    id: 'sb-unverified-1',
    email: 'unverified@example.test',
    app_metadata: { provider: 'google' },
    user_metadata: { full_name: 'Unverified User' },
  });
  const unv = await api('/api/auth/oauth/callback', { method: 'POST', body: { supabaseAccessToken: 'unverified-google' } });
  assert.equal(unv.status, 401);

  // Verified provider email succeeds
  stack.authUsers.set('verified-google', {
    id: 'sb-verified-1',
    email: 'oauthok@example.test',
    email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: 'google' },
    user_metadata: { given_name: 'OAuth', family_name: 'Ok' },
  });
  const ok = await api('/api/auth/oauth/callback', { method: 'POST', body: { supabaseAccessToken: 'verified-google' } });
  assert.equal(ok.status, 200);
  assert.ok(ok.json.accessToken);
});

test('3. banned users and revoked sessions are blocked on REST and Socket.IO', async () => {
  const u = await createAndLogin({ email: 'banme@example.test' });
  const sock = await connectSocket(u.accessToken);
  const revokedEvent = waitForEvent(sock, 'session:revoked');

  await stack.sql('UPDATE users SET is_banned = true WHERE id = $1', [u.id]);
  // Invalidate cache by revoking via logout/sql
  const { forgetAccount } = await import('../services/account.service.js');
  forgetAccount(u.id);

  assert.equal((await api('/api/auth/me', { token: u.accessToken })).status, 403);
  await assert.rejects(() => connectSocket(u.accessToken));

  // Unban and revoke session
  await stack.sql('UPDATE users SET is_banned = false WHERE id = $1', [u.id]);
  forgetAccount(u.id);
  const { revokeSessions } = await import('../services/session.service.js');
  await revokeSessions(u.id);
  await revokedEvent;
  sock.disconnect();
  assert.equal((await api('/api/auth/me', { token: u.accessToken })).status, 401);
});

test('4. student and moderator privilege escalation is blocked', async () => {
  const student = await createAndLogin({ email: 'student-esc@example.test', role: 'user' });
  const mod = await createAndLogin({ email: 'mod-esc@example.test', role: 'moderator' });

  for (const path of ['/api/admin/me', '/api/admin/users', '/api/admin/flags', '/api/admin/security/posture', '/api/admin/audit-logs']) {
    assert.equal((await api(path, { token: student.accessToken })).status, 403, `student must be denied ${path}`);
  }
  assert.equal((await api('/api/admin/me', { token: mod.accessToken })).status, 200);
  assert.equal((await api(`/api/admin/users/${student.id}/role`, { method: 'PATCH', token: mod.accessToken, body: { role: 'super_admin' } })).status, 403);
  assert.equal((await api('/api/admin/flags', { method: 'PATCH', token: mod.accessToken, body: { maintenanceMode: true } })).status, 403);
  assert.equal((await api('/api/admin/security/posture', { token: mod.accessToken })).status, 403);
  assert.equal((await api('/api/admin/users', { method: 'GET', token: mod.accessToken })).status, 200);
  assert.equal((await api(`/api/admin/users/${student.id}`, { method: 'DELETE', token: mod.accessToken })).status, 403);
  assert.equal((await api('/api/admin/audit-logs', { token: mod.accessToken })).status, 403);
});

test('5. isolation: user A cannot read user B DMs, team chat, private project, files, tickets or AI history', async () => {
  const a = await createAndLogin({ email: 'iso-a@example.test', firstName: 'Alice' });
  const b = await createAndLogin({ email: 'iso-b@example.test', firstName: 'Bob' });
  const c = await createAndLogin({ email: 'iso-c@example.test', firstName: 'Charlie' });

  // Friendship B <-> C and DM message
  await stack.sql('INSERT INTO friends (user_id, friend_id) VALUES ($1, $2), ($2, $1)', [b.id, c.id]);
  const dmRoom = [b.id, c.id].sort().join('_');
  const dmSend = await api('/api/messages', { method: 'POST', token: b.accessToken, body: { roomId: dmRoom, content: 'secret dm' } });
  assert.equal(dmSend.status, 201);
  assert.equal((await api(`/api/messages/${encodeURIComponent(dmRoom)}`, { token: a.accessToken })).status, 403);

  // Private team chat owned by B
  const team = (await stack.sql("INSERT INTO teams (name, leader_id, max_members) VALUES ('SecretTeam', $1, 5) RETURNING id", [b.id])).rows[0].id;
  await stack.sql("INSERT INTO team_members (team_id, user_id, role) VALUES ($1, $2, 'leader')", [team, b.id]);
  const teamMsg = await api('/api/messages', { method: 'POST', token: b.accessToken, body: { roomId: team, content: 'secret team msg' } });
  assert.equal(teamMsg.status, 201);
  assert.equal((await api(`/api/messages/teams/${team}`, { token: a.accessToken })).status, 403);

  // Private project + file owned by B
  const proj = await api('/api/projects', {
    method: 'POST', token: b.accessToken,
    body: { title: 'Private Secret Project', description: 'Top secret project details here', category: 'web', visibility: 'private' },
  });
  assert.equal(proj.status, 201);
  const projectId = proj.json.project.id;
  const upload = await api(`/api/projects/${projectId}/workspace/files`, {
    method: 'POST', token: b.accessToken,
    body: {
      fileName: 'notes.txt',
      mimeType: 'text/plain',
      dataBase64: Buffer.from('confidential notes').toString('base64'),
    },
  });
  assert.equal(upload.status, 201, `upload failed: ${JSON.stringify(upload.json)}`);
  const fileId = upload.json.file.id;
  assert.equal((await api(`/api/projects/${projectId}`, { token: a.accessToken })).status, 404);
  assert.equal((await api(`/api/projects/${projectId}/workspace/files`, { token: a.accessToken })).status, 404);
  assert.equal((await api(`/api/projects/${projectId}/workspace/files/${fileId}/link`, { token: a.accessToken })).status, 404);

  // Support ticket owned by B
  const ticket = await api('/api/support/tickets', {
    method: 'POST', token: b.accessToken,
    body: { subject: 'Private ticket', description: 'I need help with my private issue', category: 'technical' },
  });
  assert.equal(ticket.status, 201);
  assert.ok([403, 404].includes((await api(`/api/support/tickets/${ticket.json.ticket.id}`, { token: a.accessToken })).status));

  // AI conversation owned by B
  const convId = (await stack.sql("INSERT INTO ai_conversations (user_id, capability, title) VALUES ($1, 'copilot_chat', 'Secret AI') RETURNING id", [b.id])).rows[0].id;
  await stack.sql("INSERT INTO ai_messages (conversation_id, role, content) VALUES ($1, 'user', 'secret prompt')", [convId]);
  assert.equal((await api(`/api/ai/conversations/${convId}`, { token: a.accessToken })).status, 404);
  assert.equal((await api(`/api/ai/conversations/${convId}`, { method: 'DELETE', token: a.accessToken })).status, 404);
});

test('6. full project lifecycle: create, invite, apply, accept, team-full race, tasks, version conflict, deps, milestones, status, soft delete/restore', async () => {
  const lead = await createAndLogin({ email: 'p-lead@example.test', firstName: 'Lead' });
  const inv = await createAndLogin({ email: 'p-inv@example.test', firstName: 'Invited' });
  const app1 = await createAndLogin({ email: 'p-app1@example.test', firstName: 'AppOne' });
  const app2 = await createAndLogin({ email: 'p-app2@example.test', firstName: 'AppTwo' });

  const create = await api('/api/projects', {
    method: 'POST', token: lead.accessToken,
    body: {
      title: 'Lifecycle Capstone', description: 'A complete capstone project lifecycle test',
      category: 'ai_ml', visibility: 'public', status: 'team_formation', lookingForMembers: true, maxMembers: 3,
      requiredSkills: ['TypeScript', 'Postgres'],
    },
  });
  assert.equal(create.status, 201, JSON.stringify(create.json));
  const pid = create.json.project.id;

  // Invite & accept
  const invite = await api(`/api/projects/${pid}/invitations`, { method: 'POST', token: lead.accessToken, body: { userId: inv.id, role: 'member' } });
  assert.equal(invite.status, 201);
  const acceptInv = await api(`/api/invitations/${invite.json.invitation.id}/accept`, { method: 'POST', token: inv.accessToken });
  assert.equal(acceptInv.status, 200);

  // Two applicants race for the last slot (maxTeamSize = 3; lead + inv = 2 already filled)
  const a1 = await api(`/api/projects/${pid}/applications`, { method: 'POST', token: app1.accessToken, body: { role: 'Developer', message: 'Pick me!' } });
  const a2 = await api(`/api/projects/${pid}/applications`, { method: 'POST', token: app2.accessToken, body: { role: 'Developer', message: 'No pick me!' } });
  assert.equal(a1.status, 201);
  assert.equal(a2.status, 201);

  const [r1, r2] = await Promise.all([
    api(`/api/projects/${pid}/applications/${a1.json.application.id}/accept`, { method: 'POST', token: lead.accessToken }),
    api(`/api/projects/${pid}/applications/${a2.json.application.id}/accept`, { method: 'POST', token: lead.accessToken }),
  ]);
  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [200, 409], `exactly one applicant should win the last slot: ${JSON.stringify([r1, r2])}`);

  // Milestone
  const ms = await api(`/api/projects/${pid}/workspace/milestones`, {
    method: 'POST', token: lead.accessToken,
    body: { title: 'M1 Design', description: 'Initial design phase' },
  });
  assert.equal(ms.status, 201);

  // Tasks + version conflict + dependencies
  const t1 = await api(`/api/projects/${pid}/workspace/tasks`, {
    method: 'POST', token: lead.accessToken,
    body: { title: 'Schema', status: 'todo', priority: 'high', milestoneId: ms.json.milestone.id },
  });
  const t2 = await api(`/api/projects/${pid}/workspace/tasks`, {
    method: 'POST', token: lead.accessToken,
    body: { title: 'API', status: 'todo', priority: 'medium', milestoneId: ms.json.milestone.id },
  });
  assert.equal(t1.status, 201);
  assert.equal(t2.status, 201);

  const dep = await api(`/api/projects/${pid}/workspace/tasks/${t2.json.task.id}/dependencies`, {
    method: 'POST', token: lead.accessToken,
    body: { dependsOnId: t1.json.task.id },
  });
  assert.equal(dep.status, 201);

  // Cycle should be rejected
  const cycle = await api(`/api/projects/${pid}/workspace/tasks/${t1.json.task.id}/dependencies`, {
    method: 'POST', token: lead.accessToken,
    body: { dependsOnId: t2.json.task.id },
  });
  assert.ok([400, 409].includes(cycle.status), `dependency cycle must be rejected, got ${cycle.status}`);

  // Optimistic concurrency version conflict
  const v1 = t1.json.task.version;
  const upd1 = await api(`/api/projects/${pid}/workspace/tasks/${t1.json.task.id}`, {
    method: 'PATCH', token: lead.accessToken, body: { title: 'Schema v2', version: v1 },
  });
  assert.equal(upd1.status, 200);
  const stale = await api(`/api/projects/${pid}/workspace/tasks/${t1.json.task.id}`, {
    method: 'PATCH', token: lead.accessToken, body: { title: 'Stale write', version: v1 },
  });
  assert.equal(stale.status, 409);

  // Status change
  const st = await api(`/api/projects/${pid}/status`, { method: 'PATCH', token: lead.accessToken, body: { status: 'active' } });
  assert.equal(st.status, 200);

  // Soft delete & restore
  const del = await api(`/api/projects/${pid}`, { method: 'DELETE', token: lead.accessToken });
  assert.equal(del.status, 200);
  assert.equal((await api(`/api/projects/${pid}`, { token: inv.accessToken })).status, 404);
  const res = await api(`/api/projects/${pid}/restore`, { method: 'POST', token: lead.accessToken });
  assert.equal(res.status, 200);
  assert.equal((await api(`/api/projects/${pid}`, { token: inv.accessToken })).status, 200);
});

test('7. notifications: de-duplication, retry, and preferences', async () => {
  const u = await createAndLogin({ email: 'notif@example.test' });
  const first = await notify({ userId: u.id, type: 'tasks', title: 'Assigned', message: 'Task A', eventKey: 'evt:dedup-1' });
  const second = await notify({ userId: u.id, type: 'tasks', title: 'Assigned', message: 'Task A', eventKey: 'evt:dedup-1' });
  assert.ok(first, 'first notification should persist');
  assert.equal(second, null, 'duplicate eventKey must not create a second notification');

  // Preferences mute
  const pref = await api('/api/notifications/preferences', {
    method: 'PUT', token: u.accessToken,
    body: { muted: ['tasks'], email: [] },
  });
  assert.equal(pref.status, 200);
  const muted = await notify({ userId: u.id, type: 'tasks', title: 'Muted', message: 'Should skip', eventKey: 'evt:muted-1' });
  assert.equal(muted, null);

  // Email delivery retry state machine
  await stack.sql(
    "INSERT INTO notification_deliveries (notification_id, channel, status, attempts, next_attempt_at) VALUES ($1, 'email', 'pending', 0, NOW() - INTERVAL '1 minute')",
    [first.id],
  );
  const failRun = await processDeliveries(async () => ({ ok: false, error: 'smtp down' }));
  assert.equal(failRun.due, 1);
  assert.equal(failRun.sent, 0);
  const [afterFail] = (await stack.sql('SELECT status, attempts, last_error FROM notification_deliveries WHERE notification_id = $1', [first.id])).rows;
  assert.equal(afterFail.status, 'failed');
  assert.equal(afterFail.attempts, 1);
  assert.equal(afterFail.last_error, 'smtp down');

  await stack.sql("UPDATE notification_deliveries SET next_attempt_at = NOW() - INTERVAL '1 second' WHERE notification_id = $1", [first.id]);
  const okRun = await processDeliveries(async () => ({ ok: true }));
  assert.equal(okRun.sent, 1);
  const [afterOk] = (await stack.sql('SELECT status, attempts FROM notification_deliveries WHERE notification_id = $1', [first.id])).rows;
  assert.equal(afterOk.status, 'sent');
  assert.equal(afterOk.attempts, 2);

  // Deadline scan does not throw
  await scanDeadlines();
});

test('8. university import, duplicates, rollback, and verification', async () => {
  const admin = await createAndLogin({ email: 'uni-admin@example.test', role: 'super_admin' });
  const student = await createAndLogin({ email: 'uni-student@example.test', role: 'user' });

  const csv = [
    'name,country_code,city,website,email_domains',
    'TestTech University,BD,Dhaka,https://testtech.edu.bd,testtech.edu.bd',
    'The TestTech University,BD,Dhaka,https://testtech.edu.bd,testtech.edu.bd',
    'Bad Row,,Nowhere,,',
  ].join('\n');

  const imp = await api('/api/universities/admin/imports', {
    method: 'POST', token: admin.accessToken,
    body: { format: 'csv', content: csv, source: { name: 'LocalTestDataset', url: 'https://example.test/ds', license: 'CC0-1.0' } },
  });
  assert.equal(imp.status, 201, JSON.stringify(imp.json));
  assert.equal(imp.json.import.inserted_rows, 1);
  assert.equal(imp.json.import.duplicate_rows, 1);
  assert.equal(imp.json.import.failed_rows, 1);

  const list = await api('/api/universities?search=TestTech');
  assert.equal(list.status, 200);
  const uniId = list.json.universities[0].id;
  assert.equal(list.json.universities[0].verification_status, 'unverified');

  // Admin verify requires evidence
  const badVerify = await api(`/api/universities/admin/${uniId}/status`, { method: 'POST', token: admin.accessToken, body: { action: 'verify', evidence: 'no' } });
  assert.equal(badVerify.status, 400);
  const okVerify = await api(`/api/universities/admin/${uniId}/status`, {
    method: 'POST', token: admin.accessToken, body: { action: 'verify', evidence: 'https://ugc.gov.bd/testtech' },
  });
  assert.equal(okVerify.status, 200);

  // Student attaches to university and confirms via token
  const setUni = await api('/api/universities/me', { method: 'PUT', token: student.accessToken, body: { universityId: uniId } });
  assert.equal(setUni.status, 200);
  const verToken = crypto.randomBytes(24).toString('hex');
  await stack.sql(
    "INSERT INTO university_verifications (user_id, university_id, method, email, token_hash, expires_at) VALUES ($1, $2, 'email', 's@testtech.edu.bd', $3, NOW() + INTERVAL '1 day')",
    [student.id, uniId, hashToken(verToken)],
  );
  const confirm = await api('/api/universities/me/verification/confirm', { method: 'POST', body: { token: verToken } });
  assert.equal(confirm.status, 200);

  // Rollback keeps verified/in-use institution
  const rb = await api(`/api/universities/admin/imports/${imp.json.import.id}/rollback`, { method: 'POST', token: admin.accessToken });
  assert.equal(rb.status, 200);
  assert.equal(rb.json.kept, 1);

  // Fresh unused import rolls back cleanly
  const imp2 = await api('/api/universities/admin/imports', {
    method: 'POST', token: admin.accessToken,
    body: {
      format: 'json',
      content: JSON.stringify([{ name: 'Disposable Institute', country_code: 'US', city: 'Boston' }]),
      source: { name: 'LocalTestDataset2', license: 'CC0-1.0' },
    },
  });
  assert.equal(imp2.status, 201);
  const rb2 = await api(`/api/universities/admin/imports/${imp2.json.import.id}/rollback`, { method: 'POST', token: admin.accessToken });
  assert.equal(rb2.status, 200);
  assert.equal(rb2.json.removed, 1);
});

test('9. account deletion requires password and keeps shared teams/projects', async () => {
  const owner = await createAndLogin({ email: 'del-owner@example.test' });
  const mate = await createAndLogin({ email: 'del-mate@example.test' });

  const proj = await api('/api/projects', {
    method: 'POST', token: owner.accessToken,
    body: { title: 'Shared Survivor Project', description: 'Must survive owner account deletion', category: 'web', visibility: 'public', status: 'team_formation', lookingForMembers: true },
  });
  const pid = proj.json.project.id;
  const inv = await api(`/api/projects/${pid}/invitations`, { method: 'POST', token: owner.accessToken, body: { userId: mate.id, role: 'member' } });
  await api(`/api/invitations/${inv.json.invitation.id}/accept`, { method: 'POST', token: mate.accessToken });

  const wrongPw = await api(`/api/users/${owner.id}`, { method: 'DELETE', token: owner.accessToken, body: { password: 'wrong' } });
  assert.equal(wrongPw.status, 400);

  const del = await api(`/api/users/${owner.id}`, { method: 'DELETE', token: owner.accessToken, body: { password: owner.password } });
  assert.equal(del.status, 200);

  const survivor = await api(`/api/projects/${pid}`, { token: mate.accessToken });
  assert.equal(survivor.status, 200, 'shared project must survive owner deletion');
});

test('10. AI returns a clear error when no keys are configured', async () => {
  const u = await createAndLogin({ email: 'ai-nokey@example.test' });
  const status = await api('/api/ai/status', { token: u.accessToken });
  assert.equal(status.status, 200);
  assert.equal(status.json.available, false);

  const chat = await api('/api/ai/chat', { method: 'POST', token: u.accessToken, body: { message: 'Hello AI' } });
  assert.equal(chat.status, 503);
  assert.equal(chat.json.code, 'AI_NOT_CONFIGURED');
});

test('11. Socket.IO join, send, unauthorized rejection, and reconnect', async () => {
  const u1 = await createAndLogin({ email: 'sock-1@example.test', firstName: 'S1' });
  const u2 = await createAndLogin({ email: 'sock-2@example.test', firstName: 'S2' });
  const intruder = await createAndLogin({ email: 'sock-3@example.test', firstName: 'S3' });

  const team = (await stack.sql("INSERT INTO teams (name, leader_id, max_members) VALUES ('SockTeam', $1, 5) RETURNING id", [u1.id])).rows[0].id;
  await stack.sql("INSERT INTO team_members (team_id, user_id, role) VALUES ($1, $2, 'leader'), ($1, $3, 'member')", [team, u1.id, u2.id]);

  const s1 = await connectSocket(u1.accessToken);
  const s2 = await connectSocket(u2.accessToken);
  const s3 = await connectSocket(intruder.accessToken);

  const joined1 = waitForEvent(s1, 'room:joined');
  s1.emit('join:room', { roomId: team });
  assert.equal((await joined1).roomId, team);

  const joined2 = waitForEvent(s2, 'room:joined');
  s2.emit('join:room', { roomId: team });
  assert.equal((await joined2).roomId, team);

  // Intruder rejected
  const err3 = waitForEvent(s3, 'error');
  s3.emit('join:room', { roomId: team });
  assert.ok((await err3).message);

  // Send and receive
  const received = waitForEvent(s2, 'message:received');
  const ack = await new Promise((resolve) => s1.emit('message:send', { roomId: team, content: 'hello socket' }, resolve));
  assert.equal(ack.ok, true);
  assert.equal((await received).content, 'hello socket');

  // Reconnect flow
  s2.disconnect();
  const s2b = await connectSocket(u2.accessToken);
  const rejoined = waitForEvent(s2b, 'room:joined');
  s2b.emit('join:room', { roomId: team });
  assert.equal((await rejoined).roomId, team);

  s1.disconnect();
  s2b.disconnect();
  s3.disconnect();
});
