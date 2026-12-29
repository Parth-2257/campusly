import { z } from 'zod';

const tagsInputSchema = z
  .union([z.array(z.string().trim().min(1).max(32)), z.string()])
  .optional()
  .transform((val) => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    return val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  });

const booleanInputSchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .optional()
  .transform((val) => val === true || val === 'true' || val === '1');

export const questionIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const questionImageParamsSchema = z.object({
  id: z.string().min(1),
  imageId: z.string().min(1),
});

export const answerIdParamsSchema = z.object({
  answerId: z.string().min(1),
});

export const reportIdParamsSchema = z.object({
  reportId: z.string().min(1),
});

export const userIdParamsSchema = z.object({
  userId: z.string().min(1),
});

export const listForumQuerySchema = z.object({
  q: z.string().trim().max(160).optional(),
  tag: z.string().trim().max(40).optional(),
  courseId: z.string().min(1).optional(),
  departmentId: z.string().min(1).optional(),
  sort: z.enum(['new', 'top', 'unanswered', 'trending']).default('new'),
  followedOnly: booleanInputSchema,
  includeHidden: booleanInputSchema,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export const similarQuestionsQuerySchema = z.object({
  title: z.string().trim().min(3).max(200),
});

export const createForumQuestionSchema = z.object({
  title: z.string().trim().min(8).max(200),
  body: z.string().trim().min(15).max(15000),
  tags: tagsInputSchema,
  courseId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined)),
  departmentId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined)),
  isAnonymous: booleanInputSchema,
});

export const createForumAnswerSchema = z.object({
  body: z.string().trim().min(5).max(15000),
});

export const createForumCommentSchema = z.object({
  body: z.string().trim().min(2).max(1500),
});

export const voteForumSchema = z.object({
  value: z.union([z.literal(1), z.literal(-1)]),
});

export const followTagSchema = z.object({
  tag: z.string().trim().min(1).max(32),
});

export const reportForumContentSchema = z.object({
  questionId: z.string().min(1).optional(),
  answerId: z.string().min(1).optional(),
  reason: z.string().trim().min(3).max(120),
  details: z.string().trim().max(1000).optional(),
});

export const moderateReportSchema = z.object({
  action: z.enum(['HIDE', 'DELETE', 'RESTORE', 'DISMISS']),
  reason: z.string().trim().max(500).optional(),
});

export const lockQuestionSchema = z.object({
  isLocked: z.boolean(),
  reason: z.string().trim().max(500).optional(),
});

export const suspendForumUserSchema = z.object({
  reason: z.string().trim().min(5).max(500),
  durationHours: z.coerce
    .number()
    .int()
    .min(1)
    .max(24 * 90)
    .default(24),
});

export type ListForumQuery = z.infer<typeof listForumQuerySchema>;
export type CreateForumQuestionInput = z.infer<typeof createForumQuestionSchema>;
export type CreateForumAnswerInput = z.infer<typeof createForumAnswerSchema>;
export type CreateForumCommentInput = z.infer<typeof createForumCommentSchema>;
export type ReportForumContentInput = z.infer<typeof reportForumContentSchema>;
export type ModerateReportInput = z.infer<typeof moderateReportSchema>;
export type SuspendForumUserInput = z.infer<typeof suspendForumUserSchema>;
