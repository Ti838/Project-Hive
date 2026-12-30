import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import crypto from 'crypto';

import { isAllowedOrigin } from './config/origins.js';

import { errorHandler } from './middleware/errorHandler.js';
import { sanitizeInputMiddleware } from './middleware/sanitize.js';

import authRoutes from './routes/auth.routes.js';
import usersRoutes from './routes/users.routes.js';
import teamsRoutes from './routes/teams.routes.js';
import projectsRoutes from './routes/projects.routes.js';
import messagesRoutes from './routes/messages.routes.js';
import notificationsRoutes from './routes/notifications.routes.js';
import aiRoutes from './routes/ai.routes.js';
import friendsRoutes from './routes/friends.routes.js';
import adminRoutes from './routes/admin.routes.js';
import { adminAuthMiddleware } from './middleware/adminAuth.js';
import { adminLogin } from './controllers/admin.auth.controller.js';
import { getFlags, createReport, getBrandingConfig } from './controllers/admin.controller.js';
import { authMiddleware, optionalAuthMiddleware } from './middleware/auth.js';
import postsRoutes from './routes/posts.routes.js';
import storiesRoutes from './routes/stories.routes.js';
import callsRoutes from './routes/calls.routes.js';
import githubRoutes from './routes/github.routes.js';
import supportRoutes from './routes/support.routes.js';
import { keySigner } from './services/crypto/keySigner.service.js';
import { globalLimiter, authLimiter, aiLimiter } from './middleware/rateLimiter.js';
import universitiesRoutes from './routes/universities.routes.js';
import workspaceRoutes from './routes/workspace.routes.js';
import { listMyInvitations, respondToInvitation } from './controllers/projects.team.controller.js';
import { getMyWork, getPublicPortfolio } from './controllers/dashboard.controller.js';
import { search } from './controllers/search.controller.js';
import { shutdownManager } from './utils/shutdownManager.js';
import { cacheService } from './services/cache.service.js';
import { getCachedPublicStats } from './services/stats.service.js';

const app = express();

// ─── 1. REVERSE PROXY CONFIGURATION ──────────────────────────────────────────
// Trust a fixed number of hops. Trusting every hop lets callers forge X-Forwarded-For and dodge rate limits.
app.set('trust proxy', parseInt(process.env.TRUST_PROXY_HOPS || '1', 10));
app.disable('x-powered-by');

// ─── 2. PRODUCTION CORS CONFIGURATION ────────────────────────────────────────
const corsOptions = {
  origin: function (origin, callback) {
    // Allow non-browser requests (Postman, cURL, server-to-server, curl health checks)
    if (!origin) return callback(null, true);

    if (isAllowedOrigin(origin)) return callback(null, true);

    console.warn(`[CORS Blocked] Origin: ${origin}`);
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'Accept',
    'Origin',
    'cf-turnstile-response',
    'x-turnstile-token',
    'x-device-model',
    'x-device-gpu',
  ],
  exposedHeaders: ['Set-Cookie'],
  optionsSuccessStatus: 204,
  maxAge: 86400, // Cache preflight responses for 24 hours
};

// Mount CORS and ensure preflight OPTIONS intercept before rate limiting
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// ─── 3. CONTENT SECURITY POLICY (HELMET) ─────────────────────────────────────
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          "'unsafe-eval'",
          'https://challenges.cloudflare.com', // Cloudflare Turnstile
          'https://cdn.tailwindcss.com',
          'https://cdnjs.cloudflare.com',
          'https://cdn.socket.io',
          'https://cdn.jsdelivr.net',
          'https://unpkg.com',
          'https://esm.sh',
          'https://meet.jit.si',
        ],
        styleSrc: [
          "'self'",
          "'unsafe-inline'",
          'https://fonts.googleapis.com',
          'https://cdnjs.cloudflare.com',
          'https://cdn.jsdelivr.net',
        ],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'https://cdnjs.cloudflare.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        mediaSrc: ["'self'", 'blob:', 'data:'],
        connectSrc: [
          "'self'",
          'https://*.supabase.co',
          'wss://*.supabase.co',
          'https://*.livekit.cloud',
          'wss://*.livekit.cloud',
          'https://challenges.cloudflare.com',
          'wss:',
          'ws:',
          // Render backend hosts
          'https://projecthive-backend.onrender.com',
          'wss://projecthive-backend.onrender.com',
          // AI Engines
          'https://generativelanguage.googleapis.com',
          'https://api.groq.com',
          'https://openrouter.ai',
          // Transactional Mail & Services
          'https://api.brevo.com',
          'https://api.resend.com',
          // STUN / TURN relays
          'turn:staticauth.openrelay.metered.ca:80',
          'turn:staticauth.openrelay.metered.ca:443',
          'turns:staticauth.openrelay.metered.ca:443',
        ],
        frameSrc: [
          "'self'",
          'https://challenges.cloudflare.com', // Cloudflare Turnstile iframe
          'https://meet.jit.si',
        ],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  })
);

