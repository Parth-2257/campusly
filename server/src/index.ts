import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import apiRouter from './modules/index.js';
import { prisma } from './config/db.js';
import { isRedisAvailable } from './config/redis.js';
import { swaggerSpec } from './config/swagger.js';
import { initSocket } from './config/socket.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { rateLimit } from './middleware/rateLimit.middleware.js';
import { sendError, sendSuccess } from './utils/apiResponse.js';
import { startLibraryCron } from './modules/library/library.service.js';
import { startInterviewReminderCron } from './modules/interviews/interviews.service.js';
import { startMarketplaceExpiryCron } from './modules/marketplace/marketplace.service.js';
import { startCounsellingReminderCron } from './modules/counselling/counselling.service.js';
import { startExamReminderCron } from './modules/exams/exams.service.js';
import { startFeeReminderCron } from './modules/fees/fees.service.js';
import { startSportsMaintenanceCron } from './modules/sports/sports.service.js';
import { startVisitorRetentionCron } from './modules/visitors/visitors.service.js';

const app = express();
const server = http.createServer(app);
const port = Number(process.env.PORT) || 4000;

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

initSocket(server);
startLibraryCron();
startInterviewReminderCron();
startMarketplaceExpiryCron();
startCounsellingReminderCron();
startExamReminderCron();
startFeeReminderCron();
startSportsMaintenanceCron();
startVisitorRetentionCron();

server.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
  console.log(`Swagger docs at http://localhost:${port}/api/docs`);
});
