import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  InterviewBookingStatus,
  InterviewSlotStatus,
  InterviewTopic,
  Role,
} from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { requireRole } from '../../middleware/auth.middleware.js';

const mockTx = {
  interviewSlot: {
    findUnique: vi.fn(),
    updateMany: vi.fn(),
  },
  interviewBooking: {
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
};

const mockPrisma = {
  alumniProfile: { findUnique: vi.fn() },
  interviewSlot: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  interviewBooking: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  interviewFeedback: { create: vi.fn(), update: vi.fn() },
  $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn(async () => ({ createdCount: 1, pushedCount: 0 })),
}));

const {
  assertCanActAsMentor,
  cancelBooking,
  canModifyBeforeCutoff,
  computeOverallScore,
  createBooking,
  rescheduleBooking,
} = await import('./interviews.service.js');

const student = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };
const otherStudent = { id: 'stu-2', email: 's2@campusly.local', role: Role.STUDENT };
const teacher = { id: 'tch-1', email: 't1@campusly.local', role: Role.TEACHER };
const alumni = { id: 'alm-1', email: 'a1@campusly.local', role: Role.ALUMNI };
const admin = { id: 'adm-1', email: 'admin@campusly.local', role: Role.ADMIN };

describe('interviews double-booking prevention', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('prevents booking when slot is already marked BOOKED', async () => {
    mockTx.interviewSlot.findUnique.mockResolvedValue({
      id: 'slot-1',
      mentorId: 'tch-1',
      startTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      endTime: new Date(Date.now() + 25 * 60 * 60 * 1000),
      topics: [InterviewTopic.TECHNICAL],
      status: InterviewSlotStatus.BOOKED,
      mentor: { id: 'tch-1', name: 'Dr. Anita', isActive: true, role: Role.TEACHER },
    });

    await expect(
      createBooking(student, { slotId: 'slot-1', topic: InterviewTopic.TECHNICAL }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'SLOT_ALREADY_BOOKED' });
  });

  it('prevents concurrent race-condition double booking via atomic updateMany count check', async () => {
    mockTx.interviewSlot.findUnique.mockResolvedValue({
      id: 'slot-1',
      mentorId: 'tch-1',
      startTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      endTime: new Date(Date.now() + 25 * 60 * 60 * 1000),
      topics: [InterviewTopic.TECHNICAL],
      status: InterviewSlotStatus.OPEN,
      mentor: { id: 'tch-1', name: 'Dr. Anita', isActive: true, role: Role.TEACHER },
    });
    mockTx.interviewBooking.findFirst.mockResolvedValue(null);
    mockTx.interviewSlot.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      createBooking(student, { slotId: 'slot-1', topic: InterviewTopic.TECHNICAL }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'SLOT_ALREADY_BOOKED' });
  });

  it('prevents student from booking two overlapping interviews at the same time', async () => {
    mockTx.interviewSlot.findUnique.mockResolvedValue({
      id: 'slot-2',
      mentorId: 'alm-1',
      startTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      endTime: new Date(Date.now() + 25 * 60 * 60 * 1000),
      topics: [InterviewTopic.HR],
      status: InterviewSlotStatus.OPEN,
      mentor: { id: 'alm-1', name: 'Rohan', isActive: true, role: Role.ALUMNI },
    });
    mockTx.interviewBooking.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'existing-overlap' });

    await expect(
      createBooking(student, { slotId: 'slot-2', topic: InterviewTopic.HR }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'STUDENT_TIME_CONFLICT' });
  });
});

