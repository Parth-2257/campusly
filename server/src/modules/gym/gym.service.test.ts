import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GymSlotBookingStatus, Role } from '@prisma/client';

const mockPrisma = {
  gymMembership: {
    findFirst: vi.fn(),
  },
  gymSlotConfig: {
    findUnique: vi.fn(),
  },
  gymSlotBooking: {
    findUnique: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  $transaction: vi.fn(async (cb: (tx: typeof mockPrisma) => Promise<unknown>) => cb(mockPrisma)),
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn(async () => ({ createdCount: 1, pushedCount: 0 })),
}));

const { bookGymSlot } = await import('./gym.service.js');

const student = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };

describe('gym slot booking rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requires an active membership for students', async () => {
    mockPrisma.gymMembership.findFirst.mockResolvedValue(null);
    await expect(bookGymSlot(student, 'slot-1', '2026-12-30')).rejects.toMatchObject({
      statusCode: 403,
      code: 'MEMBERSHIP_REQUIRED',
    });
  });

  it('blocks booking when slot is at full capacity', async () => {
    mockPrisma.gymMembership.findFirst.mockResolvedValue({ id: 'mem-1' });
    mockPrisma.gymSlotConfig.findUnique.mockResolvedValue({
      id: 'slot-1',
      capacity: 25,
      isActive: true,
    });
    mockPrisma.gymSlotBooking.findUnique.mockResolvedValue(null);
    mockPrisma.gymSlotBooking.count.mockResolvedValue(25);

    await expect(bookGymSlot(student, 'slot-1', '2026-12-30')).rejects.toMatchObject({
      statusCode: 409,
      code: 'SLOT_FULL',
    });
  });

  it('prevents double booking the same slot on the same date', async () => {
    mockPrisma.gymMembership.findFirst.mockResolvedValue({ id: 'mem-1' });
    mockPrisma.gymSlotConfig.findUnique.mockResolvedValue({
      id: 'slot-1',
      capacity: 25,
      isActive: true,
    });
    mockPrisma.gymSlotBooking.findUnique.mockResolvedValue({
      id: 'bk-1',
      status: GymSlotBookingStatus.BOOKED,
    });

    await expect(bookGymSlot(student, 'slot-1', '2026-12-30')).rejects.toMatchObject({
      statusCode: 409,
      code: 'DOUBLE_BOOKING',
    });
  });
});
