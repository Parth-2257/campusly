import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './analytics.controller.js';
import { analyticsCsvParamsSchema, analyticsQuerySchema } from './analytics.validation.js';

const router = Router();

router.use(authenticate);
// Admin has full access; TEACHER (e.g. HOD) gets read-only department-scoped view
router.use(requireRole('ADMIN', 'TEACHER'));

/**
 * @openapi
 * /analytics/overview:
 *   get:
 *     tags: [Analytics]
 *     summary: Get privacy-safe aggregated analytics across Campusly modules
 *     responses:
 *       200:
 *         description: Aggregated analytics metrics
 */
router.get('/overview', validate({ query: analyticsQuerySchema }), controller.getOverview);

/**
 * @openapi
 * /analytics/export/{report}:
 *   get:
 *     tags: [Analytics]
 *     summary: Export an aggregated analytics report as CSV
 *     responses:
 *       200:
 *         description: CSV file download
 */
router.get(
  '/export/:report',
  validate({ params: analyticsCsvParamsSchema, query: analyticsQuerySchema }),
  controller.exportCsv,
);

export default router;
