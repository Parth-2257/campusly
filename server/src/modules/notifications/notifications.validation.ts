import { z } from 'zod';

export const NOTIFICATION_TYPES = [
  'NOTICE',
  'CHAT',
  'ASSIGNMENT',
  'ATTENDANCE',
  'DOUBT',
  'CLUB',
  'EVENT',
  'LOST_FOUND',
  'CANTEEN',
  'SYSTEM',
] as const;

export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  unreadOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  type: z.string().trim().min(1).max(40).optional(),
});

export const notificationIdParamsSchema = z.object({
  id: z.string().trim().min(1),
});

export const updatePreferencesSchema = z.object({
  pushEnabled: z.boolean().optional(),
  disabledTypes: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
});

export const pushSubscribeSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({
    p256dh: z.string().min(1).max(500),
    auth: z.string().min(1).max(500),
  }),
  userAgent: z.string().max(300).optional(),
});

export const pushUnsubscribeSchema = z.object({
  endpoint: z.string().url().max(1000),
});

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
export type PushSubscribeInput = z.infer<typeof pushSubscribeSchema>;
export type PushUnsubscribeInput = z.infer<typeof pushUnsubscribeSchema>;
