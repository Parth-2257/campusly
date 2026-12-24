import {
  LostFoundClaimStatus,
  LostFoundStatus,
  Prisma,
  Role,
} from '@prisma/client';
import { prisma } from '../../config/db.js';
import { emitUserNotification } from '../../config/socket.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  LOST_FOUND_IMAGE_POLICY,
  persistUploadedFile,
  removeStoredFile,
} from '../../utils/storage.util.js';
import type {
  CreateClaimInput,
  CreateLostFoundInput,
  ListLostFoundQuery,
  ReportLostFoundInput,
  ResolveLostFoundReportInput,
  ReviewClaimInput,
  UpdateLostFoundInput,
} from './lostfound.validation.js';

/**
 * Public poster projection — deliberately excludes email, phone, and identifiers.
 */
export const publicPosterSelect = {
  id: true,
  name: true,
  role: true,
  avatarUrl: true,
  department: { select: { id: true, code: true, name: true } },
} satisfies Prisma.UserSelect;

export function getConfiguredExpiryDays(overrideDays?: number): number {
  if (overrideDays && Number.isFinite(overrideDays)) {
    return Math.min(90, Math.max(1, Math.floor(overrideDays)));
  }
  const envDays = Number(process.env.LOST_FOUND_EXPIRY_DAYS);
  if (Number.isFinite(envDays) && envDays >= 1) {
    return Math.min(365, Math.floor(envDays));
  }
  return 30;
}

export function computeExpiryDate(from: Date, expiryDays?: number): Date {
  const days = getConfiguredExpiryDays(expiryDays);
  return new Date(from.getTime() + days * 24 * 60 * 60 * 1000);
}

export async function archiveExpiredItems(): Promise<number> {
  const result = await prisma.lostFoundItem.updateMany({
    where: {
      status: LostFoundStatus.OPEN,
      expiresAt: { lte: new Date() },
    },
    data: { status: LostFoundStatus.ARCHIVED },
  });
  return result.count;
}

export function assertCanModifyItem(
  actor: Pick<AuthUser, 'id' | 'role'>,
  item: { posterId: string },
): void {
  if (actor.role === Role.ADMIN || item.posterId === actor.id) return;
  throw new AppError(
    'Only the post author or an admin can modify this item',
    403,
    'FORBIDDEN',
  );
}

function serializeItem(
  item: {
    id: string;
    type: string;
    title: string;
    description: string;
    category: string;
    location: string;
    itemDate: Date;
    status: LostFoundStatus;
    expiresAt: Date;
    resolvedAt: Date | null;
    posterId: string;
    createdAt: Date;
    updatedAt: Date;
    poster: {
      id: string;
      name: string;
      role: Role;
      avatarUrl: string | null;
      department: { id: string; code: string; name: string } | null;
    };
    photos: Array<{ id: string; name: string; mimeType: string; size: number; sortOrder: number }>;
    claims?: Array<{
      id: string;
      claimantId: string;
      status: LostFoundClaimStatus;
      message: string;
      reviewerNote: string | null;
      createdAt: Date;
    }>;
    _count?: { claims: number; reports: number };
  },
  actor: AuthUser,
) {
  const myClaim = item.claims?.find((c) => c.claimantId === actor.id) ?? null;
  const isOwner = item.posterId === actor.id;

  return {
    id: item.id,
    type: item.type,
    title: item.title,
    description: item.description,
    category: item.category,
    location: item.location,
    itemDate: item.itemDate,
    status: item.status,
    expiresAt: item.expiresAt,
    resolvedAt: item.resolvedAt,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    poster: item.poster,
    isOwner,
    canModerate: isOwner || actor.role === Role.ADMIN,
    photos: item.photos.map((p) => ({
      id: p.id,
      name: p.name,
      mimeType: p.mimeType,
      size: p.size,
      url: `/api/v1/lostfound/${item.id}/photos/${p.id}`,
    })),
    claimCount: item._count?.claims ?? item.claims?.length ?? 0,
    reportCount: actor.role === Role.ADMIN ? (item._count?.reports ?? 0) : undefined,
    myClaim: myClaim
      ? {
          id: myClaim.id,
          status: myClaim.status,
          message: myClaim.message,
          reviewerNote: myClaim.reviewerNote,
          createdAt: myClaim.createdAt,
        }
      : null,
  };
}

