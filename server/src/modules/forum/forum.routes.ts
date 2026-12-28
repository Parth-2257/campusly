import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { rateLimit } from '../../middleware/rateLimit.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { createMultiUploadMiddleware, FORUM_IMAGE_POLICY } from '../../utils/storage.util.js';
import * as controller from './forum.controller.js';
import {
  answerIdParamsSchema,
  createForumAnswerSchema,
  createForumCommentSchema,
  createForumQuestionSchema,
  followTagSchema,
  listForumQuerySchema,
  lockQuestionSchema,
  moderateReportSchema,
  questionIdParamsSchema,
  questionImageParamsSchema,
  reportForumContentSchema,
  reportIdParamsSchema,
  similarQuestionsQuerySchema,
  suspendForumUserSchema,
  userIdParamsSchema,
  voteForumSchema,
} from './forum.validation.js';

const router = Router();
const uploadForumImages = createMultiUploadMiddleware('images', FORUM_IMAGE_POLICY, 4);

const voteRateLimit = rateLimit({
  prefix: 'forum:vote',
  limit: 60,
  windowSeconds: 60,
  keyBy: 'userOrIp',
  message: 'Too many votes in a short time. Please slow down.',
});

const postRateLimit = rateLimit({
  prefix: 'forum:post',
  limit: 15,
  windowSeconds: 300,
  keyBy: 'userOrIp',
  message: 'Posting rate limit reached. Please wait a few minutes.',
});

router.use(authenticate);

/**
 * @openapi
 * /forum/meta:
 *   get:
 *     tags: [Forum]
 *     summary: Get departments, courses, popular tags, and followed tags for the Q&A Forum
 *     responses:
 *       200:
 *         description: Forum metadata
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /forum/similar:
 *   get:
 *     tags: [Forum]
 *     summary: Find similar existing questions while typing a new question title
 *     responses:
 *       200:
 *         description: Similar questions list
 */
router.get('/similar', validate({ query: similarQuestionsQuerySchema }), controller.getSimilar);

/**
 * @openapi
 * /forum/reputation:
 *   get:
 *     tags: [Forum]
 *     summary: Get current user reputation points, badge, recent events, and leaderboard
 *     responses:
 *       200:
 *         description: Reputation summary
 */
router.get('/reputation', controller.getReputation);

/**
 * @openapi
 * /forum/tags/follow:
 *   post:
 *     tags: [Forum]
 *     summary: Toggle follow status for a forum tag
 *     responses:
 *       200:
 *         description: Updated follow state
 */
router.post('/tags/follow', validate({ body: followTagSchema }), controller.toggleFollowTag);

/**
 * @openapi
 * /forum/reports:
 *   post:
 *     tags: [Forum]
 *     summary: Report a forum question or answer for moderation
 *     responses:
 *       201:
 *         description: Report submitted
 */
router.post('/reports', validate({ body: reportForumContentSchema }), controller.reportContent);

/**
 * @openapi
 * /forum/moderation:
 *   get:
 *     tags: [Forum]
 *     summary: List forum moderation queue, audit logs, and active suspensions (Moderator/Admin)
 *     responses:
 *       200:
 *         description: Moderation dashboard data
 */
router.get('/moderation', requireRole('MODERATOR', 'ADMIN'), controller.listModeration);

/**
 * @openapi
 * /forum/moderation/reports/{reportId}:
 *   patch:
 *     tags: [Forum]
 *     summary: Apply moderation action on a reported post (Moderator/Admin)
 *     responses:
 *       200:
 *         description: Moderation action applied
 */
router.patch(
  '/moderation/reports/:reportId',
  requireRole('MODERATOR', 'ADMIN'),
  validate({ params: reportIdParamsSchema, body: moderateReportSchema }),
  controller.moderateReport,
);

/**
 * @openapi
 * /forum/moderation/users/{userId}/suspend:
 *   post:
 *     tags: [Forum]
 *     summary: Temporarily suspend a user from posting in the forum (Moderator/Admin)
 *     responses:
 *       201:
 *         description: User suspended
 */
router.post(
  '/moderation/users/:userId/suspend',
  requireRole('MODERATOR', 'ADMIN'),
  validate({ params: userIdParamsSchema, body: suspendForumUserSchema }),
  controller.suspendUser,
);

/**
 * @openapi
 * /forum/moderation/users/{userId}/unsuspend:
 *   post:
 *     tags: [Forum]
 *     summary: Lift forum suspension for a user (Moderator/Admin)
 *     responses:
 *       200:
 *         description: User unsuspended
 */
router.post(
  '/moderation/users/:userId/unsuspend',
  requireRole('MODERATOR', 'ADMIN'),
  validate({ params: userIdParamsSchema }),
  controller.unsuspendUser,
);

/**
 * @openapi
 * /forum:
 *   get:
 *     tags: [Forum]
 *     summary: Browse, search, filter, and sort campus-wide Q&A forum questions
 *     responses:
 *       200:
 *         description: Paginated questions list
 */
router.get('/', validate({ query: listForumQuerySchema }), controller.list);

/**
 * @openapi
 * /forum:
 *   post:
 *     tags: [Forum]
 *     summary: Post a new Q&A forum question with optional markdown, tags, anonymous mode, and images
 *     responses:
 *       201:
 *         description: Question posted
 */
router.post(
  '/',
  postRateLimit,
  uploadForumImages,
  validate({ body: createForumQuestionSchema }),
  controller.create,
);

/**
 * @openapi
 * /forum/{id}:
 *   get:
 *     tags: [Forum]
 *     summary: Get full question thread with answers and comments
 *     responses:
 *       200:
 *         description: Question detail
 */
router.get('/:id', validate({ params: questionIdParamsSchema }), controller.getOne);

router.get(
  '/:id/images/:imageId',
  validate({ params: questionImageParamsSchema }),
  controller.getImage,
);

router.post(
  '/:id/answers',
  postRateLimit,
  validate({ params: questionIdParamsSchema, body: createForumAnswerSchema }),
  controller.createAnswer,
);

router.post(
  '/:id/comments',
  postRateLimit,
  validate({ params: questionIdParamsSchema, body: createForumCommentSchema }),
  controller.commentQuestion,
);

router.post(
  '/:id/vote',
  voteRateLimit,
  validate({ params: questionIdParamsSchema, body: voteForumSchema }),
  controller.voteQuestion,
);

router.post(
  '/:id/follow',
  validate({ params: questionIdParamsSchema }),
  controller.toggleFollowQuestion,
);

router.patch(
  '/:id/lock',
  requireRole('MODERATOR', 'ADMIN'),
  validate({ params: questionIdParamsSchema, body: lockQuestionSchema }),
  controller.toggleLock,
);

router.patch(
  '/:id/answers/:answerId/accept',
  validate({
    params: questionIdParamsSchema.merge(answerIdParamsSchema),
  }),
  controller.acceptAnswer,
);

router.post(
  '/answers/:answerId/comments',
  postRateLimit,
  validate({ params: answerIdParamsSchema, body: createForumCommentSchema }),
  controller.commentAnswer,
);

router.post(
  '/answers/:answerId/vote',
  voteRateLimit,
  validate({ params: answerIdParamsSchema, body: voteForumSchema }),
  controller.voteAnswer,
);

router.patch(
  '/answers/:answerId/verify',
  requireRole('TEACHER', 'MODERATOR', 'ADMIN'),
  validate({ params: answerIdParamsSchema }),
  controller.verifyAnswer,
);

export default router;
