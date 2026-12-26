import {
  CarpoolReportStatus,
  CarpoolRequestStatus,
  CarpoolRideStatus,
  CarpoolVehicleType,
} from '@prisma/client';
import { z } from 'zod';

const booleanFromQuery = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') return undefined;
  if (value === true || value === 'true' || value === '1') return true;
  if (value === false || value === 'false' || value === '0') return false;
  return value;
}, z.boolean().optional());

const optionalPrice = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') return undefined;
  const num = Number(value);
  return Number.isNaN(num) ? value : num;
}, z.number().min(0).max(50_000).optional());

const WEEKDAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const;

export const rideIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const requestParamsSchema = z.object({
  id: z.string().min(1),
  requestId: z.string().min(1),
});

export const reportParamsSchema = z.object({
  reportId: z.string().min(1),
});

export const blockUserParamsSchema = z.object({
  userId: z.string().min(1),
});

export const createRideSchema = z
  .object({
    fromLocation: z.string().trim().min(2).max(120),
    toLocation: z.string().trim().min(2).max(120),
    departureTime: z.string().datetime({ offset: true }).or(z.string().min(10)),
    totalSeats: z.coerce.number().int().min(1).max(12),
    isFree: z.boolean().default(false),
    costPerSeat: z.coerce.number().min(0).max(50_000).default(0),
    vehicleType: z.nativeEnum(CarpoolVehicleType).default(CarpoolVehicleType.CAR),
    notes: z.string().trim().max(500).optional(),
    womenOnly: z.boolean().default(false),
    isRecurring: z.boolean().default(false),
    recurringDays: z.array(z.enum(WEEKDAYS)).max(7).default([]),
    recurringUntil: z.string().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.fromLocation.toLowerCase() === data.toLocation.toLowerCase()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['toLocation'],
        message: 'Destination must be different from the origin.',
      });
    }
    const dep = new Date(data.departureTime);
    if (Number.isNaN(dep.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['departureTime'],
        message: 'Please provide a valid departure date and time.',
      });
    }
    if (!data.isFree && data.costPerSeat <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['costPerSeat'],
        message: 'Cost per seat must be greater than 0 unless the ride is free.',
      });
    }
    if (data.isRecurring && data.recurringDays.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['recurringDays'],
        message: 'Select at least one day for recurring rides.',
      });
    }
  });

export const updateRideSchema = z.object({
  fromLocation: z.string().trim().min(2).max(120).optional(),
  toLocation: z.string().trim().min(2).max(120).optional(),
  departureTime: z.string().optional(),
  costPerSeat: z.coerce.number().min(0).max(50_000).optional(),
  isFree: z.boolean().optional(),
  vehicleType: z.nativeEnum(CarpoolVehicleType).optional(),
  notes: z.string().trim().max(500).optional(),
  womenOnly: z.boolean().optional(),
  status: z.enum([CarpoolRideStatus.COMPLETED, CarpoolRideStatus.CANCELLED]).optional(),
});

export const listRidesQuerySchema = z.object({
  from: z.string().trim().max(120).optional(),
  to: z.string().trim().max(120).optional(),
  date: z.string().trim().optional(), // YYYY-MM-DD
  timeFrom: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
  timeTo: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
  maxPrice: optionalPrice,
  isFree: booleanFromQuery,
  womenOnly: booleanFromQuery,
  includePast: booleanFromQuery,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(60).default(24),
});

export const createRequestSchema = z.object({
  seatsRequested: z.coerce.number().int().min(1).max(6).default(1),
  message: z.string().trim().max(400).optional(),
});

export const updateRequestStatusSchema = z.object({
  status: z.enum([
    CarpoolRequestStatus.ACCEPTED,
    CarpoolRequestStatus.REJECTED,
    CarpoolRequestStatus.CANCELLED,
  ]),
});

export const createCarpoolRatingSchema = z.object({
  rateeId: z.string().min(1),
  rating: z.coerce.number().int().min(1).max(5),
  review: z.string().trim().max(500).optional(),
});

export const createCarpoolReportSchema = z.object({
  rideId: z.string().min(1).optional(),
  reportedUserId: z.string().min(1),
  reason: z.string().trim().min(5).max(500),
});

export const resolveCarpoolReportSchema = z.object({
  status: z.enum([CarpoolReportStatus.REVIEWED, CarpoolReportStatus.DISMISSED]),
  resolutionNote: z.string().trim().max(300).optional(),
});

export const createBlockSchema = z.object({
  userId: z.string().min(1),
  reason: z.string().trim().max(300).optional(),
});

export type CreateRideInput = z.infer<typeof createRideSchema>;
export type UpdateRideInput = z.infer<typeof updateRideSchema>;
export type ListRidesQuery = z.infer<typeof listRidesQuerySchema>;
export type CreateRequestInput = z.infer<typeof createRequestSchema>;
export type UpdateRequestStatusInput = z.infer<typeof updateRequestStatusSchema>;
export type CreateCarpoolRatingInput = z.infer<typeof createCarpoolRatingSchema>;
export type CreateCarpoolReportInput = z.infer<typeof createCarpoolReportSchema>;
export type ResolveCarpoolReportInput = z.infer<typeof resolveCarpoolReportSchema>;
export type CreateBlockInput = z.infer<typeof createBlockSchema>;