export async function getLostFoundMeta() {
  await archiveExpiredItems();

  const items = await prisma.lostFoundItem.findMany({
    select: { category: true, location: true },
    take: 500,
  });

  const categories = Array.from(new Set(items.map((i) => i.category))).sort();
  const locations = Array.from(new Set(items.map((i) => i.location))).sort();

  return {
    categories,
    locations,
    defaultExpiryDays: getConfiguredExpiryDays(),
  };
}

export async function listLostFoundItems(actor: AuthUser, query: ListLostFoundQuery) {
  await archiveExpiredItems();

  const where: Prisma.LostFoundItemWhereInput = {};
  if (query.type) where.type = query.type;
  if (query.status) where.status = query.status;
  if (query.category) where.category = { equals: query.category, mode: 'insensitive' };
  if (query.location) where.location = { contains: query.location, mode: 'insensitive' };
  if (query.mineOnly) where.posterId = actor.id;

  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
      { category: { contains: query.search, mode: 'insensitive' } },
      { location: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  if (query.dateFrom || query.dateTo) {
    where.itemDate = {
      ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
      ...(query.dateTo ? { lte: new Date(`${query.dateTo}T23:59:59.999Z`) } : {}),
    };
  }

  const skip = (query.page - 1) * query.limit;

  const [total, items] = await Promise.all([
    prisma.lostFoundItem.count({ where }),
    prisma.lostFoundItem.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: [{ createdAt: 'desc' }],
      include: {
        poster: { select: publicPosterSelect },
        photos: {
          orderBy: { sortOrder: 'asc' },
          select: { id: true, name: true, mimeType: true, size: true, sortOrder: true },
        },
        claims: {
          where: { claimantId: actor.id },
          select: {
            id: true,
            claimantId: true,
            status: true,
            message: true,
            reviewerNote: true,
            createdAt: true,
          },
        },
        _count: { select: { claims: true, reports: true } },
      },
    }),
  ]);

  return {
    items: items.map((item) => serializeItem(item, actor)),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getLostFoundDetail(actor: AuthUser, itemId: string) {
  await archiveExpiredItems();

  const item = await prisma.lostFoundItem.findUnique({
    where: { id: itemId },
    include: {
      poster: { select: publicPosterSelect },
      photos: {
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true, mimeType: true, size: true, sortOrder: true },
      },
      claims: {
        where: { claimantId: actor.id },
        select: {
          id: true,
          claimantId: true,
          status: true,
          message: true,
          reviewerNote: true,
          createdAt: true,
        },
      },
      _count: { select: { claims: true, reports: true } },
    },
  });

  if (!item) {
    throw new AppError('Lost & Found post not found', 404, 'ITEM_NOT_FOUND');
  }

  return serializeItem(item, actor);
}

export async function getLostFoundPhoto(itemId: string, photoId: string) {
  const photo = await prisma.lostFoundPhoto.findUnique({
    where: { id: photoId },
    select: { itemId: true, url: true, name: true, mimeType: true },
  });
  if (!photo || photo.itemId !== itemId) {
    throw new AppError('Photo not found', 404, 'PHOTO_NOT_FOUND');
  }
  return photo;
}

export async function createLostFoundItem(
  actor: AuthUser,
  input: CreateLostFoundInput,
  files: Express.Multer.File[] = [],
) {
  if (files.length > 3) {
    throw new AppError('Maximum 3 photos allowed per post', 400, 'TOO_MANY_FILES');
  }

  const storedPhotos = [];
  try {
    for (const file of files) {
      storedPhotos.push(await persistUploadedFile(file, LOST_FOUND_IMAGE_POLICY));
    }

    const expiresAt = computeExpiryDate(new Date(), input.expiryDays);

    const created = await prisma.lostFoundItem.create({
      data: {
        type: input.type,
        title: input.title,
        description: input.description,
        category: input.category,
        location: input.location,
        itemDate: input.itemDate,
        expiresAt,
        posterId: actor.id,
        photos: {
          create: storedPhotos.map((p, idx) => ({
            url: p.url,
            name: p.name,
            mimeType: p.mimeType,
            size: p.size,
            sortOrder: idx,
          })),
        },
      },
      include: {
        poster: { select: publicPosterSelect },
        photos: {
          orderBy: { sortOrder: 'asc' },
          select: { id: true, name: true, mimeType: true, size: true, sortOrder: true },
        },
        _count: { select: { claims: true, reports: true } },
      },
    });

    return serializeItem(created, actor);
  } catch (err) {
    for (const p of storedPhotos) {
      await removeStoredFile(p.url);
    }
    throw err;
  }
}

