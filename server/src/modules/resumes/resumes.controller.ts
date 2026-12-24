import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as resumesService from './resumes.service.js';
import type { CreateResumeInput, UpdateResumeInput } from './resumes.validation.js';

export async function getPrefill(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await resumesService.getResumePrefill(req.user!.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await resumesService.listMyResumes(req.user!.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await resumesService.getResumeById(req.user!, req.params.id as string);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await resumesService.createResume(req.user!.id, req.body as CreateResumeInput);
    sendSuccess(res, { statusCode: 201, message: 'Resume created', data });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await resumesService.updateResume(
      req.user!.id,
      req.params.id as string,
      req.body as UpdateResumeInput,
    );
    sendSuccess(res, { message: 'Resume saved', data });
  } catch (err) {
    next(err);
  }
}

export async function duplicate(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await resumesService.duplicateResume(req.user!.id, req.params.id as string);
    sendSuccess(res, { statusCode: 201, message: 'Resume duplicated', data });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await resumesService.deleteResume(req.user!.id, req.params.id as string);
    sendSuccess(res, { message: 'Resume deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function getScore(req: Request, res: Response, next: NextFunction) {
  try {
    const resume = await resumesService.getResumeById(req.user!, req.params.id as string);
    sendSuccess(res, { data: resume.score });
  } catch (err) {
    next(err);
  }
}
