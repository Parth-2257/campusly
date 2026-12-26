import { FeedbackCategory, FeedbackStatus } from '@prisma/client';
import { z } from 'zod';

const BLOCKED_WORDS = [
  'fuck',
  'fucking',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'dickhead',
  'motherfucker',
  'cunt',
  'slut',
  'whore',
];

const PROFANITY_REGEX = new RegExp(`\\b(${BLOCKED_WORDS.join('|')})\\b`, 'i');

export function containsProfanity(text: string | null | undefined): boolean {
  if (!text) return false;
  return PROFANITY_REGEX.test(text);
}

export const feedbackIdParamsSchema = z.object({
  id: z.string().min(1, 'Feedback ID is required'),
});

export const trackingCodeParamsSchema = z.object({
  trackingCode: z
    .string()
    .trim()
    .min(6, 'Tracking code is too short')
    .max(32, 'Tracking code is too long')
    .transform((v) => v.toUpperCase()),
});

export const courseIdParamsSchema = z.object({
  courseId: z.string().min(1, 'Course ID is required'),
});

export const committeeMemberParamsSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
});

export const submitFeedbackSchema = z.object({
  category: z.nativeEnum(FeedbackCategory),
  title: z
    .string()
    .trim()
    .min(5, 'Title must be at least 5 characters')
    .max(150, 'Title must be at most 150 characters'),
  description: z
    .string()
    .trim()
    .min(15, 'Description must be at least 15 characters')
    .max(3000, 'Description must be at most 3000 characters'),
  isAnonymous: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .default(true)
    .transform((v) => (typeof v === 'boolean' ? v : v === 'true')),
});

export const listFeedbackQuerySchema = z.object({
  category: z.nativeEnum(FeedbackCategory).optional(),
  status: z.nativeEnum(FeedbackStatus).optional(),
  from: z
    .string()
    .datetime({ offset: true })
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .optional(),
  to: z
    .string()
    .datetime({ offset: true })
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .optional(),
  assignedToId: z.string().min(1).optional(),
  search: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const updateFeedbackSchema = z
  .object({
    status: z.nativeEnum(FeedbackStatus).optional(),
    assignedToId: z.string().min(1).nullable().optional(),
    officialResponse: z
      .string()
      .trim()
      .min(3, 'Response must be at least 3 characters')
      .max(2000, 'Response must be at most 2000 characters')
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.status !== undefined ||
      data.assignedToId !== undefined ||
      data.officialResponse !== undefined,
    { message: 'Provide at least one field to update' },
  );

export const addCommitteeMemberSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  note: z.string().trim().max(240).optional(),
});

export const submitCourseFeedbackSchema = z.object({
  courseId: z.string().min(1, 'Course ID is required'),
  semesterLabel: z
    .string()
    .trim()
    .min(3, 'Semester label is required')
    .max(40, 'Semester label must be at most 40 characters'),
  teachingRating: z.coerce.number().int().min(1).max(5),
  contentRating: z.coerce.number().int().min(1).max(5),
  communicationRating: z.coerce.number().int().min(1).max(5),
  overallRating: z.coerce.number().int().min(1).max(5),
  comment: z
    .string()
    .trim()
    .max(1500, 'Comment must be at most 1500 characters')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export const courseFeedbackStatsQuerySchema = z.object({
  semesterLabel: z.string().trim().max(40).optional(),
});

export type SubmitFeedbackInput = z.infer<typeof submitFeedbackSchema>;
export type ListFeedbackQuery = z.infer<typeof listFeedbackQuerySchema>;
export type UpdateFeedbackInput = z.infer<typeof updateFeedbackSchema>;
export type AddCommitteeMemberInput = z.infer<typeof addCommitteeMemberSchema>;
export type SubmitCourseFeedbackInput = z.infer<typeof submitCourseFeedbackSchema>;
export type CourseFeedbackStatsQuery = z.infer<typeof courseFeedbackStatsQuerySchema>;
