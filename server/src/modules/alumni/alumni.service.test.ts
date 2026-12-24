import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AlumniPostType, MentorshipRequestStatus, Role } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { requireRole } from '../../middleware/auth.middleware.js';

const mockPrisma = {
  alumniProfile: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  mentorshipRequest: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  alumniPost: {
    create: vi.fn(),
  },
};

const mockCreateOrGetDirectConversation = vi.fn(async () => ({ id: 'conv-mentor-1' }));

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../chat/chat.service.js', () => ({
  createOrGetDirectConversation: mockCreateOrGetDirectConversation,
}));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn(async () => ({ createdCount: 1, pushedCount: 0 })),
}));

const {
  createAlumniPost,
  createMentorshipRequest,
  respondToMentorshipRequest,
  verifyAlumniProfile,
} = await import('./alumni.service.js');

const student = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };
const alumnus = { id: 'alm-1', email: 'a1@campusly.local', role: Role.ALUMNI };
const otherAlumnus = { id: 'alm-2', email: 'a2@campusly.local', role: Role.ALUMNI };
const admin = { id: 'adm-1', email: 'admin@campusly.local', role: Role.ADMIN };

describe('alumni mentorship request flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('prevents non-students from sending mentorship requests', async () => {
    await expect(
      createMentorshipRequest(alumnus, {
        alumniId: 'alm-2',
        message: 'Would love to connect for mentorship!',
        topics: ['Backend'],
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('blocks requests to unverified alumni or alumni not open to mentoring', async () => {
    mockPrisma.alumniProfile.findUnique.mockResolvedValue({
      id: 'prof-1',
      userId: 'alm-1',
      isVerified: false,
      openToMentoring: true,
      user: { id: 'alm-1', name: 'Rohan', isActive: true },
    });

    await expect(
      createMentorshipRequest(student, {
        alumniId: 'alm-1',
        message: 'Hello, seeking career mentorship!',
        topics: [],
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'ALUMNI_NOT_VERIFIED' });

    mockPrisma.alumniProfile.findUnique.mockResolvedValue({
      id: 'prof-1',
      userId: 'alm-1',
      isVerified: true,
      openToMentoring: false,
      user: { id: 'alm-1', name: 'Rohan', isActive: true },
    });

    await expect(
      createMentorshipRequest(student, {
        alumniId: 'alm-1',
        message: 'Hello, seeking career mentorship!',
        topics: [],
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'MENTORING_DISABLED' });
  });

  it('prevents duplicate active mentorship requests', async () => {
    mockPrisma.alumniProfile.findUnique.mockResolvedValue({
      id: 'prof-1',
      userId: 'alm-1',
      isVerified: true,
      openToMentoring: true,
      user: { id: 'alm-1', name: 'Rohan', isActive: true },
    });
    mockPrisma.mentorshipRequest.findFirst.mockResolvedValue({
      id: 'req-1',
      status: MentorshipRequestStatus.PENDING,
    });

    await expect(
      createMentorshipRequest(student, {
        alumniId: 'alm-1',
        message: 'Following up on mentorship request!',
        topics: ['System Design'],
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'DUPLICATE_MENTORSHIP_REQUEST' });
  });

  it('creates a direct chat conversation when alumnus accepts mentorship request', async () => {
    mockPrisma.mentorshipRequest.findUnique.mockResolvedValue({
      id: 'req-1',
      studentId: 'stu-1',
      alumniId: 'alm-1',
      status: MentorshipRequestStatus.PENDING,
      student: { id: 'stu-1', name: 'Aarav' },
      alumni: { id: 'alm-1', name: 'Rohan' },
    });
    mockPrisma.mentorshipRequest.update.mockResolvedValue({
      id: 'req-1',
      status: MentorshipRequestStatus.ACCEPTED,
      conversationId: 'conv-mentor-1',
      student: { id: 'stu-1', name: 'Aarav' },
      alumni: { id: 'alm-1', name: 'Rohan' },
    });

    const updated = await respondToMentorshipRequest(alumnus, 'req-1', {
      action: 'ACCEPT',
      responseNote: 'Welcome aboard!',
    });

    expect(mockCreateOrGetDirectConversation).toHaveBeenCalledWith('alm-1', 'stu-1');
    expect(updated.status).toBe(MentorshipRequestStatus.ACCEPTED);
    expect(updated.conversationId).toBe('conv-mentor-1');
  });

  it('blocks another alumnus from responding to someone else mentorship request', async () => {
    mockPrisma.mentorshipRequest.findUnique.mockResolvedValue({
      id: 'req-1',
      studentId: 'stu-1',
      alumniId: 'alm-1',
      status: MentorshipRequestStatus.PENDING,
      student: { id: 'stu-1', name: 'Aarav' },
      alumni: { id: 'alm-1', name: 'Rohan' },
    });

    await expect(
      respondToMentorshipRequest(otherAlumnus, 'req-1', { action: 'DECLINE' }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });
});

describe('alumni verification and role permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('restricts alumni verification to ADMIN only', async () => {
    await expect(
      verifyAlumniProfile(alumnus, 'prof-1', { isVerified: true }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    mockPrisma.alumniProfile.findUnique.mockResolvedValue({ id: 'prof-1', userId: 'alm-1' });
    mockPrisma.alumniProfile.update.mockResolvedValue({
      id: 'prof-1',
      userId: 'alm-1',
      isVerified: true,
    });

    const verified = await verifyAlumniProfile(admin, 'prof-1', { isVerified: true });
    expect(verified.isVerified).toBe(true);
  });

  it('blocks unverified alumni from publishing referrals or career tips', async () => {
    mockPrisma.alumniProfile.findUnique.mockResolvedValue({ isVerified: false });

    await expect(
      createAlumniPost(alumnus, {
        type: AlumniPostType.CAREER_TIP,
        title: 'Resume Tips for 2027 Grads',
        content: 'Keep impact metrics sharp and concise on one page.',
        tags: ['resume'],
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'ALUMNI_NOT_VERIFIED' });
  });

  it('enforces alumni/admin role guard via requireRole', () => {
    const guard = requireRole(Role.ALUMNI, Role.ADMIN);
    const runGuard = (role: Role) => {
      let captured: unknown = null;
      const req = { user: { id: 'u1', email: 'u@x.com', role } } as Request;
      const next: NextFunction = (err) => {
        captured = err ?? null;
      };
      guard(req, {} as Response, next);
      return captured;
    };

    expect(runGuard(Role.ALUMNI)).toBeNull();
    expect(runGuard(Role.ADMIN)).toBeNull();
    expect(runGuard(Role.STUDENT)).toMatchObject({ statusCode: 403 });
  });
});
