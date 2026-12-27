import { ConversationRole, ConversationType, MessageType, Prisma } from '@prisma/client';
import { prisma } from '../../config/db.js';
import { checkRateLimit, getOnlineUserIds } from '../../config/redis.js';
import { emitChatEvent, emitUserNotification } from '../../config/socket.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { removeStoredFile, type StoredFileMeta } from '../../utils/storage.util.js';
import { notify } from '../notifications/notifications.service.js';
import type { CreateGroupInput, ListMessagesQuery, SearchUsersQuery } from './chat.validation.js';

const memberUserSelect = {
  id: true,
  name: true,
  role: true,
  avatarUrl: true,
  designation: true,
  department: { select: { id: true, code: true, name: true } },
} satisfies Prisma.UserSelect;

const messageSenderSelect = {
  id: true,
  name: true,
  role: true,
  avatarUrl: true,
} satisfies Prisma.UserSelect;

export function sanitizeMessageContent(raw: string): string {
  return raw.trim().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function buildDirectKey(userA: string, userB: string): string {
  return [userA, userB].sort().join(':');
}

export async function assertConversationMember(conversationId: string, userId: string) {
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    include: {
      conversation: {
        select: { id: true, type: true, name: true, courseId: true, createdById: true },
      },
    },
  });

  if (!member) {
    throw new AppError('You are not a member of this conversation', 403, 'CHAT_ACCESS_DENIED');
  }

  return member;
}

/**
 * Automatically ensures course-based group chats exist for courses the user teaches or is enrolled in.
 */
async function syncCourseConversationsForUser(userId: string): Promise<void> {
  const [taughtCourses, enrollments] = await Promise.all([
    prisma.course.findMany({
      where: { teacherId: userId },
      select: { id: true },
    }),
    prisma.enrollment.findMany({
      where: { studentId: userId },
      select: { courseId: true },
    }),
  ]);

  const courseIds = Array.from(
    new Set([...taughtCourses.map((c) => c.id), ...enrollments.map((e) => e.courseId)]),
  );
  if (courseIds.length === 0) return;

  const courses = await prisma.course.findMany({
    where: { id: { in: courseIds } },
    select: {
      id: true,
      code: true,
      name: true,
      teacherId: true,
      enrollments: { select: { studentId: true } },
      conversation: {
        select: {
          id: true,
          members: { select: { userId: true } },
        },
      },
    },
  });

  for (const course of courses) {
    const desiredMembers = new Map<string, ConversationRole>();
    for (const e of course.enrollments) {
      desiredMembers.set(e.studentId, ConversationRole.MEMBER);
    }
    if (course.teacherId) {
      desiredMembers.set(course.teacherId, ConversationRole.ADMIN);
    }

    if (!course.conversation) {
      await prisma.conversation.create({
        data: {
          type: ConversationType.COURSE,
          name: `${course.code} — ${course.name}`,
          courseId: course.id,
          createdById: course.teacherId ?? null,
          members: {
            create: Array.from(desiredMembers.entries()).map(([uid, role]) => ({
              userId: uid,
              role,
            })),
          },
        },
        select: { id: true },
      });
      continue;
    }

    const existingSet = new Set(course.conversation.members.map((m) => m.userId));
    const missing = Array.from(desiredMembers.entries()).filter(([uid]) => !existingSet.has(uid));

    if (missing.length > 0) {
      await prisma.conversationMember.createMany({
        data: missing.map(([uid, role]) => ({
          conversationId: course.conversation!.id,
          userId: uid,
          role,
        })),
        skipDuplicates: true,
      });
    }
  }
}

async function ensureCourseConversationInternal(courseId: string) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      code: true,
      name: true,
      teacherId: true,
      enrollments: { select: { studentId: true } },
    },
  });

  if (!course) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  const desiredMembers = new Map<string, ConversationRole>();
  for (const e of course.enrollments) {
    desiredMembers.set(e.studentId, ConversationRole.MEMBER);
  }
  if (course.teacherId) {
    desiredMembers.set(course.teacherId, ConversationRole.ADMIN);
  }

  let conversation = await prisma.conversation.findUnique({
    where: { courseId: course.id },
    select: { id: true },
  });

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        type: ConversationType.COURSE,
        name: `${course.code} — ${course.name}`,
        courseId: course.id,
        createdById: course.teacherId ?? null,
        members: {
          create: Array.from(desiredMembers.entries()).map(([uid, role]) => ({
            userId: uid,
            role,
          })),
        },
      },
      select: { id: true },
    });
    return conversation.id;
  }

  const existingMembers = await prisma.conversationMember.findMany({
    where: { conversationId: conversation.id },
    select: { userId: true },
  });
  const existingSet = new Set(existingMembers.map((m) => m.userId));
  const missing = Array.from(desiredMembers.entries()).filter(([uid]) => !existingSet.has(uid));

  if (missing.length > 0) {
    await prisma.conversationMember.createMany({
      data: missing.map(([uid, role]) => ({
        conversationId: conversation!.id,
        userId: uid,
        role,
      })),
      skipDuplicates: true,
    });
  }

  return conversation.id;
}

