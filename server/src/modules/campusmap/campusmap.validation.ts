import { CampusPlaceCategory } from '@prisma/client';
import { z } from 'zod';

export const placeIdParamsSchema = z.object({
  id: z.string().min(1, 'Place ID is required'),
});

export const listPlacesQuerySchema = z.object({
  category: z.nativeEnum(CampusPlaceCategory).optional(),
  search: z.string().trim().max(120).optional(),
  includeInactive: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((v) => v === true || v === 'true'),
});

export const createPlaceSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(120),
  category: z.nativeEnum(CampusPlaceCategory),
  description: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  openingHours: z
    .string()
    .trim()
    .max(160)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  buildingCode: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  floorInfo: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  contactInfo: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  isActive: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .default(true)
    .transform((v) => (typeof v === 'boolean' ? v : v === 'true')),
});

export const updatePlaceSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    category: z.nativeEnum(CampusPlaceCategory).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    openingHours: z.string().trim().max(160).nullable().optional(),
    buildingCode: z.string().trim().max(40).nullable().optional(),
    floorInfo: z.string().trim().max(80).nullable().optional(),
    contactInfo: z.string().trim().max(120).nullable().optional(),
    isActive: z
      .union([z.boolean(), z.enum(['true', 'false'])])
      .optional()
      .transform((v) => (v === undefined ? undefined : typeof v === 'boolean' ? v : v === 'true')),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'Provide at least one field to update',
  });

export type ListPlacesQuery = z.infer<typeof listPlacesQuerySchema>;
export type CreatePlaceInput = z.infer<typeof createPlaceSchema>;
export type UpdatePlaceInput = z.infer<typeof updatePlaceSchema>;
