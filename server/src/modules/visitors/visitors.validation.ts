import { z } from 'zod';
import { VisitorRequestStatus } from '@prisma/client';

export const idParamsSchema = z.object({
  id: z.string().min(1),
});

export const createVisitorSchema = z.object({
  visitorName: z.string().trim().min(2).max(120),
  visitorPhone: z.string().trim().min(6).max(24),
  purpose: z.string().trim().min(3).max(300),
  visitDate: z.string().datetime(),
  windowStart: z.string().datetime(),
  windowEnd: z.string().datetime(),
  peopleCount: z.number().int().min(1).max(20).default(1),
  vehicleNumber: z.string().trim().max(24).optional(),
  isHostelVisit: z.boolean().default(false),
});

export const walkInVisitorSchema = createVisitorSchema.extend({
  hostEmail: z.string().email().optional(),
  hostId: z.string().min(1).optional(),
  gateName: z.string().trim().max(80).default('Main Gate'),
});

export const reviewVisitorSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  rejectionReason: z.string().trim().max(300).optional(),
});

export const verifyVisitorSchema = z.object({
  codeOrToken: z.string().trim().min(4).max(1000),
});

export const gateActionSchema = z.object({
  gateName: z.string().trim().max(80).default('Main Gate'),
  notes: z.string().trim().max(300).optional(),
});

export const createBlacklistSchema = z.object({
  visitorName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(6).max(24),
  reason: z.string().trim().min(3).max(400),
});

export const listVisitorsQuerySchema = z.object({
  status: z.nativeEnum(VisitorRequestStatus).optional(),
  search: z.string().trim().max(100).optional(),
  fromDate: z.string().datetime().optional(),
  toDate: z.string().datetime().optional(),
});

export type CreateVisitorInput = z.infer<typeof createVisitorSchema>;
export type WalkInVisitorInput = z.infer<typeof walkInVisitorSchema>;
export type ReviewVisitorInput = z.infer<typeof reviewVisitorSchema>;
export type VerifyVisitorInput = z.infer<typeof verifyVisitorSchema>;
export type GateActionInput = z.infer<typeof gateActionSchema>;
export type CreateBlacklistInput = z.infer<typeof createBlacklistSchema>;
export type ListVisitorsQuery = z.infer<typeof listVisitorsQuerySchema>;