export async function ensureCourseConversation(actor: AuthUser, courseId: string) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: {
      id: true,
      teacherId: true,
      enrollments: { where: { studentId: actor.id }, select: { id: true } },
    },
  });

  if (!course) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  const isMember =
    course.teacherId === actor.id || course.enrollments.length > 0 || actor.role === 'ADMIN';
  if (!isMember) {
    throw new AppError(
      'Only enrolled students or the course teacher can access this chat',
      403,
      'FORBIDDEN',
    );
  }

  const conversationId = await ensureCourseConversationInternal(courseId);
  return getConversationSummary(actor.id, conversationId);
}

export async function getConversationSummary(userId: string, conversationId: string) {
  const membership = await assertConversationMember(conversationId, userId);

  const conv = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      course: { select: { id: true, code: true, name: true } },
      members: {
        include: { user: { select: memberUserSelect } },
        orderBy: { joinedAt: 'asc' },
      },
      messages: {
        where: { NOT: { deletedForUserIds: { has: userId } } },
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: { sender: { select: messageSenderSelect } },
      },
    },
  });

  if (!conv) {
    throw new AppError('Conversation not found', 404, 'CONVERSATION_NOT_FOUND');
  }

  const onlineIds = await getOnlineUserIds(conv.members.map((m) => m.userId));
  const unreadCount = await prisma.message.count({
    where: {
      conversationId: conv.id,
      senderId: { not: userId },
      deletedForEveryone: false,
      NOT: { deletedForUserIds: { has: userId } },
      ...(membership.lastReadAt ? { createdAt: { gt: membership.lastReadAt } } : {}),
    },
  });

  return {
    id: conv.id,
    type: conv.type,
    name: conv.name,
    courseId: conv.courseId,
    course: conv.course,
    isMuted: membership.isMuted,
    myRole: membership.role,
    lastReadAt: membership.lastReadAt,
    lastMessageAt: conv.lastMessageAt,
    unreadCount,
    lastMessage: conv.messages[0] ?? null,
    members: conv.members.map((m) => ({
      userId: m.userId,
      role: m.role,
      joinedAt: m.joinedAt,
      online: onlineIds.has(m.userId),
      user: m.user,
    })),
  };
}

export async function listConversations(userId: string) {
  await syncCourseConversationsForUser(userId);

  const memberships = await prisma.conversationMember.findMany({
    where: { userId },
    include: {
      conversation: {
        include: {
          course: { select: { id: true, code: true, name: true } },
          members: {
            include: { user: { select: memberUserSelect } },
            orderBy: { joinedAt: 'asc' },
          },
          messages: {
            where: { NOT: { deletedForUserIds: { has: userId } } },
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: { sender: { select: messageSenderSelect } },
          },
        },
      },
    },
    orderBy: [{ conversation: { lastMessageAt: 'desc' } }, { joinedAt: 'desc' }],
  });

  const allUserIds = memberships.flatMap((ms) => ms.conversation.members.map((m) => m.userId));
  const onlineIds = await getOnlineUserIds(allUserIds);

  const unreadCounts = await Promise.all(
    memberships.map((ms) =>
      prisma.message.count({
        where: {
          conversationId: ms.conversationId,
          senderId: { not: userId },
          deletedForEveryone: false,
          NOT: { deletedForUserIds: { has: userId } },
          ...(ms.lastReadAt ? { createdAt: { gt: ms.lastReadAt } } : {}),
        },
      }),
    ),
  );

  return memberships.map((ms, idx) => ({
    id: ms.conversation.id,
    type: ms.conversation.type,
    name: ms.conversation.name,
    courseId: ms.conversation.courseId,
    course: ms.conversation.course,
    isMuted: ms.isMuted,
    myRole: ms.role,
    lastReadAt: ms.lastReadAt,
    lastMessageAt: ms.conversation.lastMessageAt,
    unreadCount: unreadCounts[idx] ?? 0,
    lastMessage: ms.conversation.messages[0] ?? null,
    members: ms.conversation.members.map((m) => ({
      userId: m.userId,
      role: m.role,
      joinedAt: m.joinedAt,
      online: onlineIds.has(m.userId),
      user: m.user,
    })),
  }));
}

