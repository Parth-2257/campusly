import { ChatbotFeedback } from '@prisma/client';
import { z } from 'zod';

export const MAX_CHAT_MESSAGE_LENGTH = 1500;

export const chatLanguageSchema = z.enum(['en', 'hi']).default('en');

export const sendMessageSchema = z.object({
  conversationId: z.string().trim().min(1).optional(),
  message: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(MAX_CHAT_MESSAGE_LENGTH, `Message must be ${MAX_CHAT_MESSAGE_LENGTH} characters or fewer`),
  language: chatLanguageSchema,
});

export const createConversationSchema = z.object({
  title: z.string().trim().max(80).optional(),
});

export const conversationParamsSchema = z.object({
  id: z.string().trim().min(1, 'Conversation ID is required'),
});

export const messageParamsSchema = z.object({
  messageId: z.string().trim().min(1, 'Message ID is required'),
});

export const messageFeedbackSchema = z.object({
  feedback: z.nativeEnum(ChatbotFeedback),
});

export const faqQuerySchema = z.object({
  category: z.string().trim().max(60).optional(),
  search: z.string().trim().max(120).optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const createFaqSchema = z.object({
  category: z.string().trim().min(2).max(60),
  question: z.string().trim().min(5).max(300),
  answer: z.string().trim().min(5).max(2000),
  questionHi: z.string().trim().max(300).nullable().optional(),
  answerHi: z.string().trim().max(2000).nullable().optional(),
  keywords: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  isActive: z.boolean().optional().default(true),
});

export const updateFaqSchema = createFaqSchema.partial();

export const faqParamsSchema = z.object({
  id: z.string().trim().min(1, 'FAQ ID is required'),
});

export type CreateConversationInput = z.infer<typeof createConversationSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type MessageFeedbackInput = z.infer<typeof messageFeedbackSchema>;
export type CreateFaqInput = z.infer<typeof createFaqSchema>;
export type UpdateFaqInput = z.infer<typeof updateFaqSchema>;
export type FaqQueryInput = z.infer<typeof faqQuerySchema>;
