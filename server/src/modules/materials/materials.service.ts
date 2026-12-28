import type { MaterialType } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  MATERIAL_UPLOAD_POLICY,
  persistUploadedFile,
  removeStoredFile,
  resolveSafeLocalPath,
} from '../../utils/storage.util.js';

type Actor = Pick<AuthUser, 'id' | 'role'>;

function assertSafeFilename(filename: string) {
  if (!filename || /[\\/\0]|\.\./.test(filename)) {
    throw new AppError('Unsafe filename detected', 400);
  }
}

async function assertCourseAccess(actor: Actor, courseId: string, requireManage = false) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { id: true, code: true, name: true, teacherId: true },
  });
  if (!course) {
    throw new AppError('Course not found', 404);
  }

  if (actor.role === 'ADMIN') return course;

  if (actor.role === 'TEACHER') {
    if (course.teacherId !== actor.id) {
      throw new AppError('You do not teach this course', 403);
    }
    return course;
  }

  if (requireManage) {
    throw new AppError('Only teachers or admins can manage course materials', 403);
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: { studentId_courseId: { studentId: actor.id, courseId } },
    select: { id: true },
  });
  if (!enrollment) {
    throw new AppError('You are not enrolled in this course', 403);
  }
  return course;
}

export async function listMaterials(
  actor: Actor,
  courseId: string,
  query: { q?: string; type?: MaterialType; unit?: string; includeDrafts?: boolean },
) {
  await assertCourseAccess(actor, courseId, false);

  const now = new Date();
  const isManager = actor.role === 'TEACHER' || actor.role === 'ADMIN';

  const where: Record<string, unknown> = { courseId };
  if (!isManager || !query.includeDrafts) {
    if (!isManager) {
      where.isDraft = false;
      where.OR = [{ publishAt: null }, { publishAt: { lte: now } }];
    }
  }
  if (query.type) where.type = query.type;
  if (query.unit) where.unit = query.unit;
  if (query.q) {
    where.AND = [
      {
        OR: [
          { title: { contains: query.q, mode: 'insensitive' } },
          { description: { contains: query.q, mode: 'insensitive' } },
          { unit: { contains: query.q, mode: 'insensitive' } },
        ],
      },
    ];
  }

  let lastVisitedAt: Date | null = null;
  if (actor.role === 'STUDENT') {
    const visit = await prisma.courseMaterialVisit.findUnique({
      where: { courseId_studentId: { courseId, studentId: actor.id } },
      select: { lastVisitedAt: true },
    });
    lastVisitedAt = visit?.lastVisitedAt ?? null;
    await prisma.courseMaterialVisit.upsert({
      where: { courseId_studentId: { courseId, studentId: actor.id } },
      create: { courseId, studentId: actor.id, lastVisitedAt: now },
      update: { lastVisitedAt: now },
    });
  }

  const materials = await prisma.courseMaterial.findMany({
    where,
    orderBy: [{ unit: 'asc' }, { orderIndex: 'asc' }, { createdAt: 'desc' }],
    include: {
      teacher: { select: { id: true, name: true } },
    },
  });

  return materials.map((m) => ({
    ...m,
    isNew: actor.role === 'STUDENT' ? lastVisitedAt === null || m.createdAt > lastVisitedAt : false,
  }));
}

export async function createMaterial(
  actor: Actor,
  input: {
    courseId: string;
    title: string;
    description?: string;
    unit: string;
    tags: string[];
    type: MaterialType;
    linkUrl?: string;
    content?: string;
    isDraft?: boolean;
    publishAt?: string;
  },
  file?: Express.Multer.File,
) {
  await assertCourseAccess(actor, input.courseId, true);

  let fileUrl: string | null = null;
  let fileName: string | null = null;
  let fileMimeType: string | null = null;
  let fileSize: number | null = null;

  if (input.type === 'FILE') {
    if (!file) {
      throw new AppError('File is required for FILE material type', 400);
    }
    assertSafeFilename(file.originalname);
    const stored = await persistUploadedFile(file, MATERIAL_UPLOAD_POLICY);
    fileUrl = stored.url;
    fileName = stored.name;
    fileMimeType = stored.mimeType;
    fileSize = stored.size;
  } else if (input.type === 'LINK' && !input.linkUrl) {
    throw new AppError('linkUrl is required for LINK material type', 400);
  } else if (input.type === 'NOTE' && !input.content) {
    throw new AppError('content is required for NOTE material type', 400);
  }

  const maxOrder = await prisma.courseMaterial.aggregate({
    where: { courseId: input.courseId, unit: input.unit },
    _max: { orderIndex: true },
  });

  return prisma.courseMaterial.create({
    data: {
      courseId: input.courseId,
      teacherId: actor.id,
      title: input.title,
      description: input.description ?? null,
      unit: input.unit,
      tags: input.tags,
      type: input.type,
      fileUrl,
      fileName,
      fileMimeType,
      fileSize,
      linkUrl: input.linkUrl || null,
      content: input.content || null,
      orderIndex: (maxOrder._max.orderIndex ?? -1) + 1,
      isDraft: input.isDraft ?? false,
      publishAt: input.publishAt ? new Date(input.publishAt) : null,
    },
    include: { teacher: { select: { id: true, name: true } } },
  });
}

