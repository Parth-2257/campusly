import {
  PlacementApplicationStatus,
  PlacementPostingStatus,
  PlacementPostingType,
} from '@prisma/client';
import { z } from 'zod';

const stringArrayFromForm = z.preprocess(
  (value) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (Array.isArray(value)) {
      return value.map((item) => String(item).trim()).filter(Boolean);
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed) return [];
      if (trimmed.startsWith('[')) {
        try {
          const parsed = JSON.parse(trimmed) as unknown;
          if (Array.isArray(parsed)) {
            return parsed.map((item) => String(item).trim()).filter(Boolean);
          }
        } catch {
          // Fallback to comma-splitting below
        }
      }
      return trimmed
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    }
    return value;
  },
  z.array(z.string().trim().min(1).max(80)).optional(),
);

const numberArrayFromForm = z.preprocess(
  (value) => {
    if (value === undefined || value === null || value === '') return undefined;
    const rawList = Array.isArray(value)
      ? value
      : typeof value === 'string'
        ? value.trim().startsWith('[')
          ? (() => {
              try {
                const parsed = JSON.parse(value.trim()) as unknown;
                return Array.isArray(parsed) ? parsed : [value];
              } catch {
                return value.split(',');
              }
            })()
          : value.split(',')
        : [value];
    return rawList
      .map((item) => String(item).trim())
      .filter(Boolean)
      .map((item) => Number(item));
  },
  z.array(z.number().int().min(2000).max(2100)).optional(),
);

const extraQuestionSchema = z.object({
  id: z.string().trim().min(1).max(60),
  label: z.string().trim().min(2).max(240),
  required: z.boolean().default(false),
});

const extraQuestionsFromForm = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}, z.array(extraQuestionSchema).max(10).optional());

const answersFromForm = z.preprocess(
  (value) => {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value === 'string') {
      try {
        return JSON.parse(value) as unknown;
      } catch {
        return value;
      }
    }
    return value;
  },
  z.record(z.string().max(2000)).optional(),
);

const optionalUrlSchema = z
  .union([
    z.string().trim().url('Must be a valid URL (include https://)').max(300),
    z.literal(''),
    z.null(),
  ])
  .optional()
  .transform((v) => (v === '' ? null : v));

export const idParamsSchema = z.object({
  id: z.string().min(1, 'ID is required'),
});

// Profile
export const updatePlacementProfileSchema = z.object({
  cgpa: z.union([z.coerce.number().min(0).max(10), z.null()]).optional(),
  graduationYear: z.union([z.coerce.number().int().min(2000).max(2100), z.null()]).optional(),
  skills: stringArrayFromForm.transform((arr) => arr ?? undefined),
  linkedinUrl: optionalUrlSchema,
  githubUrl: optionalUrlSchema,
  portfolioUrl: optionalUrlSchema,
});

// Companies
export const listCompaniesQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
});

export const createCompanySchema = z.object({
  name: z.string().trim().min(2).max(120),
  website: optionalUrlSchema,
  industry: z.string().trim().max(80).optional(),
  description: z.string().trim().max(1500).optional(),
});

export const updateCompanySchema = createCompanySchema.partial();

