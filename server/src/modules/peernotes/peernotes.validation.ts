import { z } from 'zod';

const tagsInputSchema = z
  .union([z.array(z.string().trim().min(1).max(32)), z.string()])
  .optional()
  .transform((val) => {
    if (!val) return [];
    if (Array.isArray(val)) return val;
    return val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  });

const booleanInputSchema = z
  .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
  .optional()
  .transform((val) => val === true || val === 'true' || val === '1');

export const peerNoteIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const peerNoteReportIdParamsSchema = z.object({
  reportId: z.string().min(1),
});

export const listPeerNotesQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  courseId: z.string().min(1).optional(),
  departmentId: z.string().min(1).optional(),
  semester: z.coerce.number().int().min(1).max(12).optional(),
  tag: z.string().trim().max(40).optional(),
  sort: z.enum(['recent', 'rating', 'downloads']).default('recent'),
  bookmarkedOnly: booleanInputSchema,
  verifiedOnly: booleanInputSchema,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export const createPeerNoteSchema = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().max(1500).optional(),
  unitOrTopic: z.string().trim().min(2).max(100),
  courseId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined)),
  departmentId: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined)),
  semester: z.coerce.number().int().min(1).max(12).optional(),
  tags: tagsInputSchema,
  externalUrl: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(z.string().url().max(500).optional()),
  acceptedTerms: booleanInputSchema,
});

export const ratePeerNoteSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  review: z.string().trim().max(600).optional(),
});

export const reportPeerNoteSchema = z.object({
  reason: z.enum(['COPYRIGHT', 'WRONG_CONTENT', 'SPAM', 'OTHER']),
  details: z.string().trim().max(600).optional(),
});

export const resolvePeerNoteReportSchema = z.object({
  status: z.enum(['REVIEWED', 'DISMISSED']),
  hideNote: z.boolean().optional(),
});

export type ListPeerNotesQuery = z.infer<typeof listPeerNotesQuerySchema>;
export type CreatePeerNoteInput = z.infer<typeof createPeerNoteSchema>;
export type RatePeerNoteInput = z.infer<typeof ratePeerNoteSchema>;
export type ReportPeerNoteInput = z.infer<typeof reportPeerNoteSchema>;
