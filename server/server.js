import 'dotenv/config';
import http from 'http';
import { Server } from 'socket.io';
import Redis from 'ioredis';
import { createAdapter } from '@socket.io/redis-adapter';

import app from './app.js';
import { emailConfigured } from './services/email.service.js';
import { connectDB } from './config/db.js';
import { initializeGemini } from './config/gemini.js';
import { socketAuthMiddleware } from './middleware/socketAuth.js';
import { supabaseAdmin } from './config/supabase.js';
import { isAllowedOrigin } from './config/origins.js';
import { startNotificationWorkers } from './services/notification.service.js';
import { shutdownManager } from './utils/shutdownManager.js';
import {
  closeLunaCallStreams,
  sendLunaCallAudio,
  startLunaCallStream,
  stopLunaCallStream,
} from './services/lunaTranslation.service.js';
import {
  setIo,
  registerUserSocket,
  unregisterUserSocket,
  handleJoinRoom,
  handleLeaveRoom,
  handleSendMessage,
  handleTyping,
  handleWhiteboard,
  handleCallInitiate,
  relayCallEvent,
  handleGroupCallInitiate,
  handleMessageReact,
  handleMessageRead,
  handleMessageDelivered,
  safely,
} from './services/socket.service.js';

// ─── PROCESS CRASH SHIELD ───────────────────────────────────────────────────
// Guard against unhandled promise rejections (e.g. AI rate limits / socket dropouts)
// to prevent Render Node.js instance from unexpected termination.
process.on('unhandledRejection', (reason, promise) => {
  console.error('[ProjectHive Guard] ⚠️ Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[ProjectHive Guard] ❌ Uncaught Exception:', err);
});

const PORT = process.env.PORT || 5000;

function validateEnvironment() {
  const isProd = process.env.NODE_ENV === 'production';
  const missing = [];

  if (!process.env.SUPABASE_URL) missing.push('SUPABASE_URL');
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) missing.push('SUPABASE_SERVICE_ROLE_KEY');

  if (isProd) {
    if (!process.env.JWT_SECRET && !(process.env.JWT_PRIVATE_KEY && process.env.JWT_PUBLIC_KEY)) {
      missing.push('JWT_SECRET (or JWT_PRIVATE_KEY + JWT_PUBLIC_KEY)');
    }
  }

  if (missing.length > 0) {
    console.error('\n╔══════════════════════════════════════════════════════════════════════════════╗');
    console.error('║  ❌ CRITICAL ENVIRONMENT CONFIGURATION ERROR                                 ║');
    console.error('║  The ProjectHive backend cannot start due to missing environment variables:  ║');
    missing.forEach(v => {
      console.error(`║    • ${v.padEnd(70)}║`);
    });
    console.error('║                                                                              ║');
    console.error('║  Action: Provide these keys in your hosting provider or .env.production file ║');
    console.error('╚══════════════════════════════════════════════════════════════════════════════╝\n');
    process.exit(1);
  }
}

