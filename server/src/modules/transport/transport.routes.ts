import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './transport.controller.js';
import {
  announcementSchema,
  applyPassSchema,
  boardScanSchema,
  createBusSchema,
  createIncidentSchema,
  createRouteSchema,
  createScheduleSchema,
  idParamsSchema,
  reviewIncidentSchema,
  reviewPassSchema,
  routeIdParamsSchema,
  searchRoutesQuerySchema,
  startTripSchema,
  subscribeRouteSchema,
  tripIdParamsSchema,
  updateBusSchema,
  updateLocationSchema,
  updateRouteSchema,
} from './transport.validation.js';

const router = Router();
router.use(authenticate);

/**
 * @openapi
 * /transport/routes:
 *   get:
 *     tags: [Transport]
 *     summary: List bus routes, stops, schedules, and search by stop name
 *     responses:
 *       200:
 *         description: List of routes
 */
router.get('/routes', validate({ query: searchRoutesQuerySchema }), controller.listRoutes);

router.post(
  '/routes',
  requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN),
  validate({ body: createRouteSchema }),
  controller.createRoute,
);

router.patch(
  '/routes/:id',
  requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN),
  validate({ params: idParamsSchema, body: updateRouteSchema }),
  controller.updateRoute,
);

router.post(
  '/routes/:routeId/subscribe',
  validate({ params: routeIdParamsSchema, body: subscribeRouteSchema }),
  controller.subscribeRoute,
);

router.delete(
  '/routes/:routeId/subscribe',
  validate({ params: routeIdParamsSchema }),
  controller.unsubscribeRoute,
);

router.get(
  '/buses',
  requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN, Role.BUS_DRIVER),
  controller.listBuses,
);

router.get(
  '/drivers',
  requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN),
  controller.listDrivers,
);

router.post(
  '/buses',
  requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN),
  validate({ body: createBusSchema }),
  controller.createBus,
);

router.patch(
  '/buses/:id',
  requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN),
  validate({ params: idParamsSchema, body: updateBusSchema }),
  controller.updateBus,
);

router.post(
  '/schedules',
  requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN),
  validate({ body: createScheduleSchema }),
  controller.createSchedule,
);

router.delete(
  '/schedules/:id',
  requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN),
  validate({ params: idParamsSchema }),
  controller.deleteSchedule,
);

/**
 * @openapi
 * /transport/passes:
 *   get:
 *     tags: [Transport]
 *     summary: List bus passes (own for students/staff, all for transport manager/admin)
 *     responses:
 *       200:
 *         description: Bus passes
 */
router.get('/passes', controller.listPasses);

router.post('/passes', validate({ body: applyPassSchema }), controller.applyPass);

router.patch(
  '/passes/:id/review',
  requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN),
  validate({ params: idParamsSchema, body: reviewPassSchema }),
  controller.reviewPass,
);

router.post('/passes/:id/cancel', validate({ params: idParamsSchema }), controller.cancelPass);
router.get('/passes/:id/qr', validate({ params: idParamsSchema }), controller.getPassQr);

router.get('/trips', controller.listTrips);

router.post(
  '/trips/start',
  requireRole(Role.BUS_DRIVER, Role.TRANSPORT_MANAGER, Role.ADMIN),
  validate({ body: startTripSchema }),
  controller.startTrip,
);

router.post(
  '/trips/:tripId/location',
  requireRole(Role.BUS_DRIVER, Role.TRANSPORT_MANAGER, Role.ADMIN),
  validate({ params: tripIdParamsSchema, body: updateLocationSchema }),
  controller.updateLocation,
);

router.post(
  '/trips/:tripId/end',
  requireRole(Role.BUS_DRIVER, Role.TRANSPORT_MANAGER, Role.ADMIN),
  validate({ params: tripIdParamsSchema }),
  controller.endTrip,
);

router.post(
  '/trips/:tripId/board',
  requireRole(Role.BUS_DRIVER, Role.TRANSPORT_MANAGER, Role.ADMIN),
  validate({ params: tripIdParamsSchema, body: boardScanSchema }),
  controller.boardPassenger,
);

router.post(
  '/announcements',
  requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN),
  validate({ body: announcementSchema }),
  controller.sendAnnouncement,
);

router.get('/incidents', controller.listIncidents);
router.post('/incidents', validate({ body: createIncidentSchema }), controller.createIncident);
router.patch(
  '/incidents/:id',
  requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN),
  validate({ params: idParamsSchema, body: reviewIncidentSchema }),
  controller.reviewIncident,
);

router.get(
  '/reports/summary',
  requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN),
  controller.getReportSummary,
);

router.get(
  '/reports/export',
  requireRole(Role.TRANSPORT_MANAGER, Role.ADMIN),
  controller.exportReportCsv,
);

export default router;
