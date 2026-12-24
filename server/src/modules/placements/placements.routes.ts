import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import {
  COMPANY_LOGO_POLICY,
  createSingleUploadMiddleware,
  PLACEMENT_ATTACHMENT_POLICY,
  RESUME_PDF_POLICY,
} from '../../utils/storage.util.js';
import * as controller from './placements.controller.js';
import {
  applyToPostingSchema,
  createCompanySchema,
  createPostingSchema,
  idParamsSchema,
  listApplicantsQuerySchema,
  listCompaniesQuerySchema,
  listPostingsQuerySchema,
  sendRemindersSchema,
  updateApplicationStatusSchema,
  updateCompanySchema,
  updatePlacementProfileSchema,
  updatePostingSchema,
} from './placements.validation.js';

const router = Router();
const uploadLogo = createSingleUploadMiddleware('logo', COMPANY_LOGO_POLICY);
const uploadAttachment = createSingleUploadMiddleware('attachment', PLACEMENT_ATTACHMENT_POLICY);
const uploadResumePdf = createSingleUploadMiddleware('resumeFile', RESUME_PDF_POLICY);

router.use(authenticate);

/**
 * @openapi
 * /placements/meta:
 *   get:
 *     tags: [Placements]
 *     summary: Get departments, companies, role capabilities, and current user placement profile
 *     responses:
 *       200:
 *         description: Placements metadata
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /placements/stats:
 *   get:
 *     tags: [Placements]
 *     summary: Get placement statistics (total offers, placement percentage by dept, top recruiters, average package)
 *     responses:
 *       200:
 *         description: Placement statistics
 */
router.get('/stats', controller.getStats);

/**
 * @openapi
 * /placements/profile:
 *   get:
 *     tags: [Placements]
 *     summary: Get current user's placement profile (CGPA, graduation year, skills, links)
 *     responses:
 *       200:
 *         description: Placement profile
 */
router.get('/profile', controller.getMyProfile);

/**
 * @openapi
 * /placements/profile:
 *   put:
 *     tags: [Placements]
 *     summary: Update current user's placement profile
 *     responses:
 *       200:
 *         description: Updated placement profile
 */
router.put(
  '/profile',
  validate({ body: updatePlacementProfileSchema }),
  controller.updateMyProfile,
);

/**
 * @openapi
 * /placements/bookmarks/reminders:
 *   get:
 *     tags: [Placements]
 *     summary: List upcoming deadline reminders for saved postings
 *     responses:
 *       200:
 *         description: Upcoming saved posting deadlines
 */
router.get('/bookmarks/reminders', controller.getBookmarkReminders);

/**
 * @openapi
 * /placements/reminders/send:
 *   post:
 *     tags: [Placements]
 *     summary: Dispatch deadline reminder notifications for bookmarked postings (Placement Officer / Admin)
 *     responses:
 *       200:
 *         description: Reminders dispatched
 */
router.post(
  '/reminders/send',
  requireRole(Role.PLACEMENT_OFFICER, Role.ADMIN),
  validate({ body: sendRemindersSchema }),
  controller.sendDeadlineReminders,
);

// Companies
/**
 * @openapi
 * /placements/companies:
 *   get:
 *     tags: [Placements]
 *     summary: List partner companies
 *     responses:
 *       200:
 *         description: Company list
 */
router.get('/companies', validate({ query: listCompaniesQuerySchema }), controller.listCompanies);

router.get('/companies/:id/logo', validate({ params: idParamsSchema }), controller.getCompanyLogo);

/**
 * @openapi
 * /placements/companies:
 *   post:
 *     tags: [Placements]
 *     summary: Create a company profile (Placement Officer / Admin)
 *     responses:
 *       201:
 *         description: Company created
 */
router.post(
  '/companies',
  requireRole(Role.PLACEMENT_OFFICER, Role.ADMIN),
  uploadLogo,
  validate({ body: createCompanySchema }),
  controller.createCompany,
);