// Logging
app.use(morgan('combined'));

// Cookie parsing
app.use(cookieParser());

// Body parsing (15MB default — to match frontend media upload limits)
app.use(express.json({
  limit: '15mb',
  // GitHub signs the exact bytes it sent, so keep them for signature verification.
  verify: (req, _res, buf) => { if (req.originalUrl.startsWith('/api/github/webhook')) req.rawBody = Buffer.from(buf); },
}));
app.use(express.urlencoded({ limit: '15mb', extended: true }));

// XSS sanitization — strip dangerous HTML/scripts from all inputs
// AI and code-review prompts are exempt: they carry source code that must arrive unmodified and is never rendered as HTML.
app.use((req, res, next) => (/^\/api\/(ai|github\/ai-review)(\/|$)/.test(req.path) ? next() : sanitizeInputMiddleware(req, res, next)));

// ─── 4. HIGH-CONCURRENCY RATE LIMITING & OVERLOAD DEFENSE ────────────────────
app.use('/api/', globalLimiter);
app.use('/api/admin/auth/login', authLimiter);
app.use('/api/ai', aiLimiter);

// ─── 5. HEALTH, READINESS & OBSERVABILITY PROBES ──────────────────────────────
// Fast liveness probe (instant response for Docker/Kubernetes/Render)
app.get('/health', (req, res) => res.json({ status: 'ok', timestamp: new Date() }));
app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'projecthive-backend', timestamp: new Date() }));
app.get('/api/health/live', (req, res) => {
  const liveness = shutdownManager.getLiveness();
  res.status(liveness.status === 'alive' ? 200 : 503).json(liveness);
});

// Comprehensive readiness probe with cached DB check (15s cache avoids probe DB storms)
let cachedDbCheck = null;
let lastDbCheckTime = 0;

app.get('/api/health/ready', async (req, res) => {
  const now = Date.now();
  if (!cachedDbCheck || now - lastDbCheckTime > 15000) {
    const start = Date.now();
    try {
      const { supabaseAdmin } = await import('./config/supabase.js');
      const { error } = await supabaseAdmin.from('users').select('id', { head: true, count: 'exact' }).limit(1);
      cachedDbCheck = {
        ok: !error,
        latencyMs: Date.now() - start,
        error: error ? 'query failed' : null,
      };
    } catch (e) {
      cachedDbCheck = { ok: false, latencyMs: Date.now() - start, error: 'unreachable' };
    }
    lastDbCheckTime = now;
  }

  const readiness = shutdownManager.getReadiness(cachedDbCheck);
  res.status(readiness.status === 'ready' ? 200 : 503).json(readiness);
});

// System telemetry & metrics endpoint for observability
app.get('/api/health/metrics', adminAuthMiddleware, (req, res) => {
  res.json({
    liveness: shutdownManager.getLiveness(),
    cacheStats: cacheService.getStats(),
    timestamp: new Date().toISOString(),
  });
});

