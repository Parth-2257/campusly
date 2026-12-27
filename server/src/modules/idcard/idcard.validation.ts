import { DigitalIdStatus } from '@prisma/client';
import { z } from 'zod';

export const cardIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const userIdParamsSchema = z.object({
  userId: z.string().min(1),
});

export const verifyTokenQuerySchema = z.object({
  token: z.string().min(10, 'Verification token is required'),
});

export const listCardsQuerySchema = z.object({
  status: z.nativeEnum(DigitalIdStatus).optional(),
  search: z.string().trim().max(100).optional(),
});

export const revokeCardSchema = z.object({
  reason: z.string().trim().min(3, 'Revocation reason is required').max(500),
});

export const regenerateCardSchema = z.object({
  validFrom: z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid validFrom date')
    .optional(),
  validUntil: z
    .string()
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid validUntil date')
    .optional(),
});

export const updateValiditySchema = z
  .object({
    validFrom: z
      .string()
      .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid validFrom date')
      .optional(),
    validUntil: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid validUntil date'),
  })
  .refine(
    (d) => !d.validFrom || new Date(d.validUntil).getTime() > new Date(d.validFrom).getTime(),
    { message: 'validUntil must be after validFrom', path: ['validUntil'] },
  );

export type RevokeCardInput = z.infer<typeof revokeCardSchema>;
export type RegenerateCardInput = z.infer<typeof regenerateCardSchema>;
export type UpdateValidityInput = z.infer<typeof updateValiditySchema>;
export type ListCardsQuery = z.infer<typeof listCardsQuerySchema>;
