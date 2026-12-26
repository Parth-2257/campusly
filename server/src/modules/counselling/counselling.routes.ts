import { Router } from 'express';
import { Role } from '@prisma/client';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './counselling.controller.js';
import {
  availabilityIdParamsSchema,
  bookingIdParamsSchema,
  createAvailabilitySchema,
  createBookingSchema,
  createResourceSchema,
  listSlotsQuerySchema,
  rescheduleBookingSchema,
  resourceIdParamsSchema,
  updateAvailabilitySchema,
  updateBookingDetailsSchema,
  updateResourceSchema,
  upsertSessionNoteSchema,
  upsertWellbeingCheckInSchema,
} from './counselling.validation.js';

const router = Router();

router.use(authenticate);

/**
 * @openapi
 * /counselling/counsellors:
 *   get:
 *     tags: [Counselling]
 *     summary: List active counsellors and their weekly schedule overview
 *     responses:
 *       200:
 *         description: Active counsellors
 */
router.get('/counsellors', controller.listCounsellors);

/**
 * @openapi
 * /counselling/slots:
 *   get:
 *     tags: [Counselling]
 *     summary: List available bookable counselling slots
 *     responses:
 *       200:
 *         description: Bookable slots
 */
router.get('/slots', validate({ query: listSlotsQuerySchema }), controller.listSlots);

/**
 * @openapi
 * /counselling/stats:
 *   get:
 *     tags: [Counselling]
 *     summary: Aggregated counselling statistics only (no session content or student identities)
 *     responses:
 *       200:
 *         description: Aggregated stats
 */
router.get('/stats', requireRole(Role.ADMIN, Role.COUNSELLOR), controller.getStats);

/**
 * @openapi
 * /counselling/availability:
 *   get:
 *     tags: [Counselling]
 *     summary: List current counsellor's weekly availability blocks
 *     responses:
 *       200:
 *         description: Availability blocks
 */
router.get('/availability', requireRole(Role.COUNSELLOR), controller.listMyAvailability);
router.post(
  '/availability',
  requireRole(Role.COUNSELLOR),
  validate({ body: createAvailabilitySchema }),
  controller.createAvailability,
);
router.patch(
  '/availability/:id',
  requireRole(Role.COUNSELLOR),
  validate({ params: availabilityIdParamsSchema, body: updateAvailabilitySchema }),
  controller.updateAvailability,
);
router.delete(
  '/availability/:id',
  requireRole(Role.COUNSELLOR),
  validate({ params: availabilityIdParamsSchema }),
  controller.deleteAvailability,
);

/**
 * @openapi
 * /counselling/bookings:
 *   post:
 *     tags: [Counselling]
 *     summary: Book a counselling slot (Student only; double-booking prevented)
 *     responses:
 *       201:
 *         description: Session booked
 *       409:
 *         description: Slot already booked
 */
router.post(
  '/bookings',
  requireRole(Role.STUDENT),
  validate({ body: createBookingSchema }),
  controller.bookSlot,
);

/**
 * @openapi
 * /counselling/bookings/mine:
 *   get:
 *     tags: [Counselling]
 *     summary: Get student's upcoming and past counselling sessions
 *     responses:
 *       200:
 *         description: Student bookings
 */
router.get('/bookings/mine', requireRole(Role.STUDENT), controller.listMyBookings);

/**
 * @openapi
 * /counselling/dashboard:
 *   get:
 *     tags: [Counselling]
 *     summary: Counsellor dashboard (assigned counsellor only; admins denied for confidentiality)
 *     responses:
 *       200:
 *         description: Today's, upcoming, and past sessions
 */
router.get('/dashboard', requireRole(Role.COUNSELLOR), controller.getCounsellorDashboard);

router.post(
  '/bookings/:id/cancel',
  validate({ params: bookingIdParamsSchema }),
  controller.cancelBooking,
);
router.patch(
  '/bookings/:id/reschedule',
  requireRole(Role.STUDENT),
  validate({ params: bookingIdParamsSchema, body: rescheduleBookingSchema }),
  controller.rescheduleBooking,
);
router.patch(
  '/bookings/:id',
  requireRole(Role.COUNSELLOR),
  validate({ params: bookingIdParamsSchema, body: updateBookingDetailsSchema }),
  controller.updateBookingDetails,
);

/**
 * @openapi
 * /counselling/bookings/{id}/note:
 *   get:
 *     tags: [Counselling]
 *     summary: Read private session note (assigned counsellor ONLY)
 *     responses:
 *       200:
 *         description: Session note
 */
router.get(
  '/bookings/:id/note',
  requireRole(Role.COUNSELLOR),
  validate({ params: bookingIdParamsSchema }),
  controller.getSessionNote,
);
router.put(
  '/bookings/:id/note',
  requireRole(Role.COUNSELLOR),
  validate({ params: bookingIdParamsSchema, body: upsertSessionNoteSchema }),
  controller.upsertSessionNote,
);

/**
 * @openapi
 * /counselling/resources:
 *   get:
 *     tags: [Counselling]
 *     summary: List self-help articles and urgent helpline numbers
 *     responses:
 *       200:
 *         description: Resources and urgent helplines
 */
router.get('/resources', controller.listResources);
router.post(
  '/resources',
  requireRole(Role.COUNSELLOR, Role.ADMIN),
  validate({ body: createResourceSchema }),
  controller.createResource,
);
router.patch(
  '/resources/:id',
  requireRole(Role.COUNSELLOR, Role.ADMIN),
  validate({ params: resourceIdParamsSchema, body: updateResourceSchema }),
  controller.updateResource,
);
router.delete(
  '/resources/:id',
  requireRole(Role.COUNSELLOR, Role.ADMIN),
  validate({ params: resourceIdParamsSchema }),
  controller.deleteResource,
);

/**
 * @openapi
 * /counselling/wellbeing:
 *   get:
 *     tags: [Counselling]
 *     summary: Get private weekly mood check-in history (Student only)
 *     responses:
 *       200:
 *         description: Private mood check-ins
 */
router.get('/wellbeing', requireRole(Role.STUDENT), controller.listWellbeing);
router.put(
  '/wellbeing',
  requireRole(Role.STUDENT),
  validate({ body: upsertWellbeingCheckInSchema }),
  controller.upsertWellbeing,
);

export default router;
