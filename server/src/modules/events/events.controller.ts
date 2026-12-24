import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as eventsService from './events.service.js';
import type {
  CheckInBodyInput,
  CreateEventInput,
  ListAttendeesQuery,
  ListEventsQuery,
  UpdateEventInput,
} from './events.validation.js';

export async function getMeta(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await eventsService.getEventsMeta(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await eventsService.getEventsDashboard(req.user!.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await eventsService.listEvents(
      req.user!,
      req.query as unknown as ListEventsQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await eventsService.getEventDetail(req.user!, req.params.id as string);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getBanner(req: Request, res: Response, next: NextFunction) {
  try {
    const file = await eventsService.getEventBanner(req.params.id as string);
    await sendStoredFile(res, { ...file, inline: true });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await eventsService.createEvent(
      req.user!,
      req.body as CreateEventInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Event published', data });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await eventsService.updateEvent(
      req.user!,
      req.params.id as string,
      req.body as UpdateEventInput,
      req.file,
    );
    sendSuccess(res, { message: 'Event updated', data });
  } catch (err) {
    next(err);
  }
}

export async function cancel(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await eventsService.cancelEvent(req.user!, req.params.id as string);
    sendSuccess(res, { message: 'Event cancelled', data });
  } catch (err) {
    next(err);
  }
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await eventsService.registerForEvent(req.user!, req.params.id as string);
    const message =
      data.status === 'WAITLISTED'
        ? `Added to waitlist at position #${data.waitlistPosition}`
        : 'Registered for event';
    sendSuccess(res, { statusCode: 201, message, data });
  } catch (err) {
    next(err);
  }
}

export async function cancelRegistration(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await eventsService.cancelEventRegistration(req.user!, req.params.id as string);
    sendSuccess(res, { message: 'Registration cancelled', data });
  } catch (err) {
    next(err);
  }
}

export async function listAttendees(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await eventsService.listEventAttendees(
      req.user!,
      req.params.id as string,
      req.query as unknown as ListAttendeesQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function exportAttendees(req: Request, res: Response, next: NextFunction) {
  try {
    const { filename, csv } = await eventsService.exportEventAttendeesCsv(
      req.user!,
      req.params.id as string,
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csv);
  } catch (err) {
    next(err);
  }
}

export async function checkIn(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await eventsService.checkInAttendee(
      req.user!,
      req.params.id as string,
      req.params.registrationId as string,
      req.body as CheckInBodyInput,
    );
    sendSuccess(res, { message: 'Attendee check-in updated', data });
  } catch (err) {
    next(err);
  }
}
