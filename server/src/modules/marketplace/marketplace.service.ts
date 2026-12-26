import {
  MarketplaceCategory,
  MarketplaceCondition,
  MarketplaceInterestStatus,
  MarketplaceListingStatus,
  MarketplaceReportStatus,
  MarketplaceReportTargetType,
  Prisma,
} from '@prisma/client';
import { prisma } from '../../config/db.js';
import { emitUserNotification } from '../../config/socket.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  MARKETPLACE_IMAGE_POLICY,
  persistUploadedFile,
  removeStoredFile,
} from '../../utils/storage.util.js';
import { createOrGetDirectConversation } from '../chat/chat.service.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CreateBanInput,
  CreateInterestInput,
  CreateListingInput,
  CreateRatingInput,
  CreateReportInput,
  ListListingsQuery,
  ResolveReportInput,
  UpdateInterestInput,
  UpdateListingInput,
} from './marketplace.validation.js';

export const PROHIBITED_CATEGORIES = [
  'Weapons & Ammunition',
  'Alcohol, Tobacco & Vapes',
  'Illegal Drugs & Prescription Medicines',
  'Stolen or Counterfeit Goods',
  'Exam Papers & Academic Cheating Services',
  'Live Animals',
] as const;

const PROHIBITED_KEYWORD_REGEX =
  /\b(weapon|firearm|gun|knife|ammo|marijuana|weed|cocaine|heroin|mdma|vape|e-?cig|cigarette|tobacco|alcohol|liquor|vodka|whisky|beer|stolen|counterfeit|fake id|exam leak|question paper leak|answer key leak)\b/i;

export const CAMPUS_PICKUP_LOCATIONS = [
  'Main Gate',
  'Central Library Steps',
  'Student Activity Centre',
  'Academic Block A Lobby',
  'Hostel A Reception',
  'Hostel B Reception',
  'Canteen Courtyard',
  'Sports Complex',
] as const;

export function getListingExpiryDays(): number {
  const raw = Number(process.env.MARKETPLACE_LISTING_EXPIRY_DAYS ?? 30);
  return Number.isFinite(raw) && raw > 0 ? raw : 30;
}

export function getMaxListingsPerDay(): number {
  const raw = Number(process.env.MARKETPLACE_MAX_LISTINGS_PER_DAY ?? 5);
  return Number.isFinite(raw) && raw > 0 ? raw : 5;
}

const publicSellerSelect = {
  id: true,
  name: true,
  avatarUrl: true,
  role: true,
  department: { select: { id: true, code: true, name: true } },
} satisfies Prisma.UserSelect;

const listingInclude = {
  seller: { select: publicSellerSelect },
  buyer: { select: publicSellerSelect },
  photos: {
    orderBy: { sortOrder: 'asc' as const },
    select: { id: true, name: true, mimeType: true, size: true, sortOrder: true },
  },
  rating: {
    select: { id: true, rating: true, review: true, createdAt: true, buyerId: true },
  },
  _count: { select: { interests: true, savedBy: true } },
} satisfies Prisma.MarketplaceListingInclude;

function assertNotProhibitedContent(title: string, description: string): void {
  const combined = `${title} ${description}`;
  if (PROHIBITED_KEYWORD_REGEX.test(combined)) {
    throw new AppError(
      'This listing appears to violate marketplace safety rules (prohibited item category).',
      400,
      'PROHIBITED_ITEM',
    );
  }
}

async function assertNotBanned(userId: string): Promise<void> {
  const ban = await prisma.marketplaceBan.findUnique({ where: { userId } });
  if (ban) {
    throw new AppError(
      `Your account is currently banned from the marketplace: ${ban.reason}`,
      403,
      'MARKETPLACE_BANNED',
    );
  }
}

async function getSellerRatingStatsMap(
  sellerIds: string[],
): Promise<Map<string, { average: number | null; count: number }>> {
  const map = new Map<string, { average: number | null; count: number }>();
  if (sellerIds.length === 0) return map;

  const grouped = await prisma.marketplaceRating.groupBy({
    by: ['sellerId'],
    where: { sellerId: { in: sellerIds } },
    _avg: { rating: true },
    _count: { rating: true },
  });

  for (const row of grouped) {
    map.set(row.sellerId, {
      average: row._avg.rating !== null ? Math.round(row._avg.rating * 10) / 10 : null,
      count: row._count.rating,
    });
  }
  return map;
}

