import {
  LostFoundClaimStatus,
  LostFoundReportStatus,
  LostFoundStatus,
  LostFoundType,
} from '@prisma/client';
import { z } from 'zod';

export const lostFoundIdParamsSchema = z.object({
  id: z.string().min(1, 'Item ID is required'),
});

export const lostFoundPhotoParamsSchema = z.object({
  id: z.string().min(1, 'Item ID is required'),
  photoId: z.string().min(1, 'Photo ID is required'),
});

export const lostFoundClaimParamsSchema = z.object({
  id: z.string().min(1, 'Item ID is required'),
  claimId: z.string().min(1, 'Claim ID is required'),
});

export const lostFoundReportParamsSchema = z.object({
  reportId: z.string().min(1, 'Report ID is required'),
});

export const listLostFoundQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  type: z.nativeEnum(LostFoundType).optional(),
  category: z.string().trim().max(60).optional(),
  location: z.string().trim().max(100).optional(),
  status: z.nativeEnum(LostFoundStatus).optional(),
  dateFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  dateTo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  mineOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const createLostFoundSchema = z.object({
  type: z.nativeEnum(LostFoundType),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(140),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(3000),
  category: z.string().trim().min(2, 'Category is required').max(60),
  location: z.string().trim().min(2, 'Location is required').max(140),
  itemDate: z.coerce.date(),
  expiryDays: z.coerce.number().int().min(1).max(90).optional(),
});

export const updateLostFoundSchema = z.object({
  title: z.string().trim().min(3).max(140).optional(),
  description: z.string().trim().min(10).max(3000).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  location: z.string().trim().min(2).max(140).optional(),
  itemDate: z.coerce.date().optional(),
  status: z.nativeEnum(LostFoundStatus).optional(),
});

export const createClaimSchema = z.object({
  message: z
    .string()
    .trim()
    .min(5, 'Please describe identifying details (at least 5 characters)')
    .max(1500),
  contactNote: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
});

export const reviewClaimSchema = z.object({
  status: z.enum([LostFoundClaimStatus.APPROVED, LostFoundClaimStatus.REJECTED]),
  reviewerNote: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
});

export const reportLostFoundSchema = z.object({
  reason: z.string().trim().min(5, 'Please provide a reason (min 5 characters)').max(1000),
});

export const resolveLostFoundReportSchema = z.object({
  status: z.enum([LostFoundReportStatus.REVIEWED, LostFoundReportStatus.DISMISSED]),
});

export type ListLostFoundQuery = z.infer<typeof listLostFoundQuerySchema>;
export type CreateLostFoundInput = z.infer<typeof createLostFoundSchema>;
export type UpdateLostFoundInput = z.infer<typeof updateLostFoundSchema>;
export type CreateClaimInput = z.infer<typeof createClaimSchema>;
export type ReviewClaimInput = z.infer<typeof reviewClaimSchema>;
export type ReportLostFoundInput = z.infer<typeof reportLostFoundSchema>;
export type ResolveLostFoundReportInput = z.infer<typeof resolveLostFoundReportSchema>;
