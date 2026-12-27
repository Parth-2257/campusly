import { OutpassStatus, OutpassType } from '@prisma/client';
import { z } from 'zod';

export const idParamsSchema = z.object({ id: z.string().min(1) });

export const listOutpassesQuerySchema = z.object({
  hostelId: z.string().trim().min(1).optional(),
  status: z.nativeEnum(OutpassStatus).optional(),
  lateOnly: z.coerce.boolean().optional(),
  outToday: z.coerce.boolean().optional(),
});

export const createOutpassSchema = z.object({
  type: z.nativeEnum(OutpassType).default(OutpassType.DAY_OUTING),
  destination: z.string().trim().min(2).max(200),
  fromDate: z.coerce.date(),
  toDate: z.coerce.date(),
  reason: z.string().trim().min(3).max(1000),
  emergencyContact: z.string().trim().min(6).max(30),
  parentContact: z.string().trim().min(6).max(30).optional(),
});

export const reviewOutpassSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  reviewReason: z.string().trim().max(500).optional(),
});

export const scanOutpassSchema = z.object({
  token: z.string().trim().min(10),
  direction: z.enum(['EXIT', 'ENTRY']),
  note: z.string().trim().max(300).optional(),
});

export const verifyTokenSchema = z.object({
  token: z.string().trim().min(10),
});

export const parentConfirmSchema = z.object({
  token: z.string().trim().min(10),
  code: z.string().trim().min(4).max(12).optional(),
  decision: z.enum(['CONFIRMED', 'DECLINED']),
});
