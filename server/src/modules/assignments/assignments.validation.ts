import { z } from 'zod';

const booleanFromInput = z.preprocess((val) => {
  if (typeof val === 'string') {
    if (val === 'true' || val === '1' || val === 'on') return true;
    if (val === 'false' || val === '0' || val === '') return false;
  }
  return val;
}, z.boolean());

export const assignmentIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const submissionParamsSchema = z.object({
  id: z.string().min(1),
  submissionId: z.string().min(1),
});

export const listAssignmentsQuerySchema = z.object({
  courseId: z.string().min(1).optional(),
  status: z.enum(['PENDING', 'SUBMITTED', 'LATE', 'GRADED']).optional(),
  search: z.string().trim().max(120).optional(),
});

export const createAssignmentSchema = z.object({
  courseId: z.string().min(1, 'Course is required'),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(150),
  description: z.string().trim().min(1, 'Description is required').max(5000),
  dueDate: z.coerce.date({ invalid_type_error: 'Valid due date is required' }),
  maxMarks: z.coerce.number().int().min(1).max(1000),
  allowLateSubmission: booleanFromInput.optional().default(false),
  latePenaltyPercent: z.coerce.number().int().min(0).max(100).optional().default(0),
  allowedFileTypes: z
    .union([z.array(z.string().trim().max(20)), z.string()])
    .optional()
    .transform((val) => {
      if (!val) return [];
      if (Array.isArray(val)) return val.filter(Boolean);
      return val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }),
  isGroup: booleanFromInput.optional().default(false),
});

export const updateAssignmentSchema = z.object({
  title: z.string().trim().min(3).max(150).optional(),
  description: z.string().trim().min(1).max(5000).optional(),
  dueDate: z.coerce.date().optional(),
  maxMarks: z.coerce.number().int().min(1).max(1000).optional(),
  allowLateSubmission: booleanFromInput.optional(),
  latePenaltyPercent: z.coerce.number().int().min(0).max(100).optional(),
  allowedFileTypes: z
    .union([z.array(z.string().trim().max(20)), z.string()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (Array.isArray(val)) return val.filter(Boolean);
      return val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }),
  isGroup: booleanFromInput.optional(),
  removeAttachment: booleanFromInput.optional(),
});

export const submitAssignmentSchema = z.object({
  textContent: z.string().trim().max(10000).optional(),
  linkUrl: z.string().trim().url().optional().or(z.literal('')),
});

export const gradeSubmissionSchema = z.object({
  marks: z.coerce.number().int().min(0, 'Marks cannot be negative').max(1000),
  feedback: z.string().trim().max(2000).optional().nullable(),
});

export const returnSubmissionSchema = z.object({
  returnComment: z.string().trim().min(2, 'Return comment is required').max(2000),
});

export const bulkPublishGradesSchema = z.object({
  submissionIds: z.array(z.string().min(1)).optional(),
});

export type ListAssignmentsQuery = z.infer<typeof listAssignmentsQuerySchema>;
export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>;
export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>;
export type SubmitAssignmentInput = z.infer<typeof submitAssignmentSchema>;
export type GradeSubmissionInput = z.infer<typeof gradeSubmissionSchema>;
