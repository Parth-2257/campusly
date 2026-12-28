import { z } from 'zod';

export const courseIdParamsSchema = z.object({
  courseId: z.string().min(1),
});

export const questionIdParamsSchema = z.object({
  questionId: z.string().min(1),
});

export const acceptAnswerParamsSchema = z.object({
  questionId: z.string().min(1),
  answerId: z.string().min(1),
});

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(2).max(200),
  body: z.string().trim().min(2).max(5000),
  isPinned: z.boolean().optional().default(false),
});

export const createQuestionSchema = z.object({
  title: z.string().trim().min(3).max(200),
  body: z.string().trim().min(3).max(5000),
  isAnonymous: z.boolean().optional().default(false),
});

export const createAnswerSchema = z.object({
  body: z.string().trim().min(1).max(5000),
});

export const reportQuestionSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export const moderateQuestionSchema = z.object({
  isHidden: z.boolean(),
});
