import 'dotenv/config';
import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import apiRouter from './modules/index.js';
import { prisma } from './config/db.js';
import { isRedisAvailable } from './config/redis.js';
import { swaggerSpec } from './config/swagger.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { rateLimit } from './middleware/rateLimit.middleware.js';
import { sendError, sendSuccess } from './utils/apiResponse.js';

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', 1);

  const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        },
      },
    }),
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        const normalized = origin.replace(/\/$/, '');
        if (allowedOrigins.includes(normalized)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin not allowed by CORS: ${origin}`));
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '2mb' }));

  app.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      sendSuccess(res, {
        message: 'Campusly API is running',
        data: {
          status: 'ok',
          database: 'connected',
          redis: isRedisAvailable() ? 'connected' : 'fallback',
          uptimeSeconds: Math.round(process.uptime()),
        },
      });
    } catch {
      sendError(res, 503, 'Database unavailable', 'SERVICE_UNAVAILABLE', {
        status: 'degraded',
        database: 'disconnected',
        redis: isRedisAvailable() ? 'connected' : 'fallback',
      });
    }
  });

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

  const globalApiRateLimit = rateLimit({
    prefix: 'api:global',
    limit: 600,
    windowSeconds: 60,
  });
  app.use('/api/v1', globalApiRateLimit, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
