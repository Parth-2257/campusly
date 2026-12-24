import { z } from 'zod';

const tagsFromInput = z.preprocess(
  (val) => {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (!trimmed) return [];
      if (trimmed.startsWith('[')) {
        try {
          const parsed: unknown = JSON.parse(trimmed);
          if (Array.isArray(parsed)) return parsed;
        } catch {
          // Fall through to comma split
        }
      }
      return trimmed
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
    return val;
  },
  z.array(z.string().trim().min(1).max(30)).max(10),
);

const booleanFromQuery = z.preprocess((val) => {
  if (val === 'true' || val === '1') return true;
  if (val === 'false' || val === '0') return false;
  return val;
}, z.boolean());

export const noteIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const reportIdParamsSchema = z.object({
  reportId: z.string().min(1),
});

export const listNotesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  courseId: z.string().min(1).optional(),
  departmentId: z.string().min(1).optional(),
  semester: z.coerce.number().int().min(1).max(12).optional(),
  tag: z.string().trim().min(1).max(30).optional(),
  bookmarked: booleanFromQuery.optional(),
  sort: z.enum(['newest', 'most_downloaded', 'top_rated']).optional().default('newest'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

export const createNoteSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(150),
  description: z.string().trim().max(2000).optional(),
  courseId: z.string().min(1, 'Course is required'),
  subject: z.string().trim().min(2, 'Subject is required').max(100),
  semester: z.coerce.number().int().min(1).max(12),
  tags: tagsFromInput.optional().default([]),
});

export const updateNoteSchema = z.object({
  title: z.string().trim().min(3).max(150).optional(),
  description: z.string().trim().max(2000).optional().nullable(),
  courseId: z.string().min(1).optional(),
  subject: z.string().trim().min(2).max(100).optional(),
  semester: z.coerce.number().int().min(1).max(12).optional(),
  tags: tagsFromInput.optional(),
});

export const rateNoteSchema = z.object({
  rating: z.coerce.number().int().min(1, 'Rating must be between 1 and 5').max(5),
});

export const reportNoteSchema = z.object({
  reason: z.string().trim().min(5, 'Please provide a brief reason').max(500),
});

export const resolveReportSchema = z.object({
  status: z.enum(['REVIEWED', 'DISMISSED']),
});

export type ListNotesQuery = z.infer<typeof listNotesQuerySchema>;
export type CreateNoteInput = z.infer<typeof createNoteSchema>;
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;
export type RateNoteInput = z.infer<typeof rateNoteSchema>;
export type ReportNoteInput = z.infer<typeof reportNoteSchema>;
export type ResolveReportInput = z.infer<typeof resolveReportSchema>;
