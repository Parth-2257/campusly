import type { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { captureException } from '../config/sentry.js';
import { AppError } from '../utils/AppError.js';
import { sendError } from '../utils/apiResponse.js';

export function notFoundHandler(req: Request, res: Response): void {
  sendError(res, 404, `Route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND');
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error(
        {
          err,
          requestId: req.requestId,
          method: req.method,
          path: req.originalUrl,
          code: err.code,
        },
        err.message,
      );
      captureException(err, {
        requestId: req.requestId,
        method: req.method,
        path: req.originalUrl,
        code: err.code,
      });
    }
    const message =
      process.env.NODE_ENV === 'production' && err.statusCode >= 500
        ? 'Internal server error'
        : err.message;
    sendError(
      res,
      err.statusCode,
      message,
      err.code,
      process.env.NODE_ENV === 'production' && err.statusCode >= 500 ? undefined : err.details,
    );
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    sendError(res, 400, 'Validation failed', 'VALIDATION_ERROR', details);
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    sendError(res, 400, 'Malformed JSON request body', 'INVALID_JSON');
    return;
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    'type' in err &&
    (err as { type?: string }).type === 'entity.too.large'
  ) {
    sendError(res, 413, 'Request payload is too large', 'PAYLOAD_TOO_LARGE');
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      sendError(res, 409, 'A record with this unique value already exists', 'CONFLICT');
      return;
    }
    if (err.code === 'P2003') {
      sendError(res, 400, 'Referenced record does not exist', 'INVALID_REFERENCE');
      return;
    }
    if (err.code === 'P2025') {
      sendError(res, 404, 'Requested record not found', 'NOT_FOUND');
      return;
    }
  }

  logger.error(
    {
      err,
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
    },
    'Unhandled error',
  );
  captureException(err, {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
  });

  // Never leak internal error details or stack traces in responses
  sendError(res, 500, 'Internal server error', 'INTERNAL_ERROR');
}
