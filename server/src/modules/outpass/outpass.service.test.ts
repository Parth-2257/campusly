import { OutpassType, Role } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockPrisma = {
  hostelAllocation: { findFirst: vi.fn() },
  hostelOutpass: { findMany: vi.fn(), create: vi.fn() },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn().mockResolvedValue({ createdCount: 0, pushedCount: 0 }),
}));

const {
  detectLateReturn,
  hasOutpassOverlap,
  requestOutpass,
  scanOutpass,
  signOutpassToken,
  verifyOutpassToken,
} = await import('./outpass.service.js');

describe('Outpass Service Rules', () => {
  const secret = 'test-secret-key-32-chars-minimum!';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('detects overlapping outpass windows accurately', () => {
    const aStart = new Date('2026-12-28T10:00:00Z');
    const aEnd = new Date('2026-12-28T18:00:00Z');

    expect(
      hasOutpassOverlap(
        aStart,
        aEnd,
        new Date('2026-12-28T12:00:00Z'),
        new Date('2026-12-28T20:00:00Z'),
      ),
    ).toBe(true);
    expect(
      hasOutpassOverlap(
        aStart,
        aEnd,
        new Date('2026-12-28T18:00:00Z'),
        new Date('2026-12-28T21:00:00Z'),
      ),
    ).toBe(false);
  });

  it('auto-rejects outpass requests that overlap an active outpass', async () => {
    mockPrisma.hostelAllocation.findFirst.mockResolvedValue({
      hostelId: 'h1',
      hostel: { id: 'h1', name: 'Nilgiri', wardenId: 'w1' },
    });
    mockPrisma.hostelOutpass.findMany.mockResolvedValue([
      {
        id: 'op-active',
        fromDate: new Date('2026-12-29T09:00:00Z'),
        toDate: new Date('2026-12-29T18:00:00Z'),
      },
    ]);
    mockPrisma.hostelOutpass.create.mockImplementation(async ({ data }) => ({
      id: 'op-new',
      ...data,
    }));

    const result = await requestOutpass('stu-1', {
      type: OutpassType.DAY_OUTING,
      destination: 'Market',
      fromDate: new Date('2026-12-29T14:00:00Z'),
      toDate: new Date('2026-12-29T20:00:00Z'),
      reason: 'Errands',
      emergencyContact: '9999999999',
    });

    expect(result.autoRejected).toBe(true);
    expect(result.outpass.status).toBe('REJECTED');
  });

  it('signs and verifies QR outpass tokens and rejects tampering or expiry', () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const token = signOutpassToken({ oid: 'op-1', uid: 'stu-1', n: 'abc123', exp }, secret);

    const valid = verifyOutpassToken(token, secret);
    expect(valid.ok).toBe(true);

    const tampered = verifyOutpassToken(`${token}x`, secret);
    expect(tampered).toEqual({ ok: false, reason: 'INVALID_SIGNATURE' });

    const expiredToken = signOutpassToken(
      { oid: 'op-1', uid: 'stu-1', n: 'abc123', exp: exp - 7200 },
      secret,
    );
    expect(verifyOutpassToken(expiredToken, secret)).toEqual({ ok: false, reason: 'EXPIRED' });
  });

  it('detects late return after grace period', () => {
    const expected = new Date('2026-12-28T20:00:00Z');
    expect(detectLateReturn(expected, new Date('2026-12-28T20:10:00Z'), 15)).toEqual({
      isLate: false,
      lateMinutes: 0,
    });
    expect(detectLateReturn(expected, new Date('2026-12-28T20:40:00Z'), 15)).toEqual({
      isLate: true,
      lateMinutes: 25,
    });
  });

  it('forbids students from scanning QR outpasses at the gate', async () => {
    await expect(
      scanOutpass(
        { id: 'stu-1', email: 's@campusly.local', role: Role.STUDENT },
        { token: 'dummy.tokenvalue123', direction: 'EXIT' },
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});
