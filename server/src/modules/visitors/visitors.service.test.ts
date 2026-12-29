import { Role, VisitorRequestStatus } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireRole } from '../../middleware/auth.middleware.js';

const mockPrisma = {
  visitorBlacklist: { findFirst: vi.fn() },
  visitorPass: {
    create: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  user: { findMany: vi.fn() },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn().mockResolvedValue({ createdCount: 0, pushedCount: 0 }),
}));

const {
  createPreRegisteredVisitor,
  hostReviewVisitor,
  listVisitors,
  runVisitorRetentionCleanup,
  signVisitorToken,
  verifyVisitorToken,
  wardenReviewVisitor,
} = await import('./visitors.service.js');

describe('Visitors Service', () => {
  const secret = 'visitor-test-secret-32-chars-min!!';
  const student = { id: 'stu-1', email: 'stu@campusly.local', role: Role.STUDENT, name: 'Aarav' };
  const teacher = { id: 'tea-1', email: 'tea@campusly.local', role: Role.TEACHER, name: 'Anita' };
  const warden = { id: 'war-1', email: 'warden@campusly.local', role: Role.WARDEN };
  const security = { id: 'sec-1', email: 'sec@campusly.local', role: Role.SECURITY };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects blacklisted visitors during pre-registration', async () => {
    mockPrisma.visitorBlacklist.findFirst.mockResolvedValue({
      id: 'bl-1',
      phone: '+919999900000',
      reason: 'Unauthorized entry',
      isActive: true,
    });

    await expect(
      createPreRegisteredVisitor(student, {
        visitorName: 'Blocked Person',
        visitorPhone: '+91 99999-00000',
        purpose: 'Meeting',
        visitDate: '2026-12-30T10:00:00.000Z',
        windowStart: '2026-12-30T10:00:00.000Z',
        windowEnd: '2026-12-30T12:00:00.000Z',
        peopleCount: 1,
        isHostelVisit: false,
      }),
    ).rejects.toThrow(/blacklisted/i);
  });

  it('routes walk-in hostel visitors through host approval then warden approval', async () => {
    mockPrisma.visitorPass.findUnique.mockResolvedValueOnce({
      id: 'vp-1',
      hostId: student.id,
      visitorName: 'Guest',
      visitorPhone: '+919800000000',
      isHostelVisit: true,
      isWalkIn: true,
      shortCode: 'VP-ABC123',
      status: VisitorRequestStatus.PENDING_HOST,
      windowEnd: new Date(Date.now() + 3600_000),
    });
    mockPrisma.visitorPass.update.mockImplementationOnce(async ({ data }) => ({
      id: 'vp-1',
      hostId: student.id,
      visitorPhone: '+919800000000',
      windowEnd: new Date(Date.now() + 3600_000),
      ...data,
    }));
    mockPrisma.user.findMany.mockResolvedValue([{ id: warden.id }]);

    const afterHost = await hostReviewVisitor(student, 'vp-1', { decision: 'APPROVE' });
    expect(afterHost.status).toBe(VisitorRequestStatus.PENDING_WARDEN);

    mockPrisma.visitorPass.findUnique.mockResolvedValueOnce({
      id: 'vp-1',
      hostId: student.id,
      visitorName: 'Guest',
      visitorPhone: '+919800000000',
      shortCode: 'VP-ABC123',
      status: VisitorRequestStatus.PENDING_WARDEN,
      windowEnd: new Date(Date.now() + 3600_000),
    });
    mockPrisma.visitorPass.update.mockImplementationOnce(async ({ data }) => ({
      id: 'vp-1',
      hostId: student.id,
      visitorPhone: '+919800000000',
      windowEnd: new Date(Date.now() + 3600_000),
      ...data,
    }));

    const afterWarden = await wardenReviewVisitor(warden, 'vp-1', { decision: 'APPROVE' });
    expect(afterWarden.status).toBe(VisitorRequestStatus.APPROVED);
    expect(afterWarden.tokenNonce).toBeTruthy();
  });

  it('hides visitor phone numbers from non-host/non-security roles', async () => {
    mockPrisma.visitorPass.findMany.mockResolvedValue([
      {
        id: 'vp-2',
        hostId: student.id,
        visitorName: 'Ravi',
        visitorPhone: '+919811111111',
        purpose: 'Project',
        status: VisitorRequestStatus.APPROVED,
        windowEnd: new Date(Date.now() + 3600_000),
        host: { id: student.id, name: 'Aarav', email: 'stu@campusly.local', role: Role.STUDENT },
      },
    ]);

    const asWarden = await listVisitors(warden, {});
    expect(asWarden[0].visitorPhone).toBe('Hidden');

    const asSecurity = await listVisitors(security, {});
    expect(asSecurity[0].visitorPhone).toBe('+919811111111');
  });

  it('signs and verifies visitor QR tokens', () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = signVisitorToken({ vid: 'vp-1', sc: 'VP-123456', n: 'nonce', exp }, secret);
    expect(verifyVisitorToken(token, secret).ok).toBe(true);
    expect(verifyVisitorToken(`${token}z`, secret).ok).toBe(false);
  });

  it('anonymizes expired/completed visitor records past retention cutoff', async () => {
    mockPrisma.visitorPass.updateMany.mockResolvedValue({ count: 4 });
    const res = await runVisitorRetentionCleanup(90, new Date('2026-12-30T00:00:00Z'));
    expect(res.anonymizedCount).toBe(4);
    expect(mockPrisma.visitorPass.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          visitorName: 'Anonymized Visitor',
          visitorPhone: 'REDACTED',
        }),
      }),
    );
  });

  it('restricts walk-in and blacklist endpoints via requireRole', () => {
    const guard = requireRole(Role.SECURITY, Role.ADMIN);
    let err: unknown = null;
    guard({ user: teacher } as never, {} as never, (e) => {
      err = e;
    });
    expect(err).toBeTruthy();
  });
});
