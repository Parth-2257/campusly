import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClubMemberRole, Role } from '@prisma/client';
import type { Request, Response } from 'express';

const mockPrisma = {
  club: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
  },
  clubMember: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  clubAnnouncement: {
    create: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
  },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../../config/socket.js', () => ({
  emitUserNotification: vi.fn(),
}));

const { assertCanManageClub, createClub, createClubAnnouncement } = await import(
  './clubs.service.js'
);
const { requireRole } = await import('../../middleware/auth.middleware.js');
const { AppError } = await import('../../utils/AppError.js');

const studentMember = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };
const studentLeader = { id: 'stu-2', email: 's2@campusly.local', role: Role.STUDENT };
const teacher = { id: 'tch-1', email: 't1@campusly.local', role: Role.TEACHER };
const admin = { id: 'adm-1', email: 'a1@campusly.local', role: Role.ADMIN };

describe('clubs role permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('restricts club creation route guard to ADMIN and TEACHER', () => {
    const guard = requireRole('ADMIN', 'TEACHER');

    let studentErr: unknown;
    guard(
      { user: { id: 's1', email: 's1@campusly.local', role: Role.STUDENT } } as Request,
      {} as Response,
      (err?: unknown) => {
        studentErr = err;
      },
    );
    expect(studentErr).toBeInstanceOf(AppError);
    expect((studentErr as InstanceType<typeof AppError>).statusCode).toBe(403);

    let teacherErr: unknown = 'pending';
    guard(
      { user: { id: 't1', email: 't1@campusly.local', role: Role.TEACHER } } as Request,
      {} as Response,
      (err?: unknown) => {
        teacherErr = err;
      },
    );
    expect(teacherErr).toBeUndefined();
  });

  it('rejects students attempting to create a club at service layer too', async () => {
    await expect(
      createClub(studentMember, {
        name: 'AI Guild',
        description: 'Campus AI study and build group',
        category: 'Technical',
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('allows club leaders, teachers, and admins to manage club, while blocking plain members', async () => {
    mockPrisma.clubMember.findUnique.mockImplementation(
      async ({ where }: { where: { clubId_userId: { userId: string } } }) => {
        if (where.clubId_userId.userId === studentLeader.id) {
          return { role: ClubMemberRole.LEADER };
        }
        return { role: ClubMemberRole.MEMBER };
      },
    );

    await expect(assertCanManageClub(admin, 'club-1')).resolves.toBeUndefined();
    await expect(assertCanManageClub(teacher, 'club-1')).resolves.toBeUndefined();
    await expect(assertCanManageClub(studentLeader, 'club-1')).resolves.toBeUndefined();
    await expect(assertCanManageClub(studentMember, 'club-1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });

  it('allows a club leader to post a club announcement', async () => {
    mockPrisma.club.findUnique.mockResolvedValue({
      id: 'club-1',
      name: 'Robotics Club',
      members: [{ userId: studentLeader.id }, { userId: studentMember.id }],
    });
    mockPrisma.clubMember.findUnique.mockResolvedValue({ role: ClubMemberRole.LEADER });
    mockPrisma.clubAnnouncement.create.mockResolvedValue({
      id: 'ann-1',
      clubId: 'club-1',
      authorId: studentLeader.id,
      title: 'Weekly Build Meetup',
      content: 'Meet at Lab 3 on Friday at 5 PM.',
      author: { id: studentLeader.id, name: 'Leader', role: Role.STUDENT },
    });

    const res = await createClubAnnouncement(studentLeader, 'club-1', {
      title: 'Weekly Build Meetup',
      content: 'Meet at Lab 3 on Friday at 5 PM.',
    });
    expect(res.id).toBe('ann-1');
  });
});
