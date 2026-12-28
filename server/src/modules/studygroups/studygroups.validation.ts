import { z } from 'zod';

const booleanInputSchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .optional()
  .transform((val) => val === true || val === 'true' || val === '1');

export const groupIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const memberParamsSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
});

export const requestParamsSchema = z.object({
  id: z.string().min(1),
  requestId: z.string().min(1),
});

export const messageParamsSchema = z.object({
  id: z.string().min(1),
  messageId: z.string().min(1),
});

export const resourceParamsSchema = z.object({
  id: z.string().min(1),
  resourceId: z.string().min(1),
});

export const sessionParamsSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
});

export const goalParamsSchema = z.object({
  id: z.string().min(1),
  goalId: z.string().min(1),
});

export const listStudyGroupsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  courseId: z.string().min(1).optional(),
  departmentId: z.string().min(1).optional(),
  topic: z.string().trim().max(80).optional(),
  openOnly: booleanInputSchema,
  myGroupsOnly: booleanInputSchema,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export const createStudyGroupSchema = z.object({
  name: z.string().trim().min(3).max(100),
  description: z.string().trim().min(10).max(1500),
  topic: z.string().trim().min(2).max(80),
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
  maxSize: z.coerce.number().int().min(2).max(100).default(12),
  privacy: z.enum(['PUBLIC', 'APPROVAL_REQUIRED', 'INVITE_ONLY']).default('PUBLIC'),
  meetingPreference: z.enum(['ONLINE', 'ON_CAMPUS', 'HYBRID']).default('HYBRID'),
});

export const joinByInviteSchema = z.object({
  inviteCode: z.string().trim().min(4).max(32),
});

export const requestJoinSchema = z.object({
  message: z.string().trim().max(400).optional(),
});

export const reviewJoinRequestSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
});

export const updateMemberModerationSchema = z.object({
  isMuted: z.boolean().optional(),
  muteHours: z.coerce.number().int().min(1).max(168).optional(),
  role: z.enum(['ADMIN', 'MEMBER']).optional(),
});

export const createGroupMessageSchema = z.object({
  content: z.string().trim().min(1).max(4000),
});

export const createGroupResourceSchema = z.object({
  title: z.string().trim().min(2).max(120),
  type: z.enum(['FILE', 'LINK']).default('LINK'),
  url: z.string().trim().url().max(500).optional(),
});

export const createGroupSessionSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(1000).optional(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().optional(),
  location: z.string().trim().min(2).max(250),
  isOnline: booleanInputSchema,
});

export const rsvpSessionSchema = z.object({
  status: z.enum(['GOING', 'MAYBE', 'NOT_GOING']),
});

export const createGroupGoalSchema = z.object({
  title: z.string().trim().min(2).max(180),
});

export const reportStudyGroupSchema = z.object({
  messageId: z.string().min(1).optional(),
  reason: z.string().trim().min(3).max(500),
});

export type ListStudyGroupsQuery = z.infer<typeof listStudyGroupsQuerySchema>;
export type CreateStudyGroupInput = z.infer<typeof createStudyGroupSchema>;
export type CreateGroupSessionInput = z.infer<typeof createGroupSessionSchema>;
export type CreateGroupResourceInput = z.infer<typeof createGroupResourceSchema>;
