import { FeeCategory, FeePaymentMethod } from '@prisma/client';
import { z } from 'zod';

export const feeStructureIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const paymentIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const createFeeStructureSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional().nullable(),
  departmentId: z.string().min(1).optional().nullable(),
  semester: z.coerce.number().int().min(1).max(12).optional().nullable(),
  category: z.nativeEnum(FeeCategory),
  amountPaise: z.coerce.number().int().positive('Amount must be positive (in paise)'),
  dueDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid due date'),
  lateFinePerDayPaise: z.coerce.number().int().min(0).default(0),
  lateFineCapPaise: z.coerce.number().int().min(0).default(0),
  academicYear: z.string().trim().min(4).max(20).default('2026-27'),
});

export const assignFeeSchema = z.object({
  studentIds: z.array(z.string().min(1)).optional(),
  departmentId: z.string().min(1).optional().nullable(),
  semester: z.coerce.number().int().min(1).max(12).optional().nullable(),
  assignAllMatching: z.boolean().optional().default(false),
});

export const initiatePaymentSchema = z.object({
  studentFeeId: z.string().min(1),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

export const verifyPaymentSchema = z.object({
  orderId: z.string().min(1),
  paymentId: z.string().min(1),
  signature: z.string().min(1),
});

export const manualMarkPaidSchema = z.object({
  studentFeeId: z.string().min(1),
  method: z.enum([FeePaymentMethod.CASH, FeePaymentMethod.CHEQUE]),
  amountPaise: z.coerce.number().int().positive().optional(),
  manualReference: z.string().trim().max(120).optional().nullable(),
  manualReason: z.string().trim().min(3, 'Reason is required for audit trail').max(500),
});

export type CreateFeeStructureInput = z.infer<typeof createFeeStructureSchema>;
export type AssignFeeInput = z.infer<typeof assignFeeSchema>;
export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
export type ManualMarkPaidInput = z.infer<typeof manualMarkPaidSchema>;
