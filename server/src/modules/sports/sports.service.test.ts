import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role, SportsBookingStatus } from '@prisma/client';
import { requireRole } from '../../middleware/auth.middleware.js';
import type { NextFunction, Request, Response } from 'express';

const mockPrisma = {
  sportsRestriction: {
    findFirst: vi.fn(),
    create: vi.fn(),
  },
  sportsFacility: {
    findUnique: vi.fn(),
  },
  sportsBooking: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  user: {
    findMany: vi.fn(),
  },
  $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
};

const mockNotify = vi.fn(async () => ({ createdCount: 1, pushedCount: 0 }));

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({ notify: mockNotify }));

const { createSportsBooking, markBookingNoShow, signSportsQrToken, verifySportsQrToken } =
  await import('./sports.service.js');

const student = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };
const staff = { id: 'spt-1', email: 'sports@campusly.local', role: Role.SPORTS_STAFF };

describe('sports booking, capacity, no-show, QR and role checks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SPORTS_NOSHOW_THRESHOLD = '3';
    process.env.SPORTS_RESTRICTION_DAYS = '7';
    process.env.SPORTS_MAX_BOOKINGS_PER_DAY = '2';
    process.env.SPORTS_MAX_BOOKINGS_PER_WEEK = '6';
  });

  it('prevents double booking when user already has an overlapping booking', async () => {
    const start = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const end = new Date(Date.now() + 25 * 60 * 60 * 1000).toISOString();

    mockPrisma.sportsRestriction.findFirst.mockResolvedValue(null);
    mockPrisma.sportsFacility.findUnique.mockResolvedValue({
      id: 'fac-1',
      isActive: true,
      capacityPerSlot: 4,
      maintenanceBlocks: [],
    });
    mockPrisma.sportsBooking.findFirst.mockResolvedValue({ id: 'existing-1' });

    await expect(
      createSportsBooking(student, {
        facilityId: 'fac-1',
        startTime: start,
        endTime: end,
        isGroup: false,
        memberIds: [],
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'DOUBLE_BOOKING' });
  });

  it('enforces slot capacity limits', async () => {
    const start = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const end = new Date(Date.now() + 25 * 60 * 60 * 1000).toISOString();

    mockPrisma.sportsRestriction.findFirst.mockResolvedValue(null);
    mockPrisma.sportsFacility.findUnique.mockResolvedValue({
      id: 'fac-1',
      isActive: true,
      capacityPerSlot: 4,
      maintenanceBlocks: [],
    });
    mockPrisma.sportsBooking.findFirst.mockResolvedValue(null);
    mockPrisma.sportsBooking.count.mockResolvedValue(0);
    mockPrisma.sportsBooking.findMany.mockResolvedValue([{ partySize: 3 }, { partySize: 1 }]);

    await expect(
      createSportsBooking(student, {
        facilityId: 'fac-1',
        startTime: start,
        endTime: end,
        isGroup: false,
        memberIds: [],
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'SLOT_FULL' });
  });

  it('creates temporary restriction when no-shows hit threshold', async () => {
    mockPrisma.sportsBooking.findUnique.mockResolvedValue({
      id: 'bk-1',
      userId: student.id,
      status: SportsBookingStatus.BOOKED,
      facility: { name: 'Badminton Court 1' },
    });
    mockPrisma.sportsBooking.update.mockResolvedValue({
      id: 'bk-1',
      userId: student.id,
      status: SportsBookingStatus.NO_SHOW,
      facility: { name: 'Badminton Court 1' },
    });
    mockPrisma.sportsBooking.count.mockResolvedValue(3);
    mockPrisma.sportsRestriction.findFirst.mockResolvedValue(null);
    mockPrisma.sportsRestriction.create.mockResolvedValue({
      id: 'res-1',
      endsAt: new Date(Date.now() + 7 * 86400000),
    });

    const result = await markBookingNoShow(staff, 'bk-1');
    expect(result.restriction).not.toBeNull();
    expect(mockPrisma.sportsRestriction.create).toHaveBeenCalledTimes(1);
    expect(mockNotify).toHaveBeenCalledTimes(1);
  });

  it('signs and verifies sports QR check-in token and rejects tampering', () => {
    const token = signSportsQrToken({
      bid: 'bk-1',
      uid: 'stu-1',
      n: 'abc123',
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    const ok = verifySportsQrToken(token);
    expect(ok.ok).toBe(true);

    const tampered = `${token.slice(0, -2)}xx`;
    const bad = verifySportsQrToken(tampered);
    expect(bad.ok).toBe(false);
  });

  it('restricts staff routes to ADMIN and SPORTS_STAFF', () => {
    const guard = requireRole('ADMIN', 'SPORTS_STAFF');
    let err: unknown = null;
    guard(
      { user: student } as Request,
      {} as Response,
      ((e?: unknown) => {
        err = e ?? null;
      }) as NextFunction,
    );
    expect(err).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    let okErr: unknown = null;
    guard(
      { user: staff } as Request,
      {} as Response,
      ((e?: unknown) => {
        okErr = e ?? null;
      }) as NextFunction,
    );
    expect(okErr).toBeNull();
  });
});
