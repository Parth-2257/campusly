import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './library.controller.js';
import {
  bookIdParamsSchema,
  createBookSchema,
  issueBookSchema,
  issueIdParamsSchema,
  listBooksQuerySchema,
  reservationIdParamsSchema,
  updateBookSchema,
} from './library.validation.js';

const router = Router();
router.use(authenticate);

/**
 * @openapi
 * /library/books:
 *   get:
 *     tags: [Library]
 *     summary: Browse and search library books
 *     responses:
 *       200:
 *         description: Paginated book catalogue
 */
router.get('/books', validate({ query: listBooksQuerySchema }), controller.listBooks);
router.get('/books/:id', validate({ params: bookIdParamsSchema }), controller.getBook);

router.post(
  '/books',
  requireRole(Role.LIBRARIAN, Role.ADMIN),
  validate({ body: createBookSchema }),
  controller.createBook,
);
router.patch(
  '/books/:id',
  requireRole(Role.LIBRARIAN, Role.ADMIN),
  validate({ params: bookIdParamsSchema, body: updateBookSchema }),
  controller.updateBook,
);
router.delete(
  '/books/:id',
  requireRole(Role.LIBRARIAN, Role.ADMIN),
  validate({ params: bookIdParamsSchema }),
  controller.deleteBook,
);

router.post('/books/:id/reserve', validate({ params: bookIdParamsSchema }), controller.reserveBook);
router.post(
  '/books/:id/waitlist',
  validate({ params: bookIdParamsSchema }),
  controller.joinWaitlist,
);
router.delete(
  '/reservations/:id',
  validate({ params: reservationIdParamsSchema }),
  controller.cancelReservation,
);

router.post(
  '/issues',
  requireRole(Role.LIBRARIAN, Role.ADMIN),
  validate({ body: issueBookSchema }),
  controller.issueBook,
);
router.post(
  '/issues/:id/return',
  requireRole(Role.LIBRARIAN, Role.ADMIN),
  validate({ params: issueIdParamsSchema }),
  controller.returnBook,
);
router.post('/issues/:id/renew', validate({ params: issueIdParamsSchema }), controller.renewBook);
router.post(
  '/issues/:id/pay-fine',
  requireRole(Role.LIBRARIAN, Role.ADMIN),
  validate({ params: issueIdParamsSchema }),
  controller.markFinePaid,
);

router.get('/my-books', controller.getMyBooks);
router.get('/dashboard', requireRole(Role.LIBRARIAN, Role.ADMIN), controller.getDashboard);
router.get('/dashboard/export', requireRole(Role.LIBRARIAN, Role.ADMIN), controller.exportCsv);

export default router;
