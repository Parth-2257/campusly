import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as service from './mess.service.js';

export async function getMenu(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      data: await service.getMenu(req.user!, req.query.hostelId as string | undefined),
    });
  } catch (err) {
    next(err);
  }
}

export async function upsertMenu(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Mess menu updated',
      data: await service.upsertMenu(req.user!, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function skipMeal(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Meal marked as skipped',
      data: await service.skipMeal(req.user!, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function cancelSkip(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Meal skip cancelled',
      data: await service.cancelMealSkip(req.user!, req.params.id as string),
    });
  } catch (err) {
    next(err);
  }
}

export async function getMySkips(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, { data: await service.getMySkips(req.user!) });
  } catch (err) {
    next(err);
  }
}

export async function getExpectedCounts(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      data: await service.getExpectedCounts(
        req.user!,
        req.query.hostelId as string | undefined,
        req.query.date as string | undefined,
      ),
    });
  } catch (err) {
    next(err);
  }
}

export async function rateMeal(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Meal rating saved',
      data: await service.rateMeal(req.user!, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function getFeedbackSummary(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      data: await service.getFeedbackSummary(req.user!, req.query.hostelId as string | undefined),
    });
  } catch (err) {
    next(err);
  }
}

export async function reportIssue(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Food quality issue reported',
      data: await service.reportFoodIssue(req.user!, req.body, req.file),
    });
  } catch (err) {
    next(err);
  }
}

export async function listIssues(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      data: await service.listFoodIssues(req.user!, req.query.hostelId as string | undefined),
    });
  } catch (err) {
    next(err);
  }
}

export async function getIssuePhoto(req: Request, res: Response, next: NextFunction) {
  try {
    const file = await service.getFoodIssuePhoto(req.user!, req.params.id as string);
    await sendStoredFile(res, { ...file, inline: true });
  } catch (err) {
    next(err);
  }
}

export async function updateIssue(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Issue updated',
      data: await service.updateFoodIssue(req.user!, req.params.id as string, req.body),
    });
  } catch (err) {
    next(err);
  }
}
