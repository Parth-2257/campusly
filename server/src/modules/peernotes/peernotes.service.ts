import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  awardReputation,
  getReputationBadge,
  getReputationPointsConfig,
} from '../../utils/reputation.util.js';
import {
  computeBufferSha256,
  PEER_NOTE_UPLOAD_POLICY,
  removeStoredFile,
  persistUploadedFile,
} from '../../utils/storage.util.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CreatePeerNoteInput,
  ListPeerNotesQuery,
  RatePeerNoteInput,
  ReportPeerNoteInput,
} from './peernotes.validation.js';

export function isPeerNoteModerator(role: AuthUser['role']): boolean {
  return role === 'TEACHER' || role === 'ADMIN' || role === 'MODERATOR';
}

export function normalizePeerNoteTags(rawTags: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const tag of rawTags) {
    const clean = tag.trim().toLowerCase().replace(/\s+/g, '-');
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      normalized.push(clean.slice(0, 32));
    }
    if (normalized.length >= 8) break;
  }
  return normalized;
}

export function computePeerNoteAverageRating(ratings: number[]): {
  averageRating: number;
  ratingCount: number;
} {
  if (ratings.length === 0) return { averageRating: 0, ratingCount: 0 };
  const sum = ratings.reduce((acc, r) => acc + r, 0);
  return {
    averageRating: Math.round((sum / ratings.length) * 100) / 100,
    ratingCount: ratings.length,
  };
}

export function assertCanDeletePeerNote(user: AuthUser, note: { authorId: string }): void {
  if (note.authorId !== user.id && !isPeerNoteModerator(user.role)) {
    throw new AppError('You do not have permission to remove this note', 403, 'FORBIDDEN');
  }
}

