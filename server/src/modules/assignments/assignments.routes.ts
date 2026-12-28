import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import {
  ASSIGNMENT_UPLOAD_POLICY,
  createSingleUploadMiddleware,
} from '../../utils/storage.util.js';
import * as controller from './assignments.controller.js';
import {
  assignmentIdParamsSchema,
  bulkPublishGradesSchema,
  createAssignmentSchema,
  gradeSubmissionSchema,
  listAssignmentsQuerySchema,
  returnSubmissionSchema,
  submissionParamsSchema,
  submitAssignmentSchema,
  updateAssignmentSchema,
} from './assignments.validation.js';

const router = Router();
const uploadAssignmentFile = createSingleUploadMiddleware('file', ASSIGNMENT_UPLOAD_POLICY);

router.use(authenticate);

/**
 * @openapi
 * /assignments/meta:
 *   get:
 *     tags: [Assignments]
 *     summary: List courses available to the current user for assignments
 *     responses:
 *       200:
 *         description: Accessible courses list
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /assignments/dashboard:
 *   get:
 *     tags: [Assignments]
 *     summary: Get role-specific assignment dashboard widgets (Due Soon / Needs Grading)
 *     responses:
 *       200:
 *         description: Dashboard widget payload
 */
router.get('/dashboard', controller.getDashboard);
router.get('/upcoming', controller.upcomingDeadlines);

/**
 * @openapi
 * /assignments:
 *   get:
 *     tags: [Assignments]
 *     summary: List assignments scoped by role with optional filters
 *     responses:
 *       200:
 *         description: Assignment list
 */
router.get('/', validate({ query: listAssignmentsQuerySchema }), controller.list);

/**
 * @openapi
 * /assignments:
 *   post:
 *     tags: [Assignments]
 *     summary: Create an assignment with optional attachment (Teacher/Admin)
 *     responses:
 *       201:
 *         description: Assignment created
 */
router.post(
  '/',
  requireRole('TEACHER', 'ADMIN'),
  uploadAssignmentFile,
  validate({ body: createAssignmentSchema }),
  controller.create,
);

/**
 * @openapi
 * /assignments/{id}:
 *   get:
 *     tags: [Assignments]
 *     summary: Get assignment details (enrolled student or owning teacher/admin)
 *     responses:
 *       200:
 *         description: Assignment detail
 */
router.get('/:id', validate({ params: assignmentIdParamsSchema }), controller.getOne);

/**
 * @openapi
 * /assignments/{id}:
 *   patch:
 *     tags: [Assignments]
 *     summary: Update an assignment (owning teacher/admin)
 *     responses:
 *       200:
 *         description: Assignment updated
 */
router.patch(
  '/:id',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: assignmentIdParamsSchema }),
  uploadAssignmentFile,
  validate({ body: updateAssignmentSchema }),
  controller.update,
);

/**
 * @openapi
 * /assignments/{id}:
 *   delete:
 *     tags: [Assignments]
 *     summary: Delete an assignment and its files (owning teacher/admin)
 *     responses:
 *       200:
 *         description: Assignment deleted
 */
router.delete(
  '/:id',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: assignmentIdParamsSchema }),
  controller.remove,
);

/**
 * @openapi
 * /assignments/{id}/attachment:
 *   get:
 *     tags: [Assignments]
 *     summary: Download the assignment's protected attachment file
 *     responses:
 *       200:
 *         description: File stream
 */
router.get(
  '/:id/attachment',
  validate({ params: assignmentIdParamsSchema }),
  controller.downloadAttachment,
);

/**
 * @openapi
 * /assignments/{id}/submissions:
 *   post:
 *     tags: [Assignments]
 *     summary: Submit or resubmit text and/or file for an assignment (Student)
 *     responses:
 *       201:
 *         description: Submission recorded
 */
router.post(
  '/:id/submissions',
  requireRole('STUDENT'),
  validate({ params: assignmentIdParamsSchema }),
  uploadAssignmentFile,
  validate({ body: submitAssignmentSchema }),
  controller.submit,
);

/**
 * @openapi
 * /assignments/{id}/submissions:
 *   get:
 *     tags: [Assignments]
 *     summary: View all submissions and pending students for an assignment (Teacher/Admin)
 *     responses:
 *       200:
 *         description: Submissions list and pending students
 */
router.get(
  '/:id/submissions',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: assignmentIdParamsSchema }),
  controller.listSubmissions,
);

/**
 * @openapi
 * /assignments/{id}/submissions/{submissionId}/grade:
 *   patch:
 *     tags: [Assignments]
 *     summary: Grade a student's submission with marks and feedback (Teacher/Admin)
 *     responses:
 *       200:
 *         description: Submission graded
 */
router.patch(
  '/:id/submissions/:submissionId/grade',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: submissionParamsSchema, body: gradeSubmissionSchema }),
  controller.grade,
);

/**
 * @openapi
 * /assignments/{id}/submissions/{submissionId}/file:
 *   get:
 *     tags: [Assignments]
 *     summary: Download a student's protected submission file
 *     responses:
 *       200:
 *         description: File stream
 */
router.get(
  '/:id/submissions/:submissionId/file',
  validate({ params: submissionParamsSchema }),
  controller.downloadSubmissionFile,
);

router.patch(
  '/:id/submissions/:submissionId/return',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: submissionParamsSchema, body: returnSubmissionSchema }),
  controller.returnSubmission,
);

router.post(
  '/:id/publish-grades',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: assignmentIdParamsSchema, body: bulkPublishGradesSchema }),
  controller.bulkPublishGrades,
);

router.get(
  '/:id/similarity',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: assignmentIdParamsSchema }),
  controller.getSimilarity,
);

router.post(
  '/:id/remind',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: assignmentIdParamsSchema }),
  controller.remindPending,
);

router.get(
  '/:id/calendar.ics',
  validate({ params: assignmentIdParamsSchema }),
  controller.downloadIcs,
);

router.get(
  '/:id/submissions/zip',
  requireRole('TEACHER', 'ADMIN'),
  validate({ params: assignmentIdParamsSchema }),
  controller.downloadAllZip,
);

export default router;
