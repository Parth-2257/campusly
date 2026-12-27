import { ExamType, ReEvaluationStatus } from '@prisma/client';
import { z } from 'zod';

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const examIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const reEvalIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const semesterParamsSchema = z.object({
  semester: z.coerce.number().int().min(1).max(12),
});

export const createExamSchema = z
  .object({
    courseId: z.string().min(1, 'Course is required'),
    title: z.string().trim().min(2).max(160),
    type: z.nativeEnum(ExamType),
    examDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid exam date'),
    startTime: z.string().regex(timeRegex, 'Start time must be HH:mm (24-hour)'),
    endTime: z.string().regex(timeRegex, 'End time must be HH:mm (24-hour)'),
    room: z.string().trim().min(1).max(80),
    maxMarks: z.coerce.number().int().min(1).max(1000),
    passingMarks: z.coerce.number().int().min(0).max(1000).optional(),
    syllabusNote: z.string().trim().max(2000).optional().nullable(),
    semester: z.coerce.number().int().min(1).max(12).optional(),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: 'End time must be after start time',
    path: ['endTime'],
  })
  .refine(
    (data) => data.passingMarks === undefined || data.passingMarks <= data.maxMarks,
    {
      message: 'Passing marks cannot exceed max marks',
      path: ['passingMarks'],
    },
  );

export const updateExamSchema = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    type: z.nativeEnum(ExamType).optional(),
    examDate: z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid exam date')
      .optional(),
    startTime: z.string().regex(timeRegex, 'Start time must be HH:mm').optional(),
    endTime: z.string().regex(timeRegex, 'End time must be HH:mm').optional(),
    room: z.string().trim().min(1).max(80).optional(),
    maxMarks: z.coerce.number().int().min(1).max(1000).optional(),
    passingMarks: z.coerce.number().int().min(0).max(1000).optional(),
    syllabusNote: z.string().trim().max(2000).optional().nullable(),
    semester: z.coerce.number().int().min(1).max(12).optional(),
  })
  .refine(
    (data) => !(data.startTime && data.endTime) || data.endTime > data.startTime,
    {
      message: 'End time must be after start time',
      path: ['endTime'],
    },
  );

export const listExamsQuerySchema = z.object({
  courseId: z.string().optional(),
  type: z.nativeEnum(ExamType).optional(),
  semester: z.coerce.number().int().min(1).max(12).optional(),
  upcomingOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const enterMarkSchema = z.object({
  studentId: z.string().min(1),
  marksObtained: z.coerce.number().min(0).max(1000),
  isAbsent: z.boolean().optional().default(false),
  remarks: z.string().trim().max(500).optional().nullable(),
});

export const bulkMarksCsvSchema = z.object({
  csvText: z.string().min(1, 'CSV content is required').max(500000),
});

export const publishResultsSchema = z.object({
  publish: z.boolean().default(true),
});

export const myResultsQuerySchema = z.object({
  semester: z.coerce.number().int().min(1).max(12).optional(),
});

export const createReEvalSchema = z.object({
  resultId: z.string().min(1),
  reason: z.string().trim().min(10, 'Please explain your re-evaluation request (min 10 chars)').max(1000),
});

export const reviewReEvalSchema = z.object({
  status: z.enum([ReEvaluationStatus.APPROVED, ReEvaluationStatus.DECLINED]),
  reviewerRemark: z.string().trim().min(2).max(1000),
  revisedMarks: z.coerce.number().min(0).max(1000).optional(),
});

export const listReEvalsQuerySchema = z.object({
  status: z.nativeEnum(ReEvaluationStatus).optional(),
});

export const updateGradeScaleSchema = z.object({
  scales: z
    .array(
      z.object({
        grade: z.string().trim().min(1).max(8),
        minPercent: z.coerce.number().min(0).max(100),
        maxPercent: z.coerce.number().min(0).max(100),
        gradePoint: z.coerce.number().min(0).max(10),
        isPassing: z.boolean(),
        description: z.string().trim().max(120).optional().nullable(),
        sortOrder: z.coerce.number().int().min(0).default(0),
      }),
    )
    .min(2, 'At least two grade bands are required'),
});

export type CreateExamInput = z.infer<typeof createExamSchema>;
export type UpdateExamInput = z.infer<typeof updateExamSchema>;
export type ListExamsQuery = z.infer<typeof listExamsQuerySchema>;
export type EnterMarkInput = z.infer<typeof enterMarkSchema>;
export type BulkMarksCsvInput = z.infer<typeof bulkMarksCsvSchema>;
export type CreateReEvalInput = z.infer<typeof createReEvalSchema>;
export type ReviewReEvalInput = z.infer<typeof reviewReEvalSchema>;
export type UpdateGradeScaleInput = z.infer<typeof updateGradeScaleSchema>;