export async function createOrGetDirectConversation(userId: string, targetUserId: string) {
  if (userId === targetUserId) {
    throw new AppError('Cannot start a direct chat with yourself', 400, 'INVALID_TARGET_USER');
  }

  const target = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, isActive: true },
  });

  if (!target || !target.isActive) {
    throw new AppError('Target user not found or inactive', 404, 'USER_NOT_FOUND');
  }

  const directKey = buildDirectKey(userId, targetUserId);
  const existing = await prisma.conversation.findUnique({
    where: { directKey },
    select: { id: true },
  });

  if (existing) {
    return getConversationSummary(userId, existing.id);
  }

  const created = await prisma.conversation.create({
    data: {
      type: ConversationType.DIRECT,
      directKey,
      createdById: userId,
      members: {
        create: [
          { userId, role: ConversationRole.MEMBER },
          { userId: targetUserId, role: ConversationRole.MEMBER },
        ],
      },
    },
    select: { id: true },
  });

  return getConversationSummary(userId, created.id);
}

export async function createGroupConversation(userId: string, input: CreateGroupInput) {
  const uniqueOtherIds = Array.from(new Set(input.memberIds.filter((id) => id !== userId)));
  if (uniqueOtherIds.length === 0) {
    throw new AppError('Select at least one other member for a group chat', 400, 'INVALID_MEMBERS');
  }

  const activeUsers = await prisma.user.findMany({
    where: { id: { in: uniqueOtherIds }, isActive: true },
    select: { id: true },
  });

  if (activeUsers.length !== uniqueOtherIds.length) {
    throw new AppError(
      'One or more selected users do not exist or are inactive',
      400,
      'INVALID_MEMBERS',
    );
  }

  const created = await prisma.conversation.create({
    data: {
      type: ConversationType.GROUP,
      name: input.name.trim(),
      createdById: userId,
      members: {
        create: [
          { userId, role: ConversationRole.ADMIN },
          ...uniqueOtherIds.map((uid) => ({ userId: uid, role: ConversationRole.MEMBER })),
        ],
      },
    },
    select: { id: true },
  });

  const summary = await getConversationSummary(userId, created.id);
  for (const uid of uniqueOtherIds) {
    emitUserNotification(uid, 'chat:conversation:added', { conversationId: created.id });
  }
  return summary;
}

export async function renameConversation(userId: string, conversationId: string, name: string) {
  const membership = await assertConversationMember(conversationId, userId);
  if (membership.conversation.type === ConversationType.DIRECT) {
    throw new AppError('Direct conversations cannot be renamed', 400, 'INVALID_OPERATION');
  }
  if (membership.role !== ConversationRole.ADMIN) {
    throw new AppError('Only group admins can rename this conversation', 403, 'FORBIDDEN');
  }

  await prisma.conversation.update({
    where: { id: conversationId },
    data: { name: name.trim() },
  });

  emitChatEvent(conversationId, 'chat:conversation:updated', {
    conversationId,
    name: name.trim(),
  });

  return getConversationSummary(userId, conversationId);
}

export async function addGroupMembers(userId: string, conversationId: string, memberIds: string[]) {
  const membership = await assertConversationMember(conversationId, userId);
  if (membership.conversation.type !== ConversationType.GROUP) {
    throw new AppError('Members can only be added to custom group chats', 400, 'INVALID_OPERATION');
  }
  if (membership.role !== ConversationRole.ADMIN) {
    throw new AppError('Only group admins can add members', 403, 'FORBIDDEN');
  }

  const uniqueIds = Array.from(new Set(memberIds));
  const users = await prisma.user.findMany({
    where: { id: { in: uniqueIds }, isActive: true },
    select: { id: true },
  });

  if (users.length !== uniqueIds.length) {
    throw new AppError('One or more users were not found', 400, 'INVALID_MEMBERS');
  }

  await prisma.conversationMember.createMany({
    data: uniqueIds.map((uid) => ({
      conversationId,
      userId: uid,
      role: ConversationRole.MEMBER,
    })),
    skipDuplicates: true,
  });

  emitChatEvent(conversationId, 'chat:conversation:updated', { conversationId });
  for (const uid of uniqueIds) {
    emitUserNotification(uid, 'chat:conversation:added', { conversationId });
  }

  return getConversationSummary(userId, conversationId);
}

