import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { rateLimit } from '../../middleware/rateLimit.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './users.controller.js';
import {
  changePasswordSchema,
  devSessionSchema,
  publicDirectoryQuerySchema,
  publicUserParamsSchema,
  updateMyProfileSchema,
} from './users.validation.js';

const router = Router();

/**
 * @openapi
 * /users/session:
 *   post:
 *     tags: [Users]
 *     summary: Non-production seeded login fallback when standalone Auth module is not mounted
 *     security: []
 *     responses:
 *       200:
 *         description: Signed in with accessToken and user profile
 *       401:
 *         description: Invalid credentials
 */
const loginRateLimit = rateLimit({
  prefix: 'auth:login',
  limit: 20,
  windowSeconds: 15 * 60,
  message: 'Too many login attempts. Please try again in 15 minutes.',
});

const passwordRateLimit = rateLimit({
  prefix: 'auth:password',
  limit: 10,
  windowSeconds: 15 * 60,
  keyBy: 'userOrIp',
  message: 'Too many password change attempts. Please wait 15 minutes.',
});

router.post(
  '/session',
  loginRateLimit,
  validate({ body: devSessionSchema }),
  controller.createDevSession,
);

router.use(authenticate);

/**
 * @openapi
 * /users/departments:
 *   get:
 *     tags: [Users]
 *     summary: List available departments for profile editing and directory filters
 *     responses:
 *       200:
 *         description: Department list
 */
router.get('/departments', controller.getDepartments);

/**
 * @openapi
 * /users/me:
 *   get:
 *     tags: [Users]
 *     summary: Get the authenticated user's full profile
 *     responses:
 *       200:
 *         description: Current user profile
 */
router.get('/me', controller.getMe);

/**
 * @openapi
 * /users/me:
 *   patch:
 *     tags: [Users]
 *     summary: Update the authenticated user's profile and role-specific fields
 *     responses:
 *       200:
 *         description: Updated profile
 */
router.patch('/me', validate({ body: updateMyProfileSchema }), controller.updateMe);

/**
 * @openapi
 * /users/me/change-password:
 *   post:
 *     tags: [Users]
 *     summary: Change own password (requires current password)
 *     responses:
 *       200:
 *         description: Password updated
 *       401:
 *         description: Current password incorrect
 */
router.post(
  '/me/change-password',
  passwordRateLimit,
  validate({ body: changePasswordSchema }),
  controller.changePassword,
);

/**
 * @openapi
 * /users/me/logout-all:
 *   post:
 *     tags: [Users]
 *     summary: Revoke active sessions across all devices by incrementing tokenVersion
 *     responses:
 *       200:
 *         description: Logged out from all devices
 */
router.post('/me/logout-all', controller.logoutAll);

/**
 * @openapi
 * /users/public:
 *   get:
 *     tags: [Users]
 *     summary: List active users with non-sensitive public profile fields only
 *     responses:
 *       200:
 *         description: Paginated public profiles
 */
router.get(
  '/public',
  validate({ query: publicDirectoryQuerySchema }),
  controller.listPublicProfiles,
);

/**
 * @openapi
 * /users/{id}/public:
 *   get:
 *     tags: [Users]
 *     summary: Get a user's public profile card (non-sensitive fields only)
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Public profile card
 *       404:
 *         description: Profile not found
 */
router.get(
  '/:id/public',
  validate({ params: publicUserParamsSchema }),
  controller.getPublicProfile,
);

export default router;