function serializeListing<
  T extends {
    sellerId: string;
    seller: {
      id: string;
      name: string;
      avatarUrl: string | null;
      role: string;
      department: { id: string; code: string; name: string } | null;
    };
    photos: Array<{ id: string; name: string; mimeType: string; size: number; sortOrder: number }>;
  },
>(
  item: T,
  ratingMap: Map<string, { average: number | null; count: number }>,
  savedSet: Set<string>,
  id: string,
) {
  const stats = ratingMap.get(item.sellerId) ?? { average: null, count: 0 };
  return {
    ...item,
    isSaved: savedSet.has(id),
    seller: {
      ...item.seller,
      ratingAverage: stats.average,
      ratingCount: stats.count,
    },
    photos: item.photos.map((photo) => ({
      ...photo,
      url: `/api/v1/marketplace/${id}/photos/${photo.id}`,
    })),
  };
}

export async function expireOverdueListings(now = new Date()): Promise<{ expiredCount: number }> {
  const result = await prisma.marketplaceListing.updateMany({
    where: {
      status: { in: [MarketplaceListingStatus.ACTIVE, MarketplaceListingStatus.RESERVED] },
      expiresAt: { lte: now },
    },
    data: { status: MarketplaceListingStatus.EXPIRED },
  });
  return { expiredCount: result.count };
}

let marketplaceExpiryTimer: NodeJS.Timeout | null = null;
export function startMarketplaceExpiryCron(): void {
  if (marketplaceExpiryTimer || process.env.NODE_ENV === 'test' || process.env.VITEST) return;
  marketplaceExpiryTimer = setInterval(
    () => {
      void expireOverdueListings().catch((err) => {
        console.error('Marketplace expiry job error:', err);
      });
    },
    60 * 60 * 1000,
  );
}

export function getMeta() {
  return {
    categories: Object.values(MarketplaceCategory),
    conditions: Object.values(MarketplaceCondition),
    statuses: Object.values(MarketplaceListingStatus),
    pickupLocations: [...CAMPUS_PICKUP_LOCATIONS],
    prohibitedCategories: [...PROHIBITED_CATEGORIES],
    maxPhotos: 5,
    expiryDays: getListingExpiryDays(),
    maxListingsPerDay: getMaxListingsPerDay(),
  };
}

