import { EventRegistrationStatus, EventStatus } from '@prisma/client';
import { z } from 'zod';

export const eventIdParamsSchema = z.object({
  id: z.string().min(1, 'Event ID is required'),
});

export const eventCheckInParamsSchema = z.object({
  id: z.string().min(1, 'Event ID is required'),
  registrationId: z.string().min(1, 'Registration ID is required'),
});

export const listEventsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  clubId: z.string().min(1).optional(),
  dateFrom: z
    .string()
    .datetime({ offset: true })
    .optional()
    .or(
      z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    ),
  dateTo: z
    .string()
    .datetime({ offset: true })
    .optional()
    .or(
      z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    ),
  status: z.nativeEnum(EventStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(24),
});

export const createEventSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(140),
    description: z.string().trim().min(10, 'Description must be at least 10 characters').max(4000),
    category: z.string().trim().min(2, 'Category is required').max(60),
    venue: z.string().trim().min(2, 'Venue is required').max(160),
    startTime: z.coerce.date(),
    endTime: z.coerce.date(),
    capacity: z.coerce.number().int().min(1, 'Capacity must be at least 1').max(10000),
    clubId: z
      .union([z.string().trim().min(1), z.literal(''), z.null()])
      .optional()
      .transform((v) => (v === '' ? null : v)),
  })
  .refine((d) => d.endTime > d.startTime, {
    message: 'End time must be after start time',
    path: ['endTime'],
  });

export const updateEventSchema = z.object({
  title: z.string().trim().min(3).max(140).optional(),
  description: z.string().trim().min(10).max(4000).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  venue: z.string().trim().min(2).max(160).optional(),
  startTime: z.coerce.date().optional(),
  endTime: z.coerce.date().optional(),
  capacity: z.coerce.number().int().min(1).max(10000).optional(),
  clubId: z
    .union([z.string().trim().min(1), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' ? null : v)),
});

export const listAttendeesQuerySchema = z.object({
  status: z.nativeEnum(EventRegistrationStatus).optional(),
  search: z.string().trim().max(100).optional(),
});

export const checkInBodySchema = z.object({
  checkedIn: z.boolean().default(true),
});

export type ListEventsQuery = z.infer<typeof listEventsQuerySchema>;
export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type ListAttendeesQuery = z.infer<typeof listAttendeesQuerySchema>;
export type CheckInBodyInput = z.infer<typeof checkInBodySchema>;