export async function getPeerNotesMeta() {
  const [departments, courses, recentNotes] = await Promise.all([
    prisma.department.findMany({
      orderBy: { code: 'asc' },
      select: { id: true, code: true, name: true },
    }),
    prisma.course.findMany({
      orderBy: [{ semester: 'asc' }, { code: 'asc' }],
      select: { id: true, code: true, name: true, departmentId: true, semester: true },
    }),
    prisma.peerNote.findMany({
      where: { isHidden: false },
      select: { tags: true },
      take: 250,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const tagCounts = new Map<string, number>();
  for (const n of recentNotes) {
    for (const t of n.tags) {
      tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
    }
  }

  return {
    departments,
    courses,
    maxFileSizeMb: Math.round(PEER_NOTE_UPLOAD_POLICY.maxBytes / (1024 * 1024)),
    popularTags: Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([tag, count]) => ({ tag, count })),
  };
}

export async function listPeerNotes(query: ListPeerNotesQuery, user: AuthUser) {
  const where: Prisma.PeerNoteWhereInput = { isHidden: false };
  if (query.courseId) where.courseId = query.courseId;
  if (query.departmentId) where.departmentId = query.departmentId;
  if (query.semester) where.semester = query.semester;
  if (query.tag) where.tags = { has: query.tag.toLowerCase() };
  if (query.verifiedOnly) where.isVerified = true;
  if (query.bookmarkedOnly) {
    where.bookmarks = { some: { userId: user.id } };
  }
  if (query.q) {
    where.OR = [
      { title: { contains: query.q, mode: 'insensitive' } },
      { description: { contains: query.q, mode: 'insensitive' } },
      { unitOrTopic: { contains: query.q, mode: 'insensitive' } },
      { tags: { has: query.q.toLowerCase() } },
    ];
  }

  let orderBy: Prisma.PeerNoteOrderByWithRelationInput[] = [{ createdAt: 'desc' }];
  if (query.sort === 'rating') {
    orderBy = [{ averageRating: 'desc' }, { ratingCount: 'desc' }, { createdAt: 'desc' }];
  } else if (query.sort === 'downloads') {
    orderBy = [{ downloadCount: 'desc' }, { createdAt: 'desc' }];
  }

  const skip = (query.page - 1) * query.limit;
  const [total, items] = await Promise.all([
    prisma.peerNote.count({ where }),
    prisma.peerNote.findMany({
      where,
      orderBy,
      skip,
      take: query.limit,
      include: {
        author: { select: { id: true, name: true, role: true, reputationPoints: true } },
        course: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        verifiedBy: { select: { id: true, name: true, role: true } },
        bookmarks: { where: { userId: user.id }, select: { id: true } },
        ratings: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          include: { user: { select: { id: true, name: true } } },
        },
      },
    }),
  ]);

  return {
    items: items.map((n) => {
      const { bookmarks, ...rest } = n;
      return {
        ...rest,
        isBookmarked: bookmarks.length > 0,
        author: {
          ...n.author,
          badge: getReputationBadge(n.author.reputationPoints),
        },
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

export async function createPeerNote(
  user: AuthUser,
  input: CreatePeerNoteInput,
  file?: Express.Multer.File,
) {
  if (!input.acceptedTerms) {
    throw new AppError(
      'You must accept the copyright and academic integrity notice before uploading',
      400,
      'TERMS_REQUIRED',
    );
  }
  if (!file && !input.externalUrl) {
    throw new AppError(
      'Please upload a note file or provide an external material link',
      400,
      'FILE_OR_LINK_REQUIRED',
    );
  }

  let fileHash: string | null = null;
  if (file) {
    fileHash = computeBufferSha256(file.buffer);
    const duplicate = await prisma.peerNote.findFirst({
      where: { fileHash, isHidden: false },
      select: { id: true, title: true },
    });
    if (duplicate) {
      throw new AppError(
        `Duplicate file detected: "${duplicate.title}" has already been uploaded.`,
        409,
        'DUPLICATE_FILE',
        { existingNoteId: duplicate.id, existingTitle: duplicate.title },
      );
    }
  }

  const stored = file ? await persistUploadedFile(file, PEER_NOTE_UPLOAD_POLICY) : null;
  const tags = normalizePeerNoteTags(input.tags);
  const pts = getReputationPointsConfig().noteUpload;

  const created = await prisma.$transaction(async (tx) => {
    const note = await tx.peerNote.create({
      data: {
        title: input.title,
        description: input.description ?? null,
        unitOrTopic: input.unitOrTopic,
        courseId: input.courseId ?? null,
        departmentId: input.departmentId ?? null,
        semester: input.semester ?? null,
        tags,
        authorId: user.id,
        fileUrl: stored?.url ?? null,
        fileName: stored?.name ?? null,
        fileMimeType: stored?.mimeType ?? null,
        fileSize: stored?.size ?? null,
        fileHash,
        externalUrl: input.externalUrl ?? null,
        acceptedTerms: true,
      },
      include: {
        author: { select: { id: true, name: true, role: true, reputationPoints: true } },
        course: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
      },
    });

    await awardReputation(
      {
        userId: user.id,
        sourceType: 'PEER_NOTE_UPLOAD',
        sourceId: note.id,
        points: pts,
        reason: `Uploaded peer note "${note.title}"`,
      },
      tx,
    );

    return note;
  });

  return created;
}

export async function getPeerNoteFile(noteId: string, incrementDownload: boolean) {
  const note = await prisma.peerNote.findUnique({ where: { id: noteId } });
  if (!note || note.isHidden) {
    throw new AppError('Note not found', 404, 'NOT_FOUND');
  }
  if (!note.fileUrl) {
    throw new AppError('This note only has an external link', 400, 'NO_FILE_ATTACHED');
  }

  if (incrementDownload) {
    await prisma.peerNote.update({
      where: { id: noteId },
      data: { downloadCount: { increment: 1 } },
    });
  }

  return note;
}

export async function ratePeerNote(noteId: string, user: AuthUser, input: RatePeerNoteInput) {
  const note = await prisma.peerNote.findUnique({
    where: { id: noteId },
    select: { id: true, authorId: true, isHidden: true, title: true },
  });
  if (!note || note.isHidden) {
    throw new AppError('Note not found', 404, 'NOT_FOUND');
  }
  if (note.authorId === user.id) {
    throw new AppError('You cannot rate your own note', 403, 'SELF_RATE_FORBIDDEN');
  }

  const existing = await prisma.peerNoteRating.findUnique({
    where: { noteId_userId: { noteId, userId: user.id } },
  });

  const result = await prisma.$transaction(async (tx) => {
    await tx.peerNoteRating.upsert({
      where: { noteId_userId: { noteId, userId: user.id } },
      update: { rating: input.rating, review: input.review ?? null },
      create: { noteId, userId: user.id, rating: input.rating, review: input.review ?? null },
    });

    const allRatings = await tx.peerNoteRating.findMany({
      where: { noteId },
      select: { rating: true },
    });
    const stats = computePeerNoteAverageRating(allRatings.map((r) => r.rating));

    const updated = await tx.peerNote.update({
      where: { id: noteId },
      data: {
        averageRating: stats.averageRating,
        ratingCount: stats.ratingCount,
      },
      select: { id: true, averageRating: true, ratingCount: true },
    });

    if (!existing && input.rating >= 4) {
      const pts = getReputationPointsConfig().noteFiveStar;
      await awardReputation(
        {
          userId: note.authorId,
          sourceType: 'PEER_NOTE_HELPFUL_RATING',
          sourceId: noteId,
          points: pts,
          reason: `Received ${input.rating}-star rating on "${note.title}"`,
        },
        tx,
      );
    }

    return updated;
  });

  return result;
}

export async function toggleBookmark(noteId: string, user: AuthUser) {
  const existing = await prisma.peerNoteBookmark.findUnique({
    where: { noteId_userId: { noteId, userId: user.id } },
  });
  if (existing) {
    await prisma.peerNoteBookmark.delete({ where: { id: existing.id } });
    return { bookmarked: false };
  }
  await prisma.peerNoteBookmark.create({ data: { noteId, userId: user.id } });
  return { bookmarked: true };
}

export async function verifyPeerNote(noteId: string, actor: AuthUser) {
  if (!isPeerNoteModerator(actor.role)) {
    throw new AppError('Only teachers, moderators, or admins can verify notes', 403, 'FORBIDDEN');
  }

  const note = await prisma.peerNote.findUnique({
    where: { id: noteId },
    select: { id: true, authorId: true, isVerified: true, isHidden: true, title: true },
  });
  if (!note || note.isHidden) {
    throw new AppError('Note not found', 404, 'NOT_FOUND');
  }

  const nextVerified = !note.isVerified;
  const pts = getReputationPointsConfig().noteVerified;

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.peerNote.update({
      where: { id: noteId },
      data: {
        isVerified: nextVerified,
        verifiedById: nextVerified ? actor.id : null,
        verifiedAt: nextVerified ? new Date() : null,
      },
      select: { id: true, isVerified: true, verifiedAt: true },
    });

    if (nextVerified && note.authorId !== actor.id) {
      await awardReputation(
        {
          userId: note.authorId,
          sourceType: 'PEER_NOTE_VERIFIED',
          sourceId: noteId,
          points: pts,
          reason: `Peer note "${note.title}" verified by faculty`,
        },
        tx,
      );
    }

    return res;
  });

  if (nextVerified && note.authorId !== actor.id) {
    void notify(note.authorId, {
      type: 'PEER_NOTE',
      title: 'Your note was verified!',
      body: `"${note.title}" received the Verified badge (+${pts} rep).`,
      link: `/peernotes`,
    }).catch(() => {});
  }

  return updated;
}

export async function deletePeerNote(noteId: string, actor: AuthUser) {
  const note = await prisma.peerNote.findUnique({ where: { id: noteId } });
  if (!note) {
    throw new AppError('Note not found', 404, 'NOT_FOUND');
  }
  assertCanDeletePeerNote(actor, note);

  await prisma.peerNote.delete({ where: { id: noteId } });
  if (note.fileUrl) {
    void removeStoredFile(note.fileUrl);
  }
  return { deleted: true };
}

export async function reportPeerNote(noteId: string, user: AuthUser, input: ReportPeerNoteInput) {
  const note = await prisma.peerNote.findUnique({ where: { id: noteId }, select: { id: true } });
  if (!note) {
    throw new AppError('Note not found', 404, 'NOT_FOUND');
  }

  return prisma.peerNoteReport.create({
    data: {
      noteId,
      reporterId: user.id,
      reason: input.reason,
      details: input.details ?? null,
    },
  });
}

export async function listPeerNoteReports(actor: AuthUser) {
  if (!isPeerNoteModerator(actor.role)) {
    throw new AppError('Teacher, Moderator, or Admin access required', 403, 'FORBIDDEN');
  }
  return prisma.peerNoteReport.findMany({
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    take: 100,
    include: {
      reporter: { select: { id: true, name: true, role: true } },
      note: {
        select: {
          id: true,
          title: true,
          isHidden: true,
          author: { select: { id: true, name: true } },
        },
      },
    },
  });
}

export async function resolvePeerNoteReport(
  reportId: string,
  actor: AuthUser,
  input: { status: 'REVIEWED' | 'DISMISSED'; hideNote?: boolean },
) {
  if (!isPeerNoteModerator(actor.role)) {
    throw new AppError('Teacher, Moderator, or Admin access required', 403, 'FORBIDDEN');
  }

  const report = await prisma.peerNoteReport.findUnique({ where: { id: reportId } });
  if (!report) {
    throw new AppError('Report not found', 404, 'NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    if (input.hideNote) {
      await tx.peerNote.update({
        where: { id: report.noteId },
        data: { isHidden: true },
      });
    }
    return tx.peerNoteReport.update({
      where: { id: reportId },
      data: {
        status: input.status,
        reviewedById: actor.id,
        reviewedAt: new Date(),
      },
    });
  });
}

export async function getLeaderboard() {
  const [topUploaders, mostHelpful] = await Promise.all([
    prisma.peerNote.groupBy({
      by: ['authorId'],
      where: { isHidden: false },
      _count: { id: true },
      _sum: { downloadCount: true },
      orderBy: { _count: { id: 'desc' } },
      take: 10,
    }),
    prisma.user.findMany({
      where: { isActive: true, reputationPoints: { gt: 0 } },
      orderBy: { reputationPoints: 'desc' },
      take: 10,
      select: {
        id: true,
        name: true,
        role: true,
        reputationPoints: true,
        department: { select: { code: true } },
      },
    }),
  ]);

  const uploaderIds = topUploaders.map((u) => u.authorId);
  const uploaderUsers = uploaderIds.length
    ? await prisma.user.findMany({
        where: { id: { in: uploaderIds } },
        select: {
          id: true,
          name: true,
          reputationPoints: true,
          department: { select: { code: true } },
        },
      })
    : [];
  const userMap = new Map(uploaderUsers.map((u) => [u.id, u]));

  return {
    topUploaders: topUploaders.map((row) => {
      const u = userMap.get(row.authorId);
      return {
        userId: row.authorId,
        name: u?.name ?? 'Student',
        departmentCode: u?.department?.code ?? null,
        notesCount: row._count.id,
        totalDownloads: row._sum.downloadCount ?? 0,
        reputationPoints: u?.reputationPoints ?? 0,
        badge: getReputationBadge(u?.reputationPoints ?? 0),
      };
    }),
    mostHelpful: mostHelpful.map((u) => ({
      ...u,
      badge: getReputationBadge(u.reputationPoints),
    })),
  };
}
