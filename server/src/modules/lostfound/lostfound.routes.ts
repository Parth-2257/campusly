import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { createMultiUploadMiddleware, LOST_FOUND_IMAGE_POLICY } from '../../utils/storage.util.js';
import * as controller from './lostfound.controller.js';
import {
  createClaimSchema,
  createLostFoundSchema,
  listLostFoundQuerySchema,
  lostFoundClaimParamsSchema,
  lostFoundIdParamsSchema,
  lostFoundPhotoParamsSchema,
  lostFoundReportParamsSchema,
  reportLostFoundSchema,
  resolveLostFoundReportSchema,
  reviewClaimSchema,
  updateLostFoundSchema,
} from './lostfound.validation.js';

const router = Router();
const uploadPhotos = createMultiUploadMiddleware('photos', LOST_FOUND_IMAGE_POLICY, 3);

router.use(authenticate);

/**
 * @openapi
 * /lostfound/meta:
 *   get:
 *     tags: [Lost & Found]
 *     summary: Get lost & found categories, locations, and default expiry configuration
 *     responses:
 *       200:
 *         description: Lost & Found metadata
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /lostfound/my-claims:
 *   get:
 *     tags: [Lost & Found]
 *     summary: List claim requests submitted by the current user
 *     responses:
 *       200:
 *         description: My submitted claims
 */
router.get('/my-claims', controller.listMyClaims);

/**
 * @openapi
 * /lostfound/reports:
 *   get:
 *     tags: [Lost & Found]
 *     summary: List reported posts for moderation (Admin only)
 *     responses:
 *       200:
 *         description: Reports list
 */
router.get('/reports', requireRole('ADMIN'), controller.listReports);

/**
 * @openapi
 * /lostfound/reports/{reportId}:
 *   patch:
 *     tags: [Lost & Found]
 *     summary: Mark a report as reviewed or dismissed (Admin only)
 *     responses:
 *       200:
 *         description: Report updated
 */
router.patch(
  '/reports/:reportId',
  requireRole('ADMIN'),
  validate({ params: lostFoundReportParamsSchema, body: resolveLostFoundReportSchema }),
  controller.resolveReport,
);

/**
 * @openapi
 * /lostfound:
 *   get:
 *     tags: [Lost & Found]
 *     summary: Browse and filter lost/found posts (auto-archives expired posts; hides contact info)
 *     responses:
 *       200:
 *         description: Paginated lost & found posts
 */
router.get('/', validate({ query: listLostFoundQuerySchema }), controller.list);

/**
 * @openapi
 * /lostfound:
 *   post:
 *     tags: [Lost & Found]
 *     summary: Post a lost or found item with up to 3 photos
 *     responses:
 *       201:
 *         description: Post created
 */
router.post('/', uploadPhotos, validate({ body: createLostFoundSchema }), controller.create);

/**
 * @openapi
 * /lostfound/{id}:
 *   get:
 *     tags: [Lost & Found]
 *     summary: Get lost & found item detail
 *     responses:
 *       200:
 *         description: Item detail
 */
router.get('/:id', validate({ params: lostFoundIdParamsSchema }), controller.getById);

/**
 * @openapi
 * /lostfound/{id}/photos/{photoId}:
 *   get:
 *     tags: [Lost & Found]
 *     summary: Fetch an uploaded item photo
 *     responses:
 *       200:
 *         description: Item photo
 */
router.get(
  '/:id/photos/:photoId',
  validate({ params: lostFoundPhotoParamsSchema }),
  controller.getPhoto,
);

/**
 * @openapi
 * /lostfound/{id}:
 *   patch:
 *     tags: [Lost & Found]
 *     summary: Update post or mark as resolved/archived (Poster or Admin)
 *     responses:
 *       200:
 *         description: Post updated
 */
router.patch(
  '/:id',
  validate({ params: lostFoundIdParamsSchema, body: updateLostFoundSchema }),
  controller.update,
);

/**
 * @openapi
 * /lostfound/{id}:
 *   delete:
 *     tags: [Lost & Found]
 *     summary: Delete post (Poster or Admin)
 *     responses:
 *       200:
 *         description: Post deleted
 */
router.delete('/:id', validate({ params: lostFoundIdParamsSchema }), controller.remove);

/**
 * @openapi
 * /lostfound/{id}/claims:
 *   post:
 *     tags: [Lost & Found]
 *     summary: Submit an in-app claim request to the poster
 *     responses:
 *       201:
 *         description: Claim created
 */
router.post(
  '/:id/claims',
  validate({ params: lostFoundIdParamsSchema, body: createClaimSchema }),
  controller.submitClaim,
);

/**
 * @openapi
 * /lostfound/{id}/claims:
 *   get:
 *     tags: [Lost & Found]
 *     summary: List claim requests on an item (Poster or Admin)
 *     responses:
 *       200:
 *         description: Claims list
 */
router.get('/:id/claims', validate({ params: lostFoundIdParamsSchema }), controller.listClaims);

/**
 * @openapi
 * /lostfound/{id}/claims/{claimId}:
 *   patch:
 *     tags: [Lost & Found]
 *     summary: Approve or reject a claim request (approving resolves the post)
 *     responses:
 *       200:
 *         description: Claim reviewed
 */
router.patch(
  '/:id/claims/:claimId',
  validate({ params: lostFoundClaimParamsSchema, body: reviewClaimSchema }),
  controller.reviewClaim,
);

/**
 * @openapi
 * /lostfound/{id}/report:
 *   post:
 *     tags: [Lost & Found]
 *     summary: Report an inappropriate or spam lost & found post
 *     responses:
 *       201:
 *         description: Report submitted
 */
router.post(
  '/:id/report',
  validate({ params: lostFoundIdParamsSchema, body: reportLostFoundSchema }),
  controller.report,
);

export default router;
