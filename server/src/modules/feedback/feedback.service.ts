import crypto from 'node:crypto';
import { FeedbackCategory, FeedbackStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import { checkRateLimit } from '../../config/redis.js';
import { AppError } from '../../utils/AppError.js';
import {
  FEEDBACK_IMAGE_POLICY,
  persistUploadedFile,
  removeStoredFile,
} from '../../utils/storage.util.js';
import { notify } from '../notifications/notifications.service.js';
import type { AuthUser } from '../../types/express.js';
import {
  containsProfanity,
  type AddCommitteeMemberInput,
  type CourseFeedbackStatsQuery,
  type ListFeedbackQuery,
  type SubmitCourseFeedbackInput,
  type SubmitFeedbackInput,
  type UpdateFeedbackInput,
} from './feedback.validation.js';

const TRACKING_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function parsePositiveIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getRateLimits() {
  return {
    perUser: parsePositiveIntEnv('FEEDBACK_RATE_LIMIT_PER_USER', 5),
    perIp: parsePositiveIntEnv('FEEDBACK_RATE_LIMIT_PER_IP', 15),
    windowSeconds: parsePositiveIntEnv('FEEDBACK_RATE_WINDOW_SECONDS', 3600),
    courseMinResponses: parsePositiveIntEnv('COURSE_FEEDBACK_MIN_RESPONSES', 1),
  };
}

export function generateTrackingCode(): string {
  const bytes = crypto.randomBytes(8);
  const chars: string[] = [];
  for (let i = 0; i < 8; i += 1) {
    chars.push(TRACKING_ALPHABET[bytes[i] % TRACKING_ALPHABET.length]);
  }
  return `CMP-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

export function hashIpForRateLimit(ip: string): string {
  return crypto
    .createHash('sha256')
    .update(ip || 'unknown')
    .digest('hex')
    .slice(0, 24);
}

function truncateToUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function buildDateBoundary(raw: string, endOfDay: boolean): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return new Date(`${raw}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`);
  }
  return new Date(raw);
}

export function sanitizeFeedbackForAdmin<
  T extends {
    id: string;
    trackingCode: string;
    isAnonymous: boolean;
    submitterId?: string | null;
    submitter?: { id: string; name: string; email: string; role: Role } | null;
    category: FeedbackCategory;
    title: string;
    description: string;
    photoUrl?: string | null;
    photoName?: string | null;
    status: FeedbackStatus;
    assignedToId?: string | null;
    assignedTo?: { id: string; name: string; email: string; role: Role } | null;
    officialResponse?: string | null;
    respondedAt?: Date | null;
    resolvedAt?: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
>(item: T) {
  const base = {
    id: item.id,
    trackingCode: item.trackingCode,
    isAnonymous: item.isAnonymous,
    category: item.category,
    title: item.title,
    description: item.description,
    hasPhoto: Boolean(item.photoUrl),
    photoName: item.photoName ?? null,
    status: item.status,
    assignedToId: item.assignedToId ?? null,
    assignedTo: item.assignedTo ?? null,
    officialResponse: item.officialResponse ?? null,
    respondedAt: item.respondedAt ?? null,
    resolvedAt: item.resolvedAt ?? null,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };

  if (item.isAnonymous) {
    // Never include submitterId or submitter identity anywhere for anonymous items
    return {
      ...base,
      submitter: null,
    };
  }

  return {
    ...base,
    submitter: item.submitter ?? null,
  };
}

export function sanitizeFeedbackForTracking<
  T extends {
    trackingCode: string;
    category: FeedbackCategory;
    title: string;
    description: string;
    photoUrl?: string | null;
    status: FeedbackStatus;
    officialResponse?: string | null;
    respondedAt?: Date | null;
    resolvedAt?: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
>(item: T) {
  return {
    trackingCode: item.trackingCode,
    category: item.category,
    title: item.title,
    description: item.description,
    hasPhoto: Boolean(item.photoUrl),
    status: item.status,
    officialResponse: item.officialResponse ?? null,
    respondedAt: item.respondedAt ?? null,
    resolvedAt: item.resolvedAt ?? null,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}

async function isCommitteeMember(userId: string): Promise<boolean> {
  const row = await prisma.feedbackCommitteeMember.findUnique({
    where: { userId },
    select: { id: true },
  });
  return Boolean(row);
}

async function requireReviewerAccess(authUser: AuthUser): Promise<{ isAdmin: boolean }> {
  if (authUser.role === Role.ADMIN) {
    return { isAdmin: true };
  }
  const inCommittee = await isCommitteeMember(authUser.id);
  if (inCommittee) {
    return { isAdmin: false };
  }
  throw new AppError(
    'Access denied. Feedback admin or committee access required.',
    403,
    'FORBIDDEN',
  );
}

async function enforceSubmissionRateLimit(userId: string, ip: string): Promise<void> {
  const limits = getRateLimits();
  // Separate, non-correlated rate limit buckets (no feedback IDs or tracking codes stored)
  const [userLimit, ipLimit] = await Promise.all([
    checkRateLimit(`feedback:user:${userId}`, limits.perUser, limits.windowSeconds),
    checkRateLimit(`feedback:ip:${hashIpForRateLimit(ip)}`, limits.perIp, limits.windowSeconds),
  ]);

  if (!userLimit.allowed || !ipLimit.allowed) {
    throw new AppError(
      'Submission rate limit exceeded. Please wait before submitting again.',
      429,
      'RATE_LIMIT_EXCEEDED',
    );
  }
}

export async function submitFeedback(
  authUser: AuthUser,
  ip: string,
  input: SubmitFeedbackInput,
  file?: Express.Multer.File,
) {
  if (containsProfanity(input.title) || containsProfanity(input.description)) {
    throw new AppError(
      'Please keep your submission respectful and remove profane language.',
      400,
      'PROFANITY_DETECTED',
    );
  }

  await enforceSubmissionRateLimit(authUser.id, ip);

  let storedPhoto: { url: string; name: string; mimeType: string; size: number } | null = null;
  if (file) {
    storedPhoto = await persistUploadedFile(file, FEEDBACK_IMAGE_POLICY);
  }

  let trackingCode = generateTrackingCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await prisma.feedbackItem.findUnique({
      where: { trackingCode },
      select: { id: true },
    });
    if (!existing) break;
    trackingCode = generateTrackingCode();
  }

  const isAnonymous = Boolean(input.isAnonymous);

  try {
    const created = await prisma.feedbackItem.create({
      data: {
        trackingCode,
        isAnonymous,
        // True anonymity: NEVER persist submitterId for anonymous submissions
        submitterId: isAnonymous ? null : authUser.id,
        category: input.category,
        title: input.title,
        description: input.description,
        ...(storedPhoto
          ? {
              photoUrl: storedPhoto.url,
              photoName: storedPhoto.name,
              photoMimeType: storedPhoto.mimeType,
              photoSize: storedPhoto.size,
            }
          : {}),
      },
      select: {
        id: true,
        trackingCode: true,
        category: true,
        status: true,
        isAnonymous: true,
        createdAt: true,
      },
    });

    // Notify reviewers with generic metadata only (no submitter identity, no tracking code, no text)
    try {
      const admins = await prisma.user.findMany({
        where: { role: Role.ADMIN, isActive: true },
        select: { id: true },
      });
      const recipientIds = admins.map((a) => a.id);

      if (input.category !== FeedbackCategory.HARASSMENT) {
        const committee = await prisma.feedbackCommitteeMember.findMany({
          select: { userId: true },
        });
        recipientIds.push(...committee.map((c) => c.userId));
      }

      if (recipientIds.length > 0) {
        await notify(recipientIds, {
          type: 'FEEDBACK_SUBMITTED',
          title: 'New feedback received',
          body: `A new ${input.category.toLowerCase()} submission is awaiting review.`,
          link: '/feedback',
          metadata: { category: input.category },
        });
      }
    } catch {
      // Do not fail submission if notification dispatch fails
    }

    return {
      trackingCode: created.trackingCode,
      category: created.category,
      status: created.status,
      isAnonymous: created.isAnonymous,
      createdAt: created.createdAt,
    };
  } catch (err) {
    if (storedPhoto) {
      await removeStoredFile(storedPhoto.url);
    }
    throw err;
  }
}

export async function trackFeedbackByCode(trackingCode: string, ip: string) {
  const rate = await checkRateLimit(`feedback:track:${hashIpForRateLimit(ip)}`, 30, 60);
  if (!rate.allowed) {
    throw new AppError(
      'Too many tracking lookups. Please try again shortly.',
      429,
      'RATE_LIMIT_EXCEEDED',
    );
  }

  const normalized = trackingCode.trim().toUpperCase();
  const item = await prisma.feedbackItem.findUnique({
    where: { trackingCode: normalized },
    select: {
      trackingCode: true,
      category: true,
      title: true,
      description: true,
      photoUrl: true,
      status: true,
      officialResponse: true,
      respondedAt: true,
      resolvedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!item) {
    throw new AppError('No feedback found for that tracking code', 404, 'FEEDBACK_NOT_FOUND');
  }

  return sanitizeFeedbackForTracking(item);
}

export async function listMyNamedFeedback(authUser: AuthUser) {
  const items = await prisma.feedbackItem.findMany({
    where: {
      submitterId: authUser.id,
      isAnonymous: false,
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      trackingCode: true,
      category: true,
      title: true,
      description: true,
      photoUrl: true,
      status: true,
      officialResponse: true,
      respondedAt: true,
      resolvedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return items.map((item) => ({
    id: item.id,
    ...sanitizeFeedbackForTracking(item),
  }));
}

export async function listFeedback(authUser: AuthUser, query: ListFeedbackQuery) {
  const { isAdmin } = await requireReviewerAccess(authUser);

  if (!isAdmin && query.category === FeedbackCategory.HARASSMENT) {
    throw new AppError(
      'Harassment reports are restricted to administrators only.',
      403,
      'SENSITIVE_CATEGORY_RESTRICTED',
    );
  }

  const where: Prisma.FeedbackItemWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.assignedToId ? { assignedToId: query.assignedToId } : {}),
  };

  if (query.category) {
    where.category = query.category;
  } else if (!isAdmin) {
    where.category = { not: FeedbackCategory.HARASSMENT };
  }

  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: buildDateBoundary(query.from, false) } : {}),
      ...(query.to ? { lte: buildDateBoundary(query.to, true) } : {}),
    };
  }

  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
      { trackingCode: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [rows, total] = await Promise.all([
    prisma.feedbackItem.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.limit,
      select: {
        id: true,
        trackingCode: true,
        isAnonymous: true,
        submitter: { select: { id: true, name: true, email: true, role: true } },
        category: true,
        title: true,
        description: true,
        photoUrl: true,
        photoName: true,
        status: true,
        assignedToId: true,
        assignedTo: { select: { id: true, name: true, email: true, role: true } },
        officialResponse: true,
        respondedAt: true,
        resolvedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.feedbackItem.count({ where }),
  ]);

  return {
    items: rows.map((row) => sanitizeFeedbackForAdmin(row)),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getFeedbackById(authUser: AuthUser, id: string) {
  const { isAdmin } = await requireReviewerAccess(authUser);

  const item = await prisma.feedbackItem.findUnique({
    where: { id },
    select: {
      id: true,
      trackingCode: true,
      isAnonymous: true,
      submitter: { select: { id: true, name: true, email: true, role: true } },
      category: true,
      title: true,
      description: true,
      photoUrl: true,
      photoName: true,
      status: true,
      assignedToId: true,
      assignedTo: { select: { id: true, name: true, email: true, role: true } },
      officialResponse: true,
      respondedAt: true,
      resolvedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!item) {
    throw new AppError('Feedback submission not found', 404, 'FEEDBACK_NOT_FOUND');
  }

  if (!isAdmin && item.category === FeedbackCategory.HARASSMENT) {
    throw new AppError(
      'Harassment reports are restricted to administrators only.',
      403,
      'SENSITIVE_CATEGORY_RESTRICTED',
    );
  }

  return sanitizeFeedbackForAdmin(item);
}

export async function updateFeedback(authUser: AuthUser, id: string, input: UpdateFeedbackInput) {
  const { isAdmin } = await requireReviewerAccess(authUser);

  const existing = await prisma.feedbackItem.findUnique({
    where: { id },
    select: {
      id: true,
      category: true,
      isAnonymous: true,
      submitterId: true,
      status: true,
      officialResponse: true,
    },
  });

  if (!existing) {
    throw new AppError('Feedback submission not found', 404, 'FEEDBACK_NOT_FOUND');
  }

  if (!isAdmin && existing.category === FeedbackCategory.HARASSMENT) {
    throw new AppError(
      'Harassment reports are restricted to administrators only.',
      403,
      'SENSITIVE_CATEGORY_RESTRICTED',
    );
  }

  if (input.assignedToId) {
    const assignee = await prisma.user.findUnique({
      where: { id: input.assignedToId },
      select: { id: true, role: true, isActive: true },
    });
    if (!assignee || !assignee.isActive) {
      throw new AppError('Assigned user not found or inactive', 404, 'USER_NOT_FOUND');
    }
    if (existing.category === FeedbackCategory.HARASSMENT && assignee.role !== Role.ADMIN) {
      throw new AppError(
        'Harassment reports can only be assigned to administrators.',
        400,
        'INVALID_ASSIGNEE',
      );
    }
  }

  const data: Prisma.FeedbackItemUpdateInput = {};
  if (input.status !== undefined) {
    data.status = input.status;
    if (input.status === FeedbackStatus.RESOLVED) {
      data.resolvedAt = existing.status === FeedbackStatus.RESOLVED ? undefined : new Date();
    } else {
      data.resolvedAt = null;
    }
  }
  if (input.assignedToId !== undefined) {
    data.assignedTo = input.assignedToId
      ? { connect: { id: input.assignedToId } }
      : { disconnect: true };
  }
  if (input.officialResponse !== undefined) {
    data.officialResponse = input.officialResponse;
    if (input.officialResponse) {
      data.respondedBy = { connect: { id: authUser.id } };
      data.respondedAt = new Date();
    } else {
      data.respondedBy = { disconnect: true };
      data.respondedAt = null;
    }
  }

  const updated = await prisma.feedbackItem.update({
    where: { id },
    data,
    select: {
      id: true,
      trackingCode: true,
      isAnonymous: true,
      submitter: { select: { id: true, name: true, email: true, role: true } },
      category: true,
      title: true,
      description: true,
      photoUrl: true,
      photoName: true,
      status: true,
      assignedToId: true,
      assignedTo: { select: { id: true, name: true, email: true, role: true } },
      officialResponse: true,
      respondedAt: true,
      resolvedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  // Notify ONLY non-anonymous submitters; anonymous ones check via tracking code
  if (!existing.isAnonymous && existing.submitterId) {
    try {
      await notify(existing.submitterId, {
        type: 'FEEDBACK_UPDATED',
        title: 'Feedback status updated',
        body: `Your submission (${updated.trackingCode}) is now marked as ${updated.status.replace('_', ' ').toLowerCase()}.`,
        link: '/feedback',
      });
    } catch {
      // ignore notification failure
    }
  }

  return sanitizeFeedbackForAdmin(updated);
}

export async function getFeedbackPhotoForDownload(authUser: AuthUser, id: string) {
  const { isAdmin } = await requireReviewerAccess(authUser);

  const item = await prisma.feedbackItem.findUnique({
    where: { id },
    select: {
      category: true,
      photoUrl: true,
      photoName: true,
      photoMimeType: true,
    },
  });

  if (!item || !item.photoUrl) {
    throw new AppError('Feedback photo not found', 404, 'FILE_NOT_FOUND');
  }

  if (!isAdmin && item.category === FeedbackCategory.HARASSMENT) {
    throw new AppError(
      'Harassment report attachments are restricted to administrators only.',
      403,
      'SENSITIVE_CATEGORY_RESTRICTED',
    );
  }

  return {
    url: item.photoUrl,
    name: item.photoName || 'feedback-photo',
    mimeType: item.photoMimeType || 'image/jpeg',
  };
}

export async function getFeedbackStats(authUser: AuthUser) {
  if (authUser.role !== Role.ADMIN) {
    throw new AppError('Admin access required for feedback analytics', 403, 'FORBIDDEN');
  }

  const [total, byCategoryRows, byStatusRows, anonymousCount, resolvedRows] = await Promise.all([
    prisma.feedbackItem.count(),
    prisma.feedbackItem.groupBy({
      by: ['category'],
      _count: { _all: true },
    }),
    prisma.feedbackItem.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.feedbackItem.count({ where: { isAnonymous: true } }),
    prisma.feedbackItem.findMany({
      where: { status: FeedbackStatus.RESOLVED, resolvedAt: { not: null } },
      select: { createdAt: true, resolvedAt: true },
    }),
  ]);

  const byCategory: Record<FeedbackCategory, number> = {
    ACADEMICS: 0,
    FACULTY: 0,
    HOSTEL: 0,
    CANTEEN: 0,
    INFRASTRUCTURE: 0,
    HARASSMENT: 0,
    OTHER: 0,
  };
  for (const row of byCategoryRows) {
    byCategory[row.category] = row._count._all;
  }

  const byStatus: Record<FeedbackStatus, number> = {
    SUBMITTED: 0,
    UNDER_REVIEW: 0,
    RESOLVED: 0,
    REJECTED: 0,
  };
  for (const row of byStatusRows) {
    byStatus[row.status] = row._count._all;
  }

  let averageResolutionHours: number | null = null;
  if (resolvedRows.length > 0) {
    const totalMs = resolvedRows.reduce((acc, row) => {
      const diff = row.resolvedAt ? row.resolvedAt.getTime() - row.createdAt.getTime() : 0;
      return acc + Math.max(0, diff);
    }, 0);
    averageResolutionHours = Number((totalMs / resolvedRows.length / (1000 * 60 * 60)).toFixed(2));
  }

  return {
    total,
    anonymousCount,
    namedCount: total - anonymousCount,
    byCategory,
    byStatus,
    averageResolutionHours,
    resolvedCount: resolvedRows.length,
  };
}

export async function getReviewerAccess(authUser: AuthUser) {
  const isAdmin = authUser.role === Role.ADMIN;
  const isCommittee = isAdmin ? false : await isCommitteeMember(authUser.id);
  return {
    isAdmin,
    isCommittee,
    canReview: isAdmin || isCommittee,
    canViewSensitive: isAdmin,
  };
}

export async function listCommitteeMembers() {
  return prisma.feedbackCommitteeMember.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
      addedBy: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function listAssignableReviewers(authUser: AuthUser) {
  const { isAdmin } = await requireReviewerAccess(authUser);
  const committee = await prisma.feedbackCommitteeMember.findMany({
    include: { user: { select: { id: true, name: true, email: true, role: true } } },
  });
  const admins = await prisma.user.findMany({
    where: { role: Role.ADMIN, isActive: true },
    select: { id: true, name: true, email: true, role: true },
  });

  const byId = new Map<string, { id: string; name: string; email: string; role: Role }>();
  for (const a of admins) byId.set(a.id, a);
  if (isAdmin) {
    for (const c of committee) byId.set(c.user.id, c.user);
  } else {
    for (const c of committee) byId.set(c.user.id, c.user);
  }
  return Array.from(byId.values());
}

export async function addCommitteeMember(adminUser: AuthUser, input: AddCommitteeMemberInput) {
  const user = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { id: true, isActive: true },
  });
  if (!user || !user.isActive) {
    throw new AppError('User not found or inactive', 404, 'USER_NOT_FOUND');
  }

  return prisma.feedbackCommitteeMember.upsert({
    where: { userId: input.userId },
    create: {
      userId: input.userId,
      addedById: adminUser.id,
      note: input.note ?? null,
    },
    update: {
      note: input.note ?? null,
    },
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
    },
  });
}

export async function removeCommitteeMember(userId: string) {
  await prisma.feedbackCommitteeMember.deleteMany({ where: { userId } });
  return { userId, removed: true };
}

// =============================================================================
// Anonymous End-of-Semester Course & Teacher Evaluation
// =============================================================================

export async function listEvaluableCourses(authUser: AuthUser, semesterLabel?: string) {
  const label = semesterLabel?.trim() || process.env.CURRENT_SEMESTER_LABEL || '2026-ODD';
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId: authUser.id },
    include: {
      course: {
        include: {
          department: { select: { id: true, code: true, name: true } },
          teacher: { select: { id: true, name: true, designation: true } },
        },
      },
    },
    orderBy: { course: { code: 'asc' } },
  });

  const courses =
    enrollments.length > 0
      ? enrollments.map((e) => e.course)
      : authUser.role === Role.STUDENT
        ? []
        : await prisma.course.findMany({
            include: {
              department: { select: { id: true, code: true, name: true } },
              teacher: { select: { id: true, name: true, designation: true } },
            },
            orderBy: { code: 'asc' },
          });

  const receipts = await prisma.courseFeedbackReceipt.findMany({
    where: {
      studentId: authUser.id,
      semesterLabel: label,
      courseId: { in: courses.map((c) => c.id) },
    },
    select: { courseId: true },
  });
  const submittedIds = new Set(receipts.map((r) => r.courseId));

  return {
    semesterLabel: label,
    courses: courses.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      semester: c.semester,
      credits: c.credits,
      department: c.department,
      teacher: c.teacher,
      alreadySubmitted: submittedIds.has(c.id),
    })),
  };
}

export async function submitCourseFeedback(
  authUser: AuthUser,
  ip: string,
  input: SubmitCourseFeedbackInput,
) {
  if (containsProfanity(input.comment)) {
    throw new AppError(
      'Please remove profane language from your feedback comment.',
      400,
      'PROFANITY_DETECTED',
    );
  }

  const rate = await checkRateLimit(`coursefb:ip:${hashIpForRateLimit(ip)}`, 20, 3600);
  if (!rate.allowed) {
    throw new AppError('Rate limit exceeded. Please try again later.', 429, 'RATE_LIMIT_EXCEEDED');
  }

  const course = await prisma.course.findUnique({
    where: { id: input.courseId },
    select: { id: true, code: true, name: true },
  });
  if (!course) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  const existingReceipt = await prisma.courseFeedbackReceipt.findUnique({
    where: {
      courseId_semesterLabel_studentId: {
        courseId: input.courseId,
        semesterLabel: input.semesterLabel,
        studentId: authUser.id,
      },
    },
    select: { id: true },
  });
  if (existingReceipt) {
    throw new AppError(
      'You have already submitted anonymous feedback for this course this semester.',
      409,
      'ALREADY_SUBMITTED',
    );
  }

  const dayOnly = truncateToUtcDay(new Date());

  await prisma.$transaction([
    // Receipt prevents duplicates without linking to the feedback row
    prisma.courseFeedbackReceipt.create({
      data: {
        courseId: input.courseId,
        semesterLabel: input.semesterLabel,
        studentId: authUser.id,
        submittedDay: dayOnly,
      },
    }),
    // True anonymity: NO studentId stored, timestamp truncated to UTC day
    prisma.courseFeedback.create({
      data: {
        courseId: input.courseId,
        semesterLabel: input.semesterLabel,
        teachingRating: input.teachingRating,
        contentRating: input.contentRating,
        communicationRating: input.communicationRating,
        overallRating: input.overallRating,
        comment: input.comment ?? null,
        submittedDay: dayOnly,
      },
    }),
  ]);

  return {
    submitted: true,
    courseId: course.id,
    courseCode: course.code,
    semesterLabel: input.semesterLabel,
  };
}

export async function listCourseFeedbackCoursesForViewer(authUser: AuthUser) {
  if (authUser.role !== Role.ADMIN && authUser.role !== Role.TEACHER) {
    throw new AppError(
      'Only teachers and admins can view aggregated course feedback.',
      403,
      'FORBIDDEN',
    );
  }

  return prisma.course.findMany({
    where: authUser.role === Role.TEACHER ? { teacherId: authUser.id } : undefined,
    include: {
      department: { select: { id: true, code: true, name: true } },
      teacher: { select: { id: true, name: true } },
      _count: { select: { courseFeedbacks: true } },
    },
    orderBy: { code: 'asc' },
  });
}

export async function getCourseFeedbackSummary(
  authUser: AuthUser,
  courseId: string,
  query: CourseFeedbackStatsQuery,
) {
  if (authUser.role !== Role.ADMIN && authUser.role !== Role.TEACHER) {
    throw new AppError(
      'Only teachers and admins can view aggregated course feedback.',
      403,
      'FORBIDDEN',
    );
  }

  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: {
      teacher: { select: { id: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
    },
  });
  if (!course) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  if (authUser.role === Role.TEACHER && course.teacherId !== authUser.id) {
    throw new AppError(
      'Teachers can only view aggregated feedback for courses they teach.',
      403,
      'FORBIDDEN',
    );
  }

  const rows = await prisma.courseFeedback.findMany({
    where: {
      courseId,
      ...(query.semesterLabel ? { semesterLabel: query.semesterLabel } : {}),
    },
    select: {
      teachingRating: true,
      contentRating: true,
      communicationRating: true,
      overallRating: true,
      comment: true,
      semesterLabel: true,
    },
  });

  const { courseMinResponses } = getRateLimits();
  const count = rows.length;
  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  if (count === 0) {
    return {
      course: {
        id: course.id,
        code: course.code,
        name: course.name,
        department: course.department,
        teacher: course.teacher,
      },
      semesterLabel: query.semesterLabel ?? 'ALL',
      responseCount: 0,
      belowAnonymityThreshold: false,
      averages: { teaching: 0, content: 0, communication: 0, overall: 0 },
      ratingDistribution: distribution,
      comments: [] as string[],
    };
  }

  let teaching = 0;
  let content = 0;
  let communication = 0;
  let overall = 0;
  const comments: string[] = [];

  for (const r of rows) {
    teaching += r.teachingRating;
    content += r.contentRating;
    communication += r.communicationRating;
    overall += r.overallRating;
    distribution[r.overallRating] = (distribution[r.overallRating] ?? 0) + 1;
    if (r.comment) comments.push(r.comment);
  }

  // Sort comments alphabetically so ordering never leaks submission timing
  comments.sort((a, b) => a.localeCompare(b));

  const belowThreshold = count < courseMinResponses;

  return {
    course: {
      id: course.id,
      code: course.code,
      name: course.name,
      department: course.department,
      teacher: course.teacher,
    },
    semesterLabel: query.semesterLabel ?? 'ALL',
    responseCount: count,
    belowAnonymityThreshold: belowThreshold,
    averages: belowThreshold
      ? { teaching: 0, content: 0, communication: 0, overall: 0 }
      : {
          teaching: Number((teaching / count).toFixed(2)),
          content: Number((content / count).toFixed(2)),
          communication: Number((communication / count).toFixed(2)),
          overall: Number((overall / count).toFixed(2)),
        },
    ratingDistribution: belowThreshold ? { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } : distribution,
    comments: belowThreshold ? [] : comments,
  };
}
