import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './gym.controller.js';
import {
  bookGymSlotSchema,
  createGymPlanSchema,
  createSlotConfigSchema,
  createWorkoutLogSchema,
  createWorkoutPlanSchema,
  idParamSchema,
  requestMembershipSchema,
  reviewMembershipSchema,
  slotsQuerySchema,
  updateGymPlanSchema,
  workoutHistoryQuerySchema,
} from './gym.validation.js';

const router = Router();
router.use(authenticate);

// Plans & memberships
/**
 * @openapi
 * /gym/plans:
 *   get:
 *     tags: [Gym]
 *     summary: List gym membership plans
 */
router.get('/plans', controller.listPlans);
router.post(
  '/plans',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ body: createGymPlanSchema }),
  controller.createPlan,
);
router.patch(
  '/plans/:id',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: idParamSchema, body: updateGymPlanSchema }),
  controller.updatePlan,
);

router.get('/memberships/me', controller.getMyMembership);
router.post(
  '/memberships',
  validate({ body: requestMembershipSchema }),
  controller.requestMembership,
);
router.get(
  '/memberships',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  controller.listMemberships,
);
router.patch(
  '/memberships/:id/review',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: idParamSchema, body: reviewMembershipSchema }),
  controller.reviewMembership,
);

// Slots & live occupancy
router.get('/occupancy', controller.getOccupancy);
router.get('/slots', validate({ query: slotsQuerySchema }), controller.listSlots);
router.post(
  '/slots',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ body: createSlotConfigSchema }),
  controller.createSlotConfig,
);
router.post('/bookings', validate({ body: bookGymSlotSchema }), controller.bookSlot);
router.get('/bookings/my', controller.listMyBookings);
router.get(
  '/staff/bookings',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ query: slotsQuerySchema }),
  controller.listStaffBookings,
);
router.post(
  '/bookings/:id/cancel',
  validate({ params: idParamSchema }),
  controller.cancelBooking,
);
router.post(
  '/bookings/:id/check-in',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: idParamSchema }),
  controller.checkIn,
);
router.post(
  '/bookings/:id/check-out',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: idParamSchema }),
  controller.checkOut,
);

// Workout plans & tracker
router.get('/workout-plans', controller.listWorkoutPlans);
router.post(
  '/workout-plans',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ body: createWorkoutPlanSchema }),
  controller.createWorkoutPlan,
);
router.post('/workouts', validate({ body: createWorkoutLogSchema }), controller.logWorkout);
router.get(
  '/workouts/my',
  validate({ query: workoutHistoryQuerySchema }),
  controller.listWorkoutLogs,
);

export default router;
