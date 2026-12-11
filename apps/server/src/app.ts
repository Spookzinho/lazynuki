import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { Server as SocketIOServer } from 'socket.io';
import { APP_NAME } from '@lazynuki/shared';
import { RoomManager } from './rooms/RoomManager.js';
import { registerIceServersRoute } from './routes/iceServers.js';
import { PasswordLockoutTracker, SlidingWindowLimiter } from './security/rateLimiter.js';
import { registerSocketHandlers } from './signaling/registerSocketHandlers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' ws: wss:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join('; ');

export interface ServerBundle {
  app: FastifyInstance;
  io: SocketIOServer;
  rooms: RoomManager;
  cleanup: () => void;
}

export async function createAppServer(): Promise<ServerBundle> {
  const app = Fastify({
    logger: process.env.NODE_ENV !== 'test',
    trustProxy: true,
    bodyLimit: 2_500_000,
  });

  const corsOriginEnv = process.env.CORS_ORIGIN?.trim();
  const isWildcardCors = !corsOriginEnv || corsOriginEnv === '*';
  const corsOrigin = isWildcardCors
    ? '*'
    : corsOriginEnv.split(',').map((origin) => origin.trim());

  await app.register(cors, {
    origin: corsOrigin,
    credentials: !isWildcardCors,
  });

  // Global HTTP Security Headers (CSP, clickjacking, MIME sniffing, Permissions-Policy)
  app.addHook('onSend', async (_request, reply, payload) => {
    reply.header('Content-Security-Policy', CONTENT_SECURITY_POLICY);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('Cross-Origin-Opener-Policy', 'same-origin');
    reply.header(
      'Permissions-Policy',
      'camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=()',
    );
    return payload;
  });

  const rooms = new RoomManager();
  const limiter = new SlidingWindowLimiter();
  const passwordLockout = new PasswordLockoutTracker();

  app.get('/api/health', async () => ({
    status: 'ok',
    app: APP_NAME,
    uptimeSeconds: Math.round(process.uptime()),
    ...rooms.getStats(),
  }));

  await registerIceServersRoute(app, limiter);

  // Serve built frontend in production or when apps/web/dist exists
  const webDistPath = path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(webDistPath)) {
    await app.register(fastifyStatic, {
      root: webDistPath,
      prefix: '/',
      wildcard: false,
      list: false,
      dotfiles: 'ignore',
    });

    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/') || request.url.startsWith('/socket.io/')) {
        reply.code(404).send({ error: 'Not found' });
        return;
      }
      return reply.sendFile('index.html');
    });
  }

  const io = new SocketIOServer(app.server, {
    cors: {
      origin: corsOrigin,
      credentials: !isWildcardCors,
    },
    maxHttpBufferSize: 2_600_000,
  });

  registerSocketHandlers(io, rooms, limiter, passwordLockout);

  const pruneTimer = setInterval(() => {
    rooms.pruneExpiredRooms();
    limiter.prune();
    passwordLockout.prune();
  }, 60_000);
  pruneTimer.unref();

  return {
    app,
    io,
    rooms,
    cleanup: () => {
      clearInterval(pruneTimer);
      io.close();
    },
  };
}
