import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { rateLimit } from '../../middleware/rateLimit.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './outpass.controller.js';
import {
  createOutpassSchema,
  idParamsSchema,
  listOutpassesQuerySchema,
  parentConfirmSchema,
  reviewOutpassSchema,
  scanOutpassSchema,
  verifyTokenSchema,
} from './outpass.validation.js';

const router = Router();

const publicConfirmLimiter = rateLimit({
  prefix: 'outpass:parent-confirm',
  limit: 20,
  windowSeconds: 15 * 60,
  message: 'Too many parent confirmation attempts. Please try again later.',
});

/**
 * @openapi
 * /outpass/parent-confirm:
 *   post:
 *     tags: [Outpass]
 *     summary: Public parent confirmation using a signed token/code
 *     responses:
 *       200:
 *         description: Parent decision recorded
 */
router.post(
  '/parent-confirm',
  publicConfirmLimiter,
  validate({ body: parentConfirmSchema }),
  controller.parentConfirm,
);

router.use(authenticate);

/**
 * @openapi
 * /outpass:
 *   get:
 *     tags: [Outpass]
 *     summary: List outpasses (students see own, wardens see assigned hostel, admin/security see all)
 *     responses:
 *       200:
 *         description: List of outpasses
 */
router.get('/', validate({ query: listOutpassesQuerySchema }), controller.listOutpasses);
router.post('/', validate({ body: createOutpassSchema }), controller.createOutpass);

router.get('/summary', requireRole(Role.WARDEN, Role.ADMIN), controller.getSummary);
router.get('/export', requireRole(Role.WARDEN, Role.ADMIN), controller.exportCsv);

router.post(
  '/verify',
  requireRole(Role.SECURITY, Role.WARDEN, Role.ADMIN),
  validate({ body: verifyTokenSchema }),
  controller.verifyQrPass,
);
router.post(
  '/scan',
  requireRole(Role.SECURITY, Role.WARDEN, Role.ADMIN),
  validate({ body: scanOutpassSchema }),
  controller.scanQrPass,
);

router.get('/:id/qr', validate({ params: idParamsSchema }), controller.getQrPass);
router.patch(
  '/:id/review',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ params: idParamsSchema, body: reviewOutpassSchema }),
  controller.reviewOutpass,
);

export default router;
