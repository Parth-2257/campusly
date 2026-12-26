import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedbackCategory, FeedbackStatus, Role } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { requireRole } from '../../middleware/auth.middleware.js';

const mockPrisma = {
  feedbackItem: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    groupBy: vi.fn(),
  },
  feedbackCommitteeMember: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
  },
  user: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
  course: {
    findUnique: vi.fn(),
  },
  courseFeedbackReceipt: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  courseFeedback: {
    create: vi.fn(),
    findMany: vi.fn(),
  },
  $transaction: vi.fn(async (ops: Array<Promise<unknown>>) => Promise.all(ops)),
};

const mockNotify = vi.fn<
  (
    userIds: string | string[],
    payload: { type: string; title: string; body: string },
  ) => Promise<{
    createdCount: number;
    pushedCount: number;
  }>
>(async () => ({ createdCount: 1, pushedCount: 0 }));

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({ notify: mockNotify }));

const {
  getCourseFeedbackSummary,
  getFeedbackById,
  getFeedbackStats,
  listFeedback,
  sanitizeFeedbackForAdmin,
  submitCourseFeedback,
  submitFeedback,
} = await import('./feedback.service.js');

const student = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };
const committeeUser = { id: 'com-1', email: 'com@campusly.local', role: Role.TEACHER };
const teacher = { id: 'tch-1', email: 't1@campusly.local', role: Role.TEACHER };
const otherTeacher = { id: 'tch-2', email: 't2@campusly.local', role: Role.TEACHER };
const admin = { id: 'adm-1', email: 'admin@campusly.local', role: Role.ADMIN };

describe('feedback anonymity, sensitive category, and permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.user.findMany.mockResolvedValue([{ id: admin.id }]);
    mockPrisma.feedbackCommitteeMember.findMany.mockResolvedValue([]);
    mockPrisma.feedbackCommitteeMember.findUnique.mockImplementation(({ where }) =>
      Promise.resolve(where.userId === committeeUser.id ? { id: 'cm-1' } : null),
    );
  });

  it('never stores or returns submitterId for anonymous submissions', async () => {
    mockPrisma.feedbackItem.findUnique.mockResolvedValue(null);
    mockPrisma.feedbackItem.create.mockImplementation(async ({ data }) => ({
      id: 'fb-1',
      trackingCode: data.trackingCode,
      category: data.category,
      status: FeedbackStatus.SUBMITTED,
      isAnonymous: data.isAnonymous,
      createdAt: new Date('2026-12-26T00:00:00Z'),
    }));

    const result = await submitFeedback(student, '10.0.0.42', {
      category: FeedbackCategory.HOSTEL,
      title: 'Broken water cooler on floor 3',
      description: 'The drinking water cooler near room 308 has not worked all week.',
      isAnonymous: true,
    });

    const createCall = mockPrisma.feedbackItem.create.mock.calls[0][0];
    expect(createCall.data.submitterId).toBeNull();
    expect(createCall.data.isAnonymous).toBe(true);
    expect(result.trackingCode).toMatch(/^CMP-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect('submitterId' in result).toBe(false);
    expect('submitter' in result).toBe(false);

    // Notification must not contain student id or tracking code
    const notifyPayload = mockNotify.mock.calls[0][1];
    expect(JSON.stringify(notifyPayload)).not.toContain(student.id);
    expect(JSON.stringify(notifyPayload)).not.toContain(result.trackingCode);
  });

  it('strips submitterId and submitter identity in admin sanitizer when anonymous', () => {
    const sanitized = sanitizeFeedbackForAdmin({
      id: 'fb-anon',
      trackingCode: 'CMP-AAAA-BBBB',
      isAnonymous: true,
      submitterId: 'should-never-leak',
      submitter: { id: 'should-never-leak', name: 'Leak', email: 'leak@test', role: Role.STUDENT },
      category: FeedbackCategory.CANTEEN,
      title: 'Cold food',
      description: 'Lunch was served cold today.',
      status: FeedbackStatus.SUBMITTED,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    expect('submitterId' in sanitized).toBe(false);
    expect(sanitized.submitter).toBeNull();
  });

  it('restricts HARASSMENT category strictly to ADMIN (blocks committee members)', async () => {
    await expect(
      listFeedback(committeeUser, {
        category: FeedbackCategory.HARASSMENT,
        page: 1,
        limit: 20,
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'SENSITIVE_CATEGORY_RESTRICTED' });

    mockPrisma.feedbackItem.findUnique.mockResolvedValue({
      id: 'fb-h1',
      trackingCode: 'CMP-HAR1-2345',
      isAnonymous: true,
      category: FeedbackCategory.HARASSMENT,
      title: 'Sensitive report',
      description: 'Confidential incident details.',
      status: FeedbackStatus.SUBMITTED,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await expect(getFeedbackById(committeeUser, 'fb-h1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'SENSITIVE_CATEGORY_RESTRICTED',
    });

    const adminView = await getFeedbackById(admin, 'fb-h1');
    expect(adminView.category).toBe(FeedbackCategory.HARASSMENT);
  });

  it('rejects profanity in submissions and restricts stats to ADMIN', async () => {
    await expect(
      submitFeedback(student, '10.0.0.99', {
        category: FeedbackCategory.OTHER,
        title: 'This shit is broken',
        description: 'Some profane description exceeding minimum length check.',
        isAnonymous: true,
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'PROFANITY_DETECTED' });

    await expect(getFeedbackStats(committeeUser)).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    const guard = requireRole(Role.ADMIN);
    const nextDenied = vi.fn() as NextFunction;
    guard({ user: student } as Request, {} as Response, nextDenied);
    expect(nextDenied).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });

  it('separates course feedback receipt from anonymous evaluation and scopes teacher access', async () => {
    mockPrisma.course.findUnique.mockResolvedValue({
      id: 'c-1',
      code: 'CS501',
      name: 'DBMS',
      teacherId: teacher.id,
      department: { id: 'd-1', code: 'CSE', name: 'CSE' },
      teacher: { id: teacher.id, name: 'Dr. Anita' },
    });
    mockPrisma.courseFeedbackReceipt.findUnique.mockResolvedValue(null);
    mockPrisma.courseFeedbackReceipt.create.mockResolvedValue({ id: 'rc-1' });
    mockPrisma.courseFeedback.create.mockResolvedValue({ id: 'cf-1' });

    await submitCourseFeedback(student, '10.0.0.50', {
      courseId: 'c-1',
      semesterLabel: '2026-ODD',
      teachingRating: 5,
      contentRating: 4,
      communicationRating: 5,
      overallRating: 5,
      comment: 'Clear lectures!',
    });

    const cfData = mockPrisma.courseFeedback.create.mock.calls[0][0].data;
    expect('studentId' in cfData).toBe(false);

    await expect(getCourseFeedbackSummary(otherTeacher, 'c-1', {})).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });
});
