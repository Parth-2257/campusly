import { DayOfWeek } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import type { ChatSourceItem } from './chatbot.provider.js';
import type { SupportedLang } from './chatbot.safety.js';

const JS_DAY_TO_ENUM: DayOfWeek[] = [
  DayOfWeek.SUNDAY,
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
];

export interface GroundedContext {
  contextText: string;
  sources: ChatSourceItem[];
  directFaqAnswer: string | null;
}

export async function searchFaqs(query: string, language: SupportedLang) {
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((t) => t.length >= 3);

  if (terms.length === 0) return [];

  const faqs = await prisma.chatbotFaq.findMany({
    where: {
      isActive: true,
      OR: terms.flatMap((term) => [
        { question: { contains: term, mode: 'insensitive' as const } },
        { answer: { contains: term, mode: 'insensitive' as const } },
        { questionHi: { contains: term, mode: 'insensitive' as const } },
        { category: { contains: term, mode: 'insensitive' as const } },
        { keywords: { has: term } },
      ]),
    },
    take: 3,
    orderBy: { updatedAt: 'desc' },
  });

  return faqs.map((faq) => {
    const q = language === 'hi' && faq.questionHi ? faq.questionHi : faq.question;
    const a = language === 'hi' && faq.answerHi ? faq.answerHi : faq.answer;
    return { id: faq.id, category: faq.category, question: q, answer: a };
  });
}

export async function getTodayTimetable(user: AuthUser, language: SupportedLang): Promise<string> {
  const today = JS_DAY_TO_ENUM[new Date().getDay()];
  const where =
    user.role === 'TEACHER'
      ? { teacherId: user.id, dayOfWeek: today }
      : {
          dayOfWeek: today,
          ...(user.departmentId ? { departmentId: user.departmentId } : {}),
          ...(user.semester ? { semester: user.semester } : {}),
          ...(user.section ? { section: user.section } : {}),
        };

  const entries = await prisma.timetableEntry.findMany({
    where,
    include: { course: { select: { code: true, name: true } } },
    orderBy: { startTime: 'asc' },
    take: 10,
  });

  if (entries.length === 0) {
    return language === 'hi'
      ? `आज (${today}) कोई कक्षा निर्धारित नहीं है।`
      : `No classes scheduled for today (${today}).`;
  }

  const lines = entries.map(
    (e) => `- ${e.startTime}–${e.endTime}: ${e.course.code} (${e.course.name}) in ${e.room}`,
  );
  return language === 'hi'
    ? `आज की समय-सारिणी (${today}):\n${lines.join('\n')}`
    : `Today's timetable (${today}):\n${lines.join('\n')}`;
}

export async function getAttendanceSummary(
  user: AuthUser,
  language: SupportedLang,
): Promise<string> {
  // Always scoped strictly to the authenticated user's own records
  const records = await prisma.attendanceRecord.findMany({
    where: { studentId: user.id },
    select: {
      status: true,
      session: { select: { course: { select: { code: true, name: true } } } },
    },
    take: 500,
  });

  if (records.length === 0) {
    return language === 'hi'
      ? 'आपके लिए अभी कोई उपस्थिति रिकॉर्ड उपलब्ध नहीं है।'
      : 'No attendance records found for your account yet.';
  }

  const byCourse = new Map<string, { name: string; total: number; present: number }>();
  for (const r of records) {
    const code = r.session.course.code;
    const entry = byCourse.get(code) ?? { name: r.session.course.name, total: 0, present: 0 };
    entry.total += 1;
    if (r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'EXCUSED') {
      entry.present += 1;
    }
    byCourse.set(code, entry);
  }

  const lines = Array.from(byCourse.entries()).map(([code, s]) => {
    const pct = Math.round((s.present / s.total) * 100);
    const flag = pct < 75 ? ' ⚠️' : '';
    return `- ${code} (${s.name}): ${pct}% (${s.present}/${s.total})${flag}`;
  });

  return language === 'hi'
    ? `आपका उपस्थिति सारांश:\n${lines.join('\n')}`
    : `Your attendance summary:\n${lines.join('\n')}`;
}

