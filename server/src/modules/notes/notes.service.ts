import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  NOTE_UPLOAD_POLICY,
  persistUploadedFile,
  removeStoredFile,
} from '../../utils/storage.util.js';
import type {
  CreateNoteInput,
  ListNotesQuery,
  ReportNoteInput,
  ResolveReportInput,
  UpdateNoteInput,
} from './notes.validation.js';

export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const clean = raw.trim().toLowerCase().slice(0, 30);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
    if (result.length >= 10) break;
  }
  return result;
}

export function computeAverageRating(values: number[]): {
  averageRating: number;
  ratingCount: number;
} {
  if (values.length === 0) return { averageRating: 0, ratingCount: 0 };
  const sum = values.reduce((acc, v) => acc + v, 0);
  return {
    averageRating: Math.round((sum / values.length) * 100) / 100,
    ratingCount: values.length,
  };
}

export function assertCanEditNote(user: AuthUser, note: { authorId: string }): void {
  if (note.authorId === user.id || user.role === 'ADMIN') return;
  throw new AppError('Only the note owner can edit this note', 403, 'NOTE_EDIT_DENIED');
}

export function assertCanDeleteNote(user: AuthUser, note: { authorId: string }): void {
  if (note.authorId === user.id || user.role === 'TEACHER' || user.role === 'ADMIN') return;
  throw new AppError(
    'Only the note owner, a teacher, or an admin can delete this note',
    403,
    'NOTE_DELETE_DENIED',
  );
}

