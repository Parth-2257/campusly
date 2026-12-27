import { Router } from 'express';
import { Role } from '@prisma/client';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './exams.controller.js';
import {
  bulkMarksCsvSchema,
  createExamSchema,
  createReEvalSchema,
  enterMarkSchema,
  examIdParamsSchema,
  listExamsQuerySchema,
  listReEvalsQuerySchema,
  myResultsQuerySchema,
  publishResultsSchema,
  reEvalIdParamsSchema,
  reviewReEvalSchema,
  semesterParamsSchema,
  updateExamSchema,
  updateGradeScaleSchema,
} from './exams.validation.js';

const router = Router();
router.use(authenticate);

/**
 * @openapi
 * /exams:
 *   get:
 *     tags: [Exams]
 *     summary: List exams visible to the current user (enrolled courses for students, taught courses for teachers, all for admin)
 *     responses:
 *       200:
 *         description: Exams list
 */
router.get('/', validate({ query: listExamsQuerySchema }), controller.listExams);

/**
 * @openapi
 * /exams/courses:
 *   get:
 *     tags: [Exams]
 *     summary: List courses the teacher or admin can schedule exams for
 *     responses:
 *       200:
 *         description: Manageable courses
 */
router.get('/courses', requireRole(Role.ADMIN, Role.TEACHER), controller.listCourses);

/**
 * @openapi
 * /exams/grade-scale:
 *   get:
 *     tags: [Exams]
 *     summary: Get active grade scale configuration
 *     responses:
 *       200:
 *         description: Grade scale bands
 */
router.get('/grade-scale', controller.getGradeScale);

/**
 * @openapi
 * /exams/grade-scale:
 *   put:
 *     tags: [Exams]
 *     summary: Update configurable grade scale (Admin only)
 *     responses:
 *       200:
 *         description: Updated grade scale
 */
router.put(
  '/grade-scale',
  requireRole(Role.ADMIN),
  validate({ body: updateGradeScaleSchema }),
  controller.updateGradeScale,
);

/**
 * @openapi
 * /exams/my-results:
 *   get:
 *     tags: [Exams]
 *     summary: Get published results, SGPA, and CGPA for the authenticated student
 *     responses:
 *       200:
 *         description: Semester-wise published results and GPA
 */
router.get(
  '/my-results',
  requireRole(Role.STUDENT, Role.ADMIN),
  validate({ query: myResultsQuerySchema }),
  controller.getMyResults,
);

/**
 * @openapi
 * /exams/marksheet/{semester}/pdf:
 *   get:
 *     tags: [Exams]
 *     summary: Download PDF marksheet for a semester
 *     responses:
 *       200:
 *         description: PDF marksheet binary
 */
router.get(
  '/marksheet/:semester/pdf',
  requireRole(Role.STUDENT, Role.ADMIN),
  validate({ params: semesterParamsSchema }),
  controller.downloadMarksheetPdf,
);

/**
 * @openapi
 * /exams/re-evaluations:
 *   get:
 *     tags: [Exams]
 *     summary: List re-evaluation requests scoped by user role
 *     responses:
 *       200:
 *         description: Re-evaluation requests
 */
router.get(
  '/re-evaluations',
  requireRole(Role.STUDENT, Role.TEACHER, Role.ADMIN),
  validate({ query: listReEvalsQuerySchema }),
  controller.listReEvals,
);

/**
 * @openapi
 * /exams/re-evaluations:
 *   post:
 *     tags: [Exams]
 *     summary: Submit a re-evaluation request for a published exam result (Student only)
 *     responses:
 *       201:
 *         description: Re-evaluation created
 */
router.post(
  '/re-evaluations',
  requireRole(Role.STUDENT),
  validate({ body: createReEvalSchema }),
  controller.createReEval,
);

/**
 * @openapi
 * /exams/re-evaluations/{id}/review:
 *   patch:
 *     tags: [Exams]
 *     summary: Approve or decline a re-evaluation request with remark (Teacher/Admin)
 *     responses:
 *       200:
 *         description: Re-evaluation reviewed
 */