export async function updateMaterial(
  actor: Actor,
  id: string,
  input: {
    title?: string;
    description?: string;
    unit?: string;
    tags?: string[];
    linkUrl?: string;
    content?: string;
    isDraft?: boolean;
    publishAt?: string | null;
  },
  file?: Express.Multer.File,
) {
  const existing = await prisma.courseMaterial.findUnique({ where: { id } });
  if (!existing) throw new AppError('Material not found', 404);

  await assertCourseAccess(actor, existing.courseId, true);

  let fileData: {
    fileUrl?: string;
    fileName?: string;
    fileMimeType?: string;
    fileSize?: number;
  } = {};

  if (file) {
    assertSafeFilename(file.originalname);
    const stored = await persistUploadedFile(file, MATERIAL_UPLOAD_POLICY);
    if (existing.fileUrl) {
      await removeStoredFile(existing.fileUrl).catch(() => undefined);
    }
    fileData = {
      fileUrl: stored.url,
      fileName: stored.name,
      fileMimeType: stored.mimeType,
      fileSize: stored.size,
    };
  }

  return prisma.courseMaterial.update({
    where: { id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.unit !== undefined ? { unit: input.unit } : {}),
      ...(input.tags !== undefined ? { tags: input.tags } : {}),
      ...(input.linkUrl !== undefined ? { linkUrl: input.linkUrl || null } : {}),
      ...(input.content !== undefined ? { content: input.content || null } : {}),
      ...(input.isDraft !== undefined ? { isDraft: input.isDraft } : {}),
      ...(input.publishAt !== undefined
        ? { publishAt: input.publishAt ? new Date(input.publishAt) : null }
        : {}),
      ...fileData,
    },
    include: { teacher: { select: { id: true, name: true } } },
  });
}

export async function reorderMaterials(actor: Actor, courseId: string, orderedIds: string[]) {
  await assertCourseAccess(actor, courseId, true);

  await prisma.$transaction(
    orderedIds.map((id, index) =>
      prisma.courseMaterial.updateMany({
        where: { id, courseId },
        data: { orderIndex: index },
      }),
    ),
  );
  return { reordered: orderedIds.length };
}

export async function deleteMaterial(actor: Actor, id: string) {
  const existing = await prisma.courseMaterial.findUnique({ where: { id } });
  if (!existing) throw new AppError('Material not found', 404);

  await assertCourseAccess(actor, existing.courseId, true);

  if (existing.fileUrl) {
    await removeStoredFile(existing.fileUrl).catch(() => undefined);
  }
  await prisma.courseMaterial.delete({ where: { id } });
  return { deleted: true };
}

export async function recordView(actor: Actor, id: string) {
  const material = await prisma.courseMaterial.findUnique({ where: { id } });
  if (!material) throw new AppError('Material not found', 404);
  await assertCourseAccess(actor, material.courseId, false);

  return prisma.courseMaterial.update({
    where: { id },
    data: { viewCount: { increment: 1 } },
    select: { id: true, viewCount: true, downloadCount: true },
  });
}

export async function getMaterialFile(actor: Actor, id: string) {
  const material = await prisma.courseMaterial.findUnique({ where: { id } });
  if (!material) throw new AppError('Material not found', 404);
  await assertCourseAccess(actor, material.courseId, false);

  if (actor.role === 'STUDENT' && material.isDraft) {
    throw new AppError('Material is not published', 403);
  }
  if (!material.fileUrl) {
    throw new AppError('No file attached to this material', 404);
  }

  await prisma.courseMaterial.update({
    where: { id },
    data: { downloadCount: { increment: 1 } },
  });

  const localPath = resolveSafeLocalPath(material.fileUrl);
  if (!localPath) {
    throw new AppError('Stored file not found', 404);
  }
  return {
    localPath,
    fileName: material.fileName ?? 'material',
    mimeType: material.fileMimeType ?? 'application/octet-stream',
  };
}