describe('interviews cancel and reschedule cut-off enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.INTERVIEW_CUTOFF_HOURS = '2';
  });

  it('evaluates cut-off window accurately', () => {
    const now = new Date('2026-12-25T10:00:00Z');
    expect(canModifyBeforeCutoff(new Date('2026-12-25T12:05:00Z'), now)).toBe(true);
    expect(canModifyBeforeCutoff(new Date('2026-12-25T11:30:00Z'), now)).toBe(false);
  });

  it('blocks student cancellation inside the cut-off window', async () => {
    mockPrisma.interviewBooking.findUnique.mockResolvedValue({
      id: 'book-1',
      slotId: 'slot-1',
      mentorId: 'tch-1',
      studentId: 'stu-1',
      topic: InterviewTopic.TECHNICAL,
      status: InterviewBookingStatus.BOOKED,
      slot: { id: 'slot-1', startTime: new Date(Date.now() + 30 * 60 * 1000) },
      mentor: { id: 'tch-1', name: 'Dr. Anita' },
      student: { id: 'stu-1', name: 'Aarav' },
    });

    await expect(cancelBooking(student, 'book-1', { reason: 'Late conflict' })).rejects.toMatchObject(
      {
        statusCode: 400,
        code: 'CUTOFF_WINDOW_PASSED',
      },
    );
  });

  it('blocks reschedule inside the cut-off window', async () => {
    mockPrisma.interviewBooking.findUnique.mockResolvedValue({
      id: 'book-1',
      slotId: 'slot-1',
      mentorId: 'tch-1',
      studentId: 'stu-1',
      topic: InterviewTopic.TECHNICAL,
      status: InterviewBookingStatus.BOOKED,
      slot: { id: 'slot-1', startTime: new Date(Date.now() + 45 * 60 * 1000) },
      mentor: { id: 'tch-1', name: 'Dr. Anita' },
      student: { id: 'stu-1', name: 'Aarav' },
    });

    await expect(
      rescheduleBooking(student, 'book-1', { newSlotId: 'slot-2' }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'CUTOFF_WINDOW_PASSED',
    });
  });

  it('allows cancellation outside cut-off and releases slot back to OPEN', async () => {
    const futureStart = new Date(Date.now() + 5 * 60 * 60 * 1000);
    mockPrisma.interviewBooking.findUnique.mockResolvedValue({
      id: 'book-1',
      slotId: 'slot-1',
      mentorId: 'tch-1',
      studentId: 'stu-1',
      topic: InterviewTopic.TECHNICAL,
      status: InterviewBookingStatus.BOOKED,
      slot: { id: 'slot-1', startTime: futureStart },
      mentor: { id: 'tch-1', name: 'Dr. Anita' },
      student: { id: 'stu-1', name: 'Aarav' },
    });
    mockTx.interviewBooking.update.mockResolvedValue({
      id: 'book-1',
      status: InterviewBookingStatus.CANCELLED,
      slot: { id: 'slot-1', startTime: futureStart },
      mentor: { id: 'tch-1', name: 'Dr. Anita' },
      student: { id: 'stu-1', name: 'Aarav' },
    });
    mockTx.interviewSlot.updateMany.mockResolvedValue({ count: 1 });

    const result = await cancelBooking(student, 'book-1', { reason: 'Rescheduling later' });
    expect(result.status).toBe(InterviewBookingStatus.CANCELLED);
    expect(mockTx.interviewSlot.updateMany).toHaveBeenCalledWith({
      where: { id: 'slot-1', status: InterviewSlotStatus.BOOKED },
      data: { status: InterviewSlotStatus.OPEN },
    });
  });
});

describe('interviews role permissions and scoring', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('blocks non-students from creating bookings and unverified alumni from mentoring', async () => {
    await expect(
      createBooking(teacher, { slotId: 'slot-1', topic: InterviewTopic.TECHNICAL }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    mockPrisma.alumniProfile.findUnique.mockResolvedValue({ isVerified: false });
    await expect(assertCanActAsMentor(alumni)).rejects.toMatchObject({
      statusCode: 403,
      code: 'ALUMNI_NOT_VERIFIED',
    });

    mockPrisma.alumniProfile.findUnique.mockResolvedValue({ isVerified: true });
    await expect(assertCanActAsMentor(alumni)).resolves.toBeUndefined();
    await expect(assertCanActAsMentor(admin)).resolves.toBeUndefined();
  });

  it('prevents unrelated users from cancelling another student booking', async () => {
    mockPrisma.interviewBooking.findUnique.mockResolvedValue({
      id: 'book-1',
      slotId: 'slot-1',
      mentorId: 'tch-1',
      studentId: 'stu-1',
      topic: InterviewTopic.HR,
      status: InterviewBookingStatus.BOOKED,
      slot: { id: 'slot-1', startTime: new Date(Date.now() + 10 * 60 * 60 * 1000) },
      mentor: { id: 'tch-1', name: 'Dr. Anita' },
      student: { id: 'stu-1', name: 'Aarav' },
    });

    await expect(cancelBooking(otherStudent, 'book-1', {})).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });

  it('enforces mentor roles via requireRole middleware and computes overall score', () => {
    const guard = requireRole(Role.TEACHER, Role.ALUMNI, Role.PLACEMENT_OFFICER, Role.ADMIN);
    const runGuard = (role: Role) => {
      let captured: unknown = null;
      const req = { user: { id: 'u1', email: 'u@x.com', role } } as Request;
      const next: NextFunction = (err) => {
        captured = err ?? null;
      };
      guard(req, {} as Response, next);
      return captured;
    };

    expect(runGuard(Role.TEACHER)).toBeNull();
    expect(runGuard(Role.ALUMNI)).toBeNull();
    expect(runGuard(Role.PLACEMENT_OFFICER)).toBeNull();
    expect(runGuard(Role.STUDENT)).toMatchObject({ statusCode: 403 });
    expect(computeOverallScore(4, 5, 4)).toBe(4.33);
  });
});
