import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import apiRouter from './modules/index.js';
import { swaggerSpec } from './config/swagger.js';
import { initSocket } from './config/socket.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { sendSuccess } from './utils/apiResponse.js';
import { startLibraryCron } from './modules/library/library.service.js';
import { startInterviewReminderCron } from './modules/interviews/interviews.service.js';
import { startMarketplaceExpiryCron } from './modules/marketplace/marketplace.service.js';
import { startCounsellingReminderCron } from './modules/counselling/counselling.service.js';
import { startExamReminderCron } from './modules/exams/exams.service.js';
import { startFeeReminderCron } from './modules/fees/fees.service.js';

const app = express();
const server = http.createServer(app);
const port = Number(process.env.PORT) || 4000;

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json());

app.get('/health', (_req, res) => {
  sendSuccess(res, { message: 'Campusly API is running', data: { status: 'ok' } });
});

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.use('/api/v1', apiRouter);

app.use(notFoundHandler);
app.use(errorHandler);

initSocket(server);
startLibraryCron();
startInterviewReminderCron();
startMarketplaceExpiryCron();
startCounsellingReminderCron();
startExamReminderCron();
startFeeReminderCron();

server.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
  console.log(`Swagger docs at http://localhost:${port}/api/docs`);
});
