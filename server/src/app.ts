import 'dotenv/config';
import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import apiRouter from './modules/index.js';
import { prisma } from './config/db.js';
import { getRuntimeConfig } from './config/env.js';
import {
  ensureMetricsInitialized,
  metricsHandler,
  protectMetricsEndpoint,
} from './config/metrics.js';
import { getRedisClient, pingRedis } from './config/redis.js';
import { swaggerSpec } from './config/swagger.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { rateLimit } from './middleware/rateLimit.middleware.js';
import { requestLoggerMiddleware } from './middleware/requestLogger.middleware.js';
import { sendError, sendSuccess } from './utils/apiResponse.js';

let shuttingDown = false;

export function setShuttingDown(value: boolean): void {
  shuttingDown = value;
}

export function isShuttingDown(): boolean {
  return shuttingDown;
}

export function createApp(): Express {
  const app = express();
  const runtime = getRuntimeConfig();

  ensureMetricsInitialized();

  app.set('trust proxy', 1);
  app.use(requestLoggerMiddleware);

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
        if (runtime.corsOrigins.includes(normalized)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin not allowed by CORS: ${origin}`));
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '2mb' }));

  // Liveness probe: confirms the Node.js HTTP process is responsive
  app.get('/health', (_req, res) => {
    sendSuccess(res, {
      message: 'Campusly API is alive',
      data: {
        status: 'ok',
        uptimeSeconds: Math.round(process.uptime()),
      },
    });
  });

  // Readiness probe: confirms PostgreSQL (and Redis when required) are reachable
  app.get('/ready', async (_req, res) => {
    if (shuttingDown) {
      sendError(res, 503, 'Server is shutting down', 'SERVICE_UNAVAILABLE', {
        status: 'shutting_down',
      });
      return;
    }

    let dbOk = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }

    const redisClient = getRedisClient();
    const redisOk = redisClient ? await pingRedis() : false;
    const redisStatus = redisOk ? 'connected' : runtime.redisRequired ? 'disconnected' : 'fallback';
    const ready = dbOk && (!runtime.redisRequired || redisOk);

    if (!ready) {
      sendError(res, 503, 'Service dependencies not ready', 'SERVICE_UNAVAILABLE', {
        status: 'degraded',
        database: dbOk ? 'connected' : 'disconnected',
        redis: redisStatus,
      });
      return;
    }

    sendSuccess(res, {
      message: 'Campusly API is ready',
      data: {
        status: 'ready',
        database: 'connected',
        redis: redisStatus,
        uptimeSeconds: Math.round(process.uptime()),
      },
    });
  });

  app.get('/metrics', protectMetricsEndpoint, (req, res, next) => {
    void metricsHandler(req, res).catch(next);
  });

  if (!runtime.isProduction || process.env.ENABLE_SWAGGER_IN_PROD === 'true') {
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  }

  const globalApiRateLimit = rateLimit({
    prefix: 'api:global',
    limit: runtime.rateLimits.globalMax,
    windowSeconds: runtime.rateLimits.globalWindowSeconds,
  });
  app.use('/api/v1', globalApiRateLimit, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
