import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import {
  createSingleUploadMiddleware,
  SPORTS_IMAGE_POLICY,
} from '../../utils/storage.util.js';
import * as controller from './sports.controller.js';
import {
  availabilityQuerySchema,
  blockIdParamSchema,
  bookingIdParamSchema,
  createBlockSchema,
  createEquipmentSchema,
  createFacilitySchema,
  createLoanSchema,
  createSportsBookingSchema,
  equipmentIdParamSchema,
  facilityIdParamSchema,
  listEquipmentQuerySchema,
  listFacilitiesQuerySchema,
  listLoansQuerySchema,
  loanIdParamSchema,
  qrCheckInSchema,
  rescheduleSportsBookingSchema,
  searchUsersQuerySchema,
  staffTodayQuerySchema,
  updateEquipmentSchema,
  updateFacilitySchema,
} from './sports.validation.js';

const router = Router();
const uploadPhoto = createSingleUploadMiddleware('photo', SPORTS_IMAGE_POLICY);

router.use(authenticate);

/**
 * @openapi
 * /sports/facilities:
 *   get:
 *     tags: [Sports]
 *     summary: List sports facilities
 */
router.get(
  '/facilities',
  validate({ query: listFacilitiesQuerySchema }),
  controller.listFacilities,
);

router.get('/facilities/:id', validate({ params: facilityIdParamSchema }), controller.getFacility);

/**
 * @openapi
 * /sports/facilities/{id}/availability:
 *   get:
 *     tags: [Sports]
 *     summary: Get live slot availability grid for a facility and date
 */
router.get(
  '/facilities/:id/availability',
  validate({ params: facilityIdParamSchema, query: availabilityQuerySchema }),
  controller.getAvailability,
);

/**
 * @openapi
 * /sports/facilities:
 *   post:
 *     tags: [Sports]
 *     summary: Create a sports facility (Admin or Sports Staff)
 */
router.post(
  '/facilities',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  uploadPhoto,
  validate({ body: createFacilitySchema }),
  controller.createFacility,
);

router.patch(
  '/facilities/:id',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  uploadPhoto,
  validate({ params: facilityIdParamSchema, body: updateFacilitySchema }),
  controller.updateFacility,
);

router.delete(
  '/facilities/:id',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: facilityIdParamSchema }),
  controller.deleteFacility,
);

router.post(
  '/facilities/:id/blocks',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: facilityIdParamSchema, body: createBlockSchema }),
  controller.addBlock,
);

router.delete(
  '/facilities/:id/blocks/:blockId',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: blockIdParamSchema }),
  controller.removeBlock,
);

// Bookings
router.get('/users/search', validate({ query: searchUsersQuerySchema }), controller.searchUsers);
router.get('/bookings/my', controller.listMyBookings);

/**
 * @openapi
 * /sports/bookings:
 *   post:
 *     tags: [Sports]
 *     summary: Book a sports facility slot (solo or group)
 */
router.post(
  '/bookings',
  validate({ body: createSportsBookingSchema }),
  controller.createBooking,
);

router.get('/bookings/:id/qr', validate({ params: bookingIdParamSchema }), controller.getBookingQr);

router.post(
  '/bookings/:id/cancel',
  validate({ params: bookingIdParamSchema }),
  controller.cancelBooking,
);

router.patch(
  '/bookings/:id/reschedule',
  validate({ params: bookingIdParamSchema, body: rescheduleSportsBookingSchema }),
  controller.rescheduleBooking,
);

// Staff dashboard & check-in
router.get(
  '/staff/bookings',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ query: staffTodayQuerySchema }),
  controller.staffToday,
);

router.post(
  '/bookings/:id/check-in',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: bookingIdParamSchema }),
  controller.checkInBooking,
);

router.post(
  '/bookings/qr-check-in',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ body: qrCheckInSchema }),
  controller.qrCheckIn,
);

router.post(
  '/bookings/:id/no-show',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: bookingIdParamSchema }),
  controller.markNoShow,
);

router.get(
  '/restrictions',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  controller.listRestrictions,
);

// Equipment inventory & loans
router.get(
  '/equipment',
  validate({ query: listEquipmentQuerySchema }),
  controller.listEquipment,
);

router.post(
  '/equipment',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  uploadPhoto,
  validate({ body: createEquipmentSchema }),
  controller.createEquipment,
);

router.patch(
  '/equipment/:id',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  uploadPhoto,
  validate({ params: equipmentIdParamSchema, body: updateEquipmentSchema }),
  controller.updateEquipment,
);

router.get('/loans/my', controller.listMyLoans);

router.post('/loans', validate({ body: createLoanSchema }), controller.createLoan);

router.get(
  '/loans',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ query: listLoansQuerySchema }),
  controller.listAllLoans,
);

router.post(
  '/loans/:id/issue',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: loanIdParamSchema }),
  controller.issueLoan,
);

router.post(
  '/loans/:id/return',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: loanIdParamSchema }),
  controller.returnLoan,
);

router.post(
  '/loans/flag-overdue',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  controller.flagOverdue,
);

export default router;
