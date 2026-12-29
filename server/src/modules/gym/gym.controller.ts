import type { NextFunction, Request, Response } from 'express';
import type { GymMembershipStatus } from '@prisma/client';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as gymService from './gym.service.js';

export async function listPlans(req: Request, res: Response, next: NextFunction) {
  try {
    const plans = await gymService.listPlans(req.user!);
    sendSuccess(res, { data: plans });
  } catch (err) {
    next(err);
  }
}

export async function createPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const plan = await gymService.createPlan(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Gym plan created', data: plan });
  } catch (err) {
    next(err);
  }
}

export async function updatePlan(req: Request, res: Response, next: NextFunction) {
  try {
    const plan = await gymService.updatePlan(req.params.id, req.body);
    sendSuccess(res, { message: 'Gym plan updated', data: plan });
  } catch (err) {
    next(err);
  }
}

export async function requestMembership(req: Request, res: Response, next: NextFunction) {
  try {
    const m = await gymService.requestMembership(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Membership requested', data: m });
  } catch (err) {
    next(err);
  }
}

export async function getMyMembership(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.getMyMembership(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function listMemberships(req: Request, res: Response, next: NextFunction) {
  try {
    const status = req.query.status as GymMembershipStatus | undefined;
    const data = await gymService.listAllMemberships(status);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function reviewMembership(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.reviewMembership(req.user!, req.params.id, req.body);
    sendSuccess(res, { message: 'Membership updated', data });
  } catch (err) {
    next(err);
  }
}

export async function getOccupancy(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.getLiveOccupancy();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createSlotConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.createSlotConfig(req.body);
    sendSuccess(res, { statusCode: 201, message: 'Gym slot created', data });
  } catch (err) {
    next(err);
  }
}

export async function listSlots(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.listSlotsWithAvailability(req.query.date as string | undefined);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function bookSlot(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.bookGymSlot(req.user!, req.body.slotConfigId, req.body.date);
    sendSuccess(res, { statusCode: 201, message: 'Gym slot booked', data });
  } catch (err) {
    next(err);
  }
}

export async function listMyBookings(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.listMyGymBookings(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function listStaffBookings(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.listStaffGymBookings(req.query.date as string | undefined);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function cancelBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.cancelGymBooking(req.user!, req.params.id);
    sendSuccess(res, { message: 'Booking cancelled', data });
  } catch (err) {
    next(err);
  }
}

export async function checkIn(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.checkInGymBooking(req.user!, req.params.id);
    sendSuccess(res, { message: 'Member checked in', data });
  } catch (err) {
    next(err);
  }
}

export async function checkOut(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.checkOutGymBooking(req.user!, req.params.id);
    sendSuccess(res, { message: 'Member checked out', data });
  } catch (err) {
    next(err);
  }
}

export async function listWorkoutPlans(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.listWorkoutPlans(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createWorkoutPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.createWorkoutPlan(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Workout plan published', data });
  } catch (err) {
    next(err);
  }
}

export async function logWorkout(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.logWorkout(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Workout logged', data });
  } catch (err) {
    next(err);
  }
}

export async function listWorkoutLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gymService.listWorkoutLogs(
      req.user!,
      req.query.exercise as string | undefined,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}
