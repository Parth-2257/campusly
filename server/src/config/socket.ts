import type { Server as HttpServer } from 'node:http';
import { createAdapter } from '@socket.io/redis-adapter';
import { Redis } from 'ioredis';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { verifyAccessToken } from '../middleware/auth.middleware.js';
import { canUserTrackRoute } from '../modules/transport/transport.service.js';
import { prisma } from './db.js';
import { logger } from './logger.js';
import { activeWebsocketConnections } from './metrics.js';
import { initRedis, markUserOffline, markUserOnline } from './redis.js';

let io: SocketIOServer | null = null;
let adapterPubClient: Redis | null = null;
let adapterSubClient: Redis | null = null;

export function authenticateSocket(socket: Socket, next: (err?: Error) => void): void {
  const authToken =
    typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : undefined;
  const headerAuth =
    typeof socket.handshake.headers?.authorization === 'string' &&
    socket.handshake.headers.authorization.startsWith('Bearer ')
      ? socket.handshake.headers.authorization.slice(7).trim()
      : undefined;

  const token = authToken || headerAuth;
  if (!token) {
    next(new Error('Authentication required'));
    return;
  }

  try {
    socket.data.user = verifyAccessToken(token);
    next();
  } catch {
    next(new Error('Invalid or expired token'));
  }
}

async function attachRedisAdapterIfAvailable(serverIo: SocketIOServer): Promise<void> {
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) {
    return;
  }

  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  const pub = new Redis(redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: null,
    retryStrategy: () => null,
  });
  const sub = pub.duplicate({
    lazyConnect: true,
    maxRetriesPerRequest: null,
    retryStrategy: () => null,
  });

  pub.on('error', (err) => {
    logger.debug({ err: err.message }, 'Socket.IO Redis pub client error');
  });
  sub.on('error', (err) => {
    logger.debug({ err: err.message }, 'Socket.IO Redis sub client error');
  });

  try {
    await Promise.all([pub.connect(), sub.connect()]);
    serverIo.adapter(createAdapter(pub, sub));
    adapterPubClient = pub;
    adapterSubClient = sub;
    logger.info('Socket.IO Redis adapter attached for multi-instance scaling');
  } catch (err) {
    logger.warn(
      { err: err instanceof Error ? err.message : String(err) },
      'Socket.IO Redis adapter unavailable; running with in-memory adapter',
    );
    pub.disconnect();
    sub.disconnect();
  }
}