export async function getUpcomingExams(user: AuthUser, language: SupportedLang): Promise<string> {
  const enrolledCourseIds = (
    await prisma.enrollment.findMany({
      where: { studentId: user.id },
      select: { courseId: true },
    })
  ).map((e) => e.courseId);

  const exams = await prisma.exam.findMany({
    where: {
      examDate: { gte: new Date() },
      ...(enrolledCourseIds.length > 0
        ? { courseId: { in: enrolledCourseIds } }
        : user.semester
          ? { semester: user.semester }
          : {}),
    },
    include: { course: { select: { code: true, name: true } } },
    orderBy: { examDate: 'asc' },
    take: 5,
  });

  if (exams.length === 0) {
    return language === 'hi' ? 'कोई आगामी परीक्षा नहीं मिली।' : 'No upcoming exams found.';
  }

  const lines = exams.map(
    (e) =>
      `- ${e.course.code} ${e.title}: ${e.examDate.toISOString().slice(0, 10)} (${e.startTime}–${e.endTime}, ${e.room})`,
  );
  return language === 'hi'
    ? `आगामी परीक्षाएँ:\n${lines.join('\n')}`
    : `Upcoming exams:\n${lines.join('\n')}`;
}

export async function getPendingFees(user: AuthUser, language: SupportedLang): Promise<string> {
  // Strictly scoped to user.id — never exposes any other student's dues
  const fees = await prisma.studentFee.findMany({
    where: {
      studentId: user.id,
      status: { in: ['PENDING', 'PARTIAL', 'OVERDUE'] },
    },
    include: { feeStructure: { select: { name: true, category: true } } },
    orderBy: { dueDate: 'asc' },
    take: 10,
  });

  if (fees.length === 0) {
    return language === 'hi'
      ? 'आपके खाते पर कोई लंबित शुल्क नहीं है।'
      : 'You have no pending fees on your account.';
  }

  const lines = fees.map((f) => {
    const dueRupees = Math.max(0, f.amountPaise + f.lateFinePaise - f.paidPaise) / 100;
    return `- ${f.feeStructure.name} (${f.status}): ₹${dueRupees.toFixed(2)} due by ${f.dueDate.toISOString().slice(0, 10)}`;
  });

  return language === 'hi'
    ? `आपका लंबित शुल्क:\n${lines.join('\n')}`
    : `Your pending fees:\n${lines.join('\n')}`;
}

export async function getLibraryDues(user: AuthUser, language: SupportedLang): Promise<string> {
  const issues = await prisma.libraryIssue.findMany({
    where: {
      userId: user.id,
      status: { in: ['ISSUED', 'OVERDUE'] },
    },
    include: { book: { select: { title: true, author: true } } },
    orderBy: { dueDate: 'asc' },
    take: 10,
  });

  if (issues.length === 0) {
    return language === 'hi'
      ? 'आपके नाम पर अभी कोई पुस्तकालय पुस्तक जारी नहीं है।'
      : 'You have no active library book dues.';
  }

  const lines = issues.map(
    (i) =>
      `- ${i.book.title} (${i.status}): due ${i.dueDate.toISOString().slice(0, 10)}${i.fineAmount > 0 ? `, fine ₹${i.fineAmount}` : ''}`,
  );
  return language === 'hi'
    ? `आपकी पुस्तकालय देय पुस्तकें:\n${lines.join('\n')}`
    : `Your library book dues:\n${lines.join('\n')}`;
}

export async function getCanteenMenu(language: SupportedLang): Promise<string> {
  const items = await prisma.canteenMenuItem.findMany({
    where: { isAvailable: true },
    select: { name: true, price: true, isVeg: true },
    orderBy: { name: 'asc' },
    take: 8,
  });

  if (items.length === 0) {
    return language === 'hi'
      ? 'कैंटीन मेनू अभी उपलब्ध नहीं है।'
      : 'No canteen menu items are available right now.';
  }

  const lines = items.map((i) => `- ${i.name} (${i.isVeg ? 'Veg' : 'Non-Veg'}): ₹${i.price}`);
  return language === 'hi'
    ? `उपलब्ध कैंटीन मेनू:\n${lines.join('\n')}`
    : `Available canteen menu:\n${lines.join('\n')}`;
}

export async function getUpcomingEvents(language: SupportedLang): Promise<string> {
  const events = await prisma.event.findMany({
    where: { status: 'PUBLISHED', startTime: { gte: new Date() } },
    select: { title: true, startTime: true, venue: true },
    orderBy: { startTime: 'asc' },
    take: 5,
  });

  if (events.length === 0) {
    return language === 'hi' ? 'कोई आगामी इवेंट नहीं मिला।' : 'No upcoming events found.';
  }

  const lines = events.map(
    (e) => `- ${e.title}: ${e.startTime.toISOString().slice(0, 10)} at ${e.venue}`,
  );
  return language === 'hi'
    ? `आगामी इवेंट्स:\n${lines.join('\n')}`
    : `Upcoming events:\n${lines.join('\n')}`;
}

