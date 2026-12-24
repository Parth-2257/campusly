import { Router } from 'express';
import timetableRouter from './timetable/timetable.routes.js';
import attendanceRouter from './attendance/attendance.routes.js';
import usersRouter from './users/users.routes.js';
import adminRouter from './admin/admin.routes.js';
import assignmentsRouter from './assignments/assignments.routes.js';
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

const router = Router();

router.use('/timetable', timetableRouter);
router.use('/attendance', attendanceRouter);
router.use('/users', usersRouter);
router.use('/admin', adminRouter);
router.use('/assignments', assignmentsRouter);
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

export default router;
