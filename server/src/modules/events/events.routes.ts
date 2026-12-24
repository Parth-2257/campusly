import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { createSingleUploadMiddleware, EVENT_BANNER_POLICY } from '../../utils/storage.util.js';
import * as controller from './events.controller.js';
import {
  checkInBodySchema,
  createEventSchema,
  eventCheckInParamsSchema,
  eventIdParamsSchema,
  listAttendeesQuerySchema,
  listEventsQuerySchema,
  updateEventSchema,
} from './events.validation.js';

const router = Router();
const uploadBanner = createSingleUploadMiddleware('banner', EVENT_BANNER_POLICY);

router.use(authenticate);

/**
 * @openapi
 * /events/meta:
 *   get:
 *     tags: [Events]
 *     summary: Get event categories, clubs, and whether current user can create events
 *     responses:
 *       200:
 *         description: Event metadata
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /events/dashboard:
 *   get:
 *     tags: [Events]
 *     summary: Get upcoming events and current user's event registrations for dashboard widget
 *     responses:
 *       200:
 *         description: Dashboard widget payload
 */
router.get('/dashboard', controller.getDashboard);

/**
 * @openapi
 * /events:
 *   get:
 *     tags: [Events]
 *     summary: Browse events with search and category, club, date, and status filters
 *     responses:
 *       200:
 *         description: Paginated event list
 */
router.get('/', validate({ query: listEventsQuerySchema }), controller.list);

/**
 * @openapi
 * /events:
 *   post:
 *     tags: [Events]
 *     summary: Publish a new event (Admin, Teacher, or Club Leader)
 *     responses:
 *       201:
 *         description: Event created
 */
router.post('/', uploadBanner, validate({ body: createEventSchema }), controller.create);

/**
 * @openapi
 * /events/{id}:
 *   get:
 *     tags: [Events]
 *     summary: Get full event details
 *     responses:
 *       200:
 *         description: Event detail
 */
router.get('/:id', validate({ params: eventIdParamsSchema }), controller.getById);

/**
 * @openapi
 * /events/{id}/banner:
 *   get:
 *     tags: [Events]
 *     summary: Fetch event banner image
 *     responses:
 *       200:
 *         description: Event banner image
 */
router.get('/:id/banner', validate({ params: eventIdParamsSchema }), controller.getBanner);

/**
 * @openapi
 * /events/{id}:
 *   patch:
 *     tags: [Events]
 *     summary: Edit event details (Organizer, Club Leader, or Admin)
 *     responses:
 *       200:
 *         description: Event updated
 */
router.patch(
  '/:id',
  uploadBanner,
  validate({ params: eventIdParamsSchema, body: updateEventSchema }),
  controller.update,
);

/**
 * @openapi
 * /events/{id}/cancel:
 *   post:
 *     tags: [Events]
 *     summary: Cancel an event (Organizer, Club Leader, or Admin)
 *     responses:
 *       200:
 *         description: Event cancelled
 */
router.post('/:id/cancel', validate({ params: eventIdParamsSchema }), controller.cancel);

/**
 * @openapi
 * /events/{id}/register:
 *   post:
 *     tags: [Events]
 *     summary: Register for an event (automatically waitlisted when capacity is full)
 *     responses:
 *       201:
 *         description: Registered or waitlisted
 */
router.post('/:id/register', validate({ params: eventIdParamsSchema }), controller.register);

/**
 * @openapi
 * /events/{id}/register:
 *   delete:
 *     tags: [Events]
 *     summary: Cancel own event registration (auto-promotes next waitlisted user)
 *     responses:
 *       200:
 *         description: Registration cancelled
 */
router.delete(
  '/:id/register',
  validate({ params: eventIdParamsSchema }),
  controller.cancelRegistration,
);

/**
 * @openapi
 * /events/{id}/attendees:
 *   get:
 *     tags: [Events]
 *     summary: List event attendees and waitlist (Organizer, Club Leader, or Admin)
 *     responses:
 *       200:
 *         description: Attendee list
 */
router.get(
  '/:id/attendees',
  validate({ params: eventIdParamsSchema, query: listAttendeesQuerySchema }),
  controller.listAttendees,
);

/**
 * @openapi
 * /events/{id}/attendees/export:
 *   get:
 *     tags: [Events]
 *     summary: Export event attendee list as CSV
 *     responses:
 *       200:
 *         description: CSV file download
 */
router.get(
  '/:id/attendees/export',
  validate({ params: eventIdParamsSchema }),
  controller.exportAttendees,
);

/**
 * @openapi
 * /events/{id}/attendees/{registrationId}/check-in:
 *   post:
 *     tags: [Events]
 *     summary: Check an attendee in or undo check-in
 *     responses:
 *       200:
 *         description: Check-in updated
 */
router.post(
  '/:id/attendees/:registrationId/check-in',
  validate({ params: eventCheckInParamsSchema, body: checkInBodySchema }),
  controller.checkIn,
);

export default router;
