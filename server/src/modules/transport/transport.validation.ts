import { z } from 'zod';
import {
  BusCondition,
  BusIncidentCategory,
  BusIncidentStatus,
  BusPassPeriod,
  BusShift,
  DayOfWeek,
} from '@prisma/client';

export const idParamsSchema = z.object({
  id: z.string().min(1),
});

export const routeIdParamsSchema = z.object({
  routeId: z.string().min(1),
});

export const tripIdParamsSchema = z.object({
  tripId: z.string().min(1),
});

export const stopInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  sequence: z.number().int().min(1).max(200),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  scheduledOffsetMin: z.number().int().min(0).max(600).default(0),
  landmark: z.string().trim().max(160).optional(),
});

export const createRouteSchema = z.object({
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).optional(),
  stops: z.array(stopInputSchema).min(2).max(50),
});

export const updateRouteSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  isActive: z.boolean().optional(),
  stops: z.array(stopInputSchema).min(2).max(50).optional(),
});

export const createBusSchema = z.object({
  numberPlate: z.string().trim().min(4).max(24),
  label: z.string().trim().min(2).max(60),
  capacity: z.number().int().min(1).max(200),
  driverId: z.string().min(1).nullable().optional(),
  condition: z.nativeEnum(BusCondition).default(BusCondition.GOOD),
  notes: z.string().trim().max(400).optional(),
});

export const updateBusSchema = z.object({
  label: z.string().trim().min(2).max(60).optional(),
  capacity: z.number().int().min(1).max(200).optional(),
  driverId: z.string().min(1).nullable().optional(),
  condition: z.nativeEnum(BusCondition).optional(),
  notes: z.string().trim().max(400).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const createScheduleSchema = z.object({
  routeId: z.string().min(1),
  busId: z.string().min(1).nullable().optional(),
  dayOfWeek: z.nativeEnum(DayOfWeek),
  shift: z.nativeEnum(BusShift).default(BusShift.MORNING),
  departureTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM 24-hour format'),
  isHoliday: z.boolean().default(false),
  holidayDate: z.string().datetime().optional(),
});

export const subscribeRouteSchema = z.object({
  stopId: z.string().min(1).optional(),
});

export const applyPassSchema = z.object({
  routeId: z.string().min(1),
  stopId: z.string().min(1),
  period: z.nativeEnum(BusPassPeriod),
  feeReference: z.string().trim().max(80).optional(),
});

export const reviewPassSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  rejectionReason: z.string().trim().max(300).optional(),
});

export const startTripSchema = z.object({
  routeId: z.string().min(1),
  busId: z.string().min(1),
  scheduleId: z.string().min(1).optional(),
  delayMinutes: z.number().int().min(0).max(240).default(0),
  notes: z.string().trim().max(300).optional(),
});

export const updateLocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  speedKmh: z.number().min(0).max(180).optional(),
});

export const boardScanSchema = z.object({
  token: z.string().min(10),
});

export const announcementSchema = z.object({
  routeId: z.string().min(1).optional(),
  category: z.enum(['DELAY', 'ROUTE_CHANGE', 'CANCELLATION']),
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().min(3).max(600),
});

export const createIncidentSchema = z.object({
  tripId: z.string().min(1).optional(),
  routeId: z.string().min(1).optional(),
  category: z.nativeEnum(BusIncidentCategory),
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().min(5).max(1000),
});

export const reviewIncidentSchema = z.object({
  status: z.nativeEnum(BusIncidentStatus),
  resolutionNote: z.string().trim().max(500).optional(),
});

export const searchRoutesQuerySchema = z.object({
  stop: z.string().trim().max(100).optional(),
});

export type CreateRouteInput = z.infer<typeof createRouteSchema>;
export type UpdateRouteInput = z.infer<typeof updateRouteSchema>;
export type CreateBusInput = z.infer<typeof createBusSchema>;
export type UpdateBusInput = z.infer<typeof updateBusSchema>;
export type CreateScheduleInput = z.infer<typeof createScheduleSchema>;
export type SubscribeRouteInput = z.infer<typeof subscribeRouteSchema>;
export type ApplyPassInput = z.infer<typeof applyPassSchema>;
export type ReviewPassInput = z.infer<typeof reviewPassSchema>;
export type StartTripInput = z.infer<typeof startTripSchema>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;
export type BoardScanInput = z.infer<typeof boardScanSchema>;
export type AnnouncementInput = z.infer<typeof announcementSchema>;
export type CreateIncidentInput = z.infer<typeof createIncidentSchema>;
export type ReviewIncidentInput = z.infer<typeof reviewIncidentSchema>;