// Postings
export const listPostingsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  type: z.nativeEnum(PlacementPostingType).optional(),
  status: z.nativeEnum(PlacementPostingStatus).optional(),
  companyId: z.string().min(1).optional(),
  department: z.string().trim().max(20).optional(),
  location: z.string().trim().max(100).optional(),
  deadlineBefore: z.string().optional(),
  eligibleOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  bookmarkedOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  sortBy: z.enum(['deadline', 'newest', 'package']).default('deadline'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const createPostingSchema = z.object({
  companyId: z.string().min(1, 'Company is required'),
  title: z.string().trim().min(3).max(140),
  type: z.nativeEnum(PlacementPostingType),
  status: z.nativeEnum(PlacementPostingStatus).default(PlacementPostingStatus.OPEN),
  location: z.string().trim().min(2).max(120),
  workMode: z.enum(['ONSITE', 'REMOTE', 'HYBRID']).optional(),
  compensationLabel: z.string().trim().min(2).max(80),
  packageLpa: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().min(0).max(500).optional(),
  ),
  stipendMonthly: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
    z.number().min(0).max(5_000_000).optional(),
  ),
  eligibleDepartments: stringArrayFromForm.transform((arr) =>
    (arr ?? []).map((code) => code.toUpperCase()),
  ),
  minCgpa: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.union([z.number().min(0).max(10), z.null()]).optional(),
  ),
  graduationYears: numberArrayFromForm.transform((arr) => arr ?? []),
  requiredSkills: stringArrayFromForm.transform((arr) => arr ?? []),
  extraQuestions: extraQuestionsFromForm,
  deadline: z.coerce.date({ invalid_type_error: 'Valid deadline date is required' }),
  description: z.string().trim().min(10).max(6000),
});

export const updatePostingSchema = z.object({
  companyId: z.string().min(1).optional(),
  title: z.string().trim().min(3).max(140).optional(),
  type: z.nativeEnum(PlacementPostingType).optional(),
  status: z.nativeEnum(PlacementPostingStatus).optional(),
  location: z.string().trim().min(2).max(120).optional(),
  workMode: z.enum(['ONSITE', 'REMOTE', 'HYBRID']).optional(),
  compensationLabel: z.string().trim().min(2).max(80).optional(),
  packageLpa: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.union([z.number().min(0).max(500), z.null()]).optional(),
  ),
  stipendMonthly: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.union([z.number().min(0).max(5_000_000), z.null()]).optional(),
  ),
  eligibleDepartments: stringArrayFromForm.transform((arr) =>
    arr ? arr.map((code) => code.toUpperCase()) : undefined,
  ),
  minCgpa: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.union([z.number().min(0).max(10), z.null()]).optional(),
  ),
  graduationYears: numberArrayFromForm,
  requiredSkills: stringArrayFromForm,
  extraQuestions: extraQuestionsFromForm,
  deadline: z.coerce.date().optional(),
  description: z.string().trim().min(10).max(6000).optional(),
});

// Applications
export const applyToPostingSchema = z.object({
  resumeId: z.string().trim().min(1).optional(),
  coverNote: z.string().trim().max(2500).optional(),
  answers: answersFromForm,
});

export const listApplicantsQuerySchema = z.object({
  status: z.nativeEnum(PlacementApplicationStatus).optional(),
  department: z.string().trim().max(20).optional(),
  minCgpa: z.coerce.number().min(0).max(10).optional(),
  search: z.string().trim().max(100).optional(),
});

export const updateApplicationStatusSchema = z.object({
  status: z.nativeEnum(PlacementApplicationStatus),
  interviewAt: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : v),
    z.union([z.coerce.date(), z.null()]).optional(),
  ),
  interviewNotes: z.union([z.string().trim().max(1000), z.null()]).optional(),
  officerNotes: z.union([z.string().trim().max(1000), z.null()]).optional(),
  offeredPackageLpa: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
    z.union([z.number().min(0).max(500), z.null()]).optional(),
  ),
});

export const sendRemindersSchema = z.object({
  hoursAhead: z.coerce.number().int().min(1).max(168).default(48),
});

export type UpdatePlacementProfileInput = z.infer<typeof updatePlacementProfileSchema>;
export type ListCompaniesQuery = z.infer<typeof listCompaniesQuerySchema>;
export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;
export type ListPostingsQuery = z.infer<typeof listPostingsQuerySchema>;
export type CreatePostingInput = z.infer<typeof createPostingSchema>;
export type UpdatePostingInput = z.infer<typeof updatePostingSchema>;
export type ApplyToPostingInput = z.infer<typeof applyToPostingSchema>;
export type ListApplicantsQuery = z.infer<typeof listApplicantsQuerySchema>;
export type UpdateApplicationStatusInput = z.infer<typeof updateApplicationStatusSchema>;
export type ExtraQuestion = z.infer<typeof extraQuestionSchema>;