export async function updateLostFoundItem(
  actor: AuthUser,
  itemId: string,
  input: UpdateLostFoundInput,
) {
  const existing = await prisma.lostFoundItem.findUnique({ where: { id: itemId } });
  if (!existing) {
    throw new AppError('Lost & Found post not found', 404, 'ITEM_NOT_FOUND');
  }
  assertCanModifyItem(actor, existing);

  const nextStatus = input.status;
  const resolvedAt =
    nextStatus === LostFoundStatus.RESOLVED
      ? existing.resolvedAt ?? new Date()
      : nextStatus === LostFoundStatus.OPEN
        ? null
        : existing.resolvedAt;

  const updated = await prisma.lostFoundItem.update({
    where: { id: itemId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.itemDate !== undefined ? { itemDate: input.itemDate } : {}),
      ...(nextStatus !== undefined ? { status: nextStatus, resolvedAt } : {}),
    },
    include: {
      poster: { select: publicPosterSelect },
      photos: {
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true, mimeType: true, size: true, sortOrder: true },
      },
      _count: { select: { claims: true, reports: true } },
    },
  });

  return serializeItem(updated, actor);
}

export async function deleteLostFoundItem(actor: AuthUser, itemId: string) {
  const existing = await prisma.lostFoundItem.findUnique({
    where: { id: itemId },
    include: { photos: { select: { url: true } } },
  });
  if (!existing) {
    throw new AppError('Lost & Found post not found', 404, 'ITEM_NOT_FOUND');
  }
  assertCanModifyItem(actor, existing);

  await prisma.lostFoundItem.delete({ where: { id: itemId } });

  for (const photo of existing.photos) {
    await removeStoredFile(photo.url);
  }

  return { id: itemId, deleted: true };
}

export async function submitClaim(
  actor: AuthUser,
  itemId: string,
  input: CreateClaimInput,
) {
  await archiveExpiredItems();

  const item = await prisma.lostFoundItem.findUnique({
    where: { id: itemId },
    select: { id: true, title: true, status: true, posterId: true },
  });
  if (!item) {
    throw new AppError('Lost & Found post not found', 404, 'ITEM_NOT_FOUND');
  }
  if (item.posterId === actor.id) {
    throw new AppError('You cannot submit a claim on your own post', 400, 'CANNOT_CLAIM_OWN_ITEM');
  }
  if (item.status !== LostFoundStatus.OPEN) {
    throw new AppError('Claims can only be submitted on OPEN posts', 400, 'ITEM_NOT_OPEN');
  }

  const existing = await prisma.lostFoundClaim.findUnique({
    where: { itemId_claimantId: { itemId, claimantId: actor.id } },
  });
  if (existing && existing.status !== LostFoundClaimStatus.REJECTED) {
    throw new AppError('You have already submitted a claim for this item', 409, 'CLAIM_EXISTS');
  }

  const claim = await prisma.lostFoundClaim.upsert({
    where: { itemId_claimantId: { itemId, claimantId: actor.id } },
    update: {
      message: input.message,
      contactNote: input.contactNote ?? null,
      status: LostFoundClaimStatus.PENDING,
      reviewerNote: null,
      reviewedAt: null,
    },
    create: {
      itemId,
      claimantId: actor.id,
      message: input.message,
      contactNote: input.contactNote ?? null,
    },
    include: {
      claimant: { select: publicPosterSelect },
    },
  });

  emitUserNotification(item.posterId, 'lostfound:claim:created', {
    itemId: item.id,
    itemTitle: item.title,
    claimId: claim.id,
    claimantName: claim.claimant.name,
  });

  return claim;
}

