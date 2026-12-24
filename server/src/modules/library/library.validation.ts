import { z } from 'zod';

export const bookIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const reservationIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const issueIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const listBooksQuerySchema = z.object({
  search: z.string().trim().optional(),
  category: z.string().trim().optional(),
  author: z.string().trim().optional(),
  availableOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  sortBy: z.enum(['title', 'author', 'createdAt', 'availableCopies']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createBookSchema = z.object({
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().min(1).max(150),
  isbn: z.string().trim().min(5).max(30),
  category: z.string().trim().min(1).max(80),
  publisher: z.string().trim().max(150).optional(),
  edition: z.string().trim().max(50).optional(),
  coverImageKey: z.string().trim().max(500).optional(),
  totalCopies: z.coerce.number().int().min(1).max(1000).default(1),
  shelfLocation: z.string().trim().min(1).max(80),
});

export const updateBookSchema = createBookSchema.partial();

export const issueBookSchema = z.object({
  bookId: z.string().min(1),
  userId: z.string().min(1),
  reservationId: z.string().min(1).optional(),
  dueDate: z.coerce.date().optional(),
});

export type ListBooksQuery = z.infer<typeof listBooksQuerySchema>;
export type CreateBookInput = z.infer<typeof createBookSchema>;
export type UpdateBookInput = z.infer<typeof updateBookSchema>;
export type IssueBookInput = z.infer<typeof issueBookSchema>;
