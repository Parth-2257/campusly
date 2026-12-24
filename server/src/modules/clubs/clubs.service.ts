import { ClubMemberRole, Prisma, Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import { emitUserNotification } from '../../config/socket.js';
import { notify } from '../notifications/notifications.service.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  CLUB_LOGO_POLICY,
  persistUploadedFile,
  removeStoredFile,
} from '../../utils/storage.util.js';
import type {
  CreateClubAnnouncementInput,
  CreateClubInput,
  ListClubsQuery,
  UpdateClubInput,
  UpdateClubMemberRoleInput,
  UpsertClubMemberInput,
} from './clubs.validation.js';

const safeUserSelect = {
  id: true,
  name: true,
  role: true,
  avatarUrl: true,
  year: true,
  semester: true,
  section: true,
  designation: true,
  department: { select: { id: true, code: true, name: true } },
} satisfies Prisma.UserSelect;

export async function isClubLeader(clubId: string, userId: string): Promise<boolean> {
  const membership = await prisma.clubMember.findUnique({
    where: { clubId_userId: { clubId, userId } },
    select: { role: true },
  });
  return membership?.role === ClubMemberRole.LEADER;
}

export async function assertCanManageClub(
  user: Pick<AuthUser, 'id' | 'role'>,
  clubId: string,
): Promise<void> {
  if (user.role === Role.ADMIN || user.role === Role.TEACHER) return;
  const leader = await isClubLeader(clubId, user.id);
  if (!leader) {
    throw new AppError(
      'Only admins, teachers, or club leaders can manage this club',
      403,
      'FORBIDDEN',
    );
  }
}

export async function getClubsMeta(userId: string) {
  const [clubs, myMemberships, activeUsers] = await Promise.all([
    prisma.club.findMany({
      where: { isActive: true },
      select: { id: true, name: true, category: true },
      orderBy: { name: 'asc' },
    }),
    prisma.clubMember.findMany({
      where: { userId },
      select: { clubId: true, role: true },
    }),
    prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, name: true, email: true, role: true },
      orderBy: { name: 'asc' },
      take: 200,
    }),
  ]);

  const categories = Array.from(new Set(clubs.map((c) => c.category))).sort();
  const ledClubIds = myMemberships
    .filter((m) => m.role === ClubMemberRole.LEADER)
    .map((m) => m.clubId);

  return {
    categories,
    clubs: clubs.map((c) => ({ id: c.id, name: c.name, category: c.category })),
    ledClubIds,
    users: activeUsers,
  };
}

