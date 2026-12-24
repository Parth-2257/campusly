import { ClubMemberRole } from '@prisma/client';
import { z } from 'zod';

export const clubIdParamsSchema = z.object({
  id: z.string().min(1, 'Club ID is required'),
});

export const clubMemberParamsSchema = z.object({
  id: z.string().min(1, 'Club ID is required'),
  userId: z.string().min(1, 'User ID is required'),
});

export const clubAnnouncementParamsSchema = z.object({
  id: z.string().min(1, 'Club ID is required'),
  announcementId: z.string().min(1, 'Announcement ID is required'),
});

export const listClubsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  joinedOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const createClubSchema = z.object({
  name: z.string().trim().min(2, 'Club name must be at least 2 characters').max(100),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(2000),
  category: z.string().trim().min(2, 'Category is required').max(60),
});

export const updateClubSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().min(10).max(2000).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  isActive: z
    .union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')])
    .optional(),
});

export const upsertClubMemberSchema = z.object({
  userId: z.string().min(1).optional(),
  email: z
    .string()
    .trim()
    .email()
    .transform((v) => v.toLowerCase())
    .optional(),
  role: z.nativeEnum(ClubMemberRole).default(ClubMemberRole.MEMBER),
});

export const updateClubMemberRoleSchema = z.object({
  role: z.nativeEnum(ClubMemberRole),
});

export const createClubAnnouncementSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(140),
  content: z.string().trim().min(5, 'Content must be at least 5 characters').max(4000),
});

export type ListClubsQuery = z.infer<typeof listClubsQuerySchema>;
export type CreateClubInput = z.infer<typeof createClubSchema>;
export type UpdateClubInput = z.infer<typeof updateClubSchema>;
export type UpsertClubMemberInput = z.infer<typeof upsertClubMemberSchema>;
export type UpdateClubMemberRoleInput = z.infer<typeof updateClubMemberRoleSchema>;
export type CreateClubAnnouncementInput = z.infer<typeof createClubAnnouncementSchema>;
