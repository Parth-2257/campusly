import { DayOfWeek, MealType } from '@prisma/client';
import { z } from 'zod';

export const idParamsSchema = z.object({ id: z.string().min(1) });

export const hostelQuerySchema = z.object({
  hostelId: z.string().trim().min(1).optional(),
  date: z.string().trim().optional(),
});

export const upsertMenuSchema = z.object({
  hostelId: z.string().min(1),
  dayOfWeek: z.nativeEnum(DayOfWeek),
  breakfast: z.string().trim().min(1).max(500),
  lunch: z.string().trim().min(1).max(500),
  snacks: z.string().trim().min(1).max(500),
  dinner: z.string().trim().min(1).max(500),
});

export const skipMealSchema = z.object({
  mealDate: z.string().trim().min(8),
  mealType: z.nativeEnum(MealType),
  reason: z.string().trim().max(300).optional(),
});

export const rateMealSchema = z.object({
  mealDate: z.string().trim().min(8),
  mealType: z.nativeEnum(MealType),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});

export const reportFoodIssueSchema = z.object({
  mealDate: z.string().trim().min(8),
  mealType: z.nativeEnum(MealType),
  description: z.string().trim().min(5).max(1000),
});

export const updateFoodIssueSchema = z.object({
  status: z.enum(['OPEN', 'REVIEWED', 'RESOLVED']),
  wardenNote: z.string().trim().max(500).optional(),
});