export async function listClubs(user: AuthUser, query: ListClubsQuery) {
  const where: Prisma.ClubWhereInput = { isActive: true };
  if (query.category) {
    where.category = { equals: query.category, mode: 'insensitive' };
  }
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
      { category: { contains: query.search, mode: 'insensitive' } },
    ];
  }
  if (query.joinedOnly) {
    where.members = { some: { userId: user.id } };
  }

  const skip = (query.page - 1) * query.limit;
  const [total, clubs] = await Promise.all([
    prisma.club.count({ where }),
    prisma.club.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ name: 'asc' }],
      include: {
        createdBy: { select: { id: true, name: true, role: true } },
        members: {
          where: { userId: user.id },
          select: { id: true, role: true, joinedAt: true },
        },
        _count: {
          select: { members: true, announcements: true, events: true },
        },
      },
    }),
  ]);

  return {
    items: clubs.map((club) => ({
      id: club.id,
      name: club.name,
      description: club.description,
      category: club.category,
      hasLogo: Boolean(club.logoUrl),
      logoUrl: club.logoUrl ? `/api/v1/clubs/${club.id}/logo` : null,
      isActive: club.isActive,
      createdBy: club.createdBy,
      createdAt: club.createdAt,
      updatedAt: club.updatedAt,
      memberCount: club._count.members,
      announcementCount: club._count.announcements,
      eventCount: club._count.events,
      myMembership: club.members[0] ?? null,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getClubDetail(user: AuthUser, clubId: string) {
  const club = await prisma.club.findUnique({
    where: { id: clubId },
    include: {
      createdBy: { select: safeUserSelect },
      members: {
        orderBy: [{ role: 'desc' }, { joinedAt: 'asc' }],
        include: { user: { select: safeUserSelect } },
      },
      announcements: {
        orderBy: { createdAt: 'desc' },
        take: 25,
        include: { author: { select: { id: true, name: true, role: true } } },
      },
      events: {
        where: { status: 'PUBLISHED', endTime: { gte: new Date() } },
        orderBy: { startTime: 'asc' },
        take: 10,
        select: {
          id: true,
          title: true,
          venue: true,
          startTime: true,
          endTime: true,
          capacity: true,
          category: true,
        },
      },
    },
  });

  if (!club) {
    throw new AppError('Club not found', 404, 'CLUB_NOT_FOUND');
  }

  const myMembership = club.members.find((m) => m.userId === user.id) ?? null;

  return {
    id: club.id,
    name: club.name,
    description: club.description,
    category: club.category,
    hasLogo: Boolean(club.logoUrl),
    logoUrl: club.logoUrl ? `/api/v1/clubs/${club.id}/logo` : null,
    isActive: club.isActive,
    createdBy: club.createdBy,
    createdAt: club.createdAt,
    updatedAt: club.updatedAt,
    myMembership: myMembership
      ? { id: myMembership.id, role: myMembership.role, joinedAt: myMembership.joinedAt }
      : null,
    canManage:
      user.role === Role.ADMIN ||
      user.role === Role.TEACHER ||
      myMembership?.role === ClubMemberRole.LEADER,
    members: club.members.map((m) => ({
      id: m.id,
      userId: m.userId,
      role: m.role,
      joinedAt: m.joinedAt,
      user: m.user,
    })),
    announcements: club.announcements,
    upcomingEvents: club.events,
  };
}

export async function getClubLogo(clubId: string) {
  const club = await prisma.club.findUnique({
    where: { id: clubId },
    select: { logoUrl: true, logoName: true, logoMimeType: true },
  });
  if (!club || !club.logoUrl) {
    throw new AppError('Club logo not found', 404, 'LOGO_NOT_FOUND');
  }
  return {
    url: club.logoUrl,
    name: club.logoName ?? 'club-logo.png',
    mimeType: club.logoMimeType ?? 'image/png',
  };
}

export async function createClub(
  actor: AuthUser,
  input: CreateClubInput,
  file?: Express.Multer.File,
) {
  if (actor.role !== Role.ADMIN && actor.role !== Role.TEACHER) {
    throw new AppError('Only admins or teachers can create clubs', 403, 'FORBIDDEN');
  }

  const existing = await prisma.club.findFirst({
    where: { name: { equals: input.name, mode: 'insensitive' } },
    select: { id: true },
  });
  if (existing) {
    throw new AppError('A club with this name already exists', 409, 'CLUB_NAME_EXISTS');
  }

  const stored = file ? await persistUploadedFile(file, CLUB_LOGO_POLICY) : null;

  try {
    const club = await prisma.club.create({
      data: {
        name: input.name,
        description: input.description,
        category: input.category,
        createdById: actor.id,
        logoUrl: stored?.url,
        logoName: stored?.name,
        logoMimeType: stored?.mimeType,
        logoSize: stored?.size,
      },
      include: {
        createdBy: { select: { id: true, name: true, role: true } },
        _count: { select: { members: true, announcements: true, events: true } },
      },
    });
    return {
      ...club,
      hasLogo: Boolean(club.logoUrl),
      logoUrl: club.logoUrl ? `/api/v1/clubs/${club.id}/logo` : null,
      memberCount: club._count.members,
      announcementCount: club._count.announcements,
      eventCount: club._count.events,
      myMembership: null,
    };
  } catch (err) {
    if (stored) await removeStoredFile(stored.url);
    throw err;
  }
}

export async function updateClub(
  actor: AuthUser,
  clubId: string,
  input: UpdateClubInput,
  file?: Express.Multer.File,
) {
  const club = await prisma.club.findUnique({ where: { id: clubId } });
  if (!club) {
    throw new AppError('Club not found', 404, 'CLUB_NOT_FOUND');
  }
  await assertCanManageClub(actor, clubId);

  if (input.name && input.name.toLowerCase() !== club.name.toLowerCase()) {
    const duplicate = await prisma.club.findFirst({
      where: { name: { equals: input.name, mode: 'insensitive' }, id: { not: clubId } },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppError('A club with this name already exists', 409, 'CLUB_NAME_EXISTS');
    }
  }

  const stored = file ? await persistUploadedFile(file, CLUB_LOGO_POLICY) : null;
  const oldLogoUrl = club.logoUrl;

  try {
    const updated = await prisma.club.update({
      where: { id: clubId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.category !== undefined ? { category: input.category } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(stored
          ? {
              logoUrl: stored.url,
              logoName: stored.name,
              logoMimeType: stored.mimeType,
              logoSize: stored.size,
            }
          : {}),
      },
    });
    if (stored && oldLogoUrl) {
      await removeStoredFile(oldLogoUrl);
    }
    return {
      ...updated,
      hasLogo: Boolean(updated.logoUrl),
      logoUrl: updated.logoUrl ? `/api/v1/clubs/${updated.id}/logo` : null,
    };
  } catch (err) {
    if (stored) await removeStoredFile(stored.url);
    throw err;
  }
}

export async function joinClub(actor: AuthUser, clubId: string) {
  const club = await prisma.club.findUnique({
    where: { id: clubId },
    select: { id: true, isActive: true },
  });
  if (!club || !club.isActive) {
    throw new AppError('Club not found', 404, 'CLUB_NOT_FOUND');
  }

  return prisma.clubMember.upsert({
    where: { clubId_userId: { clubId, userId: actor.id } },
    update: {},
    create: {
      clubId,
      userId: actor.id,
      role: ClubMemberRole.MEMBER,
    },
  });
}

export async function leaveClub(actor: AuthUser, clubId: string) {
  const existing = await prisma.clubMember.findUnique({
    where: { clubId_userId: { clubId, userId: actor.id } },
  });
  if (!existing) {
    throw new AppError('You are not a member of this club', 404, 'NOT_A_MEMBER');
  }

  await prisma.clubMember.delete({ where: { id: existing.id } });
  return { clubId, userId: actor.id, left: true };
}

export async function upsertClubMember(
  actor: AuthUser,
  clubId: string,
  input: UpsertClubMemberInput,
) {
  const club = await prisma.club.findUnique({ where: { id: clubId }, select: { id: true } });
  if (!club) {
    throw new AppError('Club not found', 404, 'CLUB_NOT_FOUND');
  }
  await assertCanManageClub(actor, clubId);

  if (!input.userId && !input.email) {
    throw new AppError('Either userId or email is required', 400, 'VALIDATION_ERROR');
  }

  const targetUser = await prisma.user.findUnique({
    where: input.userId ? { id: input.userId } : { email: input.email! },
    select: { id: true, isActive: true },
  });
  if (!targetUser || !targetUser.isActive) {
    throw new AppError('Active user not found', 404, 'USER_NOT_FOUND');
  }

  return prisma.clubMember.upsert({
    where: { clubId_userId: { clubId, userId: targetUser.id } },
    update: { role: input.role },
    create: {
      clubId,
      userId: targetUser.id,
      role: input.role,
    },
    include: { user: { select: safeUserSelect } },
  });
}

export async function updateClubMemberRole(
  actor: AuthUser,
  clubId: string,
  targetUserId: string,
  input: UpdateClubMemberRoleInput,
) {
  await assertCanManageClub(actor, clubId);

  const member = await prisma.clubMember.findUnique({
    where: { clubId_userId: { clubId, userId: targetUserId } },
  });
  if (!member) {
    throw new AppError('Club member not found', 404, 'MEMBER_NOT_FOUND');
  }

  return prisma.clubMember.update({
    where: { id: member.id },
    data: { role: input.role },
    include: { user: { select: safeUserSelect } },
  });
}

export async function removeClubMember(actor: AuthUser, clubId: string, targetUserId: string) {
  await assertCanManageClub(actor, clubId);

  const member = await prisma.clubMember.findUnique({
    where: { clubId_userId: { clubId, userId: targetUserId } },
  });
  if (!member) {
    throw new AppError('Club member not found', 404, 'MEMBER_NOT_FOUND');
  }

  await prisma.clubMember.delete({ where: { id: member.id } });
  return { clubId, userId: targetUserId, removed: true };
}

export async function createClubAnnouncement(
  actor: AuthUser,
  clubId: string,
  input: CreateClubAnnouncementInput,
) {
  const club = await prisma.club.findUnique({
    where: { id: clubId },
    select: { id: true, name: true, members: { select: { userId: true } } },
  });
  if (!club) {
    throw new AppError('Club not found', 404, 'CLUB_NOT_FOUND');
  }
  await assertCanManageClub(actor, clubId);

  const announcement = await prisma.clubAnnouncement.create({
    data: {
      clubId,
      authorId: actor.id,
      title: input.title,
      content: input.content,
    },
    include: {
      author: { select: { id: true, name: true, role: true } },
    },
  });

  const recipientIds: string[] = [];
  for (const member of club.members) {
    if (member.userId !== actor.id) {
      recipientIds.push(member.userId);
      emitUserNotification(member.userId, 'club:announcement:created', {
        clubId: club.id,
        clubName: club.name,
        announcementId: announcement.id,
        title: announcement.title,
      });
    }
  }

  if (recipientIds.length > 0) {
    void notify(recipientIds, {
      type: 'CLUB',
      title: `${club.name}: ${announcement.title}`,
      body: input.content.slice(0, 160),
      link: `/clubs?clubId=${club.id}`,
      metadata: { clubId: club.id, announcementId: announcement.id },
    }).catch(() => {
      // Non-blocking notification dispatch
    });
  }

  return announcement;
}

export async function deleteClubAnnouncement(
  actor: AuthUser,
  clubId: string,
  announcementId: string,
) {
  const announcement = await prisma.clubAnnouncement.findUnique({
    where: { id: announcementId },
  });
  if (!announcement || announcement.clubId !== clubId) {
    throw new AppError('Announcement not found', 404, 'ANNOUNCEMENT_NOT_FOUND');
  }

  if (announcement.authorId !== actor.id) {
    await assertCanManageClub(actor, clubId);
  }

  await prisma.clubAnnouncement.delete({ where: { id: announcementId } });
  return { id: announcementId, deleted: true };
}
