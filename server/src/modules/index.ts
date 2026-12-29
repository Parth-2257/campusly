import { Router } from 'express';
import { getRuntimeConfig } from '../config/env.js';
import { rateLimit } from '../middleware/rateLimit.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import * as usersController from './users/users.controller.js';
import { devSessionSchema } from './users/users.validation.js';
import timetableRouter from './timetable/timetable.routes.js';
import attendanceRouter from './attendance/attendance.routes.js';
import usersRouter from './users/users.routes.js';
import adminRouter from './admin/admin.routes.js';
import assignmentsRouter from './assignments/assignments.routes.js';
import materialsRouter from './materials/materials.routes.js';
import coursehubRouter from './coursehub/coursehub.routes.js';
import notesRouter from './notes/notes.routes.js';
import doubtsRouter from './doubts/doubts.routes.js';
import clubsRouter from './clubs/clubs.routes.js';
import eventsRouter from './events/events.routes.js';
import lostFoundRouter from './lostfound/lostfound.routes.js';
import canteenRouter from './canteen/canteen.routes.js';
import notificationsRouter from './notifications/notifications.routes.js';
import chatRouter from './chat/chat.routes.js';
import libraryRouter from './library/library.routes.js';
import hostelRouter from './hostel/hostel.routes.js';
import outpassRouter from './outpass/outpass.routes.js';
import hostelComplaintsRouter from './hostelcomplaints/hostelcomplaints.routes.js';
import messRouter from './mess/mess.routes.js';
import placementsRouter from './placements/placements.routes.js';
import resumesRouter from './resumes/resumes.routes.js';
import interviewsRouter from './interviews/interviews.routes.js';
import alumniRouter from './alumni/alumni.routes.js';
import marketplaceRouter from './marketplace/marketplace.routes.js';
import carpoolRouter from './carpool/carpool.routes.js';
import feedbackRouter from './feedback/feedback.routes.js';
import counsellingRouter from './counselling/counselling.routes.js';
import campusmapRouter from './campusmap/campusmap.routes.js';
import examsRouter from './exams/exams.routes.js';
import feesRouter from './fees/fees.routes.js';
import idcardRouter from './idcard/idcard.routes.js';
import chatbotRouter from './chatbot/chatbot.routes.js';
import analyticsRouter from './analytics/analytics.routes.js';
import dashboardRouter from './dashboard/dashboard.routes.js';
import forumRouter from './forum/forum.routes.js';
import studygroupsRouter from './studygroups/studygroups.routes.js';
import peernotesRouter from './peernotes/peernotes.routes.js';
import sportsRouter from './sports/sports.routes.js';
import tournamentsRouter from './tournaments/tournaments.routes.js';
import gymRouter from './gym/gym.routes.js';
import healthRouter from './health/health.routes.js';
import transportRouter from './transport/transport.routes.js';
import visitorsRouter from './visitors/visitors.routes.js';
import gateRouter from './gate/gate.routes.js';

const router = Router();

const runtimeConfig = getRuntimeConfig();

const authLoginRateLimit = rateLimit({
  prefix: 'auth:login',
  limit: runtimeConfig.rateLimits.authMax,
  windowSeconds: runtimeConfig.rateLimits.authWindowSeconds,
  message: 'Too many login attempts. Please try again in 15 minutes.',
});

router.post(
  '/auth/login',
  authLoginRateLimit,
  validate({ body: devSessionSchema }),
  usersController.createDevSession,
);

router.use('/timetable', timetableRouter);
router.use('/attendance', attendanceRouter);
router.use('/users', usersRouter);
router.use('/admin', adminRouter);
router.use('/assignments', assignmentsRouter);
router.use('/materials', materialsRouter);
router.use('/coursehub', coursehubRouter);
router.use('/notes', notesRouter);
router.use('/doubts', doubtsRouter);
router.use('/clubs', clubsRouter);
router.use('/events', eventsRouter);
router.use('/lostfound', lostFoundRouter);
router.use('/canteen', canteenRouter);
router.use('/notifications', notificationsRouter);
router.use('/chat', chatRouter);
router.use('/library', libraryRouter);
router.use('/hostel', hostelRouter);
router.use('/outpass', outpassRouter);
router.use('/hostelcomplaints', hostelComplaintsRouter);
router.use('/mess', messRouter);
router.use('/placements', placementsRouter);
router.use('/resumes', resumesRouter);
router.use('/interviews', interviewsRouter);
router.use('/alumni', alumniRouter);
router.use('/marketplace', marketplaceRouter);
router.use('/carpool', carpoolRouter);
router.use('/feedback', feedbackRouter);
router.use('/counselling', counsellingRouter);
router.use('/campusmap', campusmapRouter);
router.use('/exams', examsRouter);
router.use('/fees', feesRouter);
router.use('/idcard', idcardRouter);
router.use('/chatbot', chatbotRouter);
router.use('/analytics', analyticsRouter);
router.use('/dashboard', dashboardRouter);
router.use('/forum', forumRouter);
router.use('/studygroups', studygroupsRouter);
router.use('/peernotes', peernotesRouter);
router.use('/sports', sportsRouter);
router.use('/tournaments', tournamentsRouter);
router.use('/gym', gymRouter);
router.use('/health', healthRouter);
router.use('/transport', transportRouter);
router.use('/visitors', visitorsRouter);
router.use('/gate', gateRouter);

export default router;
