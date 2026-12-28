import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { rateLimit } from '../../middleware/rateLimit.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { createSingleUploadMiddleware, STUDY_GROUP_FILE_POLICY } from '../../utils/storage.util.js';
import * as controller from './studygroups.controller.js';
import {
  createGroupGoalSchema,
  createGroupMessageSchema,
  createGroupResourceSchema,
  createGroupSessionSchema,
  createStudyGroupSchema,
  goalParamsSchema,
  groupIdParamsSchema,
  joinByInviteSchema,
  listStudyGroupsQuerySchema,
  memberParamsSchema,
  messageParamsSchema,
  reportStudyGroupSchema,
  requestJoinSchema,
  requestParamsSchema,
  resourceParamsSchema,
  reviewJoinRequestSchema,
  rsvpSessionSchema,
  sessionParamsSchema,
  updateMemberModerationSchema,
} from './studygroups.validation.js';

const router = Router();
const uploadGroupFile = createSingleUploadMiddleware('file', STUDY_GROUP_FILE_POLICY);

const chatRateLimit = rateLimit({
  prefix: 'studygroup:chat',
  limit: 30,
  windowSeconds: 60,
  keyBy: 'userOrIp',
  message: 'Sending messages too quickly. Please slow down.',
});

router.use(authenticate);

/**
 * @openapi
 * /studygroups/meta:
 *   get:
 *     tags: [StudyGroups]
 *     summary: Get departments and courses for study group filters
 *     responses:
 *       200:
 *         description: Study groups metadata
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /studygroups/suggestions:
 *   get:
 *     tags: [StudyGroups]
 *     summary: Suggest study groups and study partners based on enrolled courses and department
 *     responses:
 *       200:
 *         description: Suggested groups and partners
 */
router.get('/suggestions', controller.suggestions);

/**
 * @openapi
 * /studygroups:
 *   get:
 *     tags: [StudyGroups]
 *     summary: Browse and search study groups
 *     responses:
 *       200:
 *         description: Paginated study groups list
 */
router.get('/', validate({ query: listStudyGroupsQuerySchema }), controller.list);

/**
 * @openapi
 * /studygroups:
 *   post:
 *     tags: [StudyGroups]
 *     summary: Create a new public or private study group
 *     responses:
 *       201:
 *         description: Study group created
 */
router.post('/', validate({ body: createStudyGroupSchema }), controller.create);

router.get('/:id', validate({ params: groupIdParamsSchema }), controller.getOne);

router.post(
  '/:id/join',
  validate({ params: groupIdParamsSchema, body: joinByInviteSchema.partial() }),
  controller.join,
);

router.post(
  '/:id/request',
  validate({ params: groupIdParamsSchema, body: requestJoinSchema }),
  controller.requestJoin,
);

router.patch(
  '/:id/requests/:requestId',
  validate({ params: requestParamsSchema, body: reviewJoinRequestSchema }),
  controller.reviewJoinRequest,
);

router.post('/:id/leave', validate({ params: groupIdParamsSchema }), controller.leave);

router.delete(
  '/:id/members/:userId',
  validate({ params: memberParamsSchema }),
  controller.removeMember,
);

router.patch(
  '/:id/members/:userId',
  validate({ params: memberParamsSchema, body: updateMemberModerationSchema }),
  controller.updateMember,
);

router.post(
  '/:id/messages',
  chatRateLimit,
  uploadGroupFile,
  validate({ params: groupIdParamsSchema, body: createGroupMessageSchema }),
  controller.sendMessage,
);

router.patch(
  '/:id/messages/:messageId/pin',
  validate({ params: messageParamsSchema }),
  controller.togglePinMessage,
);

router.post(
  '/:id/resources',
  uploadGroupFile,
  validate({ params: groupIdParamsSchema, body: createGroupResourceSchema }),
  controller.addResource,
);

router.get(
  '/:id/resources/:resourceId/download',
  validate({ params: resourceParamsSchema }),
  controller.downloadResource,
);

router.post(
  '/:id/sessions',
  validate({ params: groupIdParamsSchema, body: createGroupSessionSchema }),
  controller.createSession,
);

router.post(
  '/:id/sessions/:sessionId/rsvp',
  validate({ params: sessionParamsSchema, body: rsvpSessionSchema }),
  controller.rsvpSession,
);

router.get(
  '/:id/sessions/:sessionId/ics',
  validate({ params: sessionParamsSchema }),
  controller.downloadSessionIcs,
);

router.post(
  '/:id/goals',
  validate({ params: groupIdParamsSchema, body: createGroupGoalSchema }),
  controller.addGoal,
);

router.patch(
  '/:id/goals/:goalId/toggle',
  validate({ params: goalParamsSchema }),
  controller.toggleGoal,
);

router.post(
  '/:id/report',
  validate({ params: groupIdParamsSchema, body: reportStudyGroupSchema }),
  controller.report,
);

router.delete('/:id', validate({ params: groupIdParamsSchema }), controller.disband);

export default router;