export async function getNotesMeta() {
  const [departments, courses, tagRows] = await Promise.all([
    prisma.department.findMany({ orderBy: { code: 'asc' } }),
    prisma.course.findMany({
      include: { department: { select: { id: true, code: true, name: true } } },
      orderBy: { code: 'asc' },
    }),
    prisma.note.findMany({ select: { tags: true }, take: 200, orderBy: { createdAt: 'desc' } }),
  ]);

  const tagCounts = new Map<string, number>();
  for (const row of tagRows) {
    for (const tag of row.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  const tags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25)
    .map(([name]) => name);

  return { departments, courses, tags };
}

export async function listNotes(user: AuthUser, query: ListNotesQuery) {
  const where: Prisma.NoteWhereInput = {};

  if (query.courseId) where.courseId = query.courseId;
  if (query.departmentId) where.departmentId = query.departmentId;
  if (query.semester) where.semester = query.semester;
  if (query.tag) where.tags = { has: query.tag.trim().toLowerCase() };
  if (query.bookmarked) {
    where.bookmarks = { some: { userId: user.id } };
  }
  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
      { subject: { contains: query.search, mode: 'insensitive' } },
      { course: { name: { contains: query.search, mode: 'insensitive' } } },
      { course: { code: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  let orderBy: Prisma.NoteOrderByWithRelationInput[];
  if (query.sort === 'most_downloaded') {
    orderBy = [{ downloadCount: 'desc' }, { createdAt: 'desc' }];
  } else if (query.sort === 'top_rated') {
    orderBy = [{ averageRating: 'desc' }, { ratingCount: 'desc' }, { createdAt: 'desc' }];
  } else {
    orderBy = [{ createdAt: 'desc' }];
  }

  const skip = (query.page - 1) * query.limit;

  const [total, items] = await Promise.all([
    prisma.note.count({ where }),
    prisma.note.findMany({
      where,
      orderBy,
      skip,
      take: query.limit,
      include: {
        course: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        author: { select: { id: true, name: true, role: true } },
        bookmarks: { where: { userId: user.id }, select: { id: true } },
        ratings: { where: { userId: user.id }, select: { rating: true } },
        _count: { select: { reports: { where: { status: 'OPEN' } } } },
      },
    }),
  ]);

  return {
    items: items.map((n) => ({
      id: n.id,
      title: n.title,
      description: n.description,
      subject: n.subject,
      semester: n.semester,
      tags: n.tags,
      courseId: n.courseId,
      departmentId: n.departmentId,
      authorId: n.authorId,
      fileName: n.fileName,
      fileMimeType: n.fileMimeType,
      fileSize: n.fileSize,
      downloadCount: n.downloadCount,
      averageRating: n.averageRating,
      ratingCount: n.ratingCount,
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
      course: n.course,
      department: n.department,
      author: n.author,
      isBookmarked: n.bookmarks.length > 0,
      myRating: n.ratings[0]?.rating ?? null,
      openReportCount: user.role === 'STUDENT' ? 0 : n._count.reports,
      canEdit: n.authorId === user.id || user.role === 'ADMIN',
      canDelete: n.authorId === user.id || user.role === 'TEACHER' || user.role === 'ADMIN',
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function createNote(
  user: AuthUser,
  input: CreateNoteInput,
  file?: Express.Multer.File,
) {
  if (!file) {
    throw new AppError(
      'A note file is required (PDF, DOC/DOCX, PPT/PPTX, or image)',
      400,
      'FILE_REQUIRED',
    );
  }

  const course = await prisma.course.findUnique({
    where: { id: input.courseId },
    select: { id: true, departmentId: true },
  });

  if (!course) {
    throw new AppError('Selected course not found', 404, 'COURSE_NOT_FOUND');
  }

  const stored = await persistUploadedFile(file, NOTE_UPLOAD_POLICY);

  const note = await prisma.note.create({
    data: {
      title: input.title,
      description: input.description?.trim() || null,
      subject: input.subject,
      semester: input.semester,
      tags: normalizeTags(input.tags),
      courseId: course.id,
      departmentId: course.departmentId,
      authorId: user.id,
      fileUrl: stored.url,
      fileName: stored.name,
      fileMimeType: stored.mimeType,
      fileSize: stored.size,
    },
    include: {
      course: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      author: { select: { id: true, name: true, role: true } },
    },
  });

  return {
    ...note,
    isBookmarked: false,
    myRating: null,
    openReportCount: 0,
    canEdit: true,
    canDelete: true,
  };
}

export async function updateNote(user: AuthUser, id: string, input: UpdateNoteInput) {
  const existing = await prisma.note.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Note not found', 404, 'NOT_FOUND');
  }

  assertCanEditNote(user, existing);

  let nextDepartmentId = existing.departmentId;
  if (input.courseId && input.courseId !== existing.courseId) {
    const course = await prisma.course.findUnique({
      where: { id: input.courseId },
      select: { id: true, departmentId: true },
    });
    if (!course) {
      throw new AppError('Selected course not found', 404, 'COURSE_NOT_FOUND');
    }
    nextDepartmentId = course.departmentId;
  }

  return prisma.note.update({
    where: { id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined
        ? { description: input.description?.trim() || null }
        : {}),
      ...(input.courseId !== undefined
        ? { courseId: input.courseId, departmentId: nextDepartmentId }
        : {}),
      ...(input.subject !== undefined ? { subject: input.subject } : {}),
      ...(input.semester !== undefined ? { semester: input.semester } : {}),
      ...(input.tags !== undefined ? { tags: normalizeTags(input.tags) } : {}),
    },
    include: {
      course: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      author: { select: { id: true, name: true, role: true } },
    },
  });
}

export async function deleteNote(user: AuthUser, id: string) {
  const existing = await prisma.note.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Note not found', 404, 'NOT_FOUND');
  }

  assertCanDeleteNote(user, existing);

  await prisma.note.delete({ where: { id } });
  await removeStoredFile(existing.fileUrl);

  return { id };
}

export async function getNoteDownloadMeta(id: string) {
  const existing = await prisma.note.findUnique({
    where: { id },
    select: { id: true, fileUrl: true, fileName: true, fileMimeType: true },
  });
  if (!existing) {
    throw new AppError('Note not found', 404, 'NOT_FOUND');
  }

  await prisma.note.update({
    where: { id },
    data: { downloadCount: { increment: 1 } },
  });

  return {
    url: existing.fileUrl,
    name: existing.fileName,
    mimeType: existing.fileMimeType,
  };
}

export async function rateNote(user: AuthUser, id: string, rating: number) {
  const existing = await prisma.note.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new AppError('Note not found', 404, 'NOT_FOUND');
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.noteRating.upsert({
      where: { noteId_userId: { noteId: id, userId: user.id } },
      create: { noteId: id, userId: user.id, rating },
      update: { rating },
    });

    const allRatings = await tx.noteRating.findMany({
      where: { noteId: id },
      select: { rating: true },
    });
    const stats = computeAverageRating(allRatings.map((r) => r.rating));

    return tx.note.update({
      where: { id },
      data: stats,
      select: { id: true, averageRating: true, ratingCount: true },
    });
  });

  return { ...updated, myRating: rating };
}

export async function toggleBookmark(user: AuthUser, id: string) {
  const existing = await prisma.note.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new AppError('Note not found', 404, 'NOT_FOUND');
  }

  const bookmark = await prisma.noteBookmark.findUnique({
    where: { noteId_userId: { noteId: id, userId: user.id } },
  });

  if (bookmark) {
    await prisma.noteBookmark.delete({ where: { id: bookmark.id } });
    return { noteId: id, bookmarked: false };
  }

  await prisma.noteBookmark.create({ data: { noteId: id, userId: user.id } });
  return { noteId: id, bookmarked: true };
}

export async function reportNote(user: AuthUser, id: string, input: ReportNoteInput) {
  const existing = await prisma.note.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    throw new AppError('Note not found', 404, 'NOT_FOUND');
  }

  const duplicate = await prisma.noteReport.findFirst({
    where: { noteId: id, reporterId: user.id, status: 'OPEN' },
  });
  if (duplicate) {
    throw new AppError('You already have an open report for this note', 409, 'DUPLICATE_REPORT');
  }

  return prisma.noteReport.create({
    data: {
      noteId: id,
      reporterId: user.id,
      reason: input.reason,
    },
  });
}

export async function listNoteReports() {
  return prisma.noteReport.findMany({
    include: {
      note: {
        select: {
          id: true,
          title: true,
          subject: true,
          fileName: true,
          course: { select: { code: true, name: true } },
          author: { select: { id: true, name: true, email: true } },
        },
      },
      reporter: { select: { id: true, name: true, email: true, role: true } },
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    take: 100,
  });
}

export async function resolveNoteReport(reportId: string, input: ResolveReportInput) {
  const report = await prisma.noteReport.findUnique({ where: { id: reportId } });
  if (!report) {
    throw new AppError('Report not found', 404, 'NOT_FOUND');
  }

  return prisma.noteReport.update({
    where: { id: reportId },
    data: { status: input.status },
  });
}