export function initSocket(httpServer: HttpServer): SocketIOServer {
  initRedis();

  const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);

  io = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
  });

  void attachRedisAdapterIfAvailable(io);

  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    activeWebsocketConnections.inc();
    const userId = socket.data.user?.id as string | undefined;
    const role = socket.data.user?.role as string | undefined;

    if (typeof userId === 'string' && userId.length > 0) {
      void socket.join(`user:${userId}`);
      void markUserOnline(userId, socket.id).then((becameOnline) => {
        if (becameOnline) {
          io?.emit('presence:changed', { userId, online: true });
        }
      });
    }

    if (role === 'CANTEEN_STAFF' || role === 'ADMIN') {
      void socket.join('canteen:staff');
    }

    socket.on('attendance:join', (sessionId: unknown) => {
      if (typeof sessionId === 'string' && sessionId.length > 0) {
        const user = socket.data.user;
        if (user?.role === 'TEACHER' || user?.role === 'ADMIN') {
          void socket.join(`attendance:${sessionId}`);
        }
      }
    });

    socket.on('attendance:leave', (sessionId: unknown) => {
      if (typeof sessionId === 'string' && sessionId.length > 0) {
        void socket.leave(`attendance:${sessionId}`);
      }
    });

    socket.on('chat:join', async (conversationId: unknown) => {
      if (typeof conversationId !== 'string' || !conversationId || !userId) return;
      try {
        const member = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId, userId } },
          select: { id: true },
        });
        if (member) {
          void socket.join(`chat:${conversationId}`);
        }
      } catch {
        // Ignore transient DB errors on room join
      }
    });

    socket.on('chat:leave', (conversationId: unknown) => {
      if (typeof conversationId === 'string' && conversationId.length > 0) {
        void socket.leave(`chat:${conversationId}`);
      }
    });

    socket.on('chat:typing', (payload: unknown) => {
      if (!userId || !payload || typeof payload !== 'object') return;
      const conversationId = (payload as { conversationId?: unknown }).conversationId;
      if (typeof conversationId === 'string' && socket.rooms.has(`chat:${conversationId}`)) {
        socket.to(`chat:${conversationId}`).emit('chat:typing', {
          conversationId,
          userId,
        });
      }
    });

    socket.on('chat:stop-typing', (payload: unknown) => {
      if (!userId || !payload || typeof payload !== 'object') return;
      const conversationId = (payload as { conversationId?: unknown }).conversationId;
      if (typeof conversationId === 'string' && socket.rooms.has(`chat:${conversationId}`)) {
        socket.to(`chat:${conversationId}`).emit('chat:stop-typing', {
          conversationId,
          userId,
        });
      }
    });

    socket.on('studygroup:join', async (groupId: unknown) => {
      if (typeof groupId !== 'string' || !groupId || !userId) return;
      try {
        const member = await prisma.studyGroupMember.findUnique({
          where: { groupId_userId: { groupId, userId } },
          select: { id: true },
        });
        if (member) {
          void socket.join(`studygroup:${groupId}`);
        }
      } catch {
        // Ignore transient DB errors on room join
      }
    });

    socket.on('studygroup:leave', (groupId: unknown) => {
      if (typeof groupId === 'string' && groupId.length > 0) {
        void socket.leave(`studygroup:${groupId}`);
      }
    });

    socket.on('transport:route:join', async (routeId: unknown) => {
      if (typeof routeId !== 'string' || !routeId || !userId || !socket.data.user?.role) return;
      try {
        const allowed = await canUserTrackRoute(userId, socket.data.user.role, routeId);
        if (allowed) {
          void socket.join(`transport:route:${routeId}`);
        } else {
          socket.emit('transport:error', { message: 'Subscribe to route to view live location' });
        }
      } catch {
        // Ignore transient DB errors on room join
      }
    });

    socket.on('transport:route:leave', (routeId: unknown) => {
      if (typeof routeId === 'string' && routeId.length > 0) {
        void socket.leave(`transport:route:${routeId}`);
      }
    });

    socket.on('disconnect', () => {
      activeWebsocketConnections.dec();
      if (typeof userId === 'string' && userId.length > 0) {
        void markUserOffline(userId, socket.id).then((becameOffline) => {
          if (becameOffline) {
            io?.emit('presence:changed', { userId, online: false });
          }
        });
      }
    });
  });

  return io;
}

export async function closeSocket(): Promise<void> {
  if (io) {
    const serverIo = io;
    io = null;
    await new Promise<void>((resolve) => {
      serverIo.close(() => resolve());
    });
  }

  const pub = adapterPubClient;
  const sub = adapterSubClient;
  adapterPubClient = null;
  adapterSubClient = null;

  await Promise.all([
    pub ? pub.quit().catch(() => pub.disconnect()) : Promise.resolve(),
    sub ? sub.quit().catch(() => sub.disconnect()) : Promise.resolve(),
  ]);
}

export function getIO(): SocketIOServer | null {
  return io;
}

export function emitAttendanceUpdate(sessionId: string, event: string, payload: unknown): void {
  if (!io) return;
  io.to(`attendance:${sessionId}`).emit(event, payload);
}

export function emitUserNotification(userId: string, event: string, payload: unknown): void {
  if (!io) return;
  io.to(`user:${userId}`).emit(event, payload);
}

export function emitEventBroadcast(event: string, payload: unknown): void {
  if (!io) return;
  io.emit(event, payload);
}

export function emitCanteenStaffUpdate(event: string, payload: unknown): void {
  if (!io) return;
  io.to('canteen:staff').emit(event, payload);
}

export function emitChatEvent(conversationId: string, event: string, payload: unknown): void {
  if (!io) return;
  io.to(`chat:${conversationId}`).emit(event, payload);
}

export function emitStudyGroupEvent(groupId: string, event: string, payload: unknown): void {
  if (!io) return;
  io.to(`studygroup:${groupId}`).emit(event, payload);
}

export function emitTournamentUpdate(tournamentId: string, event: string, payload: unknown): void {
  if (!io) return;
  io.emit(event, {
    tournamentId,
    ...(typeof payload === 'object' && payload !== null ? payload : { data: payload }),
  });
}

export function emitGymOccupancyUpdate(payload: unknown): void {
  if (!io) return;
  io.emit('gym:occupancy', payload);
}
