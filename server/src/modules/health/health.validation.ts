import { z } from 'zod';
import { DayOfWeek, HealthAwarenessType, SymptomCategory } from '@prisma/client';

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const idParamSchema = z.object({
  id: z.string().min(1),
});

export const createAvailabilitySchema = z
  .object({
    dayOfWeek: z.nativeEnum(DayOfWeek),
    startTime: z.string().regex(timeRegex, 'Use HH:mm format'),
    endTime: z.string().regex(timeRegex, 'Use HH:mm format'),
    slotDurationMinutes: z.coerce.number().int().min(10).max(120).default(20),
    room: z.string().trim().max(80).optional().nullable(),
  })
  .refine((d) => d.endTime > d.startTime, {
    message: 'endTime must be after startTime',
    path: ['endTime'],
  });

export const doctorSlotsQuerySchema = z.object({
  doctorId: z.string().min(1),
  date: z.string().regex(dateRegex, 'Use YYYY-MM-DD format'),
});

export const bookAppointmentSchema = z
  .object({
    doctorId: z.string().min(1),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
    symptomCategory: z.nativeEnum(SymptomCategory).default(SymptomCategory.GENERAL),
    reason: z.string().trim().min(3).max(400),
    shareHealthProfile: z.boolean().default(false),
  })
  .refine((d) => new Date(d.endTime).getTime() > new Date(d.startTime).getTime(), {
    message: 'endTime must be after startTime',
    path: ['endTime'],
  });

export const rescheduleAppointmentSchema = z
  .object({
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
  })
  .refine((d) => new Date(d.endTime).getTime() > new Date(d.startTime).getTime(), {
    message: 'endTime must be after startTime',
    path: ['endTime'],
  });

export const cancelAppointmentSchema = z.object({
  reason: z.string().trim().max(250).optional().nullable(),
});

export const upsertVisitRecordSchema = z.object({
  diagnosis: z.string().trim().min(2).max(2000),
  prescription: z.string().trim().min(2).max(3000),
  advice: z.string().trim().max(2000).optional().nullable(),
  followUpDate: z.string().datetime().optional().nullable(),
});

export const updateHealthProfileSchema = z.object({
  bloodGroup: z.string().trim().max(12).optional().nullable(),
  allergies: z.string().trim().max(1000).optional().nullable(),
  chronicConditions: z.string().trim().max(1000).optional().nullable(),
  medications: z.string().trim().max(1000).optional().nullable(),
  emergencyContactName: z.string().trim().max(120).optional().nullable(),
  emergencyContactPhone: z.string().trim().max(30).optional().nullable(),
  emergencyContactRelation: z.string().trim().max(60).optional().nullable(),
});

export const issueCertificateSchema = z
  .object({
    studentId: z.string().min(1),
    appointmentId: z.string().min(1).optional().nullable(),
    visitRecordId: z.string().min(1).optional().nullable(),
    validFrom: z.string().regex(dateRegex, 'Use YYYY-MM-DD format'),
    validUntil: z.string().regex(dateRegex, 'Use YYYY-MM-DD format'),
    remarks: z
      .string()
      .trim()
      .min(3)
      .max(300)
      .default('Advised medical rest for recovery.'),
  })
  .refine((d) => d.validUntil >= d.validFrom, {
    message: 'validUntil must be on or after validFrom',
    path: ['validUntil'],
  });

export const verifyCertificateQuerySchema = z.object({
  token: z.string().min(10),
});

export const createMedicineSchema = z.object({
  name: z.string().trim().min(2).max(140),
  category: z.string().trim().min(2).max(80),
  unit: z.string().trim().min(1).max(40).default('tablets'),
  quantity: z.coerce.number().int().min(0).max(1000000),
  lowStockThreshold: z.coerce.number().int().min(0).max(10000).default(10),
  batchNumber: z.string().trim().max(80).optional().nullable(),
  expiryDate: z.string().datetime().optional().nullable(),
});

export const updateMedicineSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  unit: z.string().trim().min(1).max(40).optional(),
  quantity: z.coerce.number().int().min(0).max(1000000).optional(),
  lowStockThreshold: z.coerce.number().int().min(0).max(10000).optional(),
  batchNumber: z.string().trim().max(80).optional().nullable(),
  expiryDate: z.string().datetime().optional().nullable(),
});

export const createAwarenessSchema = z.object({
  type: z.nativeEnum(HealthAwarenessType).default(HealthAwarenessType.TIP),
  title: z.string().trim().min(3).max(160),
  content: z.string().trim().min(5).max(3000),
  eventDate: z.string().datetime().optional().nullable(),
  location: z.string().trim().max(200).optional().nullable(),
  isPublished: z.boolean().optional().default(true),
});

export type CreateAvailabilityInput = z.infer<typeof createAvailabilitySchema>;
export type BookAppointmentInput = z.infer<typeof bookAppointmentSchema>;
export type RescheduleAppointmentInput = z.infer<typeof rescheduleAppointmentSchema>;
export type UpsertVisitRecordInput = z.infer<typeof upsertVisitRecordSchema>;
export type UpdateHealthProfileInput = z.infer<typeof updateHealthProfileSchema>;
export type IssueCertificateInput = z.infer<typeof issueCertificateSchema>;
export type CreateMedicineInput = z.infer<typeof createMedicineSchema>;
export type UpdateMedicineInput = z.infer<typeof updateMedicineSchema>;
export type CreateAwarenessInput = z.infer<typeof createAwarenessSchema>;
