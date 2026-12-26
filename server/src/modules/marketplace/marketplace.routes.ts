import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { createMultiUploadMiddleware, MARKETPLACE_IMAGE_POLICY } from '../../utils/storage.util.js';
import * as controller from './marketplace.controller.js';
import {
  banUserParamsSchema,
  createBanSchema,
  createInterestSchema,
  createListingSchema,
  createRatingSchema,
  createReportSchema,
  hideListingSchema,
  interestParamsSchema,
  listListingsQuerySchema,
  listingIdParamsSchema,
  listingPhotoParamsSchema,
  reportParamsSchema,
  resolveReportSchema,
  updateInterestSchema,
  updateListingSchema,
} from './marketplace.validation.js';

const router = Router();
const uploadPhotos = createMultiUploadMiddleware('photos', MARKETPLACE_IMAGE_POLICY, 5);

router.use(authenticate);

/**
 * @openapi
 * /marketplace/meta:
 *   get:
 *     tags: [Marketplace]
 *     summary: Get marketplace categories, conditions, pickup locations, and safety rules
 *     responses:
 *       200:
 *         description: Marketplace metadata
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /marketplace/saved:
 *   get:
 *     tags: [Marketplace]
 *     summary: List current user's saved/wishlist items
 *     responses:
 *       200:
 *         description: Saved items
 */
router.get('/saved', controller.listSaved);

/**
 * @openapi
 * /marketplace/reports:
 *   get:
 *     tags: [Marketplace]
 *     summary: List marketplace reports for moderation (Admin only)
 *     responses:
 *       200:
 *         description: Reports list
 */
router.get('/reports', requireRole('ADMIN'), controller.listReports);

/**
 * @openapi
 * /marketplace/reports:
 *   post:
 *     tags: [Marketplace]
 *     summary: Report a marketplace listing or user
 *     responses:
 *       201:
 *         description: Report submitted
 */
router.post('/reports', validate({ body: createReportSchema }), controller.createReport);

/**
 * @openapi
 * /marketplace/reports/{reportId}:
 *   patch:
 *     tags: [Marketplace]
 *     summary: Resolve or dismiss a report (Admin only)
 *     responses:
 *       200:
 *         description: Report updated
 */
router.patch(
  '/reports/:reportId',
  requireRole('ADMIN'),
  validate({ params: reportParamsSchema, body: resolveReportSchema }),
  controller.resolveReport,
);

/**
 * @openapi
 * /marketplace/bans:
 *   get:
 *     tags: [Marketplace]
 *     summary: List banned marketplace users (Admin only)
 *     responses:
 *       200:
 *         description: Bans list
 */
router.get('/bans', requireRole('ADMIN'), controller.listBans);

/**
 * @openapi
 * /marketplace/bans:
 *   post:
 *     tags: [Marketplace]
 *     summary: Ban a user from creating listings or requests (Admin only)
 *     responses:
 *       201:
 *         description: User banned
 */
router.post('/bans', requireRole('ADMIN'), validate({ body: createBanSchema }), controller.banUser);

/**
 * @openapi
 * /marketplace/bans/{userId}:
 *   delete:
 *     tags: [Marketplace]
 *     summary: Unban a user from the marketplace (Admin only)
 *     responses:
 *       200:
 *         description: User unbanned
 */
router.delete(
  '/bans/:userId',
  requireRole('ADMIN'),
  validate({ params: banUserParamsSchema }),
  controller.unbanUser,
);

/**
 * @openapi
 * /marketplace:
 *   get:
 *     tags: [Marketplace]
 *     summary: Browse and filter marketplace listings
 *     responses:
 *       200:
 *         description: Paginated listings
 */
router.get('/', validate({ query: listListingsQuerySchema }), controller.list);

/**
 * @openapi
 * /marketplace:
 *   post:
 *     tags: [Marketplace]
 *     summary: Create a marketplace listing with up to 5 photos
 *     responses:
 *       201:
 *         description: Listing created
 */
router.post('/', uploadPhotos, validate({ body: createListingSchema }), controller.create);

