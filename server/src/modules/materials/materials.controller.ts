import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as service from './materials.service.js';

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.listMaterials(
      req.user!,
      req.params.courseId as string,
      req.query as never,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.createMaterial(req.user!, req.body, req.file);
    sendSuccess(res, { statusCode: 201, message: 'Material created', data });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.updateMaterial(
      req.user!,
      req.params.id as string,
      req.body,
      req.file,
    );
    sendSuccess(res, { message: 'Material updated', data });
  } catch (err) {
    next(err);
  }
}

export async function reorder(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.reorderMaterials(
      req.user!,
      req.params.courseId as string,
      req.body.orderedIds,
    );
    sendSuccess(res, { message: 'Materials reordered', data });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.deleteMaterial(req.user!, req.params.id as string);
    sendSuccess(res, { message: 'Material deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function view(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.recordView(req.user!, req.params.id as string);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function download(req: Request, res: Response, next: NextFunction) {
  try {
    const meta = await service.getMaterialFile(req.user!, req.params.id as string);
    res.setHeader('Content-Type', meta.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(meta.fileName)}"`,
    );
    res.sendFile(meta.localPath);
  } catch (err) {
    next(err);
  }
}