export async function removeGroupMember(
  userId: string,
  conversationId: string,
  targetUserId: string,
) {
  const membership = await assertConversationMember(conversationId, userId);
  if (membership.conversation.type !== ConversationType.GROUP) {
    throw new AppError(
      'Members can only be removed from custom group chats',
      400,
      'INVALID_OPERATION',
    );
  }
  if (membership.role !== ConversationRole.ADMIN && targetUserId !== userId) {
    throw new AppError('Only group admins can remove other members', 403, 'FORBIDDEN');
  }

  const target = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId: targetUserId } },
  });
  if (!target) {
    throw new AppError('Member not found in conversation', 404, 'MEMBER_NOT_FOUND');
  }

  await prisma.conversationMember.delete({ where: { id: target.id } });
  emitChatEvent(conversationId, 'chat:conversation:updated', { conversationId });
  return { conversationId, userId: targetUserId, removed: true };
}

export async function leaveGroup(userId: string, conversationId: string) {
  const membership = await assertConversationMember(conversationId, userId);
  if (membership.conversation.type !== ConversationType.GROUP) {
    throw new AppError('You can only leave custom group chats', 400, 'INVALID_OPERATION');
  }

  await prisma.conversationMember.delete({ where: { id: membership.id } });
  emitChatEvent(conversationId, 'chat:conversation:updated', { conversationId });
  return { conversationId, left: true };
}

export async function listMessages(
  userId: string,
  conversationId: string,
  query: ListMessagesQuery,
) {
  await assertConversationMember(conversationId, userId);

  const where: Prisma.MessageWhereInput = {
    conversationId,
    NOT: { deletedForUserIds: { has: userId } },
    ...(query.search
      ? {
          deletedForEveryone: false,
          content: { contains: query.search, mode: 'insensitive' },
        }
      : {}),
  };

  const rows = await prisma.message.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    include: { sender: { select: messageSenderSelect } },
  });

  const hasMore = rows.length > query.limit;
  const sliced = hasMore ? rows.slice(0, query.limit) : rows;
  const nextCursor = hasMore ? (sliced[sliced.length - 1]?.id ?? null) : null;

  return {
    items: sliced.reverse(),
    nextCursor,
  };
}

export async function sendMessage(
  userId: string,
  conversationId: string,
  rawContent: string,
  attachment?: StoredFileMeta,
) {
  await assertConversationMember(conversationId, userId);

  const rate = await checkRateLimit(`chat:msg:${userId}`, 20, 10);
  if (!rate.allowed) {
    if (attachment) {
      await removeStoredFile(attachment.url);
    }
    throw new AppError(
      'You are sending messages too fast. Please wait a few seconds.',
      429,
      'RATE_LIMITED',
    );
  }

  const sanitizedContent = sanitizeMessageContent(rawContent);
  if (!sanitizedContent && !attachment) {
    throw new AppError('Message cannot be empty', 400, 'EMPTY_MESSAGE');
  }

  let messageType: MessageType = MessageType.TEXT;
  if (attachment) {
    messageType = attachment.mimeType.startsWith('image/') ? MessageType.IMAGE : MessageType.FILE;
  }

  const members = await prisma.conversationMember.findMany({
    where: { conversationId },
    select: { userId: true, isMuted: true },
  });
  const otherMemberIds = members.filter((m) => m.userId !== userId).map((m) => m.userId);
  const onlineIds = await getOnlineUserIds(otherMemberIds);

  const deliveredToIds = otherMemberIds.filter((id) => onlineIds.has(id));

  const message = await prisma.message.create({
    data: {
      conversationId,
      senderId: userId,
      type: messageType,
      content: sanitizedContent || (attachment ? attachment.name : ''),
      attachmentUrl: attachment?.url ?? null,
      attachmentName: attachment?.name ?? null,
      attachmentMimeType: attachment?.mimeType ?? null,
      attachmentSize: attachment?.size ?? null,
      deliveredToIds,
      readByIds: [userId],
    },
    include: { sender: { select: messageSenderSelect } },
  });

  await prisma.conversation.update({
    where: { id: conversationId },
    data: { lastMessageAt: message.createdAt },
  });

  emitChatEvent(conversationId, 'chat:message:new', message);
  for (const m of members) {
    emitUserNotification(m.userId, 'chat:conversation:activity', {
      conversationId,
      message,
    });
  }

  const offlineUnmutedIds = members
    .filter((m) => m.userId !== userId && !m.isMuted && !onlineIds.has(m.userId))
    .map((m) => m.userId);

  if (offlineUnmutedIds.length > 0) {
    const preview =
      messageType === MessageType.TEXT
        ? message.content.slice(0, 120)
        : `Sent an attachment: ${attachment?.name ?? 'file'}`;
    void notify(offlineUnmutedIds, {
      type: 'CHAT',
      title: `New message from ${message.sender.name}`,
      body: preview,
      link: `/chat?conversationId=${conversationId}`,
      metadata: { conversationId, messageId: message.id },
    }).catch(() => {
      // Non-blocking notification dispatch
    });
  }

  return message;
}

