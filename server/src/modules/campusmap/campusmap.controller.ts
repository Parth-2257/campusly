import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as service from './campusmap.service.js';
import type {
  CreatePlaceInput,
  ListPlacesQuery,
  UpdatePlaceInput,
} from './campusmap.validation.js';

function getAuthUser(req: Request) {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  return req.user;
}

export async function getMeta(_req: Request, res: Response): Promise<void> {
  sendSuccess(res, {
    message: 'Campus map config retrieved',
    data: service.getDefaultMapConfig(),
  });
}

export async function listPlaces(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.listPlaces(req.user, req.query as unknown as ListPlacesQuery);
    sendSuccess(res, { message: 'Campus places retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function getPlace(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.getPlaceById(req.params.id);
    sendSuccess(res, { message: 'Campus place retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function getPhoto(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const photo = await service.getPlacePhoto(req.params.id);
    await sendStoredFile(res, { ...photo, inline: true });
  } catch (err) {
    next(err);
  }
}

export async function createPlace(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.createPlace(
      getAuthUser(req),
      req.body as CreatePlaceInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Campus place added', data });
  } catch (err) {
    next(err);
  }
}

export async function updatePlace(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.updatePlace(
      getAuthUser(req),
      req.params.id,
      req.body as UpdatePlaceInput,
      req.file,
    );
    sendSuccess(res, { message: 'Campus place updated', data });
  } catch (err) {
    next(err);
  }
}

export async function deletePlace(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.deletePlace(getAuthUser(req), req.params.id);
    sendSuccess(res, { message: 'Campus place deleted', data });
  } catch (err) {
    next(err);
  }
}
