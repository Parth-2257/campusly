import { Router } from 'express';
import { Role } from '@prisma/client';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { rateLimit } from '../../middleware/rateLimit.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './idcard.controller.js';
import {
  cardIdParamsSchema,
  listCardsQuerySchema,
  regenerateCardSchema,
  revokeCardSchema,
  updateValiditySchema,
  userIdParamsSchema,
  verifyTokenQuerySchema,
} from './idcard.validation.js';

const router = Router();

/**
 * @openapi
 * /idcard/verify:
 *   get:
 *     tags: [DigitalID]
 *     summary: Publicly verify a signed Digital ID QR token (no auth required)
 *     security: []
 *     responses:
 *       200:
 *         description: Verification status and basic holder info if valid
 */
const verifyRateLimit = rateLimit({
  prefix: 'idcard:verify',
  limit: 60,
  windowSeconds: 60,
  message: 'Too many ID verification lookups. Please wait a minute.',
});

router.get(
  '/verify',
  verifyRateLimit,
  validate({ query: verifyTokenQuerySchema }),
  controller.verifyPublic,
);

// All routes below require authentication
router.use(authenticate);

/**
 * @openapi
 * /idcard/me:
 *   get:
 *     tags: [DigitalID]
 *     summary: Get the authenticated user's digital ID card with signed QR code
 *     responses:
 *       200:
 *         description: Digital ID card
 */
router.get('/me', controller.getMyCard);

/**
 * @openapi
 * /idcard/me/pdf:
 *   get:
 *     tags: [DigitalID]
 *     summary: Download the authenticated user's digital ID card as PDF
 *     responses:
 *       200:
 *         description: PDF binary
 */
router.get('/me/pdf', controller.downloadMyCardPdf);

/**
 * @openapi
 * /idcard/admin/cards:
 *   get:
 *     tags: [DigitalID]
 *     summary: List all digital ID cards (Admin only)
 *     responses:
 *       200:
 *         description: Cards list
 */
router.get(
  '/admin/cards',
  requireRole(Role.ADMIN),
  validate({ query: listCardsQuerySchema }),
  controller.listCards,
);

/**
 * @openapi
 * /idcard/admin/revoke/{id}:
 *   post:
 *     tags: [DigitalID]
 *     summary: Revoke a digital ID card (Admin only)
 *     responses:
 *       200:
 *         description: Revoked card
 */
router.post(
  '/admin/revoke/:id',
  requireRole(Role.ADMIN),
  validate({ params: cardIdParamsSchema, body: revokeCardSchema }),
  controller.revokeCard,
);

/**
 * @openapi
 * /idcard/admin/regenerate/{userId}:
 *   post:
 *     tags: [DigitalID]
 *     summary: Regenerate a user's digital ID card with a new nonce and validity (Admin only)
 *     responses:
 *       201:
 *         description: New active digital ID card
 */
router.post(
  '/admin/regenerate/:userId',
  requireRole(Role.ADMIN),
  validate({ params: userIdParamsSchema, body: regenerateCardSchema }),
  controller.regenerateCard,
);

/**
 * @openapi
 * /idcard/admin/{id}/validity:
 *   patch:
 *     tags: [DigitalID]
 *     summary: Update validity dates on a digital ID card (Admin only)
 *     responses:
 *       200:
 *         description: Updated card
 */
router.patch(
  '/admin/:id/validity',
  requireRole(Role.ADMIN),
  validate({ params: cardIdParamsSchema, body: updateValiditySchema }),
  controller.updateValidity,
);

export default router;
