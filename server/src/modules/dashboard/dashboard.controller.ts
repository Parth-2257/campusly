import type { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as dashboardService from './dashboard.service.js';

export async function getPreferences(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await dashboardService.getPreferences(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function updatePreferences(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await dashboardService.updatePreferences(req.user!, req.body);
    sendSuccess(res, { message: 'Preferences updated', data });
  } catch (err) {
    next(err);
  }
}

export async function search(req: Request, res: Response, next: NextFunction) {
  try {
    const q = String(req.query.q || '');
    const data = await dashboardService.globalSearch(q);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getSummary(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await dashboardService.getDashboardSummary(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}
