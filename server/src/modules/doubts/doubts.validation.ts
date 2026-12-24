import { z } from 'zod';

const tagsFromInput = z.preprocess(
  (val) => {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return [];
      if (trimmed.startsWith('[')) {
        try {
          const parsed: unknown = JSON.parse(trimmed);
          if (Array.isArray(parsed)) return parsed;
        } catch {
          // Fall through to comma split
        }
      }
      return trimmed
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return val;
  },
  z.array(z.string().trim().min(1).max(30)).max(10),
);

export const questionIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const answerIdParamsSchema = z.object({
  answerId: z.string().min(1),
});

export const questionAnswerParamsSchema = z.object({
  id: z.string().min(1),
  answerId: z.string().min(1),
});

export const listQuestionsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  courseId: z.string().min(1).optional(),
  tag: z.string().trim().min(1).max(30).optional(),
  filter: z.enum(['all', 'unanswered', 'solved']).optional().default('all'),
  sort: z.enum(['newest', 'most_voted']).optional().default('newest'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const createQuestionSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(180),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(5000),
  courseId: z.string().min(1, 'Course is required'),
  tags: tagsFromInput.optional().default([]),
});

export const createAnswerSchema = z.object({
  content: z.string().trim().min(2, 'Answer cannot be empty').max(6000),
});

export const createCommentSchema = z.object({
  content: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
  parentId: z.string().min(1).optional().nullable(),
});

export const voteSchema = z.object({
  value: z.union([z.literal(1), z.literal(-1)]),
});

export type ListQuestionsQuery = z.infer<typeof listQuestionsQuerySchema>;
export type CreateQuestionInput = z.infer<typeof createQuestionSchema>;
export type CreateAnswerInput = z.infer<typeof createAnswerSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type VoteInput = z.infer<typeof voteSchema>;
