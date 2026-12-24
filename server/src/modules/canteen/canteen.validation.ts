import { CanteenOrderStatus, CanteenPaymentStatus } from '@prisma/client';
import { z } from 'zod';

export const categoryIdParamsSchema = z.object({
  id: z.string().min(1, 'Category ID is required'),
});

export const menuItemIdParamsSchema = z.object({
  id: z.string().min(1, 'Menu item ID is required'),
});

export const orderIdParamsSchema = z.object({
  id: z.string().min(1, 'Order ID is required'),
});

export const listMenuQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  categoryId: z.string().min(1).optional(),
  isVeg: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  availableOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(2, 'Category name is required').max(60),
  description: z.string().trim().max(240).optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z
    .union([z.string().trim().max(240), z.null()])
    .optional()
    .transform((v) => (v === '' ? null : v)),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
});

const optionalBooleanFromForm = z
  .union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')])
  .optional();

export const createMenuItemSchema = z.object({
  categoryId: z.string().min(1, 'Category is required'),
  name: z.string().trim().min(2, 'Item name is required').max(100),
  description: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
  price: z.coerce.number().positive('Price must be greater than 0').max(10000),
  isVeg: optionalBooleanFromForm.default(true),
  isAvailable: optionalBooleanFromForm.default(true),
  dailyStockLimit: z
    .union([z.coerce.number().int().min(0).max(10000), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' ? null : v)),
});

export const updateMenuItemSchema = z.object({
  categoryId: z.string().min(1).optional(),
  name: z.string().trim().min(2).max(100).optional(),
  description: z
    .union([z.string().trim().max(500), z.null()])
    .optional()
    .transform((v) => (v === '' ? null : v)),
  price: z.coerce.number().positive().max(10000).optional(),
  isVeg: optionalBooleanFromForm,
  isAvailable: optionalBooleanFromForm,
  dailyStockLimit: z
    .union([z.coerce.number().int().min(0).max(10000), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' ? null : v)),
});

export const createOrderSchema = z.object({
  pickupSlot: z.string().trim().min(3, 'Pickup time slot is required').max(40),
  notes: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
  paymentMethod: z.string().trim().min(2).max(40).default('PAY_AT_COUNTER'),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1, 'Menu item ID is required'),
        quantity: z.coerce.number().int().min(1).max(20),
      }),
    )
    .min(1, 'Add at least one item to your order')
    .max(30),
});

export const reorderSchema = z.object({
  pickupSlot: z.string().trim().min(3, 'Pickup time slot is required').max(40),
  notes: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => (v === '' ? undefined : v)),
});

export const updateOrderStatusSchema = z.object({
  status: z.nativeEnum(CanteenOrderStatus),
  paymentStatus: z.nativeEnum(CanteenPaymentStatus).optional(),
});

export const listQueueQuerySchema = z.object({
  status: z.nativeEnum(CanteenOrderStatus).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export const salesSummaryQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export type ListMenuQuery = z.infer<typeof listMenuQuerySchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;
export type UpdateMenuItemInput = z.infer<typeof updateMenuItemSchema>;
export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type ReorderInput = z.infer<typeof reorderSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
export type ListQueueQuery = z.infer<typeof listQueueQuerySchema>;
export type SalesSummaryQuery = z.infer<typeof salesSummaryQuerySchema>;