// Database & Subsystem Deep Diagnostic Check
app.get('/api/health/db', adminAuthMiddleware, async (req, res) => {
  const startTime = Date.now();
  try {
    const { supabaseAdmin } = await import('./config/supabase.js');
    const [
      { count: usersCount, error: uErr },
      { count: teamsCount, error: tErr },
      { count: projectsCount, error: pErr },
      { count: postsCount, error: poErr },
      { data: buckets, error: bErr }
    ] = await Promise.all([
      supabaseAdmin.from('users').select('*', { count: 'exact', head: true }),
      supabaseAdmin.from('teams').select('*', { count: 'exact', head: true }),
      supabaseAdmin.from('projects').select('*', { count: 'exact', head: true }),
      supabaseAdmin.from('posts').select('*', { count: 'exact', head: true }),
      supabaseAdmin.storage.listBuckets(),
    ]);

    const latencyMs = Date.now() - startTime;
    const hasError = uErr || tErr || pErr || poErr || bErr;

    return res.status(hasError ? 503 : 200).json({
      status: hasError ? 'degraded' : 'healthy',
      database: 'Supabase PostgreSQL',
      latencyMs,
      tables: {
        users: uErr ? { ok: false, error: uErr.message } : { ok: true, count: usersCount },
        teams: tErr ? { ok: false, error: tErr.message } : { ok: true, count: teamsCount },
        projects: pErr ? { ok: false, error: pErr.message } : { ok: true, count: projectsCount },
        posts: poErr ? { ok: false, error: poErr.message } : { ok: true, count: postsCount },
      },
      storage: {
        ok: !bErr,
        bucketCount: buckets?.length || 0,
        buckets: (buckets || []).map(b => ({ name: b.name, public: b.public })),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(500).json({
      status: 'unhealthy',
      database: 'Supabase PostgreSQL',
      error: 'SUPABASE_QUERY_FAILED',
      message: err.message,
      timestamp: new Date().toISOString(),
    });
  }
});

// Public stats — short-TTL cache (15s) invalidated immediately on mutations
app.get('/api/stats', async (req, res) => {
  try {
    const stats = await getCachedPublicStats();
    res.json(stats);
  } catch (err) {
    console.error('[Stats API] Error:', err);
    res.json({ ok: true, users: 0, teams: 0, projects: 0, universities: 0, activeSockets: 0 });
  }
});

// Public branding configuration (customizable via Admin portal)
app.get('/api/branding', getBrandingConfig);

// Auth and Admin routes are exempted from maintenance mode
app.use('/api/auth', authRoutes);
app.post('/api/admin/auth/login', adminLogin);
app.use('/api/admin', adminRoutes);

// Maintenance Mode Middleware
app.use('/api', (req, res, next) => {
  const FLAGS = getFlags();
  // Allow system requests through
  if (req.path === '/health' || req.path === '/public-stats' || req.path === '/security/enclave-status' || req.path === '/branding') {
    return next();
  }
  if (FLAGS.maintenanceMode) {
    return res.status(503).json({
      error: 'ProjectHive is currently undergoing maintenance. Please check back later.',
      maintenanceMode: true
    });
  }
  next();
});

// Confidential Computing Attestation & Enclave Diagnostics Endpoint
app.get('/api/security/enclave-status', (req, res) => {
  try {
    const status = keySigner.getAttestationStatus();
    res.json(status);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.use('/api/users', usersRoutes);
app.use('/api/teams', teamsRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/projects/:projectId/workspace', workspaceRoutes);
app.use('/api/universities', universitiesRoutes);
app.get('/api/invitations', authMiddleware, listMyInvitations);
app.post('/api/invitations/:id/:decision', authMiddleware, respondToInvitation);
app.get('/api/me/work', authMiddleware, getMyWork);
app.get('/api/portfolio/:id', optionalAuthMiddleware, getPublicPortfolio);
app.get('/api/search', optionalAuthMiddleware, search);
app.use('/api/github', githubRoutes); // GitHub Developer Collaboration Core
app.use('/api/messages', messagesRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/friends', friendsRoutes);
app.use('/api/stories', storiesRoutes); // stories
app.use('/api/calls', callsRoutes); // native LiveKit calling
app.use('/api/support', supportRoutes); // two-way support & helpline
app.use('/api', postsRoutes);   // feed, posts, reactions, comments
app.post('/api/reports', authMiddleware, createReport); // public/student content reporting

// TURN credentials endpoint
app.get('/api/turn-credentials', authMiddleware, async (req, res) => {
  try {
    if (process.env.METERED_API_KEY) {
      const response = await fetch(`https://${process.env.METERED_DOMAIN || 'projecthive.metered.live'}/api/v1/turn/credentials?apiKey=${process.env.METERED_API_KEY}`);
      const data = await response.json();
      return res.json(data);
    }

    // Fallback to HMAC open relay
    const turnSecret = process.env.TURN_SECRET || 'openrelayprojectsecret';
    const turnDomain = process.env.TURN_DOMAIN || 'staticauth.openrelay.metered.ca';
    const unixTimestamp = Math.floor(Date.now() / 1000) + 24 * 3600;
    const username = unixTimestamp.toString();
    const credential = crypto.createHmac('sha1', turnSecret).update(username).digest('base64');

    res.json({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        {
          urls: `turn:${turnDomain}:80`,
          username: username,
          credential: credential
        },
        // TURN over TCP on port 80
        {
          urls: `turn:${turnDomain}:80?transport=tcp`,
          username: username,
          credential: credential
        },
        // TURN on port 443 (corporate firewalls)
        {
          urls: `turn:${turnDomain}:443`,
          username: username,
          credential: credential
        },
        // TURNS over TLS on 443 (maximum firewall bypass)
        {
          urls: `turns:${turnDomain}:443?transport=tcp`,
          username: username,
          credential: credential
        }
      ],
      ttl: 86400 // 24 hours
    });
  } catch(e) {
    console.error('[ProjectHive] TURN credential generation failed:', e.message);
    res.json({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  }
});

// Health check for Render deployment
app.get('/', (req, res) => {
  res.json({
    status: 'healthy',
    service: 'ProjectHive Backend API',
    timestamp: new Date().toISOString()
  });
});

// Headless API fallback: returns JSON for unmatched routes
app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: 'Endpoint not found',
    path: req.originalUrl
  });
});

// Error handler (must be last)
app.use(errorHandler);

export default app;
