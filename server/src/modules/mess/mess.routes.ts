import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { MESS_ISSUE_IMAGE_POLICY, createSingleUploadMiddleware } from '../../utils/storage.util.js';
import * as controller from './mess.controller.js';
import {
  hostelQuerySchema,
  idParamsSchema,
  rateMealSchema,
  reportFoodIssueSchema,
  skipMealSchema,
  updateFoodIssueSchema,
  upsertMenuSchema,
} from './mess.validation.js';

const router = Router();
router.use(authenticate);

const uploadIssuePhoto = createSingleUploadMiddleware('photo', MESS_ISSUE_IMAGE_POLICY);

/**
 * @openapi
 * /mess/menu:
 *   get:
 *     tags: [Mess]
 *     summary: Get today's and weekly hostel mess menu
 *     responses:
 *       200:
 *         description: Weekly mess menu
 */
router.get('/menu', validate({ query: hostelQuerySchema }), controller.getMenu);
router.put(
  '/menu',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ body: upsertMenuSchema }),
  controller.upsertMenu,
);

router.get('/skips/me', controller.getMySkips);
router.post('/skips', validate({ body: skipMealSchema }), controller.skipMeal);
router.delete('/skips/:id', validate({ params: idParamsSchema }), controller.cancelSkip);

router.get(
  '/counts',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ query: hostelQuerySchema }),
  controller.getExpectedCounts,
);

router.post('/ratings', validate({ body: rateMealSchema }), controller.rateMeal);
router.get(
  '/feedback',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ query: hostelQuerySchema }),
  controller.getFeedbackSummary,
);

router.get('/issues', validate({ query: hostelQuerySchema }), controller.listIssues);
router.post(
  '/issues',
  uploadIssuePhoto,
  validate({ body: reportFoodIssueSchema }),
  controller.reportIssue,
);
router.get('/issues/:id/photo', validate({ params: idParamsSchema }), controller.getIssuePhoto);
router.patch(
  '/issues/:id',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ params: idParamsSchema, body: updateFoodIssueSchema }),
  controller.updateIssue,
);

export default router;
