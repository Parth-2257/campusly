import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { createSingleUploadMiddleware } from '../../utils/storage.util.js';
import * as controller from './gate.controller.js';
import { VEHICLE_DOC_POLICY } from './gate.service.js';
import {
  createGateLogSchema,
  createParkingLotSchema,
  idParamsSchema,
  listGateLogsQuerySchema,
  logVehicleGateSchema,
  lookupVehicleQuerySchema,
  registerVehicleSchema,
  reviewVehicleSchema,
  triggerCampusAlertSchema,
} from './gate.validation.js';

const router = Router();
const uploadVehicleDoc = createSingleUploadMiddleware('document', VEHICLE_DOC_POLICY);

router.use(authenticate);

/**
 * @openapi
 * /gate/vehicles:
 *   get:
 *     tags: [Gate]
 *     summary: List vehicle registrations (own for students/staff, all for security/admin)
 *     responses:
 *       200:
 *         description: Vehicle registrations
 */
router.get('/vehicles', controller.listVehicles);
router.post(
  '/vehicles',
  uploadVehicleDoc,
  validate({ body: registerVehicleSchema }),
  controller.registerVehicle,
);
router.get(
  '/vehicles/:id/document',
  validate({ params: idParamsSchema }),
  controller.downloadVehicleDocument,
);
router.patch(
  '/vehicles/:id/review',
  requireRole(Role.SECURITY, Role.ADMIN),
  validate({ params: idParamsSchema, body: reviewVehicleSchema }),
  controller.reviewVehicle,
);
router.get('/vehicles/:id/qr', validate({ params: idParamsSchema }), controller.getVehicleQr);

router.get(
  '/vehicles/lookup',
  requireRole(Role.SECURITY, Role.ADMIN),
  validate({ query: lookupVehicleQuerySchema }),
  controller.lookupVehicle,
);
router.post(
  '/vehicles/log',
  requireRole(Role.SECURITY, Role.ADMIN),
  validate({ body: logVehicleGateSchema }),
  controller.logVehicleGate,
);

router.get('/parking', controller.listParkingLots);
router.post(
  '/parking',
  requireRole(Role.ADMIN, Role.SECURITY),
  validate({ body: createParkingLotSchema }),
  controller.createParkingLot,
);

router.get(
  '/logs',
  requireRole(Role.SECURITY, Role.ADMIN),
  validate({ query: listGateLogsQuerySchema }),
  controller.listLogs,
);
router.post(
  '/logs',
  requireRole(Role.SECURITY, Role.ADMIN),
  validate({ body: createGateLogSchema }),
  controller.createLog,
);

router.get('/inside', requireRole(Role.SECURITY, Role.ADMIN), controller.getInsideCampus);
router.get('/summary', requireRole(Role.SECURITY, Role.ADMIN), controller.getSummary);

router.get('/alerts/active', controller.getActiveAlerts);
router.post(
  '/alerts',
  requireRole(Role.ADMIN),
  validate({ body: triggerCampusAlertSchema }),
  controller.triggerAlert,
);
router.post(
  '/alerts/:id/resolve',
  requireRole(Role.ADMIN),
  validate({ params: idParamsSchema }),
  controller.resolveAlert,
);

export default router;