export async function listListings(actor: AuthUser, query: ListListingsQuery) {
  await expireOverdueListings();

  const isAdmin = actor.role === 'ADMIN';
  const where: Prisma.MarketplaceListingWhereInput = {};

  if (query.mineOnly) {
    where.sellerId = actor.id;
  } else if (!(isAdmin && query.includeHidden)) {
    where.status = query.status ?? MarketplaceListingStatus.ACTIVE;
    if (where.status === MarketplaceListingStatus.HIDDEN && !isAdmin) {
      where.status = MarketplaceListingStatus.ACTIVE;
    }
  } else if (query.status) {
    where.status = query.status;
  }

  if (query.category) where.category = query.category;
  if (query.condition) where.condition = query.condition;
  if (query.isFree === true) {
    where.isFree = true;
  } else if (query.isFree === false) {
    where.isFree = false;
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    where.price = {
      ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
    };
  }

  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
      { pickupLocation: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const orderBy: Prisma.MarketplaceListingOrderByWithRelationInput =
    query.sort === 'price_asc'
      ? { price: 'asc' }
      : query.sort === 'price_desc'
        ? { price: 'desc' }
        : { createdAt: 'desc' };

  const skip = (query.page - 1) * query.limit;

  const [items, total, savedRows] = await Promise.all([
    prisma.marketplaceListing.findMany({
      where,
      include: listingInclude,
      orderBy,
      skip,
      take: query.limit,
    }),
    prisma.marketplaceListing.count({ where }),
    prisma.marketplaceSavedItem.findMany({
      where: { userId: actor.id },
      select: { listingId: true },
    }),
  ]);

  const sellerIds = Array.from(new Set(items.map((item) => item.sellerId)));
  const ratingMap = await getSellerRatingStatsMap(sellerIds);
  const savedSet = new Set(savedRows.map((row) => row.listingId));

  return {
    items: items.map((item) => serializeListing(item, ratingMap, savedSet, item.id)),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getListingById(actor: AuthUser, id: string) {
  await expireOverdueListings();

  const item = await prisma.marketplaceListing.findUnique({
    where: { id },
    include: listingInclude,
  });

  if (!item) {
    throw new AppError('Listing not found', 404, 'LISTING_NOT_FOUND');
  }

  if (
    item.status === MarketplaceListingStatus.HIDDEN &&
    item.sellerId !== actor.id &&
    actor.role !== 'ADMIN'
  ) {
    throw new AppError('Listing is not available', 404, 'LISTING_NOT_FOUND');
  }

  const [ratingMap, saved] = await Promise.all([
    getSellerRatingStatsMap([item.sellerId]),
    prisma.marketplaceSavedItem.findUnique({
      where: { userId_listingId: { userId: actor.id, listingId: item.id } },
      select: { id: true },
    }),
  ]);

  const savedSet = new Set(saved ? [item.id] : []);
  const myInterest = await prisma.marketplaceInterest.findUnique({
    where: { listingId_buyerId: { listingId: item.id, buyerId: actor.id } },
  });

  return {
    ...serializeListing(item, ratingMap, savedSet, item.id),
    myInterest,
  };
}

export async function getListingPhoto(actor: AuthUser, listingId: string, photoId: string) {
  const photo = await prisma.marketplacePhoto.findFirst({
    where: { id: photoId, listingId },
    include: { listing: { select: { sellerId: true, status: true } } },
  });

  if (!photo) {
    throw new AppError('Photo not found', 404, 'PHOTO_NOT_FOUND');
  }

  if (
    photo.listing.status === MarketplaceListingStatus.HIDDEN &&
    photo.listing.sellerId !== actor.id &&
    actor.role !== 'ADMIN'
  ) {
    throw new AppError('Photo not found', 404, 'PHOTO_NOT_FOUND');
  }

  return photo;
}

export async function createListing(
  actor: AuthUser,
  input: CreateListingInput,
  files: Express.Multer.File[] = [],
) {
  await assertNotBanned(actor.id);
  assertNotProhibitedContent(input.title, input.description);

  if (files.length > 5) {
    throw new AppError('Maximum 5 photos allowed per listing.', 400, 'TOO_MANY_PHOTOS');
  }

  const maxPerDay = getMaxListingsPerDay();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recentCount = await prisma.marketplaceListing.count({
    where: {
      sellerId: actor.id,
      createdAt: { gte: since },
    },
  });

  if (recentCount >= maxPerDay && actor.role !== 'ADMIN') {
    throw new AppError(
      `Daily listing limit reached (${maxPerDay} listings per 24 hours). Please try again later.`,
      429,
      'RATE_LIMIT_EXCEEDED',
    );
  }

  const storedPhotos = [];
  for (const file of files) {
    const meta = await persistUploadedFile(file, MARKETPLACE_IMAGE_POLICY);
    storedPhotos.push(meta);
  }

  const expiresAt = new Date(Date.now() + getListingExpiryDays() * 24 * 60 * 60 * 1000);
  const isFree = Boolean(input.isFree);
  const price = isFree ? 0 : Number(input.price);

  const created = await prisma.marketplaceListing.create({
    data: {
      sellerId: actor.id,
      title: input.title,
      description: input.description,
      category: input.category,
      condition: input.condition,
      isFree,
      price,
      pickupLocation: input.pickupLocation,
      expiresAt,
      photos: {
        create: storedPhotos.map((photo, index) => ({
          url: photo.url,
          name: photo.name,
          mimeType: photo.mimeType,
          size: photo.size,
          sortOrder: index,
        })),
      },
    },
    include: listingInclude,
  });

  const ratingMap = await getSellerRatingStatsMap([actor.id]);
  return serializeListing(created, ratingMap, new Set(), created.id);
}

export async function updateListing(actor: AuthUser, id: string, input: UpdateListingInput) {
  const existing = await prisma.marketplaceListing.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Listing not found', 404, 'LISTING_NOT_FOUND');
  }

  const isOwner = existing.sellerId === actor.id;
  const isAdmin = actor.role === 'ADMIN';
  if (!isOwner && !isAdmin) {
    throw new AppError('Only the seller or an admin can edit this listing.', 403, 'FORBIDDEN');
  }

  if (existing.status === MarketplaceListingStatus.HIDDEN && !isAdmin) {
    throw new AppError('This listing has been hidden by an administrator.', 403, 'LISTING_HIDDEN');
  }

  if (input.title !== undefined || input.description !== undefined) {
    assertNotProhibitedContent(
      input.title ?? existing.title,
      input.description ?? existing.description,
    );
  }

  const nextIsFree = input.isFree !== undefined ? input.isFree : existing.isFree;
  const nextPrice = nextIsFree ? 0 : (input.price ?? existing.price);
  if (!nextIsFree && nextPrice <= 0) {
    throw new AppError(
      'Price must be greater than 0 unless the item is marked free.',
      400,
      'INVALID_PRICE',
    );
  }

  let buyerIdToSet: string | null | undefined = undefined;
  let soldAtToSet: Date | null | undefined = undefined;

  if (input.status === MarketplaceListingStatus.SOLD) {
    if (input.buyerId) {
      if (input.buyerId === existing.sellerId) {
        throw new AppError('Seller cannot be marked as the buyer.', 400, 'INVALID_BUYER');
      }
      const buyerExists = await prisma.user.findUnique({
        where: { id: input.buyerId },
        select: { id: true },
      });
      if (!buyerExists) {
        throw new AppError('Specified buyer not found.', 404, 'BUYER_NOT_FOUND');
      }
      buyerIdToSet = input.buyerId;
    }
    soldAtToSet = new Date();
  } else if (
    input.status === MarketplaceListingStatus.ACTIVE ||
    input.status === MarketplaceListingStatus.RESERVED
  ) {
    if (existing.status === MarketplaceListingStatus.SOLD) {
      throw new AppError('Sold listings cannot be reopened.', 400, 'INVALID_STATUS_TRANSITION');
    }
  }

  const updated = await prisma.marketplaceListing.update({
    where: { id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.condition !== undefined ? { condition: input.condition } : {}),
      isFree: nextIsFree,
      price: nextPrice,
      ...(input.pickupLocation !== undefined ? { pickupLocation: input.pickupLocation } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(buyerIdToSet !== undefined ? { buyerId: buyerIdToSet } : {}),
      ...(soldAtToSet !== undefined ? { soldAt: soldAtToSet } : {}),
    },
    include: listingInclude,
  });

  if (input.status === MarketplaceListingStatus.SOLD && updated.buyerId) {
    await notify(updated.buyerId, {
      type: 'MARKETPLACE',
      title: 'Purchase Confirmed',
      body: `"${updated.title}" has been marked as sold to you. You can now rate the seller.`,
      link: '/marketplace',
      metadata: { listingId: updated.id },
    }).catch(() => {});
  }

  const ratingMap = await getSellerRatingStatsMap([updated.sellerId]);
  return serializeListing(updated, ratingMap, new Set(), updated.id);
}

export async function hideListing(actor: AuthUser, id: string, hidden: boolean, reason?: string) {
  if (actor.role !== 'ADMIN') {
    throw new AppError('Only admins can hide or restore listings.', 403, 'FORBIDDEN');
  }

  const existing = await prisma.marketplaceListing.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Listing not found', 404, 'LISTING_NOT_FOUND');
  }

  const updated = await prisma.marketplaceListing.update({
    where: { id },
    data: {
      status: hidden ? MarketplaceListingStatus.HIDDEN : MarketplaceListingStatus.ACTIVE,
      hiddenReason: hidden ? reason || 'Removed by moderator' : null,
    },
    include: listingInclude,
  });

  if (hidden) {
    await notify(existing.sellerId, {
      type: 'MARKETPLACE',
      title: 'Listing Hidden by Moderator',
      body: `Your listing "${existing.title}" was hidden: ${reason || 'Policy violation'}.`,
      link: '/marketplace',
      metadata: { listingId: existing.id },
    }).catch(() => {});
  }

  const ratingMap = await getSellerRatingStatsMap([updated.sellerId]);
  return serializeListing(updated, ratingMap, new Set(), updated.id);
}

export async function deleteListing(actor: AuthUser, id: string) {
  const existing = await prisma.marketplaceListing.findUnique({
    where: { id },
    include: { photos: true },
  });
  if (!existing) {
    throw new AppError('Listing not found', 404, 'LISTING_NOT_FOUND');
  }

  if (existing.sellerId !== actor.id && actor.role !== 'ADMIN') {
    throw new AppError('Only the seller or an admin can delete this listing.', 403, 'FORBIDDEN');
  }

  await prisma.marketplaceListing.delete({ where: { id } });

  for (const photo of existing.photos) {
    await removeStoredFile(photo.url);
  }

  return { deletedId: id };
}

export async function submitInterest(
  actor: AuthUser,
  listingId: string,
  input: CreateInterestInput,
) {
  await assertNotBanned(actor.id);

  const listing = await prisma.marketplaceListing.findUnique({
    where: { id: listingId },
    select: { id: true, title: true, sellerId: true, status: true },
  });

  if (!listing) {
    throw new AppError('Listing not found', 404, 'LISTING_NOT_FOUND');
  }
  if (listing.sellerId === actor.id) {
    throw new AppError(
      'You cannot send an interest request on your own listing.',
      400,
      'SELF_INTEREST',
    );
  }
  if (listing.status !== MarketplaceListingStatus.ACTIVE) {
    throw new AppError('This listing is no longer accepting requests.', 400, 'LISTING_NOT_ACTIVE');
  }

  let conversationId: string | null = null;
  try {
    const conv = await createOrGetDirectConversation(actor.id, listing.sellerId);
    conversationId = conv.id;
  } catch {
    conversationId = null;
  }

  const interest = await prisma.marketplaceInterest.upsert({
    where: { listingId_buyerId: { listingId, buyerId: actor.id } },
    update: {
      message: input.message,
      status: MarketplaceInterestStatus.OPEN,
      ...(conversationId ? { conversationId } : {}),
    },
    create: {
      listingId,
      buyerId: actor.id,
      message: input.message,
      conversationId,
    },
    include: {
      buyer: { select: publicSellerSelect },
    },
  });

  const payload = {
    listingId: listing.id,
    listingTitle: listing.title,
    interestId: interest.id,
    buyerName: interest.buyer.name,
  };
  emitUserNotification(listing.sellerId, 'marketplace:interest:created', payload);
  await notify(listing.sellerId, {
    type: 'MARKETPLACE',
    title: 'New Interest Request',
    body: `${interest.buyer.name} is interested in "${listing.title}".`,
    link: '/marketplace',
    metadata: payload,
  }).catch(() => {});

  return interest;
}

export async function listInterestsForListing(actor: AuthUser, listingId: string) {
  const listing = await prisma.marketplaceListing.findUnique({
    where: { id: listingId },
    select: { id: true, sellerId: true },
  });
  if (!listing) {
    throw new AppError('Listing not found', 404, 'LISTING_NOT_FOUND');
  }
  if (listing.sellerId !== actor.id && actor.role !== 'ADMIN') {
    throw new AppError('Only the seller or an admin can view interest requests.', 403, 'FORBIDDEN');
  }

  return prisma.marketplaceInterest.findMany({
    where: { listingId },
    include: { buyer: { select: publicSellerSelect } },
    orderBy: { createdAt: 'desc' },
  });
}

export async function updateInterest(
  actor: AuthUser,
  listingId: string,
  interestId: string,
  input: UpdateInterestInput,
) {
  const listing = await prisma.marketplaceListing.findUnique({
    where: { id: listingId },
    select: { id: true, title: true, sellerId: true },
  });
  if (!listing) {
    throw new AppError('Listing not found', 404, 'LISTING_NOT_FOUND');
  }
  if (listing.sellerId !== actor.id && actor.role !== 'ADMIN') {
    throw new AppError('Only the seller or an admin can respond to requests.', 403, 'FORBIDDEN');
  }

  const existing = await prisma.marketplaceInterest.findFirst({
    where: { id: interestId, listingId },
  });
  if (!existing) {
    throw new AppError('Interest request not found', 404, 'INTEREST_NOT_FOUND');
  }

  const updated = await prisma.marketplaceInterest.update({
    where: { id: interestId },
    data: { status: input.status },
    include: { buyer: { select: publicSellerSelect } },
  });

  emitUserNotification(existing.buyerId, 'marketplace:interest:updated', {
    listingId: listing.id,
    listingTitle: listing.title,
    status: updated.status,
  });
  await notify(existing.buyerId, {
    type: 'MARKETPLACE',
    title: 'Interest Request Updated',
    body: `Your request for "${listing.title}" was ${updated.status.toLowerCase()}.`,
    link: '/marketplace',
    metadata: { listingId: listing.id, interestId: updated.id },
  }).catch(() => {});

  return updated;
}

export async function listSavedItems(actor: AuthUser) {
  await expireOverdueListings();

  const savedRows = await prisma.marketplaceSavedItem.findMany({
    where: { userId: actor.id },
    include: { listing: { include: listingInclude } },
    orderBy: { createdAt: 'desc' },
  });

  const visible = savedRows.filter(
    (row) => row.listing.status !== MarketplaceListingStatus.HIDDEN || actor.role === 'ADMIN',
  );
  const sellerIds = Array.from(new Set(visible.map((row) => row.listing.sellerId)));
  const ratingMap = await getSellerRatingStatsMap(sellerIds);
  const savedSet = new Set(visible.map((row) => row.listingId));

  return visible.map((row) => serializeListing(row.listing, ratingMap, savedSet, row.listingId));
}

export async function saveListing(actor: AuthUser, listingId: string) {
  const listing = await prisma.marketplaceListing.findUnique({
    where: { id: listingId },
    select: { id: true, status: true },
  });
  if (!listing || listing.status === MarketplaceListingStatus.HIDDEN) {
    throw new AppError('Listing not found', 404, 'LISTING_NOT_FOUND');
  }

  await prisma.marketplaceSavedItem.upsert({
    where: { userId_listingId: { userId: actor.id, listingId } },
    update: {},
    create: { userId: actor.id, listingId },
  });

  return { listingId, saved: true };
}

export async function unsaveListing(actor: AuthUser, listingId: string) {
  await prisma.marketplaceSavedItem.deleteMany({
    where: { userId: actor.id, listingId },
  });
  return { listingId, saved: false };
}

export async function rateSeller(actor: AuthUser, listingId: string, input: CreateRatingInput) {
  const listing = await prisma.marketplaceListing.findUnique({
    where: { id: listingId },
    select: { id: true, sellerId: true, buyerId: true, status: true, title: true },
  });

  if (!listing) {
    throw new AppError('Listing not found', 404, 'LISTING_NOT_FOUND');
  }
  if (listing.status !== MarketplaceListingStatus.SOLD) {
    throw new AppError(
      'Ratings can only be submitted after the item is marked sold.',
      400,
      'NOT_SOLD',
    );
  }
  if (!listing.buyerId || listing.buyerId !== actor.id) {
    throw new AppError('Only the buyer of this sold item can rate the seller.', 403, 'FORBIDDEN');
  }

  const existing = await prisma.marketplaceRating.findUnique({ where: { listingId } });
  if (existing) {
    throw new AppError('A rating has already been submitted for this sale.', 409, 'ALREADY_RATED');
  }

  const rating = await prisma.marketplaceRating.create({
    data: {
      listingId,
      sellerId: listing.sellerId,
      buyerId: actor.id,
      rating: input.rating,
      review: input.review ?? null,
    },
    include: { buyer: { select: publicSellerSelect } },
  });

  await notify(listing.sellerId, {
    type: 'MARKETPLACE',
    title: 'New Seller Rating',
    body: `You received a ${input.rating}/5 rating for "${listing.title}".`,
    link: '/marketplace',
    metadata: { listingId, ratingId: rating.id },
  }).catch(() => {});

  return rating;
}

export async function createReport(actor: AuthUser, input: CreateReportInput) {
  if (input.targetType === MarketplaceReportTargetType.LISTING && input.listingId) {
    const listing = await prisma.marketplaceListing.findUnique({
      where: { id: input.listingId },
      select: { id: true, sellerId: true },
    });
    if (!listing) {
      throw new AppError('Listing not found', 404, 'LISTING_NOT_FOUND');
    }
    return prisma.marketplaceReport.create({
      data: {
        reporterId: actor.id,
        targetType: MarketplaceReportTargetType.LISTING,
        listingId: listing.id,
        reportedUserId: listing.sellerId,
        reason: input.reason,
      },
    });
  }

  if (!input.reportedUserId) {
    throw new AppError('reportedUserId is required', 400, 'INVALID_REPORT');
  }
  if (input.reportedUserId === actor.id) {
    throw new AppError('You cannot report yourself.', 400, 'INVALID_REPORT');
  }
  const userExists = await prisma.user.findUnique({
    where: { id: input.reportedUserId },
    select: { id: true },
  });
  if (!userExists) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  return prisma.marketplaceReport.create({
    data: {
      reporterId: actor.id,
      targetType: MarketplaceReportTargetType.USER,
      reportedUserId: input.reportedUserId,
      reason: input.reason,
    },
  });
}

export async function listReports(actor: AuthUser) {
  if (actor.role !== 'ADMIN') {
    throw new AppError('Only admins can view marketplace reports.', 403, 'FORBIDDEN');
  }
  return prisma.marketplaceReport.findMany({
    include: {
      reporter: { select: publicSellerSelect },
      reportedUser: { select: publicSellerSelect },
      listing: { select: { id: true, title: true, status: true, sellerId: true } },
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
  });
}

export async function resolveReport(actor: AuthUser, reportId: string, input: ResolveReportInput) {
  if (actor.role !== 'ADMIN') {
    throw new AppError('Only admins can resolve reports.', 403, 'FORBIDDEN');
  }

  const report = await prisma.marketplaceReport.findUnique({ where: { id: reportId } });
  if (!report) {
    throw new AppError('Report not found', 404, 'REPORT_NOT_FOUND');
  }

  const updated = await prisma.marketplaceReport.update({
    where: { id: reportId },
    data: {
      status: input.status as MarketplaceReportStatus,
      resolutionNote: input.resolutionNote ?? null,
      reviewedById: actor.id,
      reviewedAt: new Date(),
    },
  });

  if (input.hideListing && report.listingId) {
    await hideListing(actor, report.listingId, true, input.resolutionNote || report.reason);
  }
  if (input.banUser && report.reportedUserId) {
    await banUser(actor, {
      userId: report.reportedUserId,
      reason: input.resolutionNote || report.reason,
    });
  }

  return updated;
}

export async function listBans(actor: AuthUser) {
  if (actor.role !== 'ADMIN') {
    throw new AppError('Only admins can view marketplace bans.', 403, 'FORBIDDEN');
  }
  return prisma.marketplaceBan.findMany({
    include: {
      user: { select: publicSellerSelect },
      bannedBy: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function banUser(actor: AuthUser, input: CreateBanInput) {
  if (actor.role !== 'ADMIN') {
    throw new AppError('Only admins can ban users from the marketplace.', 403, 'FORBIDDEN');
  }
  if (input.userId === actor.id) {
    throw new AppError('You cannot ban yourself.', 400, 'INVALID_BAN');
  }
  return prisma.marketplaceBan.upsert({
    where: { userId: input.userId },
    update: { reason: input.reason, bannedById: actor.id },
    create: { userId: input.userId, reason: input.reason, bannedById: actor.id },
    include: { user: { select: publicSellerSelect } },
  });
}

export async function unbanUser(actor: AuthUser, userId: string) {
  if (actor.role !== 'ADMIN') {
    throw new AppError('Only admins can unban users.', 403, 'FORBIDDEN');
  }
  await prisma.marketplaceBan.deleteMany({ where: { userId } });
  return { userId, banned: false };
}
