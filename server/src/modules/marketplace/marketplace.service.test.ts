import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MarketplaceCategory,
  MarketplaceCondition,
  MarketplaceListingStatus,
  Role,
} from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { requireRole } from '../../middleware/auth.middleware.js';

const mockPrisma = {
  marketplaceListing: {
    findUnique: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
  },
  marketplaceBan: {
    findUnique: vi.fn(),
  },
  marketplaceRating: {
    findUnique: vi.fn(),
    create: vi.fn(),
    groupBy: vi.fn(),
  },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn(async () => ({ createdCount: 1, pushedCount: 0 })),
}));
vi.mock('../chat/chat.service.js', () => ({
  createOrGetDirectConversation: vi.fn(async () => ({ id: 'conv-1' })),
}));

const {
  createListing,
  deleteListing,
  expireOverdueListings,
  hideListing,
  rateSeller,
  updateListing,
} = await import('./marketplace.service.js');

const seller = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };
const buyer = { id: 'stu-2', email: 's2@campusly.local', role: Role.STUDENT };
const other = { id: 'stu-3', email: 's3@campusly.local', role: Role.STUDENT };
const admin = { id: 'adm-1', email: 'admin@campusly.local', role: Role.ADMIN };

describe('marketplace service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.marketplaceBan.findUnique.mockResolvedValue(null);
    mockPrisma.marketplaceRating.groupBy.mockResolvedValue([]);
  });

  it('expires overdue ACTIVE and RESERVED listings', async () => {
    mockPrisma.marketplaceListing.updateMany.mockResolvedValue({ count: 3 });

    const result = await expireOverdueListings(new Date('2026-12-26T12:00:00Z'));

    expect(result).toEqual({ expiredCount: 3 });
    expect(mockPrisma.marketplaceListing.updateMany).toHaveBeenCalledWith({
      where: {
        status: { in: [MarketplaceListingStatus.ACTIVE, MarketplaceListingStatus.RESERVED] },
        expiresAt: { lte: new Date('2026-12-26T12:00:00Z') },
      },
      data: { status: MarketplaceListingStatus.EXPIRED },
    });
  });

  it('blocks prohibited items and enforces daily listing rate limit', async () => {
    await expect(
      createListing(seller, {
        title: 'Used vape pen',
        description: 'Barely used e-cig for sale on campus',
        category: MarketplaceCategory.OTHER,
        condition: MarketplaceCondition.USED,
        isFree: false,
        price: 500,
        pickupLocation: 'Main Gate',
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'PROHIBITED_ITEM' });

    mockPrisma.marketplaceListing.count.mockResolvedValue(5);
    await expect(
      createListing(seller, {
        title: 'Algorithms Textbook',
        description: 'Clean CLRS copy with zero markings',
        category: MarketplaceCategory.BOOKS,
        condition: MarketplaceCondition.LIKE_NEW,
        isFree: false,
        price: 600,
        pickupLocation: 'Central Library Steps',
      }),
    ).rejects.toMatchObject({ statusCode: 429, code: 'RATE_LIMIT_EXCEEDED' });
  });

  it('enforces one seller rating per sold listing and buyer-only access', async () => {
    mockPrisma.marketplaceListing.findUnique.mockResolvedValue({
      id: 'lst-1',
      sellerId: seller.id,
      buyerId: buyer.id,
      status: MarketplaceListingStatus.SOLD,
      title: 'Scientific Calculator',
    });

    await expect(rateSeller(other, 'lst-1', { rating: 5 })).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    mockPrisma.marketplaceRating.findUnique.mockResolvedValue({ id: 'rat-1' });
    await expect(rateSeller(buyer, 'lst-1', { rating: 4 })).rejects.toMatchObject({
      statusCode: 409,
      code: 'ALREADY_RATED',
    });

    mockPrisma.marketplaceRating.findUnique.mockResolvedValue(null);
    mockPrisma.marketplaceRating.create.mockResolvedValue({
      id: 'rat-2',
      rating: 5,
      review: 'Great condition!',
    });

    const created = await rateSeller(buyer, 'lst-1', { rating: 5, review: 'Great condition!' });
    expect(created.rating).toBe(5);
  });

  it('enforces owner and admin permissions on edit, hide, and delete', async () => {
    mockPrisma.marketplaceListing.findUnique.mockResolvedValue({
      id: 'lst-1',
      sellerId: seller.id,
      title: 'Study Lamp',
      description: 'LED desk lamp in great working order',
      isFree: false,
      price: 300,
      status: MarketplaceListingStatus.ACTIVE,
      photos: [],
    });

    await expect(updateListing(other, 'lst-1', { price: 100 })).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    await expect(deleteListing(other, 'lst-1')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
    await expect(hideListing(seller, 'lst-1', true, 'test')).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    const middleware = requireRole(Role.ADMIN);
    const next = vi.fn() as NextFunction;
    middleware({ user: seller } as Request, {} as Response, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));

    const nextAdmin = vi.fn() as NextFunction;
    middleware({ user: admin } as Request, {} as Response, nextAdmin);
    expect(nextAdmin).toHaveBeenCalledWith();
  });
});
