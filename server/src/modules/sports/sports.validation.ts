import { z } from 'zod';
import { EquipmentCondition, EquipmentLoanStatus, SportFacilityType } from '@prisma/client';

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const facilityIdParamSchema = z.object({
  id: z.string().min(1),
});

export const blockIdParamSchema = z.object({
  id: z.string().min(1),
  blockId: z.string().min(1),
});

export const bookingIdParamSchema = z.object({
  id: z.string().min(1),
});

export const equipmentIdParamSchema = z.object({
  id: z.string().min(1),
});

export const loanIdParamSchema = z.object({
  id: z.string().min(1),
});

export const createFacilitySchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    sportType: z.nativeEnum(SportFacilityType),
    description: z.string().trim().max(1000).optional().nullable(),
    location: z.string().trim().max(200).optional().nullable(),
    rules: z.string().trim().max(2000).optional().nullable(),
    openTime: z.string().regex(timeRegex, 'Use HH:mm format').default('06:00'),
    closeTime: z.string().regex(timeRegex, 'Use HH:mm format').default('22:00'),
    slotDurationMinutes: z.coerce.number().int().min(15).max(240).default(60),
    capacityPerSlot: z.coerce.number().int().min(1).max(200).default(4),
    isActive: z.boolean().optional(),
  })
  .refine((data) => data.closeTime > data.openTime, {
    message: 'closeTime must be after openTime',
    path: ['closeTime'],
  });

export const updateFacilitySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  sportType: z.nativeEnum(SportFacilityType).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  location: z.string().trim().max(200).optional().nullable(),
  rules: z.string().trim().max(2000).optional().nullable(),
  openTime: z.string().regex(timeRegex, 'Use HH:mm format').optional(),
  closeTime: z.string().regex(timeRegex, 'Use HH:mm format').optional(),
  slotDurationMinutes: z.coerce.number().int().min(15).max(240).optional(),
  capacityPerSlot: z.coerce.number().int().min(1).max(200).optional(),
  isActive: z.boolean().optional(),
});

export const listFacilitiesQuerySchema = z.object({
  sportType: z.nativeEnum(SportFacilityType).optional(),
  includeInactive: z.coerce.boolean().optional(),
});

export const createBlockSchema = z
  .object({
    startDate: z.string().regex(dateRegex, 'Use YYYY-MM-DD format'),
    endDate: z.string().regex(dateRegex, 'Use YYYY-MM-DD format'),
    reason: z.string().trim().max(300).optional().nullable(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'endDate must be on or after startDate',
    path: ['endDate'],
  });

export const availabilityQuerySchema = z.object({
  date: z.string().regex(dateRegex, 'Use YYYY-MM-DD format'),
});

export const createSportsBookingSchema = z
  .object({
    facilityId: z.string().min(1),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
    isGroup: z.boolean().optional().default(false),
    memberIds: z.array(z.string().min(1)).max(30).optional().default([]),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .refine((data) => new Date(data.endTime).getTime() > new Date(data.startTime).getTime(), {
    message: 'endTime must be after startTime',
    path: ['endTime'],
  });

export const rescheduleSportsBookingSchema = z
  .object({
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
  })
  .refine((data) => new Date(data.endTime).getTime() > new Date(data.startTime).getTime(), {
    message: 'endTime must be after startTime',
    path: ['endTime'],
  });

export const staffTodayQuerySchema = z.object({
  date: z.string().regex(dateRegex, 'Use YYYY-MM-DD format').optional(),
  facilityId: z.string().min(1).optional(),
});

export const qrCheckInSchema = z.object({
  token: z.string().min(10),
});

export const createEquipmentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional().nullable(),
  totalQuantity: z.coerce.number().int().min(1).max(1000),
  condition: z.nativeEnum(EquipmentCondition).optional().default(EquipmentCondition.GOOD),
  defaultLoanHours: z.coerce.number().int().min(1).max(168).optional().default(2),
  isActive: z.boolean().optional(),
});

export const updateEquipmentSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  totalQuantity: z.coerce.number().int().min(0).max(1000).optional(),
  condition: z.nativeEnum(EquipmentCondition).optional(),
  defaultLoanHours: z.coerce.number().int().min(1).max(168).optional(),
  isActive: z.boolean().optional(),
});

export const listEquipmentQuerySchema = z.object({
  category: z.string().trim().optional(),
  includeInactive: z.coerce.boolean().optional(),
});

export const createLoanSchema = z.object({
  equipmentId: z.string().min(1),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
  dueAt: z.string().datetime().optional(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const listLoansQuerySchema = z.object({
  status: z.nativeEnum(EquipmentLoanStatus).optional(),
  overdueOnly: z.coerce.boolean().optional(),
});

export const searchUsersQuerySchema = z.object({
  q: z.string().trim().min(1).max(80),
});

export type CreateFacilityInput = z.infer<typeof createFacilitySchema>;
export type UpdateFacilityInput = z.infer<typeof updateFacilitySchema>;
export type CreateBlockInput = z.infer<typeof createBlockSchema>;
export type CreateSportsBookingInput = z.infer<typeof createSportsBookingSchema>;
export type RescheduleSportsBookingInput = z.infer<typeof rescheduleSportsBookingSchema>;
export type CreateEquipmentInput = z.infer<typeof createEquipmentSchema>;
export type UpdateEquipmentInput = z.infer<typeof updateEquipmentSchema>;
export type CreateLoanInput = z.infer<typeof createLoanSchema>;
