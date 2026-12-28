import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as service from './coursehub.service.js';

export async function getOverview(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.getCourseHubOverview(req.user!, req.params.courseId as string);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createAnnouncement(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.createAnnouncement(
      req.user!,
      req.params.courseId as string,
      req.body,
    );
    sendSuccess(res, { statusCode: 201, message: 'Announcement posted', data });
  } catch (err) {
    next(err);
  }
}

export async function createQuestion(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.createQuestion(req.user!, req.params.courseId as string, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Question posted', data });
  } catch (err) {
    next(err);
  }
}

export async function createAnswer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.createAnswer(
      req.user!,
      req.params.questionId as string,
      req.body.body,
    );
    sendSuccess(res, { statusCode: 201, message: 'Answer posted', data });
  } catch (err) {
    next(err);
  }
}

export async function acceptAnswer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.acceptAnswer(
      req.user!,
      req.params.questionId as string,
      req.params.answerId as string,
    );
    sendSuccess(res, { message: 'Answer accepted', data });
  } catch (err) {
    next(err);
  }
}

export async function reportQuestion(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.reportQuestion(
      req.user!,
      req.params.questionId as string,
      req.body.reason,
    );
    sendSuccess(res, { statusCode: 201, message: 'Question reported', data });
  } catch (err) {
    next(err);
  }
}

export async function moderateQuestion(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.moderateQuestion(
      req.user!,
      req.params.questionId as string,
      req.body.isHidden,
    );
    sendSuccess(res, { message: 'Moderation updated', data });
  } catch (err) {
    next(err);
  }
}

export async function studentProgress(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.getStudentProgress(req.user!, req.params.courseId as string);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function teacherAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.getTeacherAnalytics(req.user!, req.params.courseId as string);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}
