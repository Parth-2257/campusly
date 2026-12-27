import { Role } from '@prisma/client';
import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './hostel.controller.js';
import {
  allocateRoomSchema,
  applicationFilterQuerySchema,
  complaintCommentSchema,
  createAnnouncementSchema,
  createApplicationSchema,
  createBedSchema,
  createBlockSchema,
  createComplaintSchema,
  createFloorSchema,
  createHostelSchema,
  createOutpassSchema,
  createRoomSchema,
  createVisitorSchema,
  hostelFilterQuerySchema,
  idParamsSchema,
  rateComplaintSchema,
  reviewApplicationSchema,
  reviewDecisionSchema,
  roomChangeRequestSchema,
  updateComplaintStatusSchema,
  updateHostelSchema,
  updateRoomSchema,
  upsertMessMenuSchema,
  vacateRoomSchema,
} from './hostel.validation.js';

const router = Router();
router.use(authenticate);

/**
 * @openapi
 * /hostel/hostels:
 *   get:
 *     tags: [Hostel]
 *     summary: List hostels with blocks and occupancy counts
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
router.patch(
  '/hostels/:id',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ params: idParamsSchema, body: updateHostelSchema }),
  controller.updateHostel,
);

router.get('/blocks', validate({ query: hostelFilterQuerySchema }), controller.listBlocks);
router.post(
  '/blocks',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ body: createBlockSchema }),
  controller.createBlock,
);

router.get('/floors', validate({ query: hostelFilterQuerySchema }), controller.listFloors);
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
router.patch(
  '/rooms/:id',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ params: idParamsSchema, body: updateRoomSchema }),
  controller.updateRoom,
);
router.post(
  '/beds',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ body: createBedSchema }),
  controller.createBed,
);

router.get('/students', requireRole(Role.WARDEN, Role.ADMIN), controller.listStudents);
router.get(
  '/allocations',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ query: hostelFilterQuerySchema }),
  controller.listAllocations,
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
  validate({ params: idParamsSchema, body: vacateRoomSchema }),
  controller.vacateStudent,
);
router.get(
  '/residents/export',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ query: hostelFilterQuerySchema }),
  controller.exportResidentsCsv,
);

/**
 * @openapi
 * /hostel/my-hostel:
 *   get:
 *     tags: [Hostel]
 *     summary: Get current student's room, roommates (privacy-filtered), warden contact, rules, and notices
 *     responses:
 *       200:
 *         description: Student hostel summary
 */
router.get('/my-hostel', controller.getMyHostel);

router.get(
  '/applications',
  validate({ query: applicationFilterQuerySchema }),
  controller.listApplications,
);
router.post(
  '/applications',
  validate({ body: createApplicationSchema }),
  controller.createApplication,
);
router.patch(
  '/applications/:id',
  requireRole(Role.WARDEN, Role.ADMIN),
  validate({ params: idParamsSchema, body: reviewApplicationSchema }),
  controller.reviewApplication,
);

router.get('/room-changes', controller.listRoomChanges);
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

/**
 * @openapi
 * /hostel/dashboard:
 *   get:
 *     tags: [Hostel]
 *     summary: Warden dashboard with occupancy by hostel and block
 *     responses:
 *       200:
 *         description: Dashboard summary
 */
router.get('/dashboard', requireRole(Role.WARDEN, Role.ADMIN), controller.getDashboard);

export default router;
