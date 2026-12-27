import type { NextFunction, Request, Response } from 'express';
import { OutpassStatus } from '@prisma/client';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as service from './outpass.service.js';

export async function createOutpass(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await service.requestOutpass(req.user!.id, req.body);
    sendSuccess(res, {
      statusCode: 201,
      message: result.autoRejected
        ? 'Outpass auto-rejected: overlaps with an existing active outpass'
        : 'Outpass request submitted',
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function listOutpasses(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      data: await service.listOutpasses(req.user!, {
        hostelId: req.query.hostelId as string | undefined,
        status: req.query.status as OutpassStatus | undefined,
        lateOnly: req.query.lateOnly === 'true',
        outToday: req.query.outToday === 'true',
      }),
    });
  } catch (err) {
    next(err);
  }
}

export async function reviewOutpass(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: `Outpass ${req.body.status.toLowerCase()}`,
      data: await service.reviewOutpass(
        req.user!,
        req.params.id as string,
        req.body.status,
        req.body.reviewReason,
      ),
    });
  } catch (err) {
    next(err);
  }
}

export async function getQrPass(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, { data: await service.getOutpassQr(req.user!, req.params.id as string) });
  } catch (err) {
    next(err);
  }
}

export async function verifyQrPass(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, { data: await service.verifyOutpassQr(req.body.token) });
  } catch (err) {
    next(err);
  }
}

export async function scanQrPass(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: `${req.body.direction} logged`,
      data: await service.scanOutpass(req.user!, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function parentConfirm(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Parent response recorded',
      data: await service.confirmParentOutpass(req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function getSummary(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, { data: await service.getWardenOutpassSummary(req.user!) });
  } catch (err) {
    next(err);
  }
}

export async function exportCsv(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await service.exportOutpassesCsv(
      req.user!,
      req.query.hostelId as string | undefined,
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.csv);
  } catch (err) {
    next(err);
  }
}
