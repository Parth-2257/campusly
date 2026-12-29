import type { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as transportService from './transport.service.js';
import type {
  AnnouncementInput,
  ApplyPassInput,
  BoardScanInput,
  CreateBusInput,
  CreateIncidentInput,
  CreateRouteInput,
  CreateScheduleInput,
  ReviewIncidentInput,
  ReviewPassInput,
  StartTripInput,
  SubscribeRouteInput,
  UpdateBusInput,
  UpdateLocationInput,
  UpdateRouteInput,
} from './transport.validation.js';

export async function listRoutes(req: Request, res: Response, next: NextFunction) {
  try {
    const stop = typeof req.query.stop === 'string' ? req.query.stop : undefined;
    const data = await transportService.listRoutes(req.user!, stop);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createRoute(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.createRoute(req.body as CreateRouteInput);
    sendSuccess(res, { statusCode: 201, message: 'Bus route created', data });
  } catch (err) {
    next(err);
  }
}

export async function updateRoute(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.updateRoute(req.params.id, req.body as UpdateRouteInput);
    sendSuccess(res, { message: 'Bus route updated', data });
  } catch (err) {
    next(err);
  }
}

export async function listBuses(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.listBuses();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function listDrivers(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.listDrivers();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createBus(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.createBus(req.body as CreateBusInput);
    sendSuccess(res, { statusCode: 201, message: 'Bus created', data });
  } catch (err) {
    next(err);
  }
}

export async function updateBus(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.updateBus(req.params.id, req.body as UpdateBusInput);
    sendSuccess(res, { message: 'Bus updated', data });
  } catch (err) {
    next(err);
  }
}

export async function createSchedule(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.createSchedule(req.body as CreateScheduleInput);
    sendSuccess(res, { statusCode: 201, message: 'Schedule created', data });
  } catch (err) {
    next(err);
  }
}

export async function deleteSchedule(req: Request, res: Response, next: NextFunction) {
  try {
    await transportService.deleteSchedule(req.params.id);
    sendSuccess(res, { message: 'Schedule deleted' });
  } catch (err) {
    next(err);
  }
}

export async function subscribeRoute(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.subscribeRoute(
      req.user!,
      req.params.routeId,
      req.body as SubscribeRouteInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Subscribed to route', data });
  } catch (err) {
    next(err);
  }
}

export async function unsubscribeRoute(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.unsubscribeRoute(req.user!, req.params.routeId);
    sendSuccess(res, { message: 'Unsubscribed from route', data });
  } catch (err) {
    next(err);
  }
}

export async function listPasses(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.listPasses(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function applyPass(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.applyForPass(req.user!, req.body as ApplyPassInput);
    sendSuccess(res, { statusCode: 201, message: 'Bus pass application submitted', data });
  } catch (err) {
    next(err);
  }
}

export async function reviewPass(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.reviewPass(
      req.user!,
      req.params.id,
      req.body as ReviewPassInput,
    );
    sendSuccess(res, { message: 'Bus pass reviewed', data });
  } catch (err) {
    next(err);
  }
}

export async function cancelPass(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.cancelPass(req.user!, req.params.id);
    sendSuccess(res, { message: 'Bus pass cancelled', data });
  } catch (err) {
    next(err);
  }
}

export async function getPassQr(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.getPassQr(req.user!, req.params.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function listTrips(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.listTrips(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function startTrip(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.startTrip(req.user!, req.body as StartTripInput);
    sendSuccess(res, { statusCode: 201, message: 'Trip started', data });
  } catch (err) {
    next(err);
  }
}

export async function updateLocation(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.updateTripLocation(
      req.user!,
      req.params.tripId,
      req.body as UpdateLocationInput,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function endTrip(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.endTrip(req.user!, req.params.tripId);
    sendSuccess(res, { message: 'Trip ended', data });
  } catch (err) {
    next(err);
  }
}

export async function boardPassenger(req: Request, res: Response, next: NextFunction) {
  try {
    const { token } = req.body as BoardScanInput;
    const data = await transportService.boardPassenger(req.user!, req.params.tripId, token);
    sendSuccess(res, { message: 'Boarding recorded', data });
  } catch (err) {
    next(err);
  }
}

export async function sendAnnouncement(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.sendTransportAnnouncement(req.body as AnnouncementInput);
    sendSuccess(res, { message: 'Announcement sent', data });
  } catch (err) {
    next(err);
  }
}

export async function listIncidents(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.listIncidents(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createIncident(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.createIncident(req.user!, req.body as CreateIncidentInput);
    sendSuccess(res, { statusCode: 201, message: 'Incident reported', data });
  } catch (err) {
    next(err);
  }
}

export async function reviewIncident(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.reviewIncident(
      req.user!,
      req.params.id,
      req.body as ReviewIncidentInput,
    );
    sendSuccess(res, { message: 'Incident updated', data });
  } catch (err) {
    next(err);
  }
}

export async function getReportSummary(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await transportService.getTransportReportSummary();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function exportReportCsv(_req: Request, res: Response, next: NextFunction) {
  try {
    const csv = await transportService.exportTransportReportCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="transport-report.csv"');
    res.status(200).send(csv);
  } catch (err) {
    next(err);
  }
}
