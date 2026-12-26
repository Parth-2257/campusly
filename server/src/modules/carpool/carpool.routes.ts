import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './carpool.controller.js';
import {
  blockUserParamsSchema,
  createBlockSchema,
  createCarpoolRatingSchema,
  createCarpoolReportSchema,
  createRequestSchema,
  createRideSchema,
  listRidesQuerySchema,
  reportParamsSchema,
  requestParamsSchema,
  resolveCarpoolReportSchema,
  rideIdParamsSchema,
  updateRequestStatusSchema,
  updateRideSchema,
} from './carpool.validation.js';

const router = Router();

router.use(authenticate);

/**
 * @openapi
 * /carpool/meta:
 *   get:
 *     tags: [Carpool]
 *     summary: Get popular places, vehicle types, and cancellation cutoff config
 *     responses:
 *       200:
 *         description: Carpool metadata
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /carpool/my-rides:
 *   get:
 *     tags: [Carpool]
 *     summary: Get offered rides, requested rides, and history for the current user
 *     responses:
 *       200:
 *         description: My rides data
 */
router.get('/my-rides', controller.myRides);

/**
 * @openapi
 * /carpool/blocks:
 *   get:
 *     tags: [Carpool]
 *     summary: List users blocked by the current user in carpool
 *     responses:
 *       200:
 *         description: Blocked users list
 */
router.get('/blocks', controller.listBlocks);

/**
 * @openapi
 * /carpool/blocks:
 *   post:
 *     tags: [Carpool]
 *     summary: Block a user in carpool
 *     responses:
 *       201:
 *         description: User blocked
 */
router.post('/blocks', validate({ body: createBlockSchema }), controller.blockUser);

/**
 * @openapi
 * /carpool/blocks/{userId}:
 *   delete:
 *     tags: [Carpool]
 *     summary: Unblock a user in carpool
 *     responses:
 *       200:
 *         description: User unblocked
 */
router.delete(
  '/blocks/:userId',
  validate({ params: blockUserParamsSchema }),
  controller.unblockUser,
);

/**
 * @openapi
 * /carpool/reports:
 *   get:
 *     tags: [Carpool]
 *     summary: List carpool safety reports (Admin only)
 *     responses:
 *       200:
 *         description: Reports list
 */
router.get('/reports', requireRole('ADMIN'), controller.listReports);

/**
 * @openapi
 * /carpool/reports:
 *   post:
 *     tags: [Carpool]
 *     summary: Report a carpool user or ride
 *     responses:
 *       201:
 *         description: Report submitted
 */
router.post('/reports', validate({ body: createCarpoolReportSchema }), controller.createReport);

/**
 * @openapi
 * /carpool/reports/{reportId}:
 *   patch:
 *     tags: [Carpool]
 *     summary: Resolve or dismiss a carpool report (Admin only)
 *     responses:
 *       200:
 *         description: Report updated
 */
router.patch(
  '/reports/:reportId',
  requireRole('ADMIN'),
  validate({ params: reportParamsSchema, body: resolveCarpoolReportSchema }),
  controller.resolveReport,
);

/**
 * @openapi
 * /carpool:
 *   get:
 *     tags: [Carpool]
 *     summary: Search and filter rides
 *     responses:
 *       200:
 *         description: Paginated rides
 */
router.get('/', validate({ query: listRidesQuerySchema }), controller.list);

/**
 * @openapi
 * /carpool:
 *   post:
 *     tags: [Carpool]
 *     summary: Post a new carpool ride
 *     responses:
 *       201:
 *         description: Ride posted
 */
router.post('/', validate({ body: createRideSchema }), controller.create);

/**
 * @openapi
 * /carpool/{id}:
 *   get:
 *     tags: [Carpool]
 *     summary: Get ride details (contact info revealed only after acceptance)
 *     responses:
 *       200:
 *         description: Ride detail
 */
router.get('/:id', validate({ params: rideIdParamsSchema }), controller.getById);

/**
 * @openapi
 * /carpool/{id}:
 *   patch:
 *     tags: [Carpool]
 *     summary: Update ride or mark completed/cancelled (Driver or Admin)
 *     responses:
 *       200:
 *         description: Ride updated
 */
router.patch(
  '/:id',
  validate({ params: rideIdParamsSchema, body: updateRideSchema }),
  controller.update,
);

/**
 * @openapi
 * /carpool/{id}/requests:
 *   post:
 *     tags: [Carpool]
 *     summary: Request seats on a ride
 *     responses:
 *       201:
 *         description: Seat request submitted
 */
router.post(
  '/:id/requests',
  validate({ params: rideIdParamsSchema, body: createRequestSchema }),
  controller.requestSeats,
);

/**
 * @openapi
 * /carpool/{id}/requests/{requestId}:
 *   patch:
 *     tags: [Carpool]
 *     summary: Accept, reject, or cancel a seat request (atomic overbooking prevention)
 *     responses:
 *       200:
 *         description: Request updated
 */
router.patch(
  '/:id/requests/:requestId',
  validate({ params: requestParamsSchema, body: updateRequestStatusSchema }),
  controller.updateRequestStatus,
);

/**
 * @openapi
 * /carpool/{id}/ratings:
 *   post:
 *     tags: [Carpool]
 *     summary: Rate driver or rider after a completed ride (one per pair per ride)
 *     responses:
 *       201:
 *         description: Rating submitted
 */
router.post(
  '/:id/ratings',
  validate({ params: rideIdParamsSchema, body: createCarpoolRatingSchema }),
  controller.rate,
);

export default router;
