import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './hostel.controller.js';
import {
  allocateRoomSchema,
  complaintCommentSchema,
  createAnnouncementSchema,
  createComplaintSchema,
  createFloorSchema,
  createHostelSchema,
  createOutpassSchema,
  createRoomSchema,
  createVisitorSchema,
  hostelFilterQuerySchema,
  idParamsSchema,
  rateComplaintSchema,
  reviewDecisionSchema,
  roomChangeRequestSchema,
  updateComplaintStatusSchema,
  upsertMessMenuSchema,
} from './hostel.validation.js';

const router = Router();
router.use(authenticate);

/**
 * @openapi
 * /hostel/hostels:
 *   get:
 *     tags: [Hostel]
 *     summary: List hostels
 *     responses:
 *       200:
 *         description: List of hostels
 */
router.get('/hostels', controller.listHostels);
router.post(
  '/hostels',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ body: createHostelSchema }),
  controller.createHostel,
);
router.post(
  '/floors',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ body: createFloorSchema }),
  controller.createFloor,
);
router.get('/rooms', validate({ query: hostelFilterQuerySchema }), controller.listRooms);
router.post(
  '/rooms',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ body: createRoomSchema }),
  controller.createRoom,
);

router.post(
  '/allocations',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ body: allocateRoomSchema }),
  controller.allocateStudent,
);
router.post(
  '/allocations/:id/vacate',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ params: idParamsSchema }),
  controller.vacateStudent,
);

router.get('/my-hostel', controller.getMyHostel);
router.post(
  '/room-changes',
  validate({ body: roomChangeRequestSchema }),
  controller.requestRoomChange,
);
router.patch(
  '/room-changes/:id',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ params: idParamsSchema, body: reviewDecisionSchema }),
  controller.reviewRoomChange,
);

router.get('/complaints', controller.listComplaints);
router.post('/complaints', validate({ body: createComplaintSchema }), controller.createComplaint);
router.patch(
  '/complaints/:id/status',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ params: idParamsSchema, body: updateComplaintStatusSchema }),
  controller.updateComplaintStatus,
);
router.post(
  '/complaints/:id/comments',
  validate({ params: idParamsSchema, body: complaintCommentSchema }),
  controller.addComplaintComment,
);
router.post(
  '/complaints/:id/rate',
  validate({ params: idParamsSchema, body: rateComplaintSchema }),
  controller.rateComplaint,
);

router.get('/outpasses', controller.listOutpasses);
router.post('/outpasses', validate({ body: createOutpassSchema }), controller.createOutpass);
router.patch(
  '/outpasses/:id',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ params: idParamsSchema, body: reviewDecisionSchema }),
  controller.reviewOutpass,
);

router.get(
  '/visitors',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ query: hostelFilterQuerySchema }),
  controller.listVisitors,
);
router.post(
  '/visitors',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ body: createVisitorSchema }),
  controller.recordVisitor,
);
router.patch(
  '/visitors/:id/checkout',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ params: idParamsSchema }),
  controller.checkoutVisitor,
);

router.put(
  '/mess-menu',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ body: upsertMessMenuSchema }),
  controller.upsertMessMenu,
);
router.post(
  '/announcements',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ body: createAnnouncementSchema }),
  controller.createAnnouncement,
);
router.get('/dashboard', requireRole(Role.WARDEN, Role.ADMIN), controller.getDashboard);

export default router;
