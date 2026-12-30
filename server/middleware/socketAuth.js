// Socket.IO handshake authentication. Applies the same live account and session checks as the REST API.

import { authenticateToken } from './auth.js';

function parseCookie(header = '') {
  return Object.fromEntries(header.split(';').map((c) => {
    const i = c.indexOf('=');
    return i < 0 ? [c.trim(), ''] : [c.slice(0, i).trim(), c.slice(i + 1).trim()];
  }));
}

export async function socketAuthMiddleware(socket, next) {
  try {
    const { auth, headers } = socket.handshake;
    const cookies = parseCookie(headers?.cookie);
    const raw = auth?.token || headers?.authorization || cookies.accessToken || cookies.access_token;
    const token = typeof raw === 'string' ? raw.replace(/^Bearer /, '') : null;
    if (!token) return next(new Error('Missing authentication token'));

    const { user, error } = await authenticateToken(token);
    if (!user) return next(new Error(error));
    socket.userId = user.id;
    socket.sessionId = user.sid || null;
    socket.user = user;
    return next();
  } catch (error) {
    console.error('[Socket Auth] Authentication error:', error.message);
    return next(new Error('Authentication error'));
  }
}
