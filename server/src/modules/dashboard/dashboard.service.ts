import { DayOfWeek } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import type { UpdatePreferencesInput, WidgetConfig } from './dashboard.validation.js';

const JS_DAY_TO_ENUM: DayOfWeek[] = [
  DayOfWeek.SUNDAY,
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
];

export function getDefaultWidgetsForRole(role: string): WidgetConfig[] {
  if (role === 'ADMIN') {
    return [
      { id: 'admin_stats', visible: true, order: 0 },
      { id: 'announcements', visible: true, order: 1 },
      { id: 'events', visible: true, order: 2 },
      { id: 'timetable', visible: true, order: 3 },
    ];
  }
  if (role === 'TEACHER') {
    return [
      { id: 'timetable', visible: true, order: 0 },
      { id: 'teacher_pending', visible: true, order: 1 },
      { id: 'announcements', visible: true, order: 2 },
      { id: 'events', visible: true, order: 3 },
    ];
  }
  return [
    { id: 'timetable', visible: true, order: 0 },
    { id: 'attendance', visible: true, order: 1 },
    { id: 'exams', visible: true, order: 2 },
    { id: 'fees', visible: true, order: 3 },
    { id: 'library', visible: true, order: 4 },
    { id: 'announcements', visible: true, order: 5 },
    { id: 'events', visible: true, order: 6 },
    { id: 'canteen', visible: true, order: 7 },
  ];
}

export async function getPreferences(user: AuthUser) {
  const row = await prisma.user.findUnique({
    where: { id: user.id },
    select: { preferredLanguage: true, dashboardWidgets: true },
  });
  const storedWidgets = Array.isArray(row?.dashboardWidgets)
    ? (row?.dashboardWidgets as unknown as WidgetConfig[])
    : null;
  return {
    preferredLanguage: row?.preferredLanguage === 'hi' ? 'hi' : 'en',
    dashboardWidgets:
      storedWidgets && storedWidgets.length > 0
        ? storedWidgets
        : getDefaultWidgetsForRole(user.role),
  };
}

export async function updatePreferences(user: AuthUser, input: UpdatePreferencesInput) {
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(input.preferredLanguage ? { preferredLanguage: input.preferredLanguage } : {}),
      ...(input.dashboardWidgets ? { dashboardWidgets: input.dashboardWidgets } : {}),
    },
    select: { preferredLanguage: true, dashboardWidgets: true },
  });
  return {
    preferredLanguage: updated.preferredLanguage === 'hi' ? 'hi' : 'en',
    dashboardWidgets: Array.isArray(updated.dashboardWidgets)
      ? updated.dashboardWidgets
      : getDefaultWidgetsForRole(user.role),
  };
}