export async function getLatestAnnouncements(language: SupportedLang): Promise<string> {
  const announcements = await prisma.clubAnnouncement.findMany({
    select: { title: true, createdAt: true, club: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 5,
  });

  if (announcements.length === 0) {
    return language === 'hi'
      ? 'कोई हालिया घोषणा उपलब्ध नहीं है।'
      : 'No recent announcements found.';
  }

  const lines = announcements.map(
    (a) => `- [${a.club.name}] ${a.title} (${a.createdAt.toISOString().slice(0, 10)})`,
  );
  return language === 'hi'
    ? `नवीनतम घोषणाएँ:\n${lines.join('\n')}`
    : `Latest announcements:\n${lines.join('\n')}`;
}

export async function gatherCampusContext(
  user: AuthUser,
  query: string,
  language: SupportedLang,
): Promise<GroundedContext> {
  const lower = query.toLowerCase();
  const sections: string[] = [];
  const sources: ChatSourceItem[] = [];

  // 1. Always search FAQ knowledge base first
  const faqMatches = await searchFaqs(query, language);
  if (faqMatches.length > 0) {
    const top = faqMatches[0];
    sources.push({ type: 'FAQ', label: `${top.category}: ${top.question}` });
    sections.push(
      faqMatches.map((f) => `FAQ (${f.category}) Q: ${f.question}\nA: ${f.answer}`).join('\n\n'),
    );
  }

  // 2. Intent-matched safe read-only lookups scoped strictly to `user`
  const wantsTimetable = /timetable|schedule|class|lecture|समय|कक्षा|टाइमटेबल/.test(lower);
  const wantsAttendance = /attendance|present|absent|75%|उपस्थिति|हाजिरी/.test(lower);
  const wantsExams = /exam|test|date ?sheet|result|परीक्षा|एग्जाम|रिजल्ट/.test(lower);
  const wantsFees = /fee|dues|payment|tuition|fine|शुल्क|फीस|बकाया/.test(lower);
  const wantsLibrary = /library|book|return|overdue|पुस्तकालय|किताब/.test(lower);
  const wantsCanteen = /canteen|food|menu|lunch|snack|कैंटीन|खाना|मेनू/.test(lower);
  const wantsEvents = /event|fest|workshop|seminar|इवेंट|कार्यक्रम/.test(lower);
  const wantsNotices = /notice|announcement|circular|नोटिस|घोषणा/.test(lower);

  const tasks: Array<Promise<void>> = [];

  if (wantsTimetable) {
    tasks.push(
      getTodayTimetable(user, language).then((t) => {
        sections.push(t);
        sources.push({ type: 'TIMETABLE', label: 'Timetable' });
      }),
    );
  }
  if (wantsAttendance) {
    tasks.push(
      getAttendanceSummary(user, language).then((t) => {
        sections.push(t);
        sources.push({ type: 'ATTENDANCE', label: 'Attendance' });
      }),
    );
  }
  if (wantsExams) {
    tasks.push(
      getUpcomingExams(user, language).then((t) => {
        sections.push(t);
        sources.push({ type: 'EXAMS', label: 'Exams' });
      }),
    );
  }
  if (wantsFees) {
    tasks.push(
      getPendingFees(user, language).then((t) => {
        sections.push(t);
        sources.push({ type: 'FEES', label: 'Fees' });
      }),
    );
  }
  if (wantsLibrary) {
    tasks.push(
      getLibraryDues(user, language).then((t) => {
        sections.push(t);
        sources.push({ type: 'LIBRARY', label: 'Library' });
      }),
    );
  }
  if (wantsCanteen) {
    tasks.push(
      getCanteenMenu(language).then((t) => {
        sections.push(t);
        sources.push({ type: 'CANTEEN', label: 'Canteen Menu' });
      }),
    );
  }
  if (wantsEvents) {
    tasks.push(
      getUpcomingEvents(language).then((t) => {
        sections.push(t);
        sources.push({ type: 'EVENTS', label: 'Events' });
      }),
    );
  }
  if (wantsNotices) {
    tasks.push(
      getLatestAnnouncements(language).then((t) => {
        sections.push(t);
        sources.push({ type: 'ANNOUNCEMENTS', label: 'Club Announcements' });
      }),
    );
  }

  await Promise.all(tasks);

  // If only an FAQ matched and no personal tool was triggered, we can return the FAQ directly without burning an LLM call
  const directFaqAnswer =
    faqMatches.length > 0 && tasks.length === 0 ? `${faqMatches[0].answer}` : null;

  return {
    contextText: sections.join('\n\n'),
    sources,
    directFaqAnswer,
  };
}