router.patch(
  '/re-evaluations/:id/review',
  requireRole(Role.TEACHER, Role.ADMIN),
  validate({ params: reEvalIdParamsSchema, body: reviewReEvalSchema }),
  controller.reviewReEval,
);

/**
 * @openapi
 * /exams:
 *   post:
 *     tags: [Exams]
 *     summary: Schedule a new exam with room and student clash prevention (Teacher/Admin)
 *     responses:
 *       201:
 *         description: Exam created
 */
router.post(
  '/',
  requireRole(Role.ADMIN, Role.TEACHER),
  validate({ body: createExamSchema }),
  controller.createExam,
);

/**
 * @openapi
 * /exams/{id}:
 *   patch:
 *     tags: [Exams]
 *     summary: Update a scheduled exam (Teacher/Admin)
 *     responses:
 *       200:
 *         description: Exam updated
 */
router.patch(
  '/:id',
  requireRole(Role.ADMIN, Role.TEACHER),
  validate({ params: examIdParamsSchema, body: updateExamSchema }),
  controller.updateExam,
);

/**
 * @openapi
 * /exams/{id}:
 *   delete:
 *     tags: [Exams]
 *     summary: Delete an exam (Teacher/Admin)
 *     responses:
 *       200:
 *         description: Exam deleted
 */
router.delete(
  '/:id',
  requireRole(Role.ADMIN, Role.TEACHER),
  validate({ params: examIdParamsSchema }),
  controller.deleteExam,
);

/**
 * @openapi
 * /exams/{id}/results:
 *   get:
 *     tags: [Exams]
 *     summary: Get enrolled roster and entered marks for an exam (Teacher/Admin)
 *     responses:
 *       200:
 *         description: Exam results roster
 */
router.get(
  '/:id/results',
  requireRole(Role.ADMIN, Role.TEACHER),
  validate({ params: examIdParamsSchema }),
  controller.getExamResults,
);

/**
 * @openapi
 * /exams/{id}/results:
 *   post:
 *     tags: [Exams]
 *     summary: Enter or update marks for a single student (Teacher/Admin)
 *     responses:
 *       200:
 *         description: Marks saved
 */
router.post(
  '/:id/results',
  requireRole(Role.ADMIN, Role.TEACHER),
  validate({ params: examIdParamsSchema, body: enterMarkSchema }),
  controller.enterMark,
);

/**
 * @openapi
 * /exams/{id}/results/bulk-csv:
 *   post:
 *     tags: [Exams]
 *     summary: Bulk upload student marks from CSV text (Teacher/Admin)
 *     responses:
 *       200:
 *         description: Bulk marks upload summary
 */
router.post(
  '/:id/results/bulk-csv',
  requireRole(Role.ADMIN, Role.TEACHER),
  validate({ params: examIdParamsSchema, body: bulkMarksCsvSchema }),
  controller.bulkUploadMarks,
);

/**
 * @openapi
 * /exams/{id}/publish:
 *   patch:
 *     tags: [Exams]
 *     summary: Publish or unpublish exam results (Teacher/Admin)
 *     responses:
 *       200:
 *         description: Publication status updated
 */
router.patch(
  '/:id/publish',
  requireRole(Role.ADMIN, Role.TEACHER),
  validate({ params: examIdParamsSchema, body: publishResultsSchema }),
  controller.publishResults,
);

/**
 * @openapi
 * /exams/{id}/statistics:
 *   get:
 *     tags: [Exams]
 *     summary: Get class statistics and grade distribution for an exam (Teacher/Admin)
 *     responses:
 *       200:
 *         description: Class statistics
 */
router.get(
  '/:id/statistics',
  requireRole(Role.ADMIN, Role.TEACHER),
  validate({ params: examIdParamsSchema }),
  controller.getExamStats,
);

export default router;
