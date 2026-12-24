import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { CANTEEN_IMAGE_POLICY, createSingleUploadMiddleware } from '../../utils/storage.util.js';
import * as controller from './canteen.controller.js';
import {
  categoryIdParamsSchema,
  createCategorySchema,
  createMenuItemSchema,
  createOrderSchema,
  listMenuQuerySchema,
  listQueueQuerySchema,
  menuItemIdParamsSchema,
  orderIdParamsSchema,
  reorderSchema,
  salesSummaryQuerySchema,
  updateCategorySchema,
  updateMenuItemSchema,
  updateOrderStatusSchema,
} from './canteen.validation.js';

const router = Router();
const uploadPhoto = createSingleUploadMiddleware('photo', CANTEEN_IMAGE_POLICY);

router.use(authenticate);

/**
 * @openapi
 * /canteen/menu:
 *   get:
 *     tags: [Canteen]
 *     summary: Browse canteen categories, menu items, daily remaining stock, and pickup slots
 *     responses:
 *       200:
 *         description: Menu response
 */
router.get('/menu', validate({ query: listMenuQuerySchema }), controller.getMenu);

/**
 * @openapi
 * /canteen/items/{id}/photo:
 *   get:
 *     tags: [Canteen]
 *     summary: Fetch canteen menu item photo
 *     responses:
 *       200:
 *         description: Item photo
 */
router.get(
  '/items/:id/photo',
  validate({ params: menuItemIdParamsSchema }),
  controller.getItemPhoto,
);

/**
 * @openapi
 * /canteen/categories:
 *   post:
 *     tags: [Canteen]
 *     summary: Create menu category (Admin or Canteen Staff)
 *     responses:
 *       201:
 *         description: Category created
 */
router.post(
  '/categories',
  requireRole('ADMIN', 'CANTEEN_STAFF'),
  validate({ body: createCategorySchema }),
  controller.createCategory,
);

/**
 * @openapi
 * /canteen/categories/{id}:
 *   patch:
 *     tags: [Canteen]
 *     summary: Update menu category (Admin or Canteen Staff)
 *     responses:
 *       200:
 *         description: Category updated
 */
router.patch(
  '/categories/:id',
  requireRole('ADMIN', 'CANTEEN_STAFF'),
  validate({ params: categoryIdParamsSchema, body: updateCategorySchema }),
  controller.updateCategory,
);

/**
 * @openapi
 * /canteen/categories/{id}:
 *   delete:
 *     tags: [Canteen]
 *     summary: Delete empty menu category (Admin or Canteen Staff)
 *     responses:
 *       200:
 *         description: Category deleted
 */
router.delete(
  '/categories/:id',
  requireRole('ADMIN', 'CANTEEN_STAFF'),
  validate({ params: categoryIdParamsSchema }),
  controller.deleteCategory,
);

/**
 * @openapi
 * /canteen/items:
 *   post:
 *     tags: [Canteen]
 *     summary: Create menu item (Admin or Canteen Staff)
 *     responses:
 *       201:
 *         description: Menu item created
 */
router.post(
  '/items',
  requireRole('ADMIN', 'CANTEEN_STAFF'),
  uploadPhoto,
  validate({ body: createMenuItemSchema }),
  controller.createMenuItem,
);

/**
 * @openapi
 * /canteen/items/{id}:
 *   patch:
 *     tags: [Canteen]
 *     summary: Update menu item (Admin or Canteen Staff)
 *     responses:
 *       200:
 *         description: Menu item updated
 */
router.patch(
  '/items/:id',
  requireRole('ADMIN', 'CANTEEN_STAFF'),
  uploadPhoto,
  validate({ params: menuItemIdParamsSchema, body: updateMenuItemSchema }),
  controller.updateMenuItem,
);

/**
 * @openapi
 * /canteen/items/{id}:
 *   delete:
 *     tags: [Canteen]
 *     summary: Delete or archive unavailable menu item (Admin or Canteen Staff)
 *     responses:
 *       200:
 *         description: Menu item removed or marked unavailable
 */
router.delete(
  '/items/:id',
  requireRole('ADMIN', 'CANTEEN_STAFF'),
  validate({ params: menuItemIdParamsSchema }),
  controller.deleteMenuItem,
);

/**
 * @openapi
 * /canteen/orders:
 *   post:
 *     tags: [Canteen]
 *     summary: Place a pre-order with selected pickup slot (pay at counter)
 *     responses:
 *       201:
 *         description: Order placed
 */
router.post('/orders', validate({ body: createOrderSchema }), controller.placeOrder);

/**
 * @openapi
 * /canteen/orders/my:
 *   get:
 *     tags: [Canteen]
 *     summary: View current user's order history
 *     responses:
 *       200:
 *         description: Order history
 */
router.get('/orders/my', controller.listMyOrders);

/**
 * @openapi
 * /canteen/orders/{id}/reorder:
 *   post:
 *     tags: [Canteen]
 *     summary: Re-order items from a previous order into a new pickup slot
 *     responses:
 *       201:
 *         description: Re-order placed
 */
router.post(
  '/orders/:id/reorder',
  validate({ params: orderIdParamsSchema, body: reorderSchema }),
  controller.reorder,
);

/**
 * @openapi
 * /canteen/orders/{id}/cancel:
 *   post:
 *     tags: [Canteen]
 *     summary: Cancel own order while status is PLACED
 *     responses:
 *       200:
 *         description: Order cancelled
 */
router.post(
  '/orders/:id/cancel',
  validate({ params: orderIdParamsSchema }),
  controller.cancelMyOrder,
);

/**
 * @openapi
 * /canteen/orders/queue:
 *   get:
 *     tags: [Canteen]
 *     summary: View live canteen order queue (Admin or Canteen Staff)
 *     responses:
 *       200:
 *         description: Live order queue
 */
router.get(
  '/orders/queue',
  requireRole('ADMIN', 'CANTEEN_STAFF'),
  validate({ query: listQueueQuerySchema }),
  controller.listOrderQueue,
);

/**
 * @openapi
 * /canteen/orders/{id}/status:
 *   patch:
 *     tags: [Canteen]
 *     summary: Advance order status (placed -> preparing -> ready -> collected / cancelled)
 *     responses:
 *       200:
 *         description: Order status updated
 */
router.patch(
  '/orders/:id/status',
  requireRole('ADMIN', 'CANTEEN_STAFF'),
  validate({ params: orderIdParamsSchema, body: updateOrderStatusSchema }),
  controller.updateOrderStatus,
);

/**
 * @openapi
 * /canteen/summary:
 *   get:
 *     tags: [Canteen]
 *     summary: Daily canteen sales summary (Admin or Canteen Staff)
 *     responses:
 *       200:
 *         description: Daily sales summary
 */
router.get(
  '/summary',
  requireRole('ADMIN', 'CANTEEN_STAFF'),
  validate({ query: salesSummaryQuerySchema }),
  controller.getDailySummary,
);

export default router;
