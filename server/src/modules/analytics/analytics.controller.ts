import type { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as analyticsService from './analytics.service.js';
import type { AnalyticsQuery, AnalyticsReportKey } from './analytics.validation.js';

export async function getOverview(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await analyticsService.getAnalyticsOverview(
      req.user!,
      req.query as unknown as AnalyticsQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function exportCsv(req: Request, res: Response, next: NextFunction) {
  try {
    const { filename, csv } = await analyticsService.exportAnalyticsCsv(
      req.user!,
      req.params.report as AnalyticsReportKey,
      req.query as unknown as AnalyticsQuery,
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csv);
  } catch (err) {
    next(err);
  }
}