async function startServer() {
  try {
    validateEnvironment();
    console.log('[ProjectHive] Starting ProjectHive Backend...');
    console.log(`[ProjectHive] Environment: ${process.env.NODE_ENV || 'development'}`);

    // Connect to Supabase
    await connectDB();

    // Load persistent system flags from DB
    const { loadFlagsFromDB } = await import('./controllers/admin.controller.js');
    await loadFlagsFromDB();
    console.log('[ProjectHive] 🚩 System flags loaded from DB');

    // Initialize AI Providers (Groq Primary + Gemini Fallback/Vision + OpenRouter Free Cascade)
    try {
      if (process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY || process.env.OPENROUTER_API_KEY) {
        initializeGemini();
      } else {
        console.warn('[ProjectHive] ⚠️ No AI API key set (GEMINI_API_KEY / GROQ_API_KEY / OPENROUTER_API_KEY) — AI engine disabled');
      }
    } catch (err) {
      console.warn('[ProjectHive] AI init failed (non-fatal):', err.message);
    }

    // HTTP server with enterprise timeout protections against socket exhaustion
    const server = http.createServer(app);
    server.requestTimeout = 30000;    // 30s per request
    server.headersTimeout = 35000;    // 35s headers timeout
    server.keepAliveTimeout = 65000;  // 65s keep-alive (safely exceeds reverse proxy timeouts)

    // Socket.IO
    const io = new Server(server, {
      cors: {
        origin: (origin, callback) => {
          if (!origin || isAllowedOrigin(origin)) callback(null, true);
          else callback(new Error('Socket CORS blocked: ' + origin));
        },
        credentials: true,
      },
      transports: ['websocket', 'polling'],
      pingTimeout: 60000,
      pingInterval: 25000,
      maxHttpBufferSize: 1e6, // larger media goes through REST
      connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000, skipMiddlewares: false },
    });

    // Register with graceful shutdown manager
    shutdownManager.registerServers(server, io);

    if (process.env.REDIS_URL) {
      try {
        const pubClient = new Redis(process.env.REDIS_URL, {
          retryStrategy: (times) => Math.min(times * 100, 3000),
          maxRetriesPerRequest: 2,
          enableOfflineQueue: false,
        });
        const subClient = pubClient.duplicate();

        pubClient.on('error', (err) => console.warn('[ProjectHive] ⚠️ Redis Pub client error:', err.message));
        subClient.on('error', (err) => console.warn('[ProjectHive] ⚠️ Redis Sub client error:', err.message));

        io.adapter(createAdapter(pubClient, subClient));
        console.log('[ProjectHive] 🚀 Redis Socket.IO adapter enabled for multi-instance scaling');
      } catch (err) {
        console.error('[ProjectHive] ⚠️ Failed to initialize Redis Socket.IO adapter:', err.message);
      }
    } else {
      console.log('[ProjectHive] ℹ️ REDIS_URL not set; using local memory Socket.IO adapter');
    }

    setIo(io);
    io.use(socketAuthMiddleware);

    io.on('connection', (socket) => {
      console.log('[ProjectHive] 🔌 User connected:', socket.userId, '| Socket:', socket.id);
      const on = (event, handler) => socket.on(event, safely(socket, handler));
      registerUserSocket(socket).catch((err) => console.error('[Socket] Registration failed:', err.message));

      on('join:room', (data) => handleJoinRoom(socket, data));
      on('leave:room', (data) => handleLeaveRoom(socket, data));
      on('message:send', (data) => handleSendMessage(socket, data));
      on('typing:start', (data) => handleTyping(socket, data, true));
      on('typing:stop', (data) => handleTyping(socket, data, false));
      on('message:react', (data) => handleMessageReact(socket, data));
      on('message:read', (data) => handleMessageRead(socket, data));
      on('message:ack_delivered', (data) => handleMessageDelivered(socket, data));
      on('message:delivered', (data) => handleMessageDelivered(socket, data));

      // On-demand Luna interpretation streams for opted-in call participants.
      on('luna:stream:start', async (data) => { await startLunaCallStream(socket, data); });
      on('luna:stream:audio', async (data) => { sendLunaCallAudio(socket, data); });
      on('luna:stream:stop', async (data) => { stopLunaCallStream(socket, data); });

      on('call:initiate', (data) => handleCallInitiate(socket, data));
      on('call:accept', (data) => relayCallEvent(socket, data, 'call:accepted'));
      on('call:decline', (data) => relayCallEvent(socket, data, 'call:declined'));
      on('call:hangup', (data) => relayCallEvent(socket, data, 'call:hungup'));
      on('call:group', (data) => handleGroupCallInitiate(socket, data));

      on('whiteboard:draw', (data) => handleWhiteboard(socket, 'whiteboard:draw', data));
      on('whiteboard:clear', () => handleWhiteboard(socket, 'whiteboard:clear'));

      socket.on('disconnect', (reason) => {
        closeLunaCallStreams(socket);
        handleLeaveRoom(socket);
        unregisterUserSocket(socket);
        console.log('[ProjectHive] 🔌 User disconnected:', socket.userId, '| Reason:', reason);
      });
      socket.on('error', (err) => console.error('[ProjectHive] Socket error:', err));
    });

    server.listen(PORT, async () => {
      console.log(`\n[ProjectHive] ✅ Server running on port ${PORT}`);
      console.log(`[ProjectHive] 🌐 API:       http://localhost:${PORT}/api`);
      console.log(`[ProjectHive] 🔌 Socket.IO: ws://localhost:${PORT}`);
      console.log(`[ProjectHive] 🗄️  Database:  Supabase PostgreSQL`);
      console.log(`[ProjectHive] 📧 Email:     ${emailConfigured() ? 'configured' : 'NOT CONFIGURED - no email will be sent'}\n`);
      startNotificationWorkers();

      // Clean up any stale online statuses from previous server run
      try {
        await supabaseAdmin.from('users').update({ online_status: 'offline' }).neq('id', '00000000-0000-0000-0000-000000000000');
        console.log('[ProjectHive] 🧹 Stale online statuses reset to offline');
      } catch (err) {
        console.error('[ProjectHive] ⚠️ Failed to reset online statuses on startup:', err.message);
      }

      // ─── Keep-alive: self-ping every 14 min to prevent Render cold starts ──
      if (process.env.NODE_ENV === 'production') {
        const BACKEND_URL = process.env.APP_URL_PROD || 'https://projecthive-backend.onrender.com';
        setInterval(async () => {
          try {
            await fetch(`${BACKEND_URL}/api/health`);
            console.log('[ProjectHive] 💓 Keep-alive ping sent');
          } catch (e) {
            // non-fatal
          }
        }, 14 * 60 * 1000); // every 14 minutes
        console.log('[ProjectHive] 💓 Keep-alive enabled (ping every 14 min)');
      }
    });

    // Graceful shutdown managed centrally by ShutdownManager
    process.on('SIGINT',  () => shutdownManager.initiateShutdown('SIGINT'));
    process.on('SIGTERM', () => shutdownManager.initiateShutdown('SIGTERM'));

  } catch (error) {
    console.error('[ProjectHive] ❌ Failed to start:', error);
    process.exit(1);
  }
}

startServer();
