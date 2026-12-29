import 'dotenv/config';
import http from 'node:http';
import { createApp } from './app.js';
import { initSocket } from './config/socket.js';
import { startLibraryCron } from './modules/library/library.service.js';
import { startInterviewReminderCron } from './modules/interviews/interviews.service.js';
import { startMarketplaceExpiryCron } from './modules/marketplace/marketplace.service.js';
import { startCounsellingReminderCron } from './modules/counselling/counselling.service.js';
import { startExamReminderCron } from './modules/exams/exams.service.js';
import { startFeeReminderCron } from './modules/fees/fees.service.js';
import { startSportsMaintenanceCron } from './modules/sports/sports.service.js';
import { startVisitorRetentionCron } from './modules/visitors/visitors.service.js';

const app = createApp();
const server = http.createServer(app);
const port = Number(process.env.PORT) || 4000;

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
