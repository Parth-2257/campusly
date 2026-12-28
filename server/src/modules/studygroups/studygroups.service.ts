import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/db.js';
import { emitStudyGroupEvent } from '../../config/socket.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { persistUploadedFile, STUDY_GROUP_FILE_POLICY } from '../../utils/storage.util.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CreateGroupResourceInput,
  CreateGroupSessionInput,
  CreateStudyGroupInput,
  ListStudyGroupsQuery,
} from './studygroups.validation.js';

export function isPlatformAdminOrMod(role: AuthUser['role']): boolean {
  return role === 'ADMIN' || role === 'MODERATOR';
}

export function assertGroupCapacityAvailable(memberCount: number, maxSize: number): void {
  if (memberCount >= maxSize) {
    throw new AppError('Study group has reached its maximum capacity', 409, 'GROUP_FULL');
  }
}

export function assertCanManageGroup(memberRole: string | null): void {
  if (memberRole !== 'OWNER' && memberRole !== 'ADMIN') {
    throw new AppError(
      'Only group owners or group admins can perform this action',
      403,
      'FORBIDDEN',
    );
  }
}

function generateInviteCode(): string {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
}

export function buildSessionIcs(session: {
  id: string;
  title: string;
  description: string | null;
  startsAt: Date;
  endsAt: Date | null;
  location: string;
  groupName: string;
}): string {
  const formatIcsDate = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');
  const end = session.endsAt ?? new Date(session.startsAt.getTime() + 60 * 60 * 1000);
  const escapeIcs = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Campusly//StudyGroups//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${session.id}@campusly.local`,
    `DTSTAMP:${formatIcsDate(new Date())}`,
    `DTSTART:${formatIcsDate(session.startsAt)}`,
    `DTEND:${formatIcsDate(end)}`,
    `SUMMARY:${escapeIcs(`[${session.groupName}] ${session.title}`)}`,
    `DESCRIPTION:${escapeIcs(session.description || `Study session for ${session.groupName}`)}`,
    `LOCATION:${escapeIcs(session.location)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export async function getStudyGroupsMeta() {
  const [departments, courses] = await Promise.all([
    prisma.department.findMany({
      orderBy: { code: 'asc' },
      select: { id: true, code: true, name: true },
    }),
    prisma.course.findMany({
      orderBy: [{ semester: 'asc' }, { code: 'asc' }],
      select: { id: true, code: true, name: true, departmentId: true, semester: true },
    }),
  ]);
  return { departments, courses };
}

export async function listStudyGroups(query: ListStudyGroupsQuery, user: AuthUser) {
  const where: Prisma.StudyGroupWhereInput = { isDisbanded: false };
  if (query.courseId) where.courseId = query.courseId;
  if (query.departmentId) where.departmentId = query.departmentId;
  if (query.topic) where.topic = { contains: query.topic, mode: 'insensitive' };
  if (query.myGroupsOnly) {
    where.members = { some: { userId: user.id } };
  }
  if (query.q) {
    where.OR = [
      { name: { contains: query.q, mode: 'insensitive' } },
      { description: { contains: query.q, mode: 'insensitive' } },
      { topic: { contains: query.q, mode: 'insensitive' } },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const groups = await prisma.studyGroup.findMany({
    where,
    orderBy: [{ updatedAt: 'desc' }],
    skip,
    take: query.limit,
    include: {
      course: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      owner: { select: { id: true, name: true, role: true } },
      members: { where: { userId: user.id }, select: { role: true, isMuted: true } },
      joinRequests: { where: { userId: user.id }, select: { status: true } },
    },
  });

  const filtered = query.openOnly ? groups.filter((g) => g.memberCount < g.maxSize) : groups;
  const total = await prisma.studyGroup.count({ where });

  return {
    items: filtered.map((g) => {
      const { members, joinRequests, inviteCode, ...rest } = g;
      const myMembership = members[0] ?? null;
      return {
        ...rest,
        inviteCode: myMembership ? inviteCode : null,
        myRole: myMembership?.role ?? null,
        myJoinStatus: joinRequests[0]?.status ?? null,
        hasOpenSpots: g.memberCount < g.maxSize,
      };
    }),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getSuggestions(user: AuthUser) {
  const [enrollments, dbUser] = await Promise.all([
    prisma.enrollment.findMany({
      where: { studentId: user.id },
      select: { courseId: true },
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { departmentId: true, semester: true },
    }),
  ]);

  const enrolledCourseIds = enrollments.map((e) => e.courseId);
  const deptId = dbUser?.departmentId ?? user.departmentId ?? undefined;

  const suggestedGroups = await prisma.studyGroup.findMany({
    where: {
      isDisbanded: false,
      privacy: { not: 'INVITE_ONLY' },
      members: { none: { userId: user.id } },
      OR: [
        ...(enrolledCourseIds.length > 0 ? [{ courseId: { in: enrolledCourseIds } }] : []),
        ...(deptId ? [{ departmentId: deptId }] : []),
      ],
    },
    orderBy: { memberCount: 'desc' },
    take: 6,
    include: {
      course: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      owner: { select: { id: true, name: true } },
    },
  });

  const suggestedPartners = await prisma.user.findMany({
    where: {
      id: { not: user.id },
      isActive: true,
      role: 'STUDENT',
      OR: [
        ...(enrolledCourseIds.length > 0
          ? [{ enrollments: { some: { courseId: { in: enrolledCourseIds } } } }]
          : []),
        ...(deptId ? [{ departmentId: deptId }] : []),
      ],
    },
    take: 6,
    orderBy: { reputationPoints: 'desc' },
    select: {
      id: true,
      name: true,
      semester: true,
      reputationPoints: true,
      department: { select: { code: true, name: true } },
    },
  });

  return {
    groups: suggestedGroups.filter((g) => g.memberCount < g.maxSize),
    partners: suggestedPartners,
  };
}

export async function createStudyGroup(user: AuthUser, input: CreateStudyGroupInput) {
  const inviteCode = input.privacy === 'INVITE_ONLY' ? generateInviteCode() : null;

  return prisma.$transaction(async (tx) => {
    const group = await tx.studyGroup.create({
      data: {
        name: input.name,
        description: input.description,
        topic: input.topic,
        courseId: input.courseId ?? null,
        departmentId: input.departmentId ?? null,
        maxSize: input.maxSize,
        privacy: input.privacy,
        meetingPreference: input.meetingPreference,
        inviteCode,
        ownerId: user.id,
        memberCount: 1,
        members: {
          create: {
            userId: user.id,
            role: 'OWNER',
          },
        },
      },
      include: {
        course: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        owner: { select: { id: true, name: true } },
      },
    });
    return group;
  });
}

async function getMemberOrThrow(groupId: string, userId: string) {
  const member = await prisma.studyGroupMember.findUnique({
    where: { groupId_userId: { groupId, userId } },
  });
  if (!member) {
    throw new AppError('You must be a member of this study group', 403, 'NOT_A_MEMBER');
  }
  return member;
}

export async function getStudyGroupDetail(groupId: string, user: AuthUser) {
  const group = await prisma.studyGroup.findUnique({
    where: { id: groupId },
    include: {
      course: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      owner: { select: { id: true, name: true, role: true } },
      members: {
        orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
        include: {
          user: { select: { id: true, name: true, role: true, reputationPoints: true } },
        },
      },
    },
  });

  if (!group || group.isDisbanded) {
    throw new AppError('Study group not found', 404, 'NOT_FOUND');
  }

  const myMembership = group.members.find((m) => m.userId === user.id) ?? null;
  const isMember = Boolean(myMembership);
  const canViewPrivateSpace = isMember || isPlatformAdminOrMod(user.role);

  if (!canViewPrivateSpace) {
    const myRequest = await prisma.studyGroupJoinRequest.findUnique({
      where: { groupId_userId: { groupId, userId: user.id } },
      select: { status: true },
    });
    return {
      ...group,
      inviteCode: null,
      myRole: null,
      myJoinStatus: myRequest?.status ?? null,
      messages: [],
      pinnedMessages: [],
      resources: [],
      sessions: [],
      goals: [],
      joinRequests: [],
      weeklySummary: null,
    };
  }

  const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [
    messages,
    resources,
    sessions,
    goals,
    joinRequests,
    weeklyMessages,
    weeklySessions,
    weeklyGoalsCompleted,
    weeklyResources,
  ] = await Promise.all([
    prisma.studyGroupMessage.findMany({
      where: { groupId, isDeleted: false },
      orderBy: { createdAt: 'asc' },
      take: 100,
      include: {
        sender: { select: { id: true, name: true, role: true } },
      },
    }),
    prisma.studyGroupResource.findMany({
      where: { groupId },
      orderBy: { createdAt: 'desc' },
      include: { addedBy: { select: { id: true, name: true } } },
    }),
    prisma.studyGroupSession.findMany({
      where: { groupId },
      orderBy: { startsAt: 'asc' },
      include: {
        createdBy: { select: { id: true, name: true } },
        rsvps: {
          include: { user: { select: { id: true, name: true } } },
        },
      },
    }),
    prisma.studyGroupGoal.findMany({
      where: { groupId },
      orderBy: [{ isCompleted: 'asc' }, { createdAt: 'desc' }],
      include: {
        createdBy: { select: { id: true, name: true } },
        completedBy: { select: { id: true, name: true } },
      },
    }),
    myMembership && (myMembership.role === 'OWNER' || myMembership.role === 'ADMIN')
      ? prisma.studyGroupJoinRequest.findMany({
          where: { groupId, status: 'PENDING' },
          orderBy: { createdAt: 'asc' },
          include: {
            user: {
              select: { id: true, name: true, email: true, department: { select: { code: true } } },
            },
          },
        })
      : Promise.resolve([]),
    prisma.studyGroupMessage.count({
      where: { groupId, isDeleted: false, createdAt: { gte: oneWeekAgo } },
    }),
    prisma.studyGroupSession.count({
      where: { groupId, startsAt: { gte: oneWeekAgo } },
    }),
    prisma.studyGroupGoal.count({
      where: { groupId, isCompleted: true, completedAt: { gte: oneWeekAgo } },
    }),
    prisma.studyGroupResource.count({
      where: { groupId, createdAt: { gte: oneWeekAgo } },
    }),
  ]);

  return {
    ...group,
    myRole: myMembership?.role ?? null,
    myIsMuted: myMembership?.isMuted ?? false,
    messages,
    pinnedMessages: messages.filter((m) => m.isPinned),
    resources,
    sessions,
    goals,
    joinRequests,
    weeklySummary: {
      messagesThisWeek: weeklyMessages,
      sessionsThisWeek: weeklySessions,
      goalsCompletedThisWeek: weeklyGoalsCompleted,
      resourcesAddedThisWeek: weeklyResources,
    },
  };
}

export async function joinPublicOrInviteGroup(
  groupId: string,
  user: AuthUser,
  inviteCode?: string,
) {
  const group = await prisma.studyGroup.findUnique({ where: { id: groupId } });
  if (!group || group.isDisbanded) {
    throw new AppError('Study group not found', 404, 'NOT_FOUND');
  }

  const existing = await prisma.studyGroupMember.findUnique({
    where: { groupId_userId: { groupId, userId: user.id } },
  });
  if (existing) {
    return { joined: true, alreadyMember: true };
  }

  assertGroupCapacityAvailable(group.memberCount, group.maxSize);

  if (group.privacy === 'APPROVAL_REQUIRED') {
    throw new AppError(
      'This group requires owner approval. Please submit a join request.',
      403,
      'APPROVAL_REQUIRED',
    );
  }

  if (group.privacy === 'INVITE_ONLY') {
    if (!inviteCode || inviteCode.trim().toUpperCase() !== group.inviteCode) {
      throw new AppError('Invalid or missing invite code', 403, 'INVALID_INVITE_CODE');
    }
  }

  await prisma.$transaction(async (tx) => {
    const fresh = await tx.studyGroup.findUnique({ where: { id: groupId } });
    if (!fresh) throw new AppError('Study group not found', 404, 'NOT_FOUND');
    assertGroupCapacityAvailable(fresh.memberCount, fresh.maxSize);

    await tx.studyGroupMember.create({
      data: { groupId, userId: user.id, role: 'MEMBER' },
    });
    await tx.studyGroup.update({
      where: { id: groupId },
      data: { memberCount: { increment: 1 } },
    });
  });

  return { joined: true };
}

export async function requestToJoinGroup(groupId: string, user: AuthUser, message?: string) {
  const group = await prisma.studyGroup.findUnique({ where: { id: groupId } });
  if (!group || group.isDisbanded) {
    throw new AppError('Study group not found', 404, 'NOT_FOUND');
  }

  const existingMember = await prisma.studyGroupMember.findUnique({
    where: { groupId_userId: { groupId, userId: user.id } },
  });
  if (existingMember) {
    throw new AppError('You are already a member of this group', 409, 'ALREADY_MEMBER');
  }

  assertGroupCapacityAvailable(group.memberCount, group.maxSize);

  const reqRecord = await prisma.studyGroupJoinRequest.upsert({
    where: { groupId_userId: { groupId, userId: user.id } },
    update: { status: 'PENDING', message: message ?? null, reviewedById: null, reviewedAt: null },
    create: { groupId, userId: user.id, message: message ?? null },
  });

  void notify(group.ownerId, {
    type: 'STUDY_GROUP',
    title: `New join request for ${group.name}`,
    body: message ? message.slice(0, 120) : 'A student requested to join your study group.',
    link: `/studygroups?groupId=${groupId}`,
  }).catch(() => {});

  return reqRecord;
}

export async function reviewJoinRequest(
  groupId: string,
  requestId: string,
  actor: AuthUser,
  action: 'APPROVE' | 'REJECT',
) {
  const actorMember = await getMemberOrThrow(groupId, actor.id);
  assertCanManageGroup(actorMember.role);

  const joinReq = await prisma.studyGroupJoinRequest.findFirst({
    where: { id: requestId, groupId },
  });
  if (!joinReq) {
    throw new AppError('Join request not found', 404, 'NOT_FOUND');
  }

  if (action === 'REJECT') {
    return prisma.studyGroupJoinRequest.update({
      where: { id: requestId },
      data: { status: 'REJECTED', reviewedById: actor.id, reviewedAt: new Date() },
    });
  }

  await prisma.$transaction(async (tx) => {
    const group = await tx.studyGroup.findUnique({ where: { id: groupId } });
    if (!group || group.isDisbanded) {
      throw new AppError('Study group not found', 404, 'NOT_FOUND');
    }
    assertGroupCapacityAvailable(group.memberCount, group.maxSize);

    await tx.studyGroupJoinRequest.update({
      where: { id: requestId },
      data: { status: 'APPROVED', reviewedById: actor.id, reviewedAt: new Date() },
    });

    const already = await tx.studyGroupMember.findUnique({
      where: { groupId_userId: { groupId, userId: joinReq.userId } },
    });
    if (!already) {
      await tx.studyGroupMember.create({
        data: { groupId, userId: joinReq.userId, role: 'MEMBER' },
      });
      await tx.studyGroup.update({
        where: { id: groupId },
        data: { memberCount: { increment: 1 } },
      });
    }
  });

  void notify(joinReq.userId, {
    type: 'STUDY_GROUP',
    title: 'Study group request approved',
    body: 'You have been accepted into the study group!',
    link: `/studygroups?groupId=${groupId}`,
  }).catch(() => {});

  return { id: requestId, status: 'APPROVED' };
}

export async function leaveStudyGroup(groupId: string, user: AuthUser) {
  const member = await getMemberOrThrow(groupId, user.id);
  if (member.role === 'OWNER') {
    throw new AppError(
      'Group owner cannot leave without disbanding or transferring ownership',
      400,
      'OWNER_CANNOT_LEAVE',
    );
  }

  await prisma.$transaction([
    prisma.studyGroupMember.delete({ where: { id: member.id } }),
    prisma.studyGroup.update({
      where: { id: groupId },
      data: { memberCount: { decrement: 1 } },
    }),
  ]);

  return { left: true };
}

export async function removeMember(groupId: string, targetUserId: string, actor: AuthUser) {
  const actorMember = await getMemberOrThrow(groupId, actor.id);
  assertCanManageGroup(actorMember.role);

  const target = await getMemberOrThrow(groupId, targetUserId);
  if (target.role === 'OWNER') {
    throw new AppError('Cannot remove the group owner', 403, 'FORBIDDEN');
  }
  if (target.role === 'ADMIN' && actorMember.role !== 'OWNER') {
    throw new AppError('Only the group owner can remove an admin', 403, 'FORBIDDEN');
  }

  await prisma.$transaction([
    prisma.studyGroupMember.delete({ where: { id: target.id } }),
    prisma.studyGroup.update({
      where: { id: groupId },
      data: { memberCount: { decrement: 1 } },
    }),
  ]);

  return { removed: true };
}

export async function updateMemberModeration(
  groupId: string,
  targetUserId: string,
  actor: AuthUser,
  input: { isMuted?: boolean; muteHours?: number; role?: 'ADMIN' | 'MEMBER' },
) {
  const actorMember = await getMemberOrThrow(groupId, actor.id);
  assertCanManageGroup(actorMember.role);

  const target = await getMemberOrThrow(groupId, targetUserId);
  if (target.role === 'OWNER') {
    throw new AppError('Cannot modify the group owner', 403, 'FORBIDDEN');
  }

  const data: Prisma.StudyGroupMemberUpdateInput = {};
  if (typeof input.isMuted === 'boolean') {
    data.isMuted = input.isMuted;
    data.mutedUntil =
      input.isMuted && input.muteHours
        ? new Date(Date.now() + input.muteHours * 60 * 60 * 1000)
        : null;
  }
  if (input.role && actorMember.role === 'OWNER') {
    data.role = input.role;
  }

  return prisma.studyGroupMember.update({
    where: { id: target.id },
    data,
  });
}

export async function sendGroupMessage(
  groupId: string,
  user: AuthUser,
  content: string,
  file?: Express.Multer.File,
) {
  const member = await getMemberOrThrow(groupId, user.id);
  if (member.isMuted && (!member.mutedUntil || member.mutedUntil > new Date())) {
    throw new AppError('You are muted in this study group', 403, 'MEMBER_MUTED');
  }

  const stored = file ? await persistUploadedFile(file, STUDY_GROUP_FILE_POLICY) : null;

  const message = await prisma.studyGroupMessage.create({
    data: {
      groupId,
      senderId: user.id,
      content,
      attachmentUrl: stored?.url ?? null,
      attachmentName: stored?.name ?? null,
      attachmentMimeType: stored?.mimeType ?? null,
      attachmentSize: stored?.size ?? null,
    },
    include: {
      sender: { select: { id: true, name: true, role: true } },
    },
  });

  emitStudyGroupEvent(groupId, 'studygroup:message', message);
  return message;
}

export async function togglePinMessage(groupId: string, messageId: string, actor: AuthUser) {
  const member = await getMemberOrThrow(groupId, actor.id);
  assertCanManageGroup(member.role);

  const msg = await prisma.studyGroupMessage.findFirst({
    where: { id: messageId, groupId, isDeleted: false },
  });
  if (!msg) {
    throw new AppError('Message not found', 404, 'NOT_FOUND');
  }

  const updated = await prisma.studyGroupMessage.update({
    where: { id: messageId },
    data: {
      isPinned: !msg.isPinned,
      pinnedById: !msg.isPinned ? actor.id : null,
    },
    include: {
      sender: { select: { id: true, name: true, role: true } },
    },
  });

  emitStudyGroupEvent(groupId, 'studygroup:message:pinned', updated);
  return updated;
}

export async function addResource(
  groupId: string,
  user: AuthUser,
  input: CreateGroupResourceInput,
  file?: Express.Multer.File,
) {
  await getMemberOrThrow(groupId, user.id);

  if (file) {
    const stored = await persistUploadedFile(file, STUDY_GROUP_FILE_POLICY);
    return prisma.studyGroupResource.create({
      data: {
        groupId,
        addedById: user.id,
        title: input.title,
        type: 'FILE',
        fileUrl: stored.url,
        fileName: stored.name,
        fileMimeType: stored.mimeType,
        fileSize: stored.size,
      },
      include: { addedBy: { select: { id: true, name: true } } },
    });
  }

  if (!input.url) {
    throw new AppError('Provide either a file or a valid URL', 400, 'VALIDATION_ERROR');
  }

  return prisma.studyGroupResource.create({
    data: {
      groupId,
      addedById: user.id,
      title: input.title,
      type: 'LINK',
      url: input.url,
    },
    include: { addedBy: { select: { id: true, name: true } } },
  });
}

export async function getGroupResource(groupId: string, resourceId: string, user: AuthUser) {
  await getMemberOrThrow(groupId, user.id);
  const resource = await prisma.studyGroupResource.findFirst({
    where: { id: resourceId, groupId },
  });
  if (!resource || !resource.fileUrl) {
    throw new AppError('Resource file not found', 404, 'NOT_FOUND');
  }
  return resource;
}

export async function createSession(
  groupId: string,
  user: AuthUser,
  input: CreateGroupSessionInput,
) {
  await getMemberOrThrow(groupId, user.id);

  const session = await prisma.studyGroupSession.create({
    data: {
      groupId,
      createdById: user.id,
      title: input.title,
      description: input.description ?? null,
      startsAt: input.startsAt,
      endsAt: input.endsAt ?? null,
      location: input.location,
      isOnline: Boolean(input.isOnline),
    },
    include: {
      group: { select: { name: true } },
      createdBy: { select: { id: true, name: true } },
      rsvps: true,
    },
  });

  const members = await prisma.studyGroupMember.findMany({
    where: { groupId, userId: { not: user.id } },
    select: { userId: true },
  });
  const memberIds = members.map((m) => m.userId);
  if (memberIds.length > 0) {
    void notify(memberIds, {
      type: 'STUDY_GROUP',
      title: `New study session: ${session.title}`,
      body: `${session.group.name} scheduled a session at ${session.location}.`,
      link: `/studygroups?groupId=${groupId}`,
      metadata: { groupId, sessionId: session.id },
    }).catch(() => {});
  }

  return session;
}

export async function rsvpSession(
  groupId: string,
  sessionId: string,
  user: AuthUser,
  status: 'GOING' | 'MAYBE' | 'NOT_GOING',
) {
  await getMemberOrThrow(groupId, user.id);

  const session = await prisma.studyGroupSession.findFirst({
    where: { id: sessionId, groupId },
  });
  if (!session) {
    throw new AppError('Session not found', 404, 'NOT_FOUND');
  }

  return prisma.studyGroupSessionRsvp.upsert({
    where: { sessionId_userId: { sessionId, userId: user.id } },
    update: { status },
    create: { sessionId, userId: user.id, status },
  });
}

export async function getSessionForIcs(groupId: string, sessionId: string, user: AuthUser) {
  await getMemberOrThrow(groupId, user.id);
  const session = await prisma.studyGroupSession.findFirst({
    where: { id: sessionId, groupId },
    include: { group: { select: { name: true } } },
  });
  if (!session) {
    throw new AppError('Session not found', 404, 'NOT_FOUND');
  }
  return buildSessionIcs({
    id: session.id,
    title: session.title,
    description: session.description,
    startsAt: session.startsAt,
    endsAt: session.endsAt,
    location: session.location,
    groupName: session.group.name,
  });
}

export async function addGoal(groupId: string, user: AuthUser, title: string) {
  await getMemberOrThrow(groupId, user.id);
  return prisma.studyGroupGoal.create({
    data: { groupId, createdById: user.id, title },
    include: {
      createdBy: { select: { id: true, name: true } },
      completedBy: { select: { id: true, name: true } },
    },
  });
}

export async function toggleGoal(groupId: string, goalId: string, user: AuthUser) {
  await getMemberOrThrow(groupId, user.id);
  const goal = await prisma.studyGroupGoal.findFirst({ where: { id: goalId, groupId } });
  if (!goal) {
    throw new AppError('Goal not found', 404, 'NOT_FOUND');
  }

  const nextDone = !goal.isCompleted;
  return prisma.studyGroupGoal.update({
    where: { id: goalId },
    data: {
      isCompleted: nextDone,
      completedById: nextDone ? user.id : null,
      completedAt: nextDone ? new Date() : null,
    },
    include: {
      createdBy: { select: { id: true, name: true } },
      completedBy: { select: { id: true, name: true } },
    },
  });
}

export async function reportGroupOrMessage(
  groupId: string,
  user: AuthUser,
  input: { messageId?: string; reason: string },
) {
  return prisma.studyGroupReport.create({
    data: {
      groupId,
      messageId: input.messageId ?? null,
      reporterId: user.id,
      reason: input.reason,
    },
  });
}

export async function disbandGroup(groupId: string, actor: AuthUser) {
  const group = await prisma.studyGroup.findUnique({ where: { id: groupId } });
  if (!group || group.isDisbanded) {
    throw new AppError('Study group not found', 404, 'NOT_FOUND');
  }
  if (group.ownerId !== actor.id && !isPlatformAdminOrMod(actor.role)) {
    throw new AppError('Only the group owner or an admin can disband this group', 403, 'FORBIDDEN');
  }

  await prisma.studyGroup.update({
    where: { id: groupId },
    data: { isDisbanded: true },
  });

  emitStudyGroupEvent(groupId, 'studygroup:disbanded', { groupId });
  return { disbanded: true };
}
