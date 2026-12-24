import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Socket } from 'socket.io';

const mockPrisma = {
  notificationPreference: {
    findMany: vi.fn(),
  },
  notification: {
    createManyAndReturn: vi.fn(),
    count: vi.fn(),
  },
  pushSubscription: {
    findMany: vi.fn(),
    deleteMany: vi.fn(),
  },
};

const emitUserNotification = vi.fn();

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../../config/socket.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../config/socket.js')>();
  return {
    ...actual,
    emitUserNotification,
  };
});

const { notify, resetVapidConfigForTest } = await import('./notifications.service.js');
const { authenticateSocket } = await import('../../config/socket.js');
const jwt = (await import('jsonwebtoken')).default;

describe('notifications.service notify()', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetVapidConfigForTest();
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
  });

  it('deduplicates userIds, skips users who disabled the type, persists notifications, and emits Socket.IO events', async () => {
    mockPrisma.notificationPreference.findMany.mockResolvedValue([
      { userId: 'u-2', pushEnabled: true, disabledTypes: ['CLUB'] },
    ]);
    mockPrisma.notification.createManyAndReturn.mockResolvedValue([
      {
        id: 'notif-1',
        userId: 'u-1',
        type: 'CLUB',
        title: 'Robotics Club',
        body: 'Meeting at 5 PM',
        link: '/clubs',
        read: false,
      },
    ]);

    const result = await notify(['u-1', 'u-1', 'u-2'], {
      type: 'CLUB',
      title: 'Robotics Club',
      body: 'Meeting at 5 PM',
      link: '/clubs',
    });

    expect(result).toEqual({ createdCount: 1, pushedCount: 0 });
    expect(mockPrisma.notification.createManyAndReturn).toHaveBeenCalledWith({
      data: [
        {
          userId: 'u-1',
          type: 'CLUB',
          title: 'Robotics Club',
          body: 'Meeting at 5 PM',
          link: '/clubs',
        },
      ],
    });
    expect(emitUserNotification).toHaveBeenCalledTimes(1);
    expect(emitUserNotification).toHaveBeenCalledWith(
      'u-1',
      'notification:new',
      expect.objectContaining({ id: 'notif-1', userId: 'u-1' }),
    );
  });

  it('returns zero counts when all target users disabled the notification type', async () => {
    mockPrisma.notificationPreference.findMany.mockResolvedValue([
      { userId: 'u-1', pushEnabled: false, disabledTypes: ['CHAT'] },
    ]);

    const result = await notify('u-1', {
      type: 'CHAT',
      title: 'New message',
      body: 'Hello',
    });

    expect(result).toEqual({ createdCount: 0, pushedCount: 0 });
    expect(mockPrisma.notification.createManyAndReturn).not.toHaveBeenCalled();
    expect(emitUserNotification).not.toHaveBeenCalled();
  });
});

describe('Socket.IO JWT authentication', () => {
  beforeEach(() => {
    process.env.JWT_ACCESS_SECRET = 'test-socket-secret-32-chars-minimum';
  });

  it('rejects connections without a token', () => {
    const socket = { handshake: { auth: {}, headers: {} }, data: {} } as unknown as Socket;
    const next = vi.fn();

    authenticateSocket(socket, next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect((next.mock.calls[0]?.[0] as Error).message).toBe('Authentication required');
  });

  it('rejects invalid JWT tokens', () => {
    const socket = {
      handshake: { auth: { token: 'invalid.jwt.token' }, headers: {} },
      data: {},
    } as unknown as Socket;
    const next = vi.fn();

    authenticateSocket(socket, next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
    expect((next.mock.calls[0]?.[0] as Error).message).toBe('Invalid or expired token');
  });

  it('attaches decoded user to socket.data.user on valid token', () => {
    const token = jwt.sign(
      { sub: 'user-123', email: 'student@campusly.local', role: 'STUDENT' },
      process.env.JWT_ACCESS_SECRET!,
    );
    const socket = {
      handshake: { auth: { token }, headers: {} },
      data: {} as Record<string, unknown>,
    } as unknown as Socket;
    const next = vi.fn();

    authenticateSocket(socket, next);

    expect(next).toHaveBeenCalledWith();
    expect(socket.data.user).toMatchObject({
      id: 'user-123',
      email: 'student@campusly.local',
      role: 'STUDENT',
    });
  });
});
