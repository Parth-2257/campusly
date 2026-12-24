import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../../utils/AppError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import type { AuthUser } from '../../types/express.js';
import * as interviewsService from './interviews.service.js';
import type {
  CancelBookingInput,
  CreateBookingInput,
  CreateSlotInput,
  ListMentorsQuery,
  ListSlotsQuery,
  RescheduleBookingInput,
  SubmitFeedbackInput,
  UpdateBookingInput,
  UpdateSlotInput,
} from './interviews.validation.js';

function getAuthUser(req: Request): AuthUser {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }
  return req.user;
}

export async function getMeta(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.getMeta(getAuthUser(req));
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function listMentors(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.listMentors(req.query as unknown as ListMentorsQuery);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function listSlots(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.listSlots(req.query as unknown as ListSlotsQuery);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createSlot(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.createSlot(
      getAuthUser(req),
      req.body as CreateSlotInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Interview slot created', data });
  } catch (err) {
    next(err);
  }
}

export async function updateSlot(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.updateSlot(
      getAuthUser(req),
      req.params.id,
      req.body as UpdateSlotInput,
    );
    sendSuccess(res, { message: 'Interview slot updated', data });
  } catch (err) {
    next(err);
  }
}

export async function deleteSlot(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.deleteSlot(getAuthUser(req), req.params.id);
    sendSuccess(res, { message: 'Interview slot cancelled', data });
  } catch (err) {
    next(err);
  }
}

export async function createBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.createBooking(
      getAuthUser(req),
      req.body as CreateBookingInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Mock interview booked', data });
  } catch (err) {
    next(err);
  }
}

export async function listMyBookings(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.listMyBookings(getAuthUser(req));
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getMentorDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.getMentorDashboard(getAuthUser(req));
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function cancelBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.cancelBooking(
      getAuthUser(req),
      req.params.id,
      req.body as CancelBookingInput,
    );
    sendSuccess(res, { message: 'Interview booking cancelled', data });
  } catch (err) {
    next(err);
  }
}

export async function rescheduleBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.rescheduleBooking(
      getAuthUser(req),
      req.params.id,
      req.body as RescheduleBookingInput,
    );
    sendSuccess(res, { message: 'Interview booking rescheduled', data });
  } catch (err) {
    next(err);
  }
}

export async function updateBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.updateBookingByMentor(
      getAuthUser(req),
      req.params.id,
      req.body as UpdateBookingInput,
    );
    sendSuccess(res, { message: 'Interview booking updated', data });
  } catch (err) {
    next(err);
  }
}

export async function submitFeedback(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.submitFeedback(
      getAuthUser(req),
      req.params.id,
      req.body as SubmitFeedbackInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Feedback submitted', data });
  } catch (err) {
    next(err);
  }
}

export async function getMyFeedbackProgress(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.getMyFeedbackProgress(getAuthUser(req));
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function sendReminders(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await interviewsService.sendUpcomingInterviewReminders();
    sendSuccess(res, { message: 'Upcoming interview reminders processed', data });
  } catch (err) {
    next(err);
  }
}
