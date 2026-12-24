import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { createSingleUploadMiddleware, DOUBT_IMAGE_POLICY } from '../../utils/storage.util.js';
import * as controller from './doubts.controller.js';
import {
  answerIdParamsSchema,
  createAnswerSchema,
  createCommentSchema,
  createQuestionSchema,
  listQuestionsQuerySchema,
  questionAnswerParamsSchema,
  questionIdParamsSchema,
  voteSchema,
} from './doubts.validation.js';

const router = Router();
const uploadDoubtImage = createSingleUploadMiddleware('image', DOUBT_IMAGE_POLICY);

router.use(authenticate);

/**
 * @openapi
 * /doubts/meta:
 *   get:
 *     tags: [Doubts]
 *     summary: Get courses and popular tags for the Doubt Forum
 *     responses:
 *       200:
 *         description: Doubt forum metadata
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /doubts:
 *   get:
 *     tags: [Doubts]
 *     summary: Search, filter, and sort doubt questions
 *     responses:
 *       200:
 *         description: Paginated questions list
 */
router.get('/', validate({ query: listQuestionsQuerySchema }), controller.list);

/**
 * @openapi
 * /doubts:
 *   post:
 *     tags: [Doubts]
 *     summary: Post a new doubt question with optional image
 *     responses:
 *       201:
 *         description: Question posted
 */
router.post('/', uploadDoubtImage, validate({ body: createQuestionSchema }), controller.create);

/**
 * @openapi
 * /doubts/{id}:
 *   get:
 *     tags: [Doubts]
 *     summary: Get a question with answers, threaded comments, and vote states
 *     responses:
 *       200:
 *         description: Question detail
 */
router.get('/:id', validate({ params: questionIdParamsSchema }), controller.getOne);

/**
 * @openapi
 * /doubts/{id}:
 *   delete:
 *     tags: [Doubts]
 *     summary: Delete a question (owner, Teacher, or Admin)
 *     responses:
 *       200:
 *         description: Question deleted
 */
router.delete('/:id', validate({ params: questionIdParamsSchema }), controller.remove);

/**
 * @openapi
 * /doubts/{id}/image:
 *   get:
 *     tags: [Doubts]
 *     summary: Stream a question's optional image attachment
 *     responses:
 *       200:
 *         description: Image stream
 */
router.get('/:id/image', validate({ params: questionIdParamsSchema }), controller.getImage);

/**
 * @openapi
 * /doubts/{id}/vote:
 *   post:
 *     tags: [Doubts]
 *     summary: Upvote (+1) or downvote (-1) a question (one vote per user, toggleable)
 *     responses:
 *       200:
 *         description: Updated vote score and user vote
 */
router.post(
  '/:id/vote',
  validate({ params: questionIdParamsSchema, body: voteSchema }),
  controller.voteQuestion,
);

/**
 * @openapi
 * /doubts/{id}/answers:
 *   post:
 *     tags: [Doubts]
 *     summary: Post an answer to a question (triggers real-time Socket.IO notification to owner)
 *     responses:
 *       201:
 *         description: Answer posted
 */
router.post(
  '/:id/answers',
  validate({ params: questionIdParamsSchema, body: createAnswerSchema }),
  controller.createAnswer,
);

/**
 * @openapi
 * /doubts/{id}/comments:
 *   post:
 *     tags: [Doubts]
 *     summary: Add a comment or threaded reply to a question
 *     responses:
 *       201:
 *         description: Comment added
 */
router.post(
  '/:id/comments',
  validate({ params: questionIdParamsSchema, body: createCommentSchema }),
  controller.commentOnQuestion,
);

/**
 * @openapi
 * /doubts/{id}/best-answer/{answerId}:
 *   post:
 *     tags: [Doubts]
 *     summary: Mark or unmark an answer as best answer (question owner only)
 *     responses:
 *       200:
 *         description: Best answer updated
 */
router.post(
  '/:id/best-answer/:answerId',
  validate({ params: questionAnswerParamsSchema }),
  controller.markBestAnswer,
);

/**
 * @openapi
 * /doubts/answers/{answerId}/vote:
 *   post:
 *     tags: [Doubts]
 *     summary: Upvote (+1) or downvote (-1) an answer (one vote per user, toggleable)
 *     responses:
 *       200:
 *         description: Updated vote score and user vote
 */
router.post(
  '/answers/:answerId/vote',
  validate({ params: answerIdParamsSchema, body: voteSchema }),
  controller.voteAnswer,
);

/**
 * @openapi
 * /doubts/answers/{answerId}/comments:
 *   post:
 *     tags: [Doubts]
 *     summary: Add a comment or threaded reply to an answer
 *     responses:
 *       201:
 *         description: Comment added
 */
router.post(
  '/answers/:answerId/comments',
  validate({ params: answerIdParamsSchema, body: createCommentSchema }),
  controller.commentOnAnswer,
);

/**
 * @openapi
 * /doubts/answers/{answerId}/verify:
 *   post:
 *     tags: [Doubts]
 *     summary: Verify or unverify an answer (Teacher/Admin only)
 *     responses:
 *       200:
 *         description: Verification status updated
 */
router.post(
  '/answers/:answerId/verify',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: answerIdParamsSchema }),
  controller.verifyAnswer,
);

export default router;
