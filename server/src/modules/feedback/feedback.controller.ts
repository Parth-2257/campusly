import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as service from './feedback.service.js';
import type {
  AddCommitteeMemberInput,
  CourseFeedbackStatsQuery,
  ListFeedbackQuery,
  SubmitCourseFeedbackInput,
  SubmitFeedbackInput,
  UpdateFeedbackInput,
} from './feedback.validation.js';

function getAuthUser(req: Request) {
  if (!req.user) throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  return req.user;
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

export async function getAccess(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.getReviewerAccess(getAuthUser(req));
    sendSuccess(res, { message: 'Feedback access fetched', data });
  } catch (err) {
    next(err);
  }
}

export async function submit(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.submitFeedback(
      getAuthUser(req),
      getClientIp(req),
      req.body as SubmitFeedbackInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Feedback submitted successfully', data });
  } catch (err) {
    next(err);
  }
}

export async function track(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.trackFeedbackByCode(req.params.trackingCode, getClientIp(req));
    sendSuccess(res, { message: 'Feedback status retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function listMine(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.listMyNamedFeedback(getAuthUser(req));
    sendSuccess(res, { message: 'Your named submissions retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.listFeedback(
      getAuthUser(req),
      req.query as unknown as ListFeedbackQuery,
    );
    sendSuccess(res, { message: 'Feedback list retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function getStats(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.getFeedbackStats(getAuthUser(req));
    sendSuccess(res, { message: 'Feedback statistics retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.getFeedbackById(getAuthUser(req), req.params.id);
    sendSuccess(res, { message: 'Feedback item retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.updateFeedback(
      getAuthUser(req),
      req.params.id,
      req.body as UpdateFeedbackInput,
    );
    sendSuccess(res, { message: 'Feedback updated', data });
  } catch (err) {
    next(err);
  }
}

export async function downloadPhoto(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const photo = await service.getFeedbackPhotoForDownload(getAuthUser(req), req.params.id);
    await sendStoredFile(res, { ...photo, inline: true });
  } catch (err) {
    next(err);
  }
}

export async function listReviewers(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.listAssignableReviewers(getAuthUser(req));
    sendSuccess(res, { message: 'Assignable reviewers retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function listCommittee(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.listCommitteeMembers();
    sendSuccess(res, { message: 'Committee members retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function addCommittee(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await service.addCommitteeMember(
      getAuthUser(req),
      req.body as AddCommitteeMemberInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Committee member added', data });
  } catch (err) {
    next(err);
  }
}

export async function removeCommittee(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.removeCommitteeMember(req.params.userId);
    sendSuccess(res, { message: 'Committee member removed', data });
  } catch (err) {
    next(err);
  }
}

export async function listEvaluableCourses(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const semesterLabel =
      typeof req.query.semesterLabel === 'string' ? req.query.semesterLabel : undefined;
    const data = await service.listEvaluableCourses(getAuthUser(req), semesterLabel);
    sendSuccess(res, { message: 'Evaluable courses retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function submitCourseFeedback(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.submitCourseFeedback(
      getAuthUser(req),
      getClientIp(req),
      req.body as SubmitCourseFeedbackInput,
    );
    sendSuccess(res, {
      statusCode: 201,
      message: 'Anonymous course feedback submitted',
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function listCourseSummaryCourses(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.listCourseFeedbackCoursesForViewer(getAuthUser(req));
    sendSuccess(res, { message: 'Courses retrieved', data });
  } catch (err) {
    next(err);
  }
}

export async function getCourseSummary(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const data = await service.getCourseFeedbackSummary(
      getAuthUser(req),
      req.params.courseId,
      req.query as unknown as CourseFeedbackStatsQuery,
    );
    sendSuccess(res, { message: 'Aggregated course feedback retrieved', data });
  } catch (err) {
    next(err);
  }
}
