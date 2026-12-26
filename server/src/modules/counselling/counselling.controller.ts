import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as service from './counselling.service.js';
import type {
  CreateAvailabilityInput,
  CreateBookingInput,
  CreateResourceInput,
  ListSlotsQuery,
  RescheduleBookingInput,
  UpdateAvailabilityInput,
  UpdateBookingDetailsInput,
  UpdateResourceInput,
  UpsertSessionNoteInput,
  UpsertWellbeingCheckInInput,
} from './counselling.validation.js';

function getAuthUser(req: Request) {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  return req.user;
}

export async function listCounsellors(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.listCounsellors();
    sendSuccess(res, { message: 'Counsellors retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function listMyAvailability(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.listMyAvailability(getAuthUser(req));
    sendSuccess(res, { message: 'Availability retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function createAvailability(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.createAvailability(
      getAuthUser(req),
      req.body as CreateAvailabilityInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Availability added', data });
  } catch (err) {
    next(err);
  }
}

export async function updateAvailability(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.updateAvailability(
      getAuthUser(req),
      req.params.id,
      req.body as UpdateAvailabilityInput,
    );
    sendSuccess(res, { message: 'Availability updated', data });
  } catch (err) {
    next(err);
  }
}

export async function deleteAvailability(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.deleteAvailability(getAuthUser(req), req.params.id);
    sendSuccess(res, { message: 'Availability deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function listSlots(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.listAvailableSlots(req.query as unknown as ListSlotsQuery);
    sendSuccess(res, { message: 'Available slots retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function bookSlot(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.bookSlot(getAuthUser(req), req.body as CreateBookingInput);
    sendSuccess(res, { statusCode: 201, message: 'Session booked', data });
  } catch (err) {
    next(err);
  }
}

export async function listMyBookings(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.listMyStudentBookings(getAuthUser(req));
    sendSuccess(res, { message: 'Your sessions retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function getCounsellorDashboard(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.listCounsellorDashboard(getAuthUser(req));
    sendSuccess(res, { message: 'Counsellor dashboard retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function cancelBooking(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.cancelBooking(getAuthUser(req), req.params.id);
    sendSuccess(res, { message: 'Session cancelled', data });
  } catch (err) {
    next(err);
  }
}

export async function rescheduleBooking(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.rescheduleBooking(
      getAuthUser(req),
      req.params.id,
      req.body as RescheduleBookingInput,
    );
    sendSuccess(res, { message: 'Session rescheduled', data });
  } catch (err) {
    next(err);
  }
}

export async function updateBookingDetails(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.updateBookingDetails(
      getAuthUser(req),
      req.params.id,
      req.body as UpdateBookingDetailsInput,
    );
    sendSuccess(res, { message: 'Session details updated', data });
  } catch (err) {
    next(err);
  }
}

export async function getSessionNote(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.getSessionNote(getAuthUser(req), req.params.id);
    sendSuccess(res, { message: 'Session note retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function upsertSessionNote(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.upsertSessionNote(
      getAuthUser(req),
      req.params.id,
      req.body as UpsertSessionNoteInput,
    );
    sendSuccess(res, { message: 'Session note saved', data });
  } catch (err) {
    next(err);
  }
}

export async function getStats(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.getAggregatedStats(getAuthUser(req));
    sendSuccess(res, { message: 'Aggregated counselling stats retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function listResources(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.listResources(getAuthUser(req));
    sendSuccess(res, { message: 'Resources retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function createResource(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.createResource(getAuthUser(req), req.body as CreateResourceInput);
    sendSuccess(res, { statusCode: 201, message: 'Resource created', data });
  } catch (err) {
    next(err);
  }
}

export async function updateResource(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.updateResource(
      getAuthUser(req),
      req.params.id,
      req.body as UpdateResourceInput,
    );
    sendSuccess(res, { message: 'Resource updated', data });
  } catch (err) {
    next(err);
  }
}

export async function deleteResource(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.deleteResource(getAuthUser(req), req.params.id);
    sendSuccess(res, { message: 'Resource deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function listWellbeing(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.listMyWellbeingCheckIns(getAuthUser(req));
    sendSuccess(res, { message: 'Wellbeing check-in history retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function upsertWellbeing(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.upsertMyWellbeingCheckIn(
      getAuthUser(req),
      req.body as UpsertWellbeingCheckInInput,
    );
    sendSuccess(res, { message: 'Wellbeing check-in saved', data });
  } catch (err) {
    next(err);
  }
}
