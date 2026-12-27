import type { NextFunction, Request, Response } from 'express';
import { ComplaintCategory, ComplaintPriority, ComplaintStatus } from '@prisma/client';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as service from './hostelcomplaints.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      data: await service.listComplaints(req.user!, {
        hostelId: req.query.hostelId as string | undefined,
        status: req.query.status as ComplaintStatus | undefined,
        category: req.query.category as ComplaintCategory | undefined,
        priority: req.query.priority as ComplaintPriority | undefined,
      }),
    });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const files = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
    sendSuccess(res, {
      statusCode: 201,
      message: 'Complaint submitted',
      data: await service.createComplaint(req.user!, req.body, files),
    });
  } catch (err) {
    next(err);
  }
}

export async function getPhoto(req: Request, res: Response, next: NextFunction) {
  try {
    const file = await service.getComplaintPhoto(
      req.user!,
      req.params.id as string,
      Number(req.params.index),
    );
    await sendStoredFile(res, { ...file, inline: true });
  } catch (err) {
    next(err);
  }
}

export async function assign(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Complaint assigned',
      data: await service.assignComplaint(req.user!, req.params.id as string, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateStatus(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Complaint status updated',
      data: await service.updateStatus(req.user!, req.params.id as string, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function confirm(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Resolution confirmed and closed',
      data: await service.confirmResolution(req.user!, req.params.id as string, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function reopen(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Complaint reopened',
      data: await service.reopenComplaint(req.user!, req.params.id as string, req.body.reason),
    });
  } catch (err) {
    next(err);
  }
}

export async function comment(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Comment added',
      data: await service.addComment(req.user!, req.params.id as string, req.body.content),
    });
  } catch (err) {
    next(err);
  }
}

export async function getSla(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, { data: await service.getSlaStats(req.user!) });
  } catch (err) {
    next(err);
  }
}
