import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './resumes.controller.js';
import {
  createResumeSchema,
  resumeIdParamsSchema,
  updateResumeSchema,
} from './resumes.validation.js';

const router = Router();

router.use(authenticate);

/**
 * @openapi
 * /resumes/prefill:
 *   get:
 *     tags: [Resumes]
 *     summary: Get profile fields to prefill a new resume
 *     responses:
 *       200:
 *         description: Prefill payload
 */
router.get('/prefill', controller.getPrefill);

/**
 * @openapi
 * /resumes:
 *   get:
 *     tags: [Resumes]
 *     summary: List current user's resume versions
 *     responses:
 *       200:
 *         description: Resume versions list
 */
router.get('/', controller.list);

/**
 * @openapi
 * /resumes:
 *   post:
 *     tags: [Resumes]
 *     summary: Create a new resume version
 *     responses:
 *       201:
 *         description: Resume created
 */
router.post('/', validate({ body: createResumeSchema }), controller.create);

/**
 * @openapi
 * /resumes/{id}:
 *   get:
 *     tags: [Resumes]
 *     summary: Get a resume by ID (Owner, Admin, or Placement Officer for submitted resumes)
 *     responses:
 *       200:
 *         description: Resume detail with ATS score
 */
router.get('/:id', validate({ params: resumeIdParamsSchema }), controller.getById);

/**
 * @openapi
 * /resumes/{id}:
 *   patch:
 *     tags: [Resumes]
 *     summary: Update own resume version
 *     responses:
 *       200:
 *         description: Resume updated
 */
router.patch(
  '/:id',
  validate({ params: resumeIdParamsSchema, body: updateResumeSchema }),
  controller.update,
);

/**
 * @openapi
 * /resumes/{id}/duplicate:
 *   post:
 *     tags: [Resumes]
 *     summary: Duplicate an existing resume version
 *     responses:
 *       201:
 *         description: Resume duplicated
 */
router.post('/:id/duplicate', validate({ params: resumeIdParamsSchema }), controller.duplicate);

/**
 * @openapi
 * /resumes/{id}/score:
 *   get:
 *     tags: [Resumes]
 *     summary: Get rule-based ATS resume score and improvement tips
 *     responses:
 *       200:
 *         description: Resume score breakdown
 */
router.get('/:id/score', validate({ params: resumeIdParamsSchema }), controller.getScore);

/**
 * @openapi
 * /resumes/{id}:
 *   delete:
 *     tags: [Resumes]
 *     summary: Delete own resume version
 *     responses:
 *       200:
 *         description: Resume deleted
 */
router.delete('/:id', validate({ params: resumeIdParamsSchema }), controller.remove);

export default router;
