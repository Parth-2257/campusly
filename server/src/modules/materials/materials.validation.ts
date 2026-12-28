import { z } from 'zod';

export const courseIdParamsSchema = z.object({
  courseId: z.string().min(1),
});

export const materialIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const listMaterialsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  type: z.enum(['FILE', 'LINK', 'NOTE']).optional(),
  unit: z.string().trim().max(80).optional(),
  includeDrafts: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const createMaterialSchema = z.object({
  courseId: z.string().min(1),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).optional(),
  unit: z.string().trim().min(1).max(80),
  tags: z
    .union([z.array(z.string().trim().max(40)), z.string()])
    .optional()
    .transform((val) => {
      if (!val) return [];
      if (Array.isArray(val)) return val.filter(Boolean);
      return val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }),
  type: z.enum(['FILE', 'LINK', 'NOTE']),
  linkUrl: z.string().trim().url().optional().or(z.literal('')),
  content: z.string().trim().max(20000).optional(),
  isDraft: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
  publishAt: z.string().datetime().optional().or(z.literal('')),
});

export const updateMaterialSchema = z.object({
  title: z.string().trim().min(2).max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  unit: z.string().trim().min(1).max(80).optional(),
  tags: z
    .union([z.array(z.string().trim().max(40)), z.string()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (Array.isArray(val)) return val.filter(Boolean);
      return val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }),
  linkUrl: z.string().trim().url().optional().or(z.literal('')),
  content: z.string().trim().max(20000).optional(),
  isDraft: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === true || v === 'true')),
  publishAt: z.string().datetime().optional().or(z.literal('')).nullable(),
});

export const reorderMaterialsSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1),
});
