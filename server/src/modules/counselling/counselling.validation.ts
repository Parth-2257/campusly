import { CounsellingMode, CounsellingTopic, DayOfWeek, WellbeingMood } from '@prisma/client';
import { z } from 'zod';

const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const availabilityIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const bookingIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const resourceIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const createAvailabilitySchema = z
  .object({
    dayOfWeek: z.nativeEnum(DayOfWeek),
    startTime: z.string().regex(timeRegex, 'Start time must be HH:mm'),
    endTime: z.string().regex(timeRegex, 'End time must be HH:mm'),
    slotDurationMinutes: z.coerce.number().int().min(15).max(120).default(45),
    defaultMode: z.nativeEnum(CounsellingMode).default(CounsellingMode.IN_PERSON),
    defaultRoom: z.string().trim().max(100).optional(),
    defaultMeetingLink: z
      .string()
      .trim()
      .url('Meeting link must be a valid URL')
      .optional()
      .or(z.literal('')),
    isActive: z.boolean().optional().default(true),
  })
  .refine((d) => d.endTime > d.startTime, {
    message: 'End time must be after start time',
    path: ['endTime'],
  });

export const updateAvailabilitySchema = z
  .object({
    dayOfWeek: z.nativeEnum(DayOfWeek).optional(),
    startTime: z.string().regex(timeRegex).optional(),
    endTime: z.string().regex(timeRegex).optional(),
    slotDurationMinutes: z.coerce.number().int().min(15).max(120).optional(),
    defaultMode: z.nativeEnum(CounsellingMode).optional(),
    defaultRoom: z.string().trim().max(100).nullable().optional(),
    defaultMeetingLink: z
      .string()
      .trim()
      .url('Meeting link must be a valid URL')
      .nullable()
      .optional()
      .or(z.literal('')),
    isActive: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'Provide at least one field to update',
  });

export const listSlotsQuerySchema = z.object({
  counsellorId: z.string().min(1).optional(),
  days: z.coerce.number().int().min(1).max(30).default(14),
});

export const createBookingSchema = z.object({
  counsellorId: z.string().min(1, 'Counsellor is required'),
  startTime: z.string().datetime({ offset: true }),
  endTime: z.string().datetime({ offset: true }),
  topic: z.nativeEnum(CounsellingTopic),
  mode: z.nativeEnum(CounsellingMode),
  studentNote: z
    .string()
    .trim()
    .max(500, 'Note must be at most 500 characters')
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export const rescheduleBookingSchema = z.object({
  startTime: z.string().datetime({ offset: true }),
  endTime: z.string().datetime({ offset: true }),
  mode: z.nativeEnum(CounsellingMode).optional(),
});

export const updateBookingDetailsSchema = z.object({
  room: z.string().trim().max(100).nullable().optional(),
  meetingLink: z
    .string()
    .trim()
    .url('Meeting link must be a valid URL')
    .nullable()
    .optional()
    .or(z.literal('')),
  status: z.enum(['COMPLETED']).optional(),
});

export const upsertSessionNoteSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Session note cannot be empty')
    .max(5000, 'Session note must be at most 5000 characters'),
  followUpRecommended: z.boolean().optional().default(false),
});

export const createResourceSchema = z.object({
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().min(5).max(400),
  content: z.string().trim().min(10).max(10000),
  category: z.string().trim().min(2).max(50),
  resourceType: z.enum(['ARTICLE', 'HELPLINE']).default('ARTICLE'),
  phone: z.string().trim().max(60).optional(),
  url: z.string().trim().url('URL must be valid').optional().or(z.literal('')),
  isPublished: z.boolean().optional().default(true),
  isUrgent: z.boolean().optional().default(false),
  sortOrder: z.coerce.number().int().min(0).max(999).optional().default(0),
});

export const updateResourceSchema = createResourceSchema
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: 'Provide at least one field to update' });

export const upsertWellbeingCheckInSchema = z.object({
  moodScore: z.coerce.number().int().min(1).max(5),
  moodLabel: z.nativeEnum(WellbeingMood).optional(),
  energyScore: z.coerce.number().int().min(1).max(5).optional(),
  reflection: z
    .string()
    .trim()
    .max(600)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  weekStart: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export type CreateAvailabilityInput = z.infer<typeof createAvailabilitySchema>;
export type UpdateAvailabilityInput = z.infer<typeof updateAvailabilitySchema>;
export type ListSlotsQuery = z.infer<typeof listSlotsQuerySchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type RescheduleBookingInput = z.infer<typeof rescheduleBookingSchema>;
export type UpdateBookingDetailsInput = z.infer<typeof updateBookingDetailsSchema>;
export type UpsertSessionNoteInput = z.infer<typeof upsertSessionNoteSchema>;
export type CreateResourceInput = z.infer<typeof createResourceSchema>;
export type UpdateResourceInput = z.infer<typeof updateResourceSchema>;
export type UpsertWellbeingCheckInInput = z.infer<typeof upsertWellbeingCheckInSchema>;
