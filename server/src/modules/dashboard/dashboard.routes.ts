import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './dashboard.controller.js';
import { globalSearchQuerySchema, updatePreferencesSchema } from './dashboard.validation.js';

const router = Router();

router.use(authenticate);

/**
 * @openapi
 * /dashboard/preferences:
 *   get:
 *     tags: [Dashboard]
 *     summary: Get user's language and home dashboard widget preferences
 *     responses:
 *       200:
 *         description: User preferences
 */
router.get('/preferences', controller.getPreferences);
router.put(
  '/preferences',
  validate({ body: updatePreferencesSchema }),
  controller.updatePreferences,
);

router.get('/search', validate({ query: globalSearchQuerySchema }), controller.search);
router.get('/summary', controller.getSummary);

export default router;