router.patch(
  '/companies/:id',
  requireRole(Role.PLACEMENT_OFFICER, Role.ADMIN),
  uploadLogo,
  validate({ params: idParamsSchema, body: updateCompanySchema }),
  controller.updateCompany,
);

router.delete(
  '/companies/:id',
  requireRole(Role.PLACEMENT_OFFICER, Role.ADMIN),
  validate({ params: idParamsSchema }),
  controller.deleteCompany,
);

// Postings
/**
 * @openapi
 * /placements/postings:
 *   get:
 *     tags: [Placements]
 *     summary: Browse job and internship postings with filters and eligibility status
 *     responses:
 *       200:
 *         description: Paginated postings list
 */
router.get('/postings', validate({ query: listPostingsQuerySchema }), controller.listPostings);

router.get('/postings/:id', validate({ params: idParamsSchema }), controller.getPosting);

router.get(
  '/postings/:id/attachment',
  validate({ params: idParamsSchema }),
  controller.getPostingAttachment,
);

/**
 * @openapi
 * /placements/postings:
 *   post:
 *     tags: [Placements]
 *     summary: Create a job or internship posting (Placement Officer / Admin)
 *     responses:
 *       201:
 *         description: Posting created
 */
router.post(
  '/postings',
  requireRole(Role.PLACEMENT_OFFICER, Role.ADMIN),
  uploadAttachment,
  validate({ body: createPostingSchema }),
  controller.createPosting,
);

router.patch(
  '/postings/:id',
  requireRole(Role.PLACEMENT_OFFICER, Role.ADMIN),
  uploadAttachment,
  validate({ params: idParamsSchema, body: updatePostingSchema }),
  controller.updatePosting,
);

router.delete(
  '/postings/:id',
  requireRole(Role.PLACEMENT_OFFICER, Role.ADMIN),
  validate({ params: idParamsSchema }),
  controller.deletePosting,
);

// Bookmarks
router.post('/postings/:id/bookmark', validate({ params: idParamsSchema }), controller.addBookmark);
router.delete(
  '/postings/:id/bookmark',
  validate({ params: idParamsSchema }),
  controller.removeBookmark,
);

// Applications
/**
 * @openapi
 * /placements/postings/{id}/apply:
 *   post:
 *     tags: [Placements]
 *     summary: Apply to a placement posting (Student only, enforces eligibility, deadline, duplicate check)
 *     responses:
 *       201:
 *         description: Application submitted
 */
router.post(
  '/postings/:id/apply',
  requireRole(Role.STUDENT),
  uploadResumePdf,
  validate({ params: idParamsSchema, body: applyToPostingSchema }),
  controller.apply,
);

router.get('/applications/me', controller.listMyApplications);

router.get(
  '/postings/:id/applications',
  requireRole(Role.PLACEMENT_OFFICER, Role.ADMIN),
  validate({ params: idParamsSchema, query: listApplicantsQuerySchema }),
  controller.listApplicants,
);

router.get(
  '/postings/:id/applications/export',
  requireRole(Role.PLACEMENT_OFFICER, Role.ADMIN),
  validate({ params: idParamsSchema }),
  controller.exportApplicantsCsv,
);

router.patch(
  '/applications/:id/status',
  requireRole(Role.PLACEMENT_OFFICER, Role.ADMIN),
  validate({ params: idParamsSchema, body: updateApplicationStatusSchema }),
  controller.updateApplicationStatus,
);

/**
 * @openapi
 * /placements/applications/{id}/resume:
 *   get:
 *     tags: [Placements]
 *     summary: View an applicant's submitted resume (Applicant, Placement Officer, or Admin only)
 *     responses:
 *       200:
 *         description: Submitted PDF or JSON resume snapshot
 */
router.get(
  '/applications/:id/resume',
  validate({ params: idParamsSchema }),
  controller.getApplicationResume,
);

export default router;
