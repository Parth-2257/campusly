import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as service from './idcard.service.js';
import type {
  ListCardsQuery,
  RegenerateCardInput,
  RevokeCardInput,
  UpdateValidityInput,
} from './idcard.validation.js';

export async function verifyPublic(req: Request, res: Response, next: NextFunction) {
  try {
    const token = String(req.query.token ?? '');
    const data = await service.verifyPublicIdToken(token);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getMyCard(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.getMyDigitalIdCard(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function downloadMyCardPdf(req: Request, res: Response, next: NextFunction) {
  try {
    const { buffer, filename } = await service.generateMyIdCardPdf(req.user!);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function listCards(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.listAllIdCards(req.user!, req.query as unknown as ListCardsQuery);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function revokeCard(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.revokeIdCard(req.user!, req.params.id, req.body as RevokeCardInput);
    sendSuccess(res, { message: 'Digital ID card revoked', data });
  } catch (err) {
    next(err);
  }
}

export async function regenerateCard(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.regenerateIdCard(
      req.user!,
      req.params.userId,
      req.body as RegenerateCardInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Digital ID card regenerated', data });
  } catch (err) {
    next(err);
  }
}

export async function updateValidity(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.updateIdCardValidity(
      req.user!,
      req.params.id,
      req.body as UpdateValidityInput,
    );
    sendSuccess(res, { message: 'Card validity updated', data });
  } catch (err) {
    next(err);
  }
}
