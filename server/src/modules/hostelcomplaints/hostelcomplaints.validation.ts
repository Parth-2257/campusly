import { ComplaintCategory, ComplaintPriority, ComplaintStatus } from '@prisma/client';
import { z } from 'zod';

export const idParamsSchema = z.object({ id: z.string().min(1) });

export const photoParamsSchema = z.object({
  id: z.string().min(1),
  index: z.coerce.number().int().min(0).max(5),
});

export const listComplaintsQuerySchema = z.object({
  hostelId: z.string().trim().min(1).optional(),
  status: z.nativeEnum(ComplaintStatus).optional(),
  category: z.nativeEnum(ComplaintCategory).optional(),
  priority: z.nativeEnum(ComplaintPriority).optional(),
});

export const createComplaintSchema = z.object({
  category: z.nativeEnum(ComplaintCategory),
  priority: z.nativeEnum(ComplaintPriority).default(ComplaintPriority.MEDIUM),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(5).max(2000),
});

export const assignComplaintSchema = z.object({
  assignedToId: z.string().min(1).optional(),
  assignedToName: z.string().trim().min(2).max(120),
  expectedCompletionDate: z.coerce.date(),
  note: z.string().trim().max(500).optional(),
});

export const updateStatusSchema = z.object({
  status: z.nativeEnum(ComplaintStatus),
  note: z.string().trim().max(500).optional(),
  expectedCompletionDate: z.coerce.date().optional(),
});

export const reopenComplaintSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export const confirmComplaintSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5).optional(),
  feedback: z.string().trim().max(500).optional(),
});

export const commentSchema = z.object({
  content: z.string().trim().min(1).max(1000),
});
