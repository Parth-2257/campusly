import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './visitors.controller.js';
import {
  createBlacklistSchema,
  createVisitorSchema,
  gateActionSchema,
  idParamsSchema,
  listVisitorsQuerySchema,
  reviewVisitorSchema,
  verifyVisitorSchema,
  walkInVisitorSchema,
} from './visitors.validation.js';

const router = Router();
router.use(authenticate);

/**
 * @openapi
 * /visitors:
 *   get:
 *     tags: [Visitors]
 *     summary: List visitor passes (hosts see own, security/warden/admin see all)
 *     responses:
 *       200:
 *         description: List of visitor passes
 */
router.get('/', validate({ query: listVisitorsQuerySchema }), controller.list);
router.get('/export', validate({ query: listVisitorsQuerySchema }), controller.exportCsv);
router.post('/', validate({ body: createVisitorSchema }), controller.createPreRegistered);

router.post(
  '/walk-in',
  requireRole(Role.SECURITY, Role.ADMIN),
  validate({ body: walkInVisitorSchema }),
  controller.createWalkIn,
);

router.patch(
  '/:id/host-review',
  validate({ params: idParamsSchema, body: reviewVisitorSchema }),
  controller.hostReview,
);

router.patch(
  '/:id/warden-review',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ params: idParamsSchema, body: reviewVisitorSchema }),
  controller.wardenReview,
);

router.get('/:id/qr', validate({ params: idParamsSchema }), controller.getQr);

router.post(
  '/verify',
  requireRole(Role.SECURITY, Role.WARDEN, Role.ADMIN),
  validate({ body: verifyVisitorSchema }),
  controller.verify,
);

router.post(
  '/:id/check-in',
  requireRole(Role.SECURITY, Role.ADMIN),
  validate({ params: idParamsSchema, body: gateActionSchema }),
  controller.checkIn,
);

router.post(
  '/:id/check-out',
  requireRole(Role.SECURITY, Role.ADMIN),
  validate({ params: idParamsSchema, body: gateActionSchema }),
  controller.checkOut,
);

router.get(
  '/blacklist',
  requireRole(Role.ADMIN, Role.SECURITY),
  controller.listBlacklist,
);

router.post(
  '/blacklist',
  requireRole(Role.ADMIN),
  validate({ body: createBlacklistSchema }),
  controller.addBlacklist,
);

router.delete(
  '/blacklist/:id',
  requireRole(Role.ADMIN),
  validate({ params: idParamsSchema }),
  controller.removeBlacklist,
);

router.post('/retention/cleanup', requireRole(Role.ADMIN), controller.runCleanup);

export default router;
