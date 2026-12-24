import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './alumni.controller.js';
import {
  createAlumniPostSchema,
  createMentorshipRequestSchema,
  idParamsSchema,
  listAdminProfilesQuerySchema,
  listAlumniPostsQuerySchema,
  listDirectoryQuerySchema,
  listMyMentorshipRequestsQuerySchema,
  respondMentorshipRequestSchema,
  updateAlumniPostSchema,
  upsertAlumniProfileSchema,
  verifyAlumniSchema,
} from './alumni.validation.js';

const router = Router();

router.use(authenticate);

/**
 * @openapi
 * /alumni/meta:
 *   get:
 *     tags: [Alumni]
 *     summary: Get alumni filter options, departments, and current user capabilities
 *     responses:
 *       200:
 *         description: Alumni metadata
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /alumni/directory:
 *   get:
 *     tags: [Alumni]
 *     summary: Search verified alumni directory with company, department, graduation year, skills, and location filters
 *     responses:
 *       200:
 *         description: Paginated verified alumni profiles
 */
router.get('/directory', validate({ query: listDirectoryQuerySchema }), controller.listDirectory);

router.get(
  '/profile/me',
  requireRole(Role.ALUMNI, Role.ADMIN),
  controller.getMyProfile,
);

router.put(
  '/profile/me',
  requireRole(Role.ALUMNI, Role.ADMIN),
  validate({ body: upsertAlumniProfileSchema }),
  controller.upsertMyProfile,
);

router.get(
  '/admin/profiles',
  requireRole(Role.ADMIN),
  validate({ query: listAdminProfilesQuerySchema }),
  controller.listAdminProfiles,
);

/**
 * @openapi
 * /alumni/profiles/{id}/verify:
 *   patch:
 *     tags: [Alumni]
 *     summary: Verify or unverify an alumni account before it appears in directory (Admin only)
 *     responses:
 *       200:
 *         description: Alumni verification status updated
 */
router.patch(
  '/profiles/:id/verify',
  requireRole(Role.ADMIN),
  validate({ params: idParamsSchema, body: verifyAlumniSchema }),
  controller.verifyProfile,
);

/**
 * @openapi
 * /alumni/mentorship/requests:
 *   post:
 *     tags: [Alumni]
 *     summary: Send a mentorship request to a verified alumnus (Student only)
 *     responses:
 *       201:
 *         description: Mentorship request sent
 */
router.post(
  '/mentorship/requests',
  requireRole(Role.STUDENT),
  validate({ body: createMentorshipRequestSchema }),
  controller.createMentorshipRequest,
);

router.get(
  '/mentorship/requests/me',
  validate({ query: listMyMentorshipRequestsQuerySchema }),
  controller.listMyMentorshipRequests,
);

router.get(
  '/dashboard',
  requireRole(Role.ALUMNI, Role.ADMIN),
  controller.getAlumniDashboard,
);

router.patch(
  '/mentorship/requests/:id/respond',
  requireRole(Role.ALUMNI, Role.ADMIN),
  validate({ params: idParamsSchema, body: respondMentorshipRequestSchema }),
  controller.respondToMentorshipRequest,
);

router.patch(
  '/mentorship/requests/:id/cancel',
  requireRole(Role.STUDENT, Role.ADMIN),
  validate({ params: idParamsSchema }),
  controller.cancelMentorshipRequest,
);

/**
 * @openapi
 * /alumni/posts:
 *   get:
 *     tags: [Alumni]
 *     summary: Browse alumni job referrals and career tips feed
 *     responses:
 *       200:
 *         description: Paginated alumni feed posts
 */
router.get('/posts', validate({ query: listAlumniPostsQuerySchema }), controller.listPosts);

router.post(
  '/posts',
  requireRole(Role.ALUMNI, Role.ADMIN),
  validate({ body: createAlumniPostSchema }),
  controller.createPost,
);

router.patch(
  '/posts/:id',
  requireRole(Role.ALUMNI, Role.ADMIN),
  validate({ params: idParamsSchema, body: updateAlumniPostSchema }),
  controller.updatePost,
);

router.delete(
  '/posts/:id',
  requireRole(Role.ALUMNI, Role.ADMIN),
  validate({ params: idParamsSchema }),
  controller.deletePost,
);

export default router;
