import { z } from 'zod';

export const conversationIdParamsSchema = z.object({
  id: z.string().trim().min(1),
});

export const courseIdParamsSchema = z.object({
  courseId: z.string().trim().min(1),
});

export const memberParamsSchema = z.object({
  id: z.string().trim().min(1),
  userId: z.string().trim().min(1),
});

export const messageIdParamsSchema = z.object({
  messageId: z.string().trim().min(1),
});

export const attachmentParamsSchema = z.object({
  id: z.string().trim().min(1),
  messageId: z.string().trim().min(1),
});

export const createDirectSchema = z.object({
  targetUserId: z.string().trim().min(1),
});

export const createGroupSchema = z.object({
  name: z.string().trim().min(2).max(80),
  memberIds: z.array(z.string().trim().min(1)).min(1).max(100),
});

export const renameConversationSchema = z.object({
  name: z.string().trim().min(2).max(80),
});

export const addMembersSchema = z.object({
  memberIds: z.array(z.string().trim().min(1)).min(1).max(50),
});

export const listMessagesQuerySchema = z.object({
  cursor: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
  search: z.string().trim().min(1).max(100).optional(),
});

export const sendMessageSchema = z.object({
  content: z.string().trim().min(1, 'Message cannot be empty').max(2000),
});

export const sendAttachmentBodySchema = z.object({
  content: z.string().trim().max(2000).optional().default(''),
});

export const deleteMessageQuerySchema = z.object({
  scope: z.enum(['self', 'everyone']).default('self'),
});

export const toggleMuteSchema = z.object({
  muted: z.boolean(),
});

export const searchUsersQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type CreateDirectInput = z.infer<typeof createDirectSchema>;
export type CreateGroupInput = z.infer<typeof createGroupSchema>;
export type RenameConversationInput = z.infer<typeof renameConversationSchema>;
export type AddMembersInput = z.infer<typeof addMembersSchema>;
export type ListMessagesQuery = z.infer<typeof listMessagesQuerySchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;
export type DeleteMessageQuery = z.infer<typeof deleteMessageQuerySchema>;
export type ToggleMuteInput = z.infer<typeof toggleMuteSchema>;
export type SearchUsersQuery = z.infer<typeof searchUsersQuerySchema>;
