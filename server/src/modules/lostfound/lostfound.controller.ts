import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as lostFoundService from './lostfound.service.js';
import type {
  CreateClaimInput,
  CreateLostFoundInput,
  ListLostFoundQuery,
  ReportLostFoundInput,
  ResolveLostFoundReportInput,
  ReviewClaimInput,
  UpdateLostFoundInput,
} from './lostfound.validation.js';

export async function getMeta(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lostFoundService.getLostFoundMeta();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lostFoundService.listLostFoundItems(
      req.user!,
      req.query as unknown as ListLostFoundQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lostFoundService.getLostFoundDetail(req.user!, req.params.id as string);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getPhoto(req: Request, res: Response, next: NextFunction) {
  try {
    const file = await lostFoundService.getLostFoundPhoto(
      req.params.id as string,
      req.params.photoId as string,
    );
    await sendStoredFile(res, { ...file, inline: true });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const files = Array.isArray(req.files) ? req.files : [];
    const data = await lostFoundService.createLostFoundItem(
      req.user!,
      req.body as CreateLostFoundInput,
      files,
    );
    sendSuccess(res, { statusCode: 201, message: 'Post published', data });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lostFoundService.updateLostFoundItem(
      req.user!,
      req.params.id as string,
      req.body as UpdateLostFoundInput,
    );
    sendSuccess(res, { message: 'Post updated', data });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lostFoundService.deleteLostFoundItem(req.user!, req.params.id as string);
    sendSuccess(res, { message: 'Post deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function submitClaim(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lostFoundService.submitClaim(
      req.user!,
      req.params.id as string,
      req.body as CreateClaimInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Claim request sent', data });
  } catch (err) {
    next(err);
  }
}

export async function listClaims(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lostFoundService.listItemClaims(req.user!, req.params.id as string);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function listMyClaims(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lostFoundService.listMyClaims(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function reviewClaim(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lostFoundService.reviewClaim(
      req.user!,
      req.params.id as string,
      req.params.claimId as string,
      req.body as ReviewClaimInput,
    );
    sendSuccess(res, { message: 'Claim reviewed', data });
  } catch (err) {
    next(err);
  }
}

export async function report(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lostFoundService.reportLostFoundItem(
      req.user!,
      req.params.id as string,
      req.body as ReportLostFoundInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Report submitted', data });
  } catch (err) {
    next(err);
  }
}

export async function listReports(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lostFoundService.listLostFoundReports();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function resolveReport(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lostFoundService.resolveLostFoundReport(
      req.params.reportId as string,
      req.body as ResolveLostFoundReportInput,
    );
    sendSuccess(res, { message: 'Report updated', data });
  } catch (err) {
    next(err);
  }
}
