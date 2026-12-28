import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './coursehub.controller.js';
import {
  acceptAnswerParamsSchema,
  courseIdParamsSchema,
  createAnnouncementSchema,
  createAnswerSchema,
  createQuestionSchema,
  moderateQuestionSchema,
  questionIdParamsSchema,
  reportQuestionSchema,
} from './coursehub.validation.js';

const router = Router();
router.use(authenticate);

router.get(
  '/:courseId/overview',
  validate({ params: courseIdParamsSchema }),
  controller.getOverview,
);

router.post(
  '/:courseId/announcements',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: courseIdParamsSchema, body: createAnnouncementSchema }),
  controller.createAnnouncement,
);

router.post(
  '/:courseId/questions',
  validate({ params: courseIdParamsSchema, body: createQuestionSchema }),
  controller.createQuestion,
);

router.post(
  '/questions/:questionId/answers',
  validate({ params: questionIdParamsSchema, body: createAnswerSchema }),
  controller.createAnswer,
);

router.patch(
  '/questions/:questionId/answers/:answerId/accept',
  validate({ params: acceptAnswerParamsSchema }),
  controller.acceptAnswer,
);

router.post(
  '/questions/:questionId/report',
  validate({ params: questionIdParamsSchema, body: reportQuestionSchema }),
  controller.reportQuestion,
);

router.patch(
  '/questions/:questionId/moderate',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: questionIdParamsSchema, body: moderateQuestionSchema }),
  controller.moderateQuestion,
);

router.get(
  '/:courseId/progress',
  validate({ params: courseIdParamsSchema }),
  controller.studentProgress,
);

router.get(
  '/:courseId/analytics',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: courseIdParamsSchema }),
  controller.teacherAnalytics,
);

export default router;
