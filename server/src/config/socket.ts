import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { verifyAccessToken } from '../middleware/auth.middleware.js';

let io: SocketIOServer | null = null;

export function initSocket(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token =
      typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : undefined;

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
  });

  io.on('connection', (socket) => {
    const userId = socket.data.user?.id;
    const role = socket.data.user?.role;
    if (typeof userId === 'string' && userId.length > 0) {
      void socket.join(`user:${userId}`);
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
  });

  return io;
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