export async function markConversationRead(userId: string, conversationId: string) {
  await assertConversationMember(conversationId, userId);

  const now = new Date();
  await prisma.conversationMember.update({
    where: { conversationId_userId: { conversationId, userId } },
    data: { lastReadAt: now },
  });

  const unreadMessages = await prisma.message.findMany({
    where: {
      conversationId,
      senderId: { not: userId },
      NOT: { readByIds: { has: userId } },
    },
    select: { id: true, deliveredToIds: true, readByIds: true },
    take: 100,
  });

  if (unreadMessages.length > 0) {
    await prisma.$transaction(
      unreadMessages.map((msg) =>
        prisma.message.update({
          where: { id: msg.id },
          data: {
            readByIds: { push: userId },
            ...(msg.deliveredToIds.includes(userId) ? {} : { deliveredToIds: { push: userId } }),
          },
        }),
      ),
    );
  }

  emitChatEvent(conversationId, 'chat:read', {
    conversationId,
    userId,
    readAt: now.toISOString(),
  });

  return { conversationId, readAt: now.toISOString() };
}

export async function deleteMessage(userId: string, messageId: string, scope: 'self' | 'everyone') {
  const message = await prisma.message.findUnique({
    where: { id: messageId },
  });
  if (!message) {
    throw new AppError('Message not found', 404, 'MESSAGE_NOT_FOUND');
  }

  await assertConversationMember(message.conversationId, userId);

  if (scope === 'everyone') {
    if (message.senderId !== userId) {
      throw new AppError('Only the sender can delete a message for everyone', 403, 'FORBIDDEN');
    }

    if (message.attachmentUrl) {
      await removeStoredFile(message.attachmentUrl);
    }

    const updated = await prisma.message.update({
      where: { id: messageId },
      data: {
        deletedForEveryone: true,
        content: 'This message was deleted',
        attachmentUrl: null,
        attachmentName: null,
        attachmentMimeType: null,
        attachmentSize: null,
      },
      include: { sender: { select: messageSenderSelect } },
    });

    emitChatEvent(message.conversationId, 'chat:message:deleted', {
      conversationId: message.conversationId,
      messageId,
      scope: 'everyone',
      message: updated,
    });

    return updated;
  }

  if (!message.deletedForUserIds.includes(userId)) {
    await prisma.message.update({
      where: { id: messageId },
      data: { deletedForUserIds: { push: userId } },
    });
  }

  return { id: messageId, deletedForSelf: true };
}

export async function toggleMuteConversation(
  userId: string,
  conversationId: string,
  muted: boolean,
) {
  await assertConversationMember(conversationId, userId);

  const updated = await prisma.conversationMember.update({
    where: { conversationId_userId: { conversationId, userId } },
    data: { isMuted: muted },
  });

  return { conversationId, isMuted: updated.isMuted };
}

export async function getChatAttachment(userId: string, conversationId: string, messageId: string) {
  await assertConversationMember(conversationId, userId);

  const message = await prisma.message.findUnique({
    where: { id: messageId },
    select: {
      conversationId: true,
      deletedForEveryone: true,
      attachmentUrl: true,
      attachmentName: true,
      attachmentMimeType: true,
    },
  });

  if (
    !message ||
    message.conversationId !== conversationId ||
    message.deletedForEveryone ||
    !message.attachmentUrl
  ) {
    throw new AppError('Attachment not found', 404, 'FILE_NOT_FOUND');
  }

  return {
    url: message.attachmentUrl,
    name: message.attachmentName || 'attachment',
    mimeType: message.attachmentMimeType || 'application/octet-stream',
    inline: message.attachmentMimeType?.startsWith('image/') ?? false,
  };
}

export async function searchChatUsers(userId: string, query: SearchUsersQuery) {
  const users = await prisma.user.findMany({
    where: {
      id: { not: userId },
      isActive: true,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
              { designation: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    select: memberUserSelect,
    take: query.limit,
    orderBy: { name: 'asc' },
  });

  const onlineIds = await getOnlineUserIds(users.map((u) => u.id));
  return users.map((u) => ({
    ...u,
    online: onlineIds.has(u.id),
  }));
}