export async function globalSearch(q: string) {
  const [events, clubs, places, books, courses] = await Promise.all([
    prisma.event.findMany({
      where: {
        status: 'PUBLISHED',
        OR: [
          { title: { contains: q, mode: 'insensitive' } },
          { venue: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: { id: true, title: true, venue: true, startTime: true },
      take: 4,
    }),
    prisma.club.findMany({
      where: { name: { contains: q, mode: 'insensitive' } },
      select: { id: true, name: true, category: true },
      take: 4,
    }),
    prisma.campusPlace.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: { id: true, name: true, category: true },
      take: 4,
    }),
    prisma.libraryBook.findMany({
      where: {
        OR: [
          { title: { contains: q, mode: 'insensitive' } },
          { author: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: { id: true, title: true, author: true, availableCopies: true },
      take: 4,
    }),
    prisma.course.findMany({
      where: {
        OR: [
          { code: { contains: q, mode: 'insensitive' } },
          { name: { contains: q, mode: 'insensitive' } },
        ],
      },
      select: { id: true, code: true, name: true },
      take: 4,
    }),
  ]);

  return {
    events: events.map((e) => ({ id: e.id, title: e.title, subtitle: e.venue, link: '/events' })),
    clubs: clubs.map((c) => ({ id: c.id, title: c.name, subtitle: c.category, link: '/clubs' })),
    places: places.map((p) => ({ id: p.id, title: p.name, subtitle: p.category, link: '/map' })),
    books: books.map((b) => ({
      id: b.id,
      title: b.title,
      subtitle: `${b.author} (${b.availableCopies} avail)`,
      link: '/library',
    })),
    courses: courses.map((c) => ({
      id: c.id,
      title: `${c.code} — ${c.name}`,
      subtitle: 'Course',
      link: '/timetable',
    })),
  };
}

export async function getDashboardSummary(user: AuthUser) {
  const today = JS_DAY_TO_ENUM[new Date().getDay()];
  const now = new Date();

  const [todayClasses, announcements, upcomingEvents, canteenPopular] = await Promise.all([
    prisma.timetableEntry.findMany({
      where:
        user.role === 'TEACHER'
          ? { teacherId: user.id, dayOfWeek: today }
          : {
              dayOfWeek: today,
              ...(user.departmentId ? { departmentId: user.departmentId } : {}),
              ...(user.semester ? { semester: user.semester } : {}),
              ...(user.section ? { section: user.section } : {}),
            },
      include: { course: { select: { code: true, name: true } } },
      orderBy: { startTime: 'asc' },
      take: 6,
    }),
    prisma.clubAnnouncement.findMany({
      select: { id: true, title: true, createdAt: true, club: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
    prisma.event.findMany({
      where: { status: 'PUBLISHED', startTime: { gte: now } },
      select: { id: true, title: true, startTime: true, venue: true },
      orderBy: { startTime: 'asc' },
      take: 4,
    }),
    prisma.canteenMenuItem.findMany({
      where: { isAvailable: true },
      select: { id: true, name: true, price: true, isVeg: true },
      take: 4,
    }),
  ]);

  let attendanceAlerts: Array<{ courseCode: string; courseName: string; percentage: number }> = [];
  let pendingFees: Array<{
    id: string;
    name: string;
    dueRupees: number;
    dueDate: string;
    status: string;
  }> = [];
  let libraryDues: Array<{
    id: string;
    title: string;
    dueDate: string;
    status: string;
    fineAmount: number;
  }> = [];
  let upcomingExams: Array<{
    id: string;
    title: string;
    courseCode: string;
    examDate: string;
    room: string;
  }> = [];
  let adminStats: {
    totalUsers: number;
    pendingFeedback: number;
    openPlacements: number;
    activeEvents: number;
  } | null = null;
  let teacherPending: { activeSessions: number; pendingSubmissions: number } | null = null;

  if (user.role === 'STUDENT') {
    const [attRecords, fees, issues, enrollments] = await Promise.all([
      prisma.attendanceRecord.findMany({
        where: { studentId: user.id },
        select: {
          status: true,
          session: { select: { course: { select: { code: true, name: true } } } },
        },
        take: 400,
      }),
      prisma.studentFee.findMany({
        where: { studentId: user.id, status: { in: ['PENDING', 'PARTIAL', 'OVERDUE'] } },
        include: { feeStructure: { select: { name: true } } },
        orderBy: { dueDate: 'asc' },
        take: 4,
      }),
      prisma.libraryIssue.findMany({
        where: { userId: user.id, status: { in: ['ISSUED', 'OVERDUE'] } },
        include: { book: { select: { title: true } } },
        orderBy: { dueDate: 'asc' },
        take: 4,
      }),
      prisma.enrollment.findMany({
        where: { studentId: user.id },
        select: { courseId: true },
      }),
    ]);

    const byCourse = new Map<string, { name: string; total: number; present: number }>();
    for (const r of attRecords) {
      const code = r.session.course.code;
      const entry = byCourse.get(code) ?? { name: r.session.course.name, total: 0, present: 0 };
      entry.total += 1;
      if (r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'EXCUSED')
        entry.present += 1;
      byCourse.set(code, entry);
    }
    attendanceAlerts = Array.from(byCourse.entries())
      .map(([courseCode, s]) => ({
        courseCode,
        courseName: s.name,
        percentage: s.total > 0 ? Math.round((s.present / s.total) * 100) : 100,
      }))
      .sort((a, b) => a.percentage - b.percentage);

    pendingFees = fees.map((f) => ({
      id: f.id,
      name: f.feeStructure.name,
      dueRupees: Math.max(0, Math.round((f.amountPaise + f.lateFinePaise - f.paidPaise) / 100)),
      dueDate: f.dueDate.toISOString(),
      status: f.status,
    }));

    libraryDues = issues.map((i) => ({
      id: i.id,
      title: i.book.title,
      dueDate: i.dueDate.toISOString(),
      status: i.status,
      fineAmount: i.fineAmount,
    }));

    const courseIds = enrollments.map((e) => e.courseId);
    const exams = await prisma.exam.findMany({
      where: {
        examDate: { gte: now },
        ...(courseIds.length > 0
          ? { courseId: { in: courseIds } }
          : user.semester
            ? { semester: user.semester }
            : {}),
      },
      include: { course: { select: { code: true } } },
      orderBy: { examDate: 'asc' },
      take: 4,
    });
    upcomingExams = exams.map((e) => ({
      id: e.id,
      title: e.title,
      courseCode: e.course.code,
      examDate: e.examDate.toISOString(),
      room: e.room,
    }));
  }

  if (user.role === 'TEACHER') {
    const [activeSessions, pendingSubmissions] = await Promise.all([
      prisma.attendanceSession.count({ where: { teacherId: user.id, isActive: true } }),
      prisma.assignmentSubmission.count({
        where: { assignment: { teacherId: user.id }, status: 'SUBMITTED' },
      }),
    ]);
    teacherPending = { activeSessions, pendingSubmissions };
  }

  if (user.role === 'ADMIN') {
    const [totalUsers, pendingFeedback, openPlacements, activeEvents] = await Promise.all([
      prisma.user.count(),
      prisma.feedbackItem.count({ where: { status: 'SUBMITTED' } }),
      prisma.placementPosting.count({ where: { status: 'OPEN' } }),
      prisma.event.count({ where: { status: 'PUBLISHED', startTime: { gte: now } } }),
    ]);
    adminStats = { totalUsers, pendingFeedback, openPlacements, activeEvents };
  }

  return {
    role: user.role,
    today,
    todayClasses: todayClasses.map((c) => ({
      id: c.id,
      courseCode: c.course.code,
      courseName: c.course.name,
      startTime: c.startTime,
      endTime: c.endTime,
      room: c.room,
    })),
    attendanceAlerts,
    upcomingExams,
    pendingFees,
    libraryDues,
    announcements,
    upcomingEvents,
    canteenPopular,
    adminStats,
    teacherPending,
  };
}
