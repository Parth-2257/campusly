import { z } from 'zod';

export const widgetConfigSchema = z.object({
  id: z.string().trim().min(1).max(40),
  visible: z.boolean(),
  order: z.number().int().min(0).max(50),
});

export const updatePreferencesSchema = z.object({
  preferredLanguage: z.enum(['en', 'hi']).optional(),
  dashboardWidgets: z.array(widgetConfigSchema).max(20).optional(),
});

export const globalSearchQuerySchema = z.object({
  q: z.string().trim().min(2, 'Search query must be at least 2 characters').max(80),
});

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
export type WidgetConfig = z.infer<typeof widgetConfigSchema>;
