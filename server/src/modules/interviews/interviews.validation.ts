import { InterviewBookingStatus, InterviewSlotStatus, InterviewTopic, Role } from '@prisma/client';
import { z } from 'zod';

const optionalTrimmed = (max: number) =>
  z
    .union([z.string().trim().max(max), z.null()])
    .optional()
    .transform((v) => (v === '' ? null : v));

const meetingUrlSchema = z
  .union([
    z
      .string()
      .trim()
      .url('Meeting link must be a valid URL (e.g. https://meet.google.com/...)')
      .max(500)
      .refine((v) => v.startsWith('https://') || v.startsWith('http://'), {
        message: 'Meeting link must start with http:// or https://',
      }),
    z.literal(''),
    z.null(),
  ])
  .optional()
  .transform((v) => (v === '' ? null : v));

export const idParamsSchema = z.object({
  id: z.string().min(1, 'ID is required'),
});

export const listMentorsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  role: z.nativeEnum(Role).optional(),
  topic: z.nativeEnum(InterviewTopic).optional(),
  departmentId: z.string().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const listSlotsQuerySchema = z.object({
  mentorId: z.string().min(1).optional(),
  topic: z.nativeEnum(InterviewTopic).optional(),
  status: z.nativeEnum(InterviewSlotStatus).optional(),
  onlyUpcoming: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? true : v === 'true')),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const createSlotSchema = z
  .object({
    startTime: z.string().datetime({ message: 'Valid ISO startTime is required' }),
    endTime: z.string().datetime({ message: 'Valid ISO endTime is required' }),
    topics: z.array(z.nativeEnum(InterviewTopic)).min(1, 'Select at least one topic').max(4),
    title: optionalTrimmed(120),
    notes: optionalTrimmed(500),
    meetingLink: meetingUrlSchema,
  })
  .refine((data) => new Date(data.endTime).getTime() > new Date(data.startTime).getTime(), {
    message: 'End time must be after start time',
    path: ['endTime'],
  });

export const updateSlotSchema = z.object({
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
  topics: z.array(z.nativeEnum(InterviewTopic)).min(1).max(4).optional(),
  title: optionalTrimmed(120),
  notes: optionalTrimmed(500),
  meetingLink: meetingUrlSchema,
});

export const createBookingSchema = z.object({
  slotId: z.string().min(1, 'Slot ID is required'),
  topic: z.nativeEnum(InterviewTopic),
  studentNotes: optionalTrimmed(500),
});

export const cancelBookingSchema = z.object({
  reason: optionalTrimmed(400),
});

export const rescheduleBookingSchema = z.object({
  newSlotId: z.string().min(1, 'New slot ID is required'),
  topic: z.nativeEnum(InterviewTopic).optional(),
  studentNotes: optionalTrimmed(500),
});

export const updateBookingSchema = z.object({
  meetingLink: meetingUrlSchema,
  status: z
    .enum([
      InterviewBookingStatus.BOOKED,
      InterviewBookingStatus.COMPLETED,
      InterviewBookingStatus.NO_SHOW,
    ])
    .optional(),
});

export const submitFeedbackSchema = z.object({
  communication: z.coerce.number().int().min(1).max(5),
  technical: z.coerce.number().int().min(1).max(5),
  confidence: z.coerce.number().int().min(1).max(5),
  strengths: optionalTrimmed(600),
  improvements: optionalTrimmed(600),
  comments: z.string().trim().min(5, 'Feedback comments must be at least 5 characters').max(1500),
});

export type ListMentorsQuery = z.infer<typeof listMentorsQuerySchema>;
export type ListSlotsQuery = z.infer<typeof listSlotsQuerySchema>;
export type CreateSlotInput = z.infer<typeof createSlotSchema>;
export type UpdateSlotInput = z.infer<typeof updateSlotSchema>;
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;
export type RescheduleBookingInput = z.infer<typeof rescheduleBookingSchema>;
export type UpdateBookingInput = z.infer<typeof updateBookingSchema>;
export type SubmitFeedbackInput = z.infer<typeof submitFeedbackSchema>;