export async function listItemClaims(actor: AuthUser, itemId: string) {
  const item = await prisma.lostFoundItem.findUnique({
    where: { id: itemId },
    select: { id: true, posterId: true },
  });
  if (!item) {
    throw new AppError('Lost & Found post not found', 404, 'ITEM_NOT_FOUND');
  }
  assertCanModifyItem(actor, item);

  return prisma.lostFoundClaim.findMany({
    where: { itemId },
    orderBy: [{ createdAt: 'desc' }],
    include: {
      claimant: { select: publicPosterSelect },
    },
  });
}

export async function listMyClaims(actor: AuthUser) {
  return prisma.lostFoundClaim.findMany({
    where: { claimantId: actor.id },
    orderBy: [{ createdAt: 'desc' }],
    include: {
      item: {
        select: {
          id: true,
          type: true,
          title: true,
          category: true,
          location: true,
          status: true,
          poster: { select: publicPosterSelect },
        },
      },
    },
  });
}

export async function reviewClaim(
  actor: AuthUser,
  itemId: string,
  claimId: string,
  input: ReviewClaimInput,
) {
  const item = await prisma.lostFoundItem.findUnique({
    where: { id: itemId },
    select: { id: true, title: true, posterId: true, status: true },
  });
  if (!item) {
    throw new AppError('Lost & Found post not found', 404, 'ITEM_NOT_FOUND');
  }
  assertCanModifyItem(actor, item);

  const claim = await prisma.lostFoundClaim.findUnique({
    where: { id: claimId },
  });
  if (!claim || claim.itemId !== itemId) {
    throw new AppError('Claim request not found', 404, 'CLAIM_NOT_FOUND');
  }

  const now = new Date();
  const updatedClaim = await prisma.$transaction(async (tx) => {
    const updated = await tx.lostFoundClaim.update({
      where: { id: claimId },
      data: {
        status: input.status,
        reviewerNote: input.reviewerNote ?? null,
        reviewedAt: now,
      },
      include: {
        claimant: { select: publicPosterSelect },
      },
    });

    if (input.status === LostFoundClaimStatus.APPROVED) {
      await tx.lostFoundClaim.updateMany({
        where: {
          itemId,
          id: { not: claimId },
          status: LostFoundClaimStatus.PENDING,
        },
        data: {
          status: LostFoundClaimStatus.REJECTED,
          reviewerNote: 'Another claim was approved for this item.',
          reviewedAt: now,
        },
      });

      await tx.lostFoundItem.update({
        where: { id: itemId },
        data: {
          status: LostFoundStatus.RESOLVED,
          resolvedAt: now,
        },
      });
    }

    return updated;
  });

  emitUserNotification(claim.claimantId, 'lostfound:claim:updated', {
    itemId: item.id,
    itemTitle: item.title,
    claimId: updatedClaim.id,
    status: updatedClaim.status,
  });

  return updatedClaim;
}

export async function reportLostFoundItem(
  actor: AuthUser,
  itemId: string,
  input: ReportLostFoundInput,
) {
  const item = await prisma.lostFoundItem.findUnique({
    where: { id: itemId },
    select: { id: true, posterId: true },
  });
  if (!item) {
    throw new AppError('Lost & Found post not found', 404, 'ITEM_NOT_FOUND');
  }
  if (item.posterId === actor.id) {
    throw new AppError('You cannot report your own post', 400, 'CANNOT_REPORT_OWN_POST');
  }

  return prisma.lostFoundReport.create({
    data: {
      itemId,
      reporterId: actor.id,
      reason: input.reason,
    },
  });
}

export async function listLostFoundReports() {
  return prisma.lostFoundReport.findMany({
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    include: {
      reporter: { select: { id: true, name: true, email: true, role: true } },
      item: {
        select: {
          id: true,
          type: true,
          title: true,
          status: true,
          location: true,
          poster: { select: publicPosterSelect },
        },
      },
    },
  });
}

export async function resolveLostFoundReport(
  reportId: string,
  input: ResolveLostFoundReportInput,
) {
  const report = await prisma.lostFoundReport.findUnique({ where: { id: reportId } });
  if (!report) {
    throw new AppError('Report not found', 404, 'REPORT_NOT_FOUND');
  }

  return prisma.lostFoundReport.update({
    where: { id: reportId },
    data: { status: input.status },
  });
}
