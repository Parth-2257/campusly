import { AlumniPostType, MentorshipRequestStatus } from '@prisma/client';
import { z } from 'zod';

const optionalTrimmed = (max: number) =>
  z
    .union([z.string().trim().max(max), z.null()])
    .optional()
    .transform((v) => (v === '' ? null : v));

const optionalHttpUrl = z
  .union([
    z
      .string()
      .trim()
      .url('Must be a valid URL')
      .max(500)
      .refine((v) => v.startsWith('https://') || v.startsWith('http://'), {
        message: 'URL must start with http:// or https://',
      }),
    z.literal(''),
    z.null(),
  ])
  .optional()
  .transform((v) => (v === '' ? null : v));

export const idParamsSchema = z.object({
  id: z.string().min(1, 'ID is required'),
});

export const upsertAlumniProfileSchema = z.object({
  graduationYear: z.coerce
    .number()
    .int()
    .min(1960, 'Enter a valid graduation year')
    .max(2040, 'Enter a valid graduation year'),
  departmentId: optionalTrimmed(64),
  company: z.string().trim().min(2, 'Company is required').max(120),
  jobRole: z.string().trim().min(2, 'Current role is required').max(120),
  location: z.string().trim().min(2, 'Location is required').max(120),
  skills: z.array(z.string().trim().min(1).max(40)).max(25).default([]),
  bio: optionalTrimmed(1000),
  linkedinUrl: optionalHttpUrl,
  openToMentoring: z.boolean().default(true),
});

export const verifyAlumniSchema = z.object({
  isVerified: z.boolean(),
});

export const listDirectoryQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  company: z.string().trim().max(100).optional(),
  departmentId: z.string().min(1).optional(),
  graduationYear: z.coerce.number().int().min(1960).max(2040).optional(),
  skill: z.string().trim().max(40).optional(),
  location: z.string().trim().max(100).optional(),
  openToMentoring: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const listAdminProfilesQuerySchema = z.object({
  verified: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const createMentorshipRequestSchema = z.object({
  alumniId: z.string().min(1, 'Alumnus ID is required'),
  message: z.string().trim().min(10, 'Message must be at least 10 characters').max(1000),
  topics: z.array(z.string().trim().min(1).max(60)).max(8).default([]),
});

export const respondMentorshipRequestSchema = z.object({
  action: z.enum(['ACCEPT', 'DECLINE']),
  responseNote: optionalTrimmed(600),
});

export const listMyMentorshipRequestsQuerySchema = z.object({
  status: z.nativeEnum(MentorshipRequestStatus).optional(),
});

export const listAlumniPostsQuerySchema = z.object({
  type: z.nativeEnum(AlumniPostType).optional(),
  search: z.string().trim().max(100).optional(),
  company: z.string().trim().max(100).optional(),
  tag: z.string().trim().max(40).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const createAlumniPostSchema = z.object({
  type: z.nativeEnum(AlumniPostType),
  title: z.string().trim().min(4, 'Title must be at least 4 characters').max(160),
  content: z.string().trim().min(10, 'Content must be at least 10 characters').max(3000),
  company: optionalTrimmed(120),
  jobRole: optionalTrimmed(120),
  location: optionalTrimmed(120),
  applyUrl: optionalHttpUrl,
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
});

export const updateAlumniPostSchema = createAlumniPostSchema.partial();

export type UpsertAlumniProfileInput = z.infer<typeof upsertAlumniProfileSchema>;
export type VerifyAlumniInput = z.infer<typeof verifyAlumniSchema>;
export type ListDirectoryQuery = z.infer<typeof listDirectoryQuerySchema>;
export type ListAdminProfilesQuery = z.infer<typeof listAdminProfilesQuerySchema>;
export type CreateMentorshipRequestInput = z.infer<typeof createMentorshipRequestSchema>;
export type RespondMentorshipRequestInput = z.infer<typeof respondMentorshipRequestSchema>;
export type ListMyMentorshipRequestsQuery = z.infer<typeof listMyMentorshipRequestsQuerySchema>;
export type ListAlumniPostsQuery = z.infer<typeof listAlumniPostsQuerySchema>;
export type CreateAlumniPostInput = z.infer<typeof createAlumniPostSchema>;
export type UpdateAlumniPostInput = z.infer<typeof updateAlumniPostSchema>;
