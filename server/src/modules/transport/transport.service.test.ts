import { BusPassPeriod, BusPassStatus, Role } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireRole } from '../../middleware/auth.middleware.js';

const mockPrisma = {
  busSchedule: { findMany: vi.fn(), findFirst: vi.fn() },
  busTrip: { findFirst: vi.fn() },
  busRouteSubscription: { findUnique: vi.fn(), upsert: vi.fn() },
  busPass: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    aggregate: vi.fn(),
    update: vi.fn(),
  },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../../config/socket.js', () => ({ getIO: () => null }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn().mockResolvedValue({ createdCount: 0, pushedCount: 0 }),
}));

const {
  canUserTrackRoute,
  cancelPass,
  estimateEtaMinutes,
  reviewPass,
  signBusPassToken,
  verifyBusPassToken,
} = await import('./transport.service.js');

describe('Transport Service', () => {
  const secret = 'transport-test-secret-32-chars-min!';
  const manager = { id: 'mgr-1', email: 'transport@campusly.local', role: Role.TRANSPORT_MANAGER };
  const student = { id: 'stu-1', email: 'stu@campusly.local', role: Role.STUDENT };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('places pass on waitlist when route capacity is full and promotes on cancellation', async () => {
    // Route has 1 bus with capacity 2
    mockPrisma.busSchedule.findMany.mockResolvedValue([{ bus: { id: 'bus-1', capacity: 2 } }]);
    mockPrisma.busPass.findUnique.mockResolvedValue({
      id: 'pass-3',
      userId: 'stu-3',
      routeId: 'route-1',
      stopId: 'stop-1',
      period: BusPassPeriod.SEMESTER,
      status: BusPassStatus.PENDING,
      route: { name: 'North Express' },
    });
    mockPrisma.busPass.count.mockResolvedValue(2);
    mockPrisma.busPass.aggregate.mockResolvedValue({ _max: { waitlistPosition: 0 } });
    mockPrisma.busPass.update.mockImplementation(async ({ data }) => ({ id: 'pass-3', ...data }));

    const waitlisted = await reviewPass(manager, 'pass-3', { decision: 'APPROVE' });
    expect(waitlisted.status).toBe(BusPassStatus.WAITLISTED);
    expect(waitlisted.waitlistPosition).toBe(1);

    // Now cancel an approved pass -> triggers waitlist promotion
    mockPrisma.busPass.findUnique.mockResolvedValueOnce({
      id: 'pass-1',
      userId: 'stu-1',
      routeId: 'route-1',
      status: BusPassStatus.APPROVED,
    });
    mockPrisma.busPass.update.mockResolvedValueOnce({
      id: 'pass-1',
      status: BusPassStatus.CANCELLED,
    });
    mockPrisma.busPass.count.mockResolvedValueOnce(1);
    mockPrisma.busPass.findFirst.mockResolvedValueOnce({
      id: 'pass-3',
      userId: 'stu-3',
      routeId: 'route-1',
      period: BusPassPeriod.SEMESTER,
      status: BusPassStatus.WAITLISTED,
      waitlistPosition: 1,
      route: { name: 'North Express' },
    });
    mockPrisma.busPass.update.mockImplementationOnce(async ({ data }) => ({
      id: 'pass-3',
      ...data,
    }));
    mockPrisma.busPass.findMany.mockResolvedValueOnce([]);

    await cancelPass(student, 'pass-1');
    expect(mockPrisma.busPass.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'pass-3' },
        data: expect.objectContaining({ status: BusPassStatus.APPROVED, waitlistPosition: null }),
      }),
    );
  });

  it('signs and verifies bus pass QR tokens and rejects tampered or expired tokens', () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = signBusPassToken(
      { pid: 'pass-1', uid: 'stu-1', rid: 'route-1', n: 'nonce123', exp },
      secret,
    );
    expect(verifyBusPassToken(token, secret).ok).toBe(true);
    expect(verifyBusPassToken(`${token}tamper`, secret)).toEqual({
      ok: false,
      reason: 'INVALID_SIGNATURE',
    });

    const expiredToken = signBusPassToken(
      { pid: 'pass-1', uid: 'stu-1', rid: 'route-1', n: 'nonce123', exp: exp - 7200 },
      secret,
    );
    expect(verifyBusPassToken(expiredToken, secret)).toEqual({ ok: false, reason: 'EXPIRED' });
  });

  it('authorizes live route tracking only for subscribers, pass holders, assigned drivers, or managers', async () => {
    expect(await canUserTrackRoute('mgr-1', Role.TRANSPORT_MANAGER, 'route-1')).toBe(true);

    mockPrisma.busRouteSubscription.findUnique.mockResolvedValueOnce(null);
    mockPrisma.busPass.findFirst.mockResolvedValueOnce(null);
    expect(await canUserTrackRoute('stu-1', Role.STUDENT, 'route-1')).toBe(false);

    mockPrisma.busRouteSubscription.findUnique.mockResolvedValueOnce({ id: 'sub-1' });
    mockPrisma.busPass.findFirst.mockResolvedValueOnce(null);
    expect(await canUserTrackRoute('stu-1', Role.STUDENT, 'route-1')).toBe(true);
  });

  it('estimates ETA minutes with fallback speed when speed is zero', () => {
    expect(estimateEtaMinutes(5000, 0)).toBe(12); // 5km at 25km/h = 12 min
    expect(estimateEtaMinutes(5000, 50)).toBe(6);
  });

  it('enforces TRANSPORT_MANAGER/ADMIN role guard', () => {
    const guard = requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN);
    let err: unknown = null;
    guard({ user: student } as never, {} as never, (e) => {
      err = e;
    });
    expect(err).toBeTruthy();

    let okErr: unknown = null;
    guard({ user: manager } as never, {} as never, (e) => {
      okErr = e;
    });
    expect(okErr).toBeUndefined();
  });
});
