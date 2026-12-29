import 'dotenv/config';
import http from 'node:http';
import { createApp, setShuttingDown } from './app.js';
import { prisma } from './config/db.js';
import { validateEnv } from './config/env.js';
import { logger } from './config/logger.js';
import { closeRedis } from './config/redis.js';
import { flushSentry, initSentry } from './config/sentry.js';
import { closeSocket, initSocket } from './config/socket.js';
import { startLibraryCron } from './modules/library/library.service.js';
import { startInterviewReminderCron } from './modules/interviews/interviews.service.js';
import { startMarketplaceExpiryCron } from './modules/marketplace/marketplace.service.js';
import { startCounsellingReminderCron } from './modules/counselling/counselling.service.js';
import { startExamReminderCron } from './modules/exams/exams.service.js';
import { startFeeReminderCron } from './modules/fees/fees.service.js';
import { startSportsMaintenanceCron } from './modules/sports/sports.service.js';
import { startVisitorRetentionCron } from './modules/visitors/visitors.service.js';
import { stopAllScheduledJobs } from './utils/jobRunner.util.js';

const env = validateEnv();
initSentry();

const app = createApp();
const server = http.createServer(app);
const port = env.PORT;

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
  logger.info({ port, nodeEnv: env.NODE_ENV }, 'Campusly server listening');
});

let shutdownStarted = false;

async function shutdown(signal: string): Promise<void> {
  if (shutdownStarted) return;
  shutdownStarted = true;
  setShuttingDown(true);

  logger.info({ signal }, 'Graceful shutdown started');

  const forceTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out; forcing exit');
    process.exit(1);
  }, 10_000);
  forceTimer.unref();

  try {
    stopAllScheduledJobs();
    await closeSocket();
    if (server.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
    await prisma.$disconnect();
    await closeRedis();
    await flushSentry();
    clearTimeout(forceTimer);
    logger.info('Graceful shutdown completed');
    process.exit(0);
  } catch (err) {
    clearTimeout(forceTimer);
    logger.error({ err }, 'Error during graceful shutdown');
    process.exit(1);
  }
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