/**
 * @openapi
 * /marketplace/{id}:
 *   get:
 *     tags: [Marketplace]
 *     summary: Get marketplace listing detail (hides seller phone and email)
 *     responses:
 *       200:
 *         description: Listing detail
 */
router.get('/:id', validate({ params: listingIdParamsSchema }), controller.getById);

/**
 * @openapi
 * /marketplace/{id}/photos/{photoId}:
 *   get:
 *     tags: [Marketplace]
 *     summary: Fetch an uploaded listing photo
 *     responses:
 *       200:
 *         description: Listing photo
 */
router.get(
  '/:id/photos/:photoId',
  validate({ params: listingPhotoParamsSchema }),
  controller.getPhoto,
);

/**
 * @openapi
 * /marketplace/{id}:
 *   patch:
 *     tags: [Marketplace]
 *     summary: Edit listing or mark reserved/sold (Seller or Admin)
 *     responses:
 *       200:
 *         description: Listing updated
 */
router.patch(
  '/:id',
  validate({ params: listingIdParamsSchema, body: updateListingSchema }),
  controller.update,
);

/**
 * @openapi
 * /marketplace/{id}/hide:
 *   patch:
 *     tags: [Marketplace]
 *     summary: Hide or restore a listing (Admin only)
 *     responses:
 *       200:
 *         description: Listing visibility updated
 */
router.patch(
  '/:id/hide',
  requireRole('ADMIN'),
  validate({ params: listingIdParamsSchema, body: hideListingSchema }),
  controller.hide,
);

/**
 * @openapi
 * /marketplace/{id}:
 *   delete:
 *     tags: [Marketplace]
 *     summary: Delete a listing (Seller or Admin)
 *     responses:
 *       200:
 *         description: Listing deleted
 */
router.delete('/:id', validate({ params: listingIdParamsSchema }), controller.remove);

/**
 * @openapi
 * /marketplace/{id}/interests:
 *   post:
 *     tags: [Marketplace]
 *     summary: Express interest in a listing (opens direct chat if available)
 *     responses:
 *       201:
 *         description: Interest request sent
 */
router.post(
  '/:id/interests',
  validate({ params: listingIdParamsSchema, body: createInterestSchema }),
  controller.submitInterest,
);

/**
 * @openapi
 * /marketplace/{id}/interests:
 *   get:
 *     tags: [Marketplace]
 *     summary: List interest requests for a listing (Seller or Admin)
 *     responses:
 *       200:
 *         description: Interest requests list
 */
router.get('/:id/interests', validate({ params: listingIdParamsSchema }), controller.listInterests);

/**
 * @openapi
 * /marketplace/{id}/interests/{interestId}:
 *   patch:
 *     tags: [Marketplace]
 *     summary: Accept or decline an interest request (Seller or Admin)
 *     responses:
 *       200:
 *         description: Interest request updated
 */
router.patch(
  '/:id/interests/:interestId',
  validate({ params: interestParamsSchema, body: updateInterestSchema }),
  controller.updateInterest,
);

/**
 * @openapi
 * /marketplace/{id}/save:
 *   post:
 *     tags: [Marketplace]
 *     summary: Save a listing to wishlist
 *     responses:
 *       200:
 *         description: Listing saved
 */
router.post('/:id/save', validate({ params: listingIdParamsSchema }), controller.save);

/**
 * @openapi
 * /marketplace/{id}/save:
 *   delete:
 *     tags: [Marketplace]
 *     summary: Remove a listing from wishlist
 *     responses:
 *       200:
 *         description: Listing removed from saved
 */
router.delete('/:id/save', validate({ params: listingIdParamsSchema }), controller.unsave);

/**
 * @openapi
 * /marketplace/{id}/rating:
 *   post:
 *     tags: [Marketplace]
 *     summary: Rate seller after listing is sold (buyer only, one rating per sale)
 *     responses:
 *       201:
 *         description: Rating submitted
 */
router.post(
  '/:id/rating',
  validate({ params: listingIdParamsSchema, body: createRatingSchema }),
  controller.rate,
);

export default router;
