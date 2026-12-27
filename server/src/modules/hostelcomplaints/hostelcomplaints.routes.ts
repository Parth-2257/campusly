import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import {
  HOSTEL_COMPLAINT_IMAGE_POLICY,
  createMultiUploadMiddleware,
} from '../../utils/storage.util.js';
import * as controller from './hostelcomplaints.controller.js';
import {
  assignComplaintSchema,
  commentSchema,
  confirmComplaintSchema,
  createComplaintSchema,
  idParamsSchema,
  listComplaintsQuerySchema,
  photoParamsSchema,
  reopenComplaintSchema,
  updateStatusSchema,
} from './hostelcomplaints.validation.js';

const router = Router();
router.use(authenticate);

const uploadPhotos = createMultiUploadMiddleware('photos', HOSTEL_COMPLAINT_IMAGE_POLICY, 3);

/**
 * @openapi
 * /hostelcomplaints:
 *   get:
 *     tags: [Hostel Complaints]
 *     summary: List hostel maintenance complaints with timeline
 *     responses:
 *       200:
 *         description: List of complaints
 */
router.get('/', validate({ query: listComplaintsQuerySchema }), controller.list);
router.post('/', uploadPhotos, validate({ body: createComplaintSchema }), controller.create);

router.get('/sla', requireRole(Role.ADMIN, Role.WARDEN), controller.getSla);

router.get('/:id/photos/:index', validate({ params: photoParamsSchema }), controller.getPhoto);
router.post(
  '/:id/assign',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ params: idParamsSchema, body: assignComplaintSchema }),
  controller.assign,
);
router.patch(
  '/:id/status',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ params: idParamsSchema, body: updateStatusSchema }),
  controller.updateStatus,
);
router.post(
  '/:id/confirm',
  validate({ params: idParamsSchema, body: confirmComplaintSchema }),
  controller.confirm,
);
router.post(
  '/:id/reopen',
  validate({ params: idParamsSchema, body: reopenComplaintSchema }),
  controller.reopen,
);
router.post(
  '/:id/comments',
  validate({ params: idParamsSchema, body: commentSchema }),
  controller.comment,
);

export default router;
