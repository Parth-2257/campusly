import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AssignmentSubmissionStatus } from '@prisma/client';
import type { Request, Response } from 'express';

const mockPrisma = {
  enrollment: { findUnique: vi.fn() },
  assignment: { findUnique: vi.fn() },
  assignmentSubmission: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
  },
  course: { findUnique: vi.fn() },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));

const {
  assertCanManageAssignment,
  assertCanManageCourseAssignments,
  assertValidGradeMarks,
  deriveStudentAssignmentStatus,
  evaluateSubmissionEligibility,
  gradeSubmission,
  submitAssignment,
} = await import('./assignments.service.js');
const { requireRole } = await import('../../middleware/auth.middleware.js');
const { AppError } = await import('../../utils/AppError.js');

const teacherA = { id: 'teacher-a', email: 'a@campusly.local', role: 'TEACHER' as const };
const teacherB = { id: 'teacher-b', email: 'b@campusly.local', role: 'TEACHER' as const };
const admin = { id: 'admin-1', email: 'admin@campusly.local', role: 'ADMIN' as const };
const student = { id: 'student-1', email: 's@campusly.local', role: 'STUDENT' as const };

describe('assignment deadline and late-submission logic', () => {
  const due = new Date('2026-12-25T12:00:00Z');

  it('marks on-time submissions as SUBMITTED', () => {
    const decision = evaluateSubmissionEligibility({
      dueDate: due,
      allowLateSubmission: false,
      now: new Date('2026-12-25T11:59:00Z'),
    });
    expect(decision.allowed).toBe(true);
    expect(decision.isLate).toBe(false);
    expect(decision.status).toBe(AssignmentSubmissionStatus.SUBMITTED);
  });

  it('allows late submission as LATE when enabled', () => {
    const decision = evaluateSubmissionEligibility({
      dueDate: due,
      allowLateSubmission: true,
      now: new Date('2026-12-25T12:05:00Z'),
    });
    expect(decision.allowed).toBe(true);
    expect(decision.isLate).toBe(true);
    expect(decision.status).toBe(AssignmentSubmissionStatus.LATE);
  });

  it('blocks late submission when disabled', () => {
    const decision = evaluateSubmissionEligibility({
      dueDate: due,
      allowLateSubmission: false,
      now: new Date('2026-12-25T12:05:00Z'),
    });
    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe('DEADLINE_PASSED');
    expect(decision.statusCode).toBe(403);
  });

  it('blocks resubmission once graded', () => {
    const decision = evaluateSubmissionEligibility({
      dueDate: due,
      allowLateSubmission: true,
      now: new Date('2026-12-24T12:00:00Z'),
      existingStatus: AssignmentSubmissionStatus.GRADED,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe('ALREADY_GRADED');
    expect(decision.statusCode).toBe(409);
  });

  it('derives PENDING when no submission exists', () => {
    expect(deriveStudentAssignmentStatus(null)).toBe('PENDING');
    expect(deriveStudentAssignmentStatus({ status: AssignmentSubmissionStatus.LATE })).toBe('LATE');
    expect(deriveStudentAssignmentStatus({ status: AssignmentSubmissionStatus.GRADED })).toBe(
      'GRADED',
    );
  });
});

describe('assignment permissions and grading rules', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows only owning teacher or admin to manage a course/assignment', () => {
    expect(() =>
      assertCanManageCourseAssignments(teacherA, { teacherId: 'teacher-a' }),
    ).not.toThrow();
    expect(() => assertCanManageCourseAssignments(admin, { teacherId: 'teacher-a' })).not.toThrow();
    expect(() => assertCanManageCourseAssignments(teacherB, { teacherId: 'teacher-a' })).toThrow(
      AppError,
    );
    expect(() =>
      assertCanManageAssignment(teacherB, {
        teacherId: 'teacher-a',
        course: { teacherId: 'teacher-a' },
      }),
    ).toThrow(AppError);
  });

  it('rejects submissions from non-enrolled students', async () => {
    mockPrisma.assignment.findUnique.mockResolvedValue({
      id: 'asgn-1',
      courseId: 'course-1',
      dueDate: new Date(Date.now() + 60_000),
      allowLateSubmission: false,
    });
    mockPrisma.enrollment.findUnique.mockResolvedValue(null);

    await expect(
      submitAssignment(student, 'asgn-1', { textContent: 'My solution' }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'NOT_ENROLLED' });
  });

  it('validates grade marks bounds', () => {
    expect(() => assertValidGradeMarks(0, 50)).not.toThrow();
    expect(() => assertValidGradeMarks(50, 50)).not.toThrow();
    expect(() => assertValidGradeMarks(-1, 50)).toThrow(AppError);
    expect(() => assertValidGradeMarks(51, 50)).toThrow(AppError);
    expect(() => assertValidGradeMarks(25.5, 50)).toThrow(AppError);
  });

  it('blocks other teachers from grading submissions and students via requireRole', async () => {
    mockPrisma.assignment.findUnique.mockResolvedValue({
      id: 'asgn-1',
      maxMarks: 50,
      teacherId: 'teacher-a',
      course: { teacherId: 'teacher-a' },
    });

    await expect(
      gradeSubmission(teacherB, 'asgn-1', 'sub-1', { marks: 40, feedback: 'Good' }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'ASSIGNMENT_ACCESS_DENIED' });

    const staffGuard = requireRole('TEACHER', 'ADMIN');
    let err: unknown;
    staffGuard({ user: student } as Request, {} as Response, (nextErr?: unknown) => {
      err = nextErr;
    });
    expect(err).toBeInstanceOf(AppError);
    expect((err as InstanceType<typeof AppError>).statusCode).toBe(403);
  });
});
