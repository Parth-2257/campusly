import { Router } from 'express';
import { Role } from '@prisma/client';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './fees.controller.js';
import {
  assignFeeSchema,
  createFeeStructureSchema,
  feeStructureIdParamsSchema,
  initiatePaymentSchema,
  manualMarkPaidSchema,
  paymentIdParamsSchema,
  verifyPaymentSchema,
} from './fees.validation.js';

const router = Router();
router.use(authenticate);

/**
 * @openapi
 * /fees/my:
 *   get:
 *     tags: [Fees]
 *     summary: Get authenticated student's dues, paid fees, late fines, and summary
 *     responses:
 *       200:
 *         description: Student fee summary and items
 */
router.get('/my', controller.getMyFees);

/**
 * @openapi
 * /fees/payments/initiate:
 *   post:
 *     tags: [Fees]
 *     summary: Create a TEST MODE payment order (Razorpay test or mock provider)
 *     responses:
 *       201:
 *         description: Payment order created
 */
router.post(
  '/payments/initiate',
  validate({ body: initiatePaymentSchema }),
  controller.initiatePayment,
);

/**
 * @openapi
 * /fees/payments/verify:
 *   post:
 *     tags: [Fees]
 *     summary: Verify server-side payment signature and idempotently confirm payment
 *     responses:
 *       200:
 *         description: Payment confirmed with receipt number
 */
router.post(
  '/payments/verify',
  validate({ body: verifyPaymentSchema }),
  controller.verifyPayment,
);

/**
 * @openapi
 * /fees/payments/{id}/receipt:
 *   get:
 *     tags: [Fees]
 *     summary: Download PDF receipt for a completed fee payment
 *     responses:
 *       200:
 *         description: PDF receipt binary
 */
router.get(
  '/payments/:id/receipt',
  validate({ params: paymentIdParamsSchema }),
  controller.downloadReceiptPdf,
);

/**
 * @openapi
 * /fees/structures:
 *   get:
 *     tags: [Fees]
 *     summary: List all fee structures (Admin only)
 *     responses:
 *       200:
 *         description: Fee structures list
 */
router.get('/structures', requireRole(Role.ADMIN), controller.listStructures);

/**
 * @openapi
 * /fees/structures:
 *   post:
 *     tags: [Fees]
 *     summary: Create a fee structure with amount in paise and due date (Admin only)
 *     responses:
 *       201:
 *         description: Fee structure created
 */
router.post(
  '/structures',
  requireRole(Role.ADMIN),
  validate({ body: createFeeStructureSchema }),
  controller.createStructure,
);

/**
 * @openapi
 * /fees/structures/{id}/assign:
 *   post:
 *     tags: [Fees]
 *     summary: Assign a fee structure to single or bulk matching students (Admin only)
 *     responses:
 *       200:
 *         description: Assignment summary
 */
router.post(
  '/structures/:id/assign',
  requireRole(Role.ADMIN),
  validate({ params: feeStructureIdParamsSchema, body: assignFeeSchema }),
  controller.assignStructure,
);

/**
 * @openapi
 * /fees/admin/dashboard:
 *   get:
 *     tags: [Fees]
 *     summary: Get fee collection analytics, pending dues by department, recent payments, and defaulters (Admin only)
 *     responses:
 *       200:
 *         description: Admin fee dashboard
 */
router.get('/admin/dashboard', requireRole(Role.ADMIN), controller.getAdminDashboard);

/**
 * @openapi
 * /fees/admin/defaulters.csv:
 *   get:
 *     tags: [Fees]
 *     summary: Export fee defaulters list as CSV (Admin only)
 *     responses:
 *       200:
 *         description: CSV file
 */
router.get('/admin/defaulters.csv', requireRole(Role.ADMIN), controller.exportDefaultersCsv);

/**
 * @openapi
 * /fees/admin/manual-payment:
 *   post:
 *     tags: [Fees]
 *     summary: Manually mark a student fee as paid (cash or cheque) with audit trail (Admin only)
 *     responses:
 *       201:
 *         description: Manual payment recorded
 */
router.post(
  '/admin/manual-payment',
  requireRole(Role.ADMIN),
  validate({ body: manualMarkPaidSchema }),
  controller.manualMarkPaid,
);

/**
 * @openapi
 * /fees/admin/send-reminders:
 *   post:
 *     tags: [Fees]
 *     summary: Dispatch due-date reminders via notify (Admin only)
 *     responses:
 *       200:
 *         description: Reminders dispatched
 */
router.post('/admin/send-reminders', requireRole(Role.ADMIN), controller.sendDueReminders);

export default router;
