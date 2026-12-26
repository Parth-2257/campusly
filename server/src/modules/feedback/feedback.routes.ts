import { Router } from 'express';
import { Role } from '@prisma/client';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { createSingleUploadMiddleware, FEEDBACK_IMAGE_POLICY } from '../../utils/storage.util.js';
import * as controller from './feedback.controller.js';
import {
  addCommitteeMemberSchema,
  committeeMemberParamsSchema,
  courseFeedbackStatsQuerySchema,
  courseIdParamsSchema,
  feedbackIdParamsSchema,
  listFeedbackQuerySchema,
  submitCourseFeedbackSchema,
  submitFeedbackSchema,
  trackingCodeParamsSchema,
  updateFeedbackSchema,
} from './feedback.validation.js';

const router = Router();
const uploadPhoto = createSingleUploadMiddleware('photo', FEEDBACK_IMAGE_POLICY);

/**
 * @openapi
 * /feedback/track/{trackingCode}:
 *   get:
 *     tags: [Feedback]
 *     summary: Track feedback status using a random tracking code (no login required for true anonymity)
 *     security: []
 *     parameters:
 *       - in: path
 *         name: trackingCode
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Feedback status and official response
 *       404:
 *         description: Tracking code not found
 */
router.get(
  '/track/:trackingCode',
  validate({ params: trackingCodeParamsSchema }),
  controller.track,
);

router.use(authenticate);

/**
 * @openapi
 * /feedback/access:
 *   get:
 *     tags: [Feedback]
 *     summary: Check current user's feedback reviewer permissions
 *     responses:
 *       200:
 *         description: Access flags
 */
router.get('/access', controller.getAccess);

/**
 * @openapi
 * /feedback:
 *   post:
 *     tags: [Feedback]
 *     summary: Submit anonymous or named feedback/complaint with optional photo
 *     responses:
 *       201:
 *         description: Feedback submitted with tracking code
 */
router.post('/', uploadPhoto, validate({ body: submitFeedbackSchema }), controller.submit);

/**
 * @openapi
 * /feedback/mine:
 *   get:
 *     tags: [Feedback]
 *     summary: List current user's non-anonymous feedback submissions
 *     responses:
 *       200:
 *         description: Non-anonymous submissions
 */
router.get('/mine', controller.listMine);

/**
 * @openapi
 * /feedback/stats:
 *   get:
 *     tags: [Feedback]
 *     summary: Get feedback counts by category/status and average resolution time (Admin only)
 *     responses:
 *       200:
 *         description: Feedback analytics
 */
router.get('/stats', requireRole(Role.ADMIN), controller.getStats);

/**
 * @openapi
 * /feedback/reviewers:
 *   get:
 *     tags: [Feedback]
 *     summary: List assignable admins and feedback committee members
 *     responses:
 *       200:
 *         description: Assignable reviewers
 */
router.get('/reviewers', controller.listReviewers);

/**
 * @openapi
 * /feedback/committee:
 *   get:
 *     tags: [Feedback]
 *     summary: List feedback committee members (Admin only)
 *     responses:
 *       200:
 *         description: Committee members
 */
router.get('/committee', requireRole(Role.ADMIN), controller.listCommittee);
router.post(
  '/committee',
  requireRole(Role.ADMIN),
  validate({ body: addCommitteeMemberSchema }),
  controller.addCommittee,
);
router.delete(
  '/committee/:userId',
  requireRole(Role.ADMIN),
  validate({ params: committeeMemberParamsSchema }),
  controller.removeCommittee,
);

/**
 * @openapi
 * /feedback/courses/evaluate:
 *   get:
 *     tags: [Feedback]
 *     summary: List courses available for anonymous end-of-semester feedback
 *     responses:
 *       200:
 *         description: Course list with submission receipt status
 */
router.get('/courses/evaluate', controller.listEvaluableCourses);

/**
 * @openapi
 * /feedback/courses/evaluate:
 *   post:
 *     tags: [Feedback]
 *     summary: Submit anonymous course & teacher feedback (1-5 ratings and optional comment)
 *     responses:
 *       201:
 *         description: Feedback recorded anonymously
 */
router.post(
  '/courses/evaluate',
  validate({ body: submitCourseFeedbackSchema }),
  controller.submitCourseFeedback,
);

/**
 * @openapi
 * /feedback/courses/summary:
 *   get:
 *     tags: [Feedback]
 *     summary: List courses whose aggregated feedback summaries the current teacher/admin can view
 *     responses:
 *       200:
 *         description: Courses list
 */
router.get(
  '/courses/summary',
  requireRole(Role.TEACHER, Role.ADMIN),
  controller.listCourseSummaryCourses,
);

/**
 * @openapi
 * /feedback/courses/{courseId}/summary:
 *   get:
 *     tags: [Feedback]
 *     summary: Get aggregated anonymous course feedback (Teacher of course or Admin)
 *     responses:
 *       200:
 *         description: Aggregated ratings and anonymized comments
 */
router.get(
  '/courses/:courseId/summary',
  requireRole(Role.TEACHER, Role.ADMIN),
  validate({ params: courseIdParamsSchema, query: courseFeedbackStatsQuerySchema }),
  controller.getCourseSummary,
);

/**
 * @openapi
 * /feedback:
 *   get:
 *     tags: [Feedback]
 *     summary: List and filter feedback submissions (Admin or Committee; harassment is Admin-only)
 *     responses:
 *       200:
 *         description: Paginated feedback items
 */
router.get('/', validate({ query: listFeedbackQuerySchema }), controller.list);

/**
 * @openapi
 * /feedback/{id}:
 *   get:
 *     tags: [Feedback]
 *     summary: Get feedback submission details (Admin or Committee; harassment is Admin-only)
 *     responses:
 *       200:
 *         description: Feedback detail
 */
router.get('/:id', validate({ params: feedbackIdParamsSchema }), controller.getById);

/**
 * @openapi
 * /feedback/{id}/photo:
 *   get:
 *     tags: [Feedback]
 *     summary: View feedback photo attachment (Admin or Committee; harassment is Admin-only)
 *     responses:
 *       200:
 *         description: Image stream
 */
router.get('/:id/photo', validate({ params: feedbackIdParamsSchema }), controller.downloadPhoto);

/**
 * @openapi
 * /feedback/{id}:
 *   patch:
 *     tags: [Feedback]
 *     summary: Update status, assignee, or official response (Admin or Committee; harassment is Admin-only)
 *     responses:
 *       200:
 *         description: Updated feedback item
 */
router.patch(
  '/:id',
  validate({ params: feedbackIdParamsSchema, body: updateFeedbackSchema }),
  controller.update,
);

export default router;
