import type { Request, Response, NextFunction } from 'express';
import { checkRateLimit } from '../config/redis.js';
import { AppError } from '../utils/AppError.js';

export interface RateLimitOptions {
  prefix: string;
  limit: number;
  windowSeconds: number;
  keyBy?: 'ip' | 'userOrIp';
  message?: string;
}

export function rateLimit(options: RateLimitOptions) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (
      (process.env.NODE_ENV === 'test' || process.env.VITEST) &&
      process.env.ENABLE_RATE_LIMIT_IN_TEST !== 'true'
    ) {
      next();
      return;
    }

    const identifier =
      options.keyBy === 'userOrIp' && req.user?.id
        ? `u:${req.user.id}`
        : `ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;

    const result = await checkRateLimit(
      `${options.prefix}:${identifier}`,
      options.limit,
      options.windowSeconds,
    );

    res.setHeader('X-RateLimit-Limit', String(options.limit));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));

    if (!result.allowed) {
      next(
        new AppError(
          options.message || 'Too many requests. Please try again shortly.',
          429,
          'RATE_LIMIT_EXCEEDED',
        ),
      );
      return;
    }

    next();
  };
}
