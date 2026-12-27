import { Gender, HostelRoomStatus, HostelType, OutpassStatus, Role } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockPrisma = {
  hostelComplaint: {
    findUnique: vi.fn(),
  },
  hostelComplaintComment: {
    create: vi.fn(),
  },
  hostelRoom: {
    findUnique: vi.fn(),
  },
  hostelAllocation: {
    count: vi.fn(),
    findFirst: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
  },
  hostel: {
    findUnique: vi.fn(),
  },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));

const {
  addComplaintComment,
  allocateStudent,
  assertGenderMatchesHostel,
  assertRoomHasCapacity,
  canReviewOutpass,
} = await import('./hostel.service.js');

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

  it('enforces gender-based hostel allocation rules', () => {
    expect(() => assertGenderMatchesHostel(HostelType.BOYS, Gender.MALE)).not.toThrow();
    expect(() => assertGenderMatchesHostel(HostelType.BOYS, Gender.FEMALE)).toThrow(
      'Only male students can be allotted to a boys hostel',
    );
    expect(() => assertGenderMatchesHostel(HostelType.GIRLS, Gender.MALE)).toThrow(
      'Only female students can be allotted to a girls hostel',
    );
    expect(() => assertGenderMatchesHostel(HostelType.COED, Gender.FEMALE)).not.toThrow();
    expect(() => assertGenderMatchesHostel(HostelType.BOYS, null)).not.toThrow();
  });

  it('prevents double allocation when student already has an active room', async () => {
    mockPrisma.hostelRoom.findUnique.mockResolvedValue({
      id: 'room-1',
      hostelId: 'hostel-1',
      capacity: 2,
      status: HostelRoomStatus.AVAILABLE,
      hostel: { type: HostelType.BOYS },
    });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'stu-1',
      gender: Gender.MALE,
      name: 'Alice',
    });
    mockPrisma.hostelAllocation.count.mockResolvedValue(0);
    mockPrisma.hostelAllocation.findFirst.mockResolvedValue({ id: 'alloc-existing' });

    await expect(
      allocateStudent({ hostelId: 'hostel-1', roomId: 'room-1', studentId: 'stu-1' }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'DOUBLE_ALLOCATION' });
  });

  it('blocks a warden from managing another warden hostel', async () => {
    mockPrisma.hostel.findUnique.mockResolvedValue({ id: 'hostel-other', wardenId: 'warden-2' });

    await expect(
      allocateStudent(
        { hostelId: 'hostel-other', roomId: 'room-1', studentId: 'stu-1' },
        { id: 'warden-1', email: 'w1@campusly.local', role: Role.WARDEN },
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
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
