import { HostelRoomStatus, OutpassStatus } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockPrisma = {
  hostelComplaint: {
    findUnique: vi.fn(),
  },
  hostelComplaintComment: {
    create: vi.fn(),
  },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));

const { addComplaintComment, assertRoomHasCapacity, canReviewOutpass } =
  await import('./hostel.service.js');

describe('Hostel Service Guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows allocation when room is available and under capacity', () => {
    expect(() => assertRoomHasCapacity(1, 2, HostelRoomStatus.AVAILABLE)).not.toThrow();
  });

  it('prevents over-allocation when room is at capacity', () => {
    expect(() => assertRoomHasCapacity(2, 2, HostelRoomStatus.AVAILABLE)).toThrow(
      'Room is already at full capacity',
    );
  });

  it('prevents allocation when room is under maintenance', () => {
    expect(() => assertRoomHasCapacity(0, 2, HostelRoomStatus.MAINTENANCE)).toThrow(
      'Room is under maintenance',
    );
  });

  it('allows outpass review only when pending', () => {
    expect(canReviewOutpass(OutpassStatus.PENDING)).toBe(true);
    expect(canReviewOutpass(OutpassStatus.APPROVED)).toBe(false);
    expect(canReviewOutpass(OutpassStatus.REJECTED)).toBe(false);
  });

  it('blocks non-owner non-staff users from commenting on another student complaint', async () => {
    mockPrisma.hostelComplaint.findUnique.mockResolvedValue({
      id: 'cmp-1',
      studentId: 'stu-owner',
    });

    await expect(
      addComplaintComment('cmp-1', 'stu-other', 'Unauthorized comment', false),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});
