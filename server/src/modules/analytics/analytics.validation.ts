import { z } from 'zod';

export const analyticsQuerySchema = z.object({
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  departmentId: z.string().trim().optional(),
});

export const analyticsCsvParamsSchema = z.object({
  report: z.enum([
    'users',
    'attendance',
    'notifications',
    'library',
    'canteen',
    'fees',
    'placements',
    'feedback',
    'exams',
  ]),
});

export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
export type AnalyticsReportKey = z.infer<typeof analyticsCsvParamsSchema>['report'];
