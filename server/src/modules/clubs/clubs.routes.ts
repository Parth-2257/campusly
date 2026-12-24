import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { CLUB_LOGO_POLICY, createSingleUploadMiddleware } from '../../utils/storage.util.js';
import * as controller from './clubs.controller.js';
import {
  clubAnnouncementParamsSchema,
  clubIdParamsSchema,
  clubMemberParamsSchema,
  createClubAnnouncementSchema,
  createClubSchema,
  listClubsQuerySchema,
  updateClubMemberRoleSchema,
  updateClubSchema,
  upsertClubMemberSchema,
} from './clubs.validation.js';

const router = Router();
const uploadLogo = createSingleUploadMiddleware('logo', CLUB_LOGO_POLICY);

router.use(authenticate);

/**
 * @openapi
 * /clubs/meta:
 *   get:
 *     tags: [Clubs]
 *     summary: Get club categories, club options, and current user's leader club IDs
 *     responses:
 *       200:
 *         description: Club metadata
 */
router.get('/meta', controller.getMeta);

/**
 * @openapi
 * /clubs:
 *   get:
 *     tags: [Clubs]
 *     summary: List active campus clubs with optional category, search, and joined filters
 *     responses:
 *       200:
 *         description: Paginated club list
 */
router.get('/', validate({ query: listClubsQuerySchema }), controller.list);

/**
 * @openapi
 * /clubs:
 *   post:
 *     tags: [Clubs]
 *     summary: Create a new campus club (Admin or Teacher)
 *     responses:
 *       201:
 *         description: Club created
 */
router.post(
  '/',
  requireRole('ADMIN', 'TEACHER'),
  uploadLogo,
  validate({ body: createClubSchema }),
  controller.create,
);

/**
 * @openapi
 * /clubs/{id}:
 *   get:
 *     tags: [Clubs]
 *     summary: Get club details, members, announcements, and upcoming events
 *     responses:
 *       200:
 *         description: Club detail
 */
router.get('/:id', validate({ params: clubIdParamsSchema }), controller.getById);

/**
 * @openapi
 * /clubs/{id}/logo:
 *   get:
 *     tags: [Clubs]
 *     summary: Fetch club logo image
 *     responses:
 *       200:
 *         description: Club logo image
 */
router.get('/:id/logo', validate({ params: clubIdParamsSchema }), controller.getLogo);

/**
 * @openapi
 * /clubs/{id}:
 *   patch:
 *     tags: [Clubs]
 *     summary: Update club details (Admin, Teacher, or Club Leader)
 *     responses:
 *       200:
 *         description: Club updated
 */
router.patch(
  '/:id',
  uploadLogo,
  validate({ params: clubIdParamsSchema, body: updateClubSchema }),
  controller.update,
);

/**
 * @openapi
 * /clubs/{id}/join:
 *   post:
 *     tags: [Clubs]
 *     summary: Join a campus club
 *     responses:
 *       201:
 *         description: Joined club
 */
router.post('/:id/join', validate({ params: clubIdParamsSchema }), controller.join);

/**
 * @openapi
 * /clubs/{id}/leave:
 *   delete:
 *     tags: [Clubs]
 *     summary: Leave a campus club
 *     responses:
 *       200:
 *         description: Left club
 */
router.delete('/:id/leave', validate({ params: clubIdParamsSchema }), controller.leave);

/**
 * @openapi
 * /clubs/{id}/members:
 *   post:
 *     tags: [Clubs]
 *     summary: Add or promote a member in a club (Admin, Teacher, or Club Leader)
 *     responses:
 *       201:
 *         description: Member added or updated
 */
router.post(
  '/:id/members',
  validate({ params: clubIdParamsSchema, body: upsertClubMemberSchema }),
  controller.upsertMember,
);

/**
 * @openapi
 * /clubs/{id}/members/{userId}:
 *   patch:
 *     tags: [Clubs]
 *     summary: Change a club member's club-level role (MEMBER or LEADER)
 *     responses:
 *       200:
 *         description: Member role updated
 */
router.patch(
  '/:id/members/:userId',
  validate({ params: clubMemberParamsSchema, body: updateClubMemberRoleSchema }),
  controller.updateMemberRole,
);

/**
 * @openapi
 * /clubs/{id}/members/{userId}:
 *   delete:
 *     tags: [Clubs]
 *     summary: Remove a member from a club (Admin, Teacher, or Club Leader)
 *     responses:
 *       200:
 *         description: Member removed
 */
router.delete(
  '/:id/members/:userId',
  validate({ params: clubMemberParamsSchema }),
  controller.removeMember,
);

/**
 * @openapi
 * /clubs/{id}/announcements:
 *   post:
 *     tags: [Clubs]
 *     summary: Post a club announcement (Admin, Teacher, or Club Leader)
 *     responses:
 *       201:
 *         description: Announcement posted
 */
router.post(
  '/:id/announcements',
  validate({ params: clubIdParamsSchema, body: createClubAnnouncementSchema }),
  controller.createAnnouncement,
);

/**
 * @openapi
 * /clubs/{id}/announcements/{announcementId}:
 *   delete:
 *     tags: [Clubs]
 *     summary: Delete a club announcement
 *     responses:
 *       200:
 *         description: Announcement deleted
 */
router.delete(
  '/:id/announcements/:announcementId',
  validate({ params: clubAnnouncementParamsSchema }),
  controller.deleteAnnouncement,
);

export default router;
