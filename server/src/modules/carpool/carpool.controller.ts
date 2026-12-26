import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as service from './carpool.service.js';
import type { ListRidesQuery } from './carpool.validation.js';

export function getMeta(_req: Request, res: Response): void {
  sendSuccess(res, { message: 'Carpool metadata', data: service.getMeta() });
}

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.listRides(req.user!, req.query as unknown as ListRidesQuery);
    sendSuccess(res, { message: 'Rides retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function myRides(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.getMyRides(req.user!);
    sendSuccess(res, { message: 'My rides retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.getRideById(req.user!, req.params.id);
    sendSuccess(res, { message: 'Ride retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.createRide(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Ride posted', data });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.updateRide(req.user!, req.params.id, req.body);
    sendSuccess(res, { message: 'Ride updated', data });
  } catch (err) {
    next(err);
  }
}

export async function requestSeats(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.requestSeats(req.user!, req.params.id, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Seat request submitted', data });
  } catch (err) {
    next(err);
  }
}

export async function updateRequestStatus(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.updateRequestStatus(
      req.user!,
      req.params.id,
      req.params.requestId,
      req.body,
    );
    sendSuccess(res, { message: 'Seat request updated', data });
  } catch (err) {
    next(err);
  }
}

export async function rate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.rateParticipant(req.user!, req.params.id, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Rating submitted', data });
  } catch (err) {
    next(err);
  }
}

export async function createReport(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.createReport(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Report submitted', data });
  } catch (err) {
    next(err);
  }
}

export async function listReports(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.listReports(req.user!);
    sendSuccess(res, { message: 'Reports retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function resolveReport(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.resolveReport(req.user!, req.params.reportId, req.body);
    sendSuccess(res, { message: 'Report updated', data });
  } catch (err) {
    next(err);
  }
}

export async function listBlocks(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.listBlocks(req.user!);
    sendSuccess(res, { message: 'Blocked users retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function blockUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.blockUser(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'User blocked', data });
  } catch (err) {
    next(err);
  }
}

export async function unblockUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.unblockUser(req.user!, req.params.userId);
    sendSuccess(res, { message: 'User unblocked', data });
  } catch (err) {
    next(err);
  }
}
