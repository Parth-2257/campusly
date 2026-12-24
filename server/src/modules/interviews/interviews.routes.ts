import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './interviews.controller.js';
import {
  cancelBookingSchema,
  createBookingSchema,
  createSlotSchema,
  idParamsSchema,
  listMentorsQuerySchema,
  listSlotsQuerySchema,
  rescheduleBookingSchema,
  submitFeedbackSchema,
  updateBookingSchema,
  updateSlotSchema,
} from './interviews.validation.js';

const router = Router();
const MENTOR_ROLES = [Role.TEACHER, Role.ALUMNI, Role.PLACEMENT_OFFICER, Role.ADMIN] as const;

router.use(authenticate);

/**
 * @openapi
 * /interviews/meta:
 *   get:
 *     tags: [Interviews]
 *     summary: Get mock interview topics, cut-off config, and current user capabilities
 *     responses:
 *       200:
 *         description: Interview metadata
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /interviews/mentors:
 *   get:
 *     tags: [Interviews]
 *     summary: Browse mentors (teachers, verified alumni, placement officers) and their upcoming open slots
 *     responses:
 *       200:
 *         description: Paginated mentors list
 */
router.get('/mentors', validate({ query: listMentorsQuerySchema }), controller.listMentors);

/**
 * @openapi
 * /interviews/slots:
 *   get:
 *     tags: [Interviews]
 *     summary: List interview availability slots
 *     responses:
 *       200:
 *         description: Paginated slots
 */
router.get('/slots', validate({ query: listSlotsQuerySchema }), controller.listSlots);

/**
 * @openapi
 * /interviews/slots:
 *   post:
 *     tags: [Interviews]
 *     summary: Create an availability slot (Teacher, Verified Alumni, Placement Officer, or Admin)
 *     responses:
 *       201:
 *         description: Slot created
 */
router.post(
  '/slots',
  requireRole(...MENTOR_ROLES),
  validate({ body: createSlotSchema }),
  controller.createSlot,
);

router.patch(
  '/slots/:id',
  requireRole(...MENTOR_ROLES),
  validate({ params: idParamsSchema, body: updateSlotSchema }),
  controller.updateSlot,
);

router.delete(
  '/slots/:id',
  requireRole(...MENTOR_ROLES),
  validate({ params: idParamsSchema }),
  controller.deleteSlot,
);

/**
 * @openapi
 * /interviews/bookings:
 *   post:
 *     tags: [Interviews]
 *     summary: Book an open mock interview slot (Student only, prevents double booking)
 *     responses:
 *       201:
 *         description: Booking confirmed
 */
router.post(
  '/bookings',
  requireRole(Role.STUDENT),
  validate({ body: createBookingSchema }),
  controller.createBooking,
);

router.get('/bookings/me', controller.listMyBookings);

router.get('/mentor/dashboard', requireRole(...MENTOR_ROLES), controller.getMentorDashboard);

router.patch(
  '/bookings/:id/cancel',
  validate({ params: idParamsSchema, body: cancelBookingSchema }),
  controller.cancelBooking,
);

router.patch(
  '/bookings/:id/reschedule',
  validate({ params: idParamsSchema, body: rescheduleBookingSchema }),
  controller.rescheduleBooking,
);

router.patch(
  '/bookings/:id',
  requireRole(...MENTOR_ROLES),
  validate({ params: idParamsSchema, body: updateBookingSchema }),
  controller.updateBooking,
);

/**
 * @openapi
 * /interviews/bookings/{id}/feedback:
 *   post:
 *     tags: [Interviews]
 *     summary: Submit post-session feedback ratings and comments (Mentor or Admin)
 *     responses:
 *       201:
 *         description: Feedback saved
 */
router.post(
  '/bookings/:id/feedback',
  requireRole(...MENTOR_ROLES),
  validate({ params: idParamsSchema, body: submitFeedbackSchema }),
  controller.submitFeedback,
);

router.get('/feedback/me', controller.getMyFeedbackProgress);

router.post(
  '/reminders/send',
  requireRole(Role.PLACEMENT_OFFICER, Role.ADMIN),
  controller.sendReminders,
);

export default router;
