import type { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as visitorsService from './visitors.service.js';
import type {
  CreateBlacklistInput,
  CreateVisitorInput,
  GateActionInput,
  ListVisitorsQuery,
  ReviewVisitorInput,
  VerifyVisitorInput,
  WalkInVisitorInput,
} from './visitors.validation.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await visitorsService.listVisitors(
      req.user!,
      req.query as unknown as ListVisitorsQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function exportCsv(req: Request, res: Response, next: NextFunction) {
  try {
    const csv = await visitorsService.exportVisitorsCsv(
      req.user!,
      req.query as unknown as ListVisitorsQuery,
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="visitors-report.csv"');
    res.status(200).send(csv);
  } catch (err) {
    next(err);
  }
}

export async function createPreRegistered(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await visitorsService.createPreRegisteredVisitor(
      req.user!,
      req.body as CreateVisitorInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Visitor registered', data });
  } catch (err) {
    next(err);
  }
}

export async function createWalkIn(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await visitorsService.createWalkInVisitor(
      req.user!,
      req.body as WalkInVisitorInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Walk-in visitor logged; host notified', data });
  } catch (err) {
    next(err);
  }
}

export async function hostReview(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await visitorsService.hostReviewVisitor(
      req.user!,
      req.params.id,
      req.body as ReviewVisitorInput,
    );
    sendSuccess(res, { message: 'Visitor request reviewed', data });
  } catch (err) {
    next(err);
  }
}

export async function wardenReview(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await visitorsService.wardenReviewVisitor(
      req.user!,
      req.params.id,
      req.body as ReviewVisitorInput,
    );
    sendSuccess(res, { message: 'Hostel visitor reviewed', data });
  } catch (err) {
    next(err);
  }
}

export async function getQr(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await visitorsService.getVisitorQr(req.user!, req.params.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function verify(req: Request, res: Response, next: NextFunction) {
  try {
    const { codeOrToken } = req.body as VerifyVisitorInput;
    const data = await visitorsService.verifyVisitorCodeOrToken(req.user!, codeOrToken);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function checkIn(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await visitorsService.checkInVisitor(
      req.user!,
      req.params.id,
      req.body as GateActionInput,
    );
    sendSuccess(res, { message: 'Visitor checked in', data });
  } catch (err) {
    next(err);
  }
}

export async function checkOut(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await visitorsService.checkOutVisitor(
      req.user!,
      req.params.id,
      req.body as GateActionInput,
    );
    sendSuccess(res, { message: 'Visitor checked out', data });
  } catch (err) {
    next(err);
  }
}

export async function listBlacklist(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await visitorsService.listBlacklist();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function addBlacklist(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await visitorsService.addToBlacklist(
      req.user!,
      req.body as CreateBlacklistInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Added to visitor blacklist', data });
  } catch (err) {
    next(err);
  }
}

export async function removeBlacklist(req: Request, res: Response, next: NextFunction) {
  try {
    await visitorsService.removeFromBlacklist(req.params.id);
    sendSuccess(res, { message: 'Removed from blacklist' });
  } catch (err) {
    next(err);
  }
}

export async function runCleanup(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await visitorsService.runVisitorRetentionCleanup();
    sendSuccess(res, { message: 'Retention cleanup completed', data });
  } catch (err) {
    next(err);
  }
}
