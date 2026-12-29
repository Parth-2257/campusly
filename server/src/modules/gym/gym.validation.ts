import { z } from 'zod';
import { GymMembershipStatus } from '@prisma/client';

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const idParamSchema = z.object({
  id: z.string().min(1),
});

export const createGymPlanSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  durationDays: z.coerce.number().int().min(1).max(730),
  pricePaise: z.coerce.number().int().min(0).max(100000000),
  features: z.array(z.string().trim().min(1).max(120)).max(20).optional().default([]),
  isActive: z.boolean().optional(),
});

export const updateGymPlanSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).optional().nullable(),
  durationDays: z.coerce.number().int().min(1).max(730).optional(),
  pricePaise: z.coerce.number().int().min(0).max(100000000).optional(),
  features: z.array(z.string().trim().min(1).max(120)).max(20).optional(),
  isActive: z.boolean().optional(),
});

export const requestMembershipSchema = z.object({
  planId: z.string().min(1),
  startDate: z.string().regex(dateRegex, 'Use YYYY-MM-DD format'),
  feeReferenceId: z.string().trim().max(120).optional().nullable(),
});

export const reviewMembershipSchema = z.object({
  status: z.enum([GymMembershipStatus.ACTIVE, GymMembershipStatus.REJECTED]),
  rejectionReason: z.string().trim().max(400).optional().nullable(),
  feeReferenceId: z.string().trim().max(120).optional().nullable(),
});

export const createSlotConfigSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    startTime: z.string().regex(timeRegex, 'Use HH:mm format'),
    endTime: z.string().regex(timeRegex, 'Use HH:mm format'),
    capacity: z.coerce.number().int().min(1).max(300).default(30),
    isActive: z.boolean().optional(),
  })
  .refine((d) => d.endTime > d.startTime, {
    message: 'endTime must be after startTime',
    path: ['endTime'],
  });

export const slotsQuerySchema = z.object({
  date: z.string().regex(dateRegex, 'Use YYYY-MM-DD format').optional(),
});

export const bookGymSlotSchema = z.object({
  slotConfigId: z.string().min(1),
  date: z.string().regex(dateRegex, 'Use YYYY-MM-DD format'),
});

export const createWorkoutPlanSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(800).optional().nullable(),
  level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).default('BEGINNER'),
  exercises: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        sets: z.coerce.number().int().min(1).max(30),
        reps: z.string().trim().min(1).max(40),
        restSeconds: z.coerce.number().int().min(0).max(600).optional(),
        notes: z.string().trim().max(200).optional(),
      }),
    )
    .min(1)
    .max(30),
  isPublished: z.boolean().optional().default(true),
});

export const createWorkoutLogSchema = z.object({
  planId: z.string().min(1).optional().nullable(),
  workoutDate: z.string().datetime().optional(),
  exercise: z.string().trim().min(1).max(120),
  sets: z.coerce.number().int().min(1).max(50),
  reps: z.coerce.number().int().min(1).max(500),
  weightKg: z.coerce.number().min(0).max(1000).optional().nullable(),
  durationMinutes: z.coerce.number().int().min(1).max(600).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
});

export const workoutHistoryQuerySchema = z.object({
  exercise: z.string().trim().optional(),
});

export type CreateGymPlanInput = z.infer<typeof createGymPlanSchema>;
export type UpdateGymPlanInput = z.infer<typeof updateGymPlanSchema>;
export type RequestMembershipInput = z.infer<typeof requestMembershipSchema>;
export type ReviewMembershipInput = z.infer<typeof reviewMembershipSchema>;
export type CreateSlotConfigInput = z.infer<typeof createSlotConfigSchema>;
export type CreateWorkoutPlanInput = z.infer<typeof createWorkoutPlanSchema>;
export type CreateWorkoutLogInput = z.infer<typeof createWorkoutLogSchema>;
