import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as service from './marketplace.service.js';
import type { ListListingsQuery } from './marketplace.validation.js';

export function getMeta(_req: Request, res: Response): void {
  sendSuccess(res, { message: 'Marketplace metadata', data: service.getMeta() });
}

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.listListings(req.user!, req.query as unknown as ListListingsQuery);
    sendSuccess(res, { message: 'Listings retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.getListingById(req.user!, req.params.id);
    sendSuccess(res, { message: 'Listing retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function getPhoto(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const photo = await service.getListingPhoto(req.user!, req.params.id, req.params.photoId);
    await sendStoredFile(res, {
      url: photo.url,
      name: photo.name,
      mimeType: photo.mimeType,
      inline: true,
    });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const files = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
    const data = await service.createListing(req.user!, req.body, files);
    sendSuccess(res, { statusCode: 201, message: 'Listing created', data });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.updateListing(req.user!, req.params.id, req.body);
    sendSuccess(res, { message: 'Listing updated', data });
  } catch (err) {
    next(err);
  }
}

export async function hide(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.hideListing(
      req.user!,
      req.params.id,
      req.body.hidden,
      req.body.reason,
    );
    sendSuccess(res, {
      message: req.body.hidden ? 'Listing hidden' : 'Listing restored',
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.deleteListing(req.user!, req.params.id);
    sendSuccess(res, { message: 'Listing deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function submitInterest(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.submitInterest(req.user!, req.params.id, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Interest request sent', data });
  } catch (err) {
    next(err);
  }
}

export async function listInterests(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.listInterestsForListing(req.user!, req.params.id);
    sendSuccess(res, { message: 'Interest requests retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function updateInterest(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.updateInterest(
      req.user!,
      req.params.id,
      req.params.interestId,
      req.body,
    );
    sendSuccess(res, { message: 'Interest request updated', data });
  } catch (err) {
    next(err);
  }
}

export async function listSaved(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.listSavedItems(req.user!);
    sendSuccess(res, { message: 'Saved items retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function save(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.saveListing(req.user!, req.params.id);
    sendSuccess(res, { message: 'Listing saved', data });
  } catch (err) {
    next(err);
  }
}

export async function unsave(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.unsaveListing(req.user!, req.params.id);
    sendSuccess(res, { message: 'Listing removed from saved', data });
  } catch (err) {
    next(err);
  }
}

export async function rate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.rateSeller(req.user!, req.params.id, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Seller rated', data });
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

export async function listBans(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.listBans(req.user!);
    sendSuccess(res, { message: 'Bans retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function banUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.banUser(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'User banned from marketplace', data });
  } catch (err) {
    next(err);
  }
}

export async function unbanUser(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.unbanUser(req.user!, req.params.userId);
    sendSuccess(res, { message: 'User unbanned from marketplace', data });
  } catch (err) {
    next(err);
  }
}
