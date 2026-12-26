import {
  MarketplaceCategory,
  MarketplaceCondition,
  MarketplaceInterestStatus,
  MarketplaceListingStatus,
  MarketplaceReportStatus,
  MarketplaceReportTargetType,
} from '@prisma/client';
import { z } from 'zod';

const booleanFromQuery = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') return undefined;
  if (value === true || value === 'true' || value === '1') return true;
  if (value === false || value === 'false' || value === '0') return false;
  return value;
}, z.boolean().optional());

const optionalPrice = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') return undefined;
  const num = Number(value);
  return Number.isNaN(num) ? value : num;
}, z.number().min(0).max(1_000_000).optional());

export const listingIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const listingPhotoParamsSchema = z.object({
  id: z.string().min(1),
  photoId: z.string().min(1),
});

export const interestParamsSchema = z.object({
  id: z.string().min(1),
  interestId: z.string().min(1),
});

export const reportParamsSchema = z.object({
  reportId: z.string().min(1),
});

export const banUserParamsSchema = z.object({
  userId: z.string().min(1),
});

export const createListingSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
    description: z.string().trim().min(10, 'Description must be at least 10 characters').max(2000),
    category: z.nativeEnum(MarketplaceCategory),
    condition: z.nativeEnum(MarketplaceCondition),
    isFree: z.preprocess(
      (v) => v === true || v === 'true' || v === '1',
      z.boolean().default(false),
    ),
    price: z.preprocess((v) => {
      if (v === undefined || v === null || v === '') return 0;
      return Number(v);
    }, z.number().min(0).max(1_000_000).default(0)),
    pickupLocation: z.string().trim().min(2).max(120),
  })
  .superRefine((data, ctx) => {
    if (!data.isFree && data.price <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['price'],
        message: 'Price must be greater than 0 unless the item is marked free.',
      });
    }
  });

export const updateListingSchema = z.object({
  title: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().min(10).max(2000).optional(),
  category: z.nativeEnum(MarketplaceCategory).optional(),
  condition: z.nativeEnum(MarketplaceCondition).optional(),
  isFree: z.boolean().optional(),
  price: z.number().min(0).max(1_000_000).optional(),
  pickupLocation: z.string().trim().min(2).max(120).optional(),
  status: z
    .enum([
      MarketplaceListingStatus.ACTIVE,
      MarketplaceListingStatus.RESERVED,
      MarketplaceListingStatus.SOLD,
    ])
    .optional(),
  buyerId: z.string().min(1).optional(),
});

export const hideListingSchema = z.object({
  hidden: z.boolean().default(true),
  reason: z.string().trim().max(300).optional(),
});

export const listListingsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  category: z.nativeEnum(MarketplaceCategory).optional(),
  condition: z.nativeEnum(MarketplaceCondition).optional(),
  status: z.nativeEnum(MarketplaceListingStatus).optional(),
  isFree: booleanFromQuery,
  minPrice: optionalPrice,
  maxPrice: optionalPrice,
  mineOnly: booleanFromQuery,
  includeHidden: booleanFromQuery,
  sort: z.enum(['newest', 'price_asc', 'price_desc']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(24),
});

export const createInterestSchema = z.object({
  message: z.string().trim().min(2, 'Please include a short message').max(500),
});

export const updateInterestSchema = z.object({
  status: z.enum([MarketplaceInterestStatus.ACCEPTED, MarketplaceInterestStatus.DECLINED]),
});

export const createRatingSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  review: z.string().trim().max(500).optional(),
});

export const createReportSchema = z
  .object({
    targetType: z.nativeEnum(MarketplaceReportTargetType),
    listingId: z.string().min(1).optional(),
    reportedUserId: z.string().min(1).optional(),
    reason: z.string().trim().min(5, 'Please describe the issue').max(500),
  })
  .superRefine((data, ctx) => {
    if (data.targetType === MarketplaceReportTargetType.LISTING && !data.listingId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['listingId'],
        message: 'listingId is required when reporting a listing.',
      });
    }
    if (data.targetType === MarketplaceReportTargetType.USER && !data.reportedUserId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reportedUserId'],
        message: 'reportedUserId is required when reporting a user.',
      });
    }
  });

export const resolveReportSchema = z.object({
  status: z.enum([MarketplaceReportStatus.REVIEWED, MarketplaceReportStatus.DISMISSED]),
  resolutionNote: z.string().trim().max(300).optional(),
  hideListing: z.boolean().optional(),
  banUser: z.boolean().optional(),
});

export const createBanSchema = z.object({
  userId: z.string().min(1),
  reason: z.string().trim().min(5).max(300),
});

export type CreateListingInput = z.infer<typeof createListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
export type ListListingsQuery = z.infer<typeof listListingsQuerySchema>;
export type CreateInterestInput = z.infer<typeof createInterestSchema>;
export type UpdateInterestInput = z.infer<typeof updateInterestSchema>;
export type CreateRatingInput = z.infer<typeof createRatingSchema>;
export type CreateReportInput = z.infer<typeof createReportSchema>;
export type ResolveReportInput = z.infer<typeof resolveReportSchema>;
export type CreateBanInput = z.infer<typeof createBanSchema>;
