import { Router } from 'express';
import { authenticate } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './notifications.controller.js';
import {
  listNotificationsQuerySchema,
  notificationIdParamsSchema,
  pushSubscribeSchema,
  pushUnsubscribeSchema,
  updatePreferencesSchema,
} from './notifications.validation.js';

const router = Router();

router.use(authenticate);

/**
 * @openapi
 * /notifications:
 *   get:
 *     tags: [Notifications]
 *     summary: List paginated notifications for the authenticated user
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *       - in: query
 *         name: unreadOnly
 *         schema:
 *           type: boolean
 *       - in: query
 *         name: type
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Paginated notifications with unreadCount
 */
router.get('/', validate({ query: listNotificationsQuerySchema }), controller.list);

/**
 * @openapi
 * /notifications/unread-count:
 *   get:
 *     tags: [Notifications]
 *     summary: Get unread notification count for the authenticated user
 *     responses:
 *       200:
 *         description: Unread notification count
 */
router.get('/unread-count', controller.getUnreadCount);

/**
 * @openapi
 * /notifications/preferences:
 *   get:
 *     tags: [Notifications]
 *     summary: Get notification preferences for the authenticated user
 *     responses:
 *       200:
 *         description: Notification preferences
 */
router.get('/preferences', controller.getPreferences);

/**
 * @openapi
 * /notifications/preferences:
 *   patch:
 *     tags: [Notifications]
 *     summary: Update notification preferences (toggle push or specific notification types)
 *     responses:
 *       200:
 *         description: Updated notification preferences
 */
router.patch(
  '/preferences',
  validate({ body: updatePreferencesSchema }),
  controller.updatePreferences,
);

/**
 * @openapi
 * /notifications/push/vapid-public-key:
 *   get:
 *     tags: [Notifications]
 *     summary: Get VAPID public key for Web Push subscription
 *     responses:
 *       200:
 *         description: VAPID public key and enabled status
 */
router.get('/push/vapid-public-key', controller.getVapidKey);

/**
 * @openapi
 * /notifications/push/subscribe:
 *   post:
 *     tags: [Notifications]
 *     summary: Save a Web Push subscription for the authenticated user
 *     responses:
 *       201:
 *         description: Push subscription saved
 */
router.post('/push/subscribe', validate({ body: pushSubscribeSchema }), controller.subscribePush);

/**
 * @openapi
 * /notifications/push/unsubscribe:
 *   post:
 *     tags: [Notifications]
 *     summary: Remove a Web Push subscription for the authenticated user
 *     responses:
 *       200:
 *         description: Push subscription removed
 */
router.post(
  '/push/unsubscribe',
  validate({ body: pushUnsubscribeSchema }),
  controller.unsubscribePush,
);

/**
 * @openapi
 * /notifications/read-all:
 *   patch:
 *     tags: [Notifications]
 *     summary: Mark all unread notifications as read
 *     responses:
 *       200:
 *         description: All notifications marked as read
 */
router.patch('/read-all', controller.markAllRead);

/**
 * @openapi
 * /notifications/{id}/read:
 *   patch:
 *     tags: [Notifications]
 *     summary: Mark a single notification as read
 *     responses:
 *       200:
 *         description: Notification marked as read
 */
router.patch('/:id/read', validate({ params: notificationIdParamsSchema }), controller.markRead);

/**
 * @openapi
 * /notifications/{id}:
 *   delete:
 *     tags: [Notifications]
 *     summary: Delete a notification
 *     responses:
 *       200:
 *         description: Notification deleted
 */
router.delete('/:id', validate({ params: notificationIdParamsSchema }), controller.remove);

export default router;
