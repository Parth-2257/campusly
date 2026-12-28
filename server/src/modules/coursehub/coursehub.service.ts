import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { notify } from '../notifications/notifications.service.js';

type Actor = Pick<AuthUser, 'id' | 'role'>;

async function assertCourseAccess(actor: Actor, courseId: string, requireTeacher = false) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { id: true, code: true, name: true, teacherId: true, semester: true },
  });
  if (!course) throw new AppError('Course not found', 404);

  if (actor.role === 'ADMIN') return course;
  if (actor.role === 'TEACHER') {
    if (course.teacherId !== actor.id) {
      throw new AppError('You do not teach this course', 403);
    }
    return course;
  }
  if (requireTeacher) {
    throw new AppError('Only teachers or admins can perform this action', 403);
  }

  const enrolled = await prisma.enrollment.findUnique({
    where: { studentId_courseId: { studentId: actor.id, courseId } },
    select: { id: true },
  });
  if (!enrolled) throw new AppError('You are not enrolled in this course', 403);
  return course;
}

export async function getCourseHubOverview(actor: Actor, courseId: string) {
  const course = await assertCourseAccess(actor, courseId, false);
  const [announcements, questions, materialsCount, assignmentsCount] = await Promise.all([
    prisma.courseAnnouncement.findMany({
      where: { courseId },
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
      take: 20,
      include: { author: { select: { id: true, name: true, role: true } } },
    }),
    listQuestions(actor, courseId),
    prisma.courseMaterial.count({
      where: { courseId, ...(actor.role === 'STUDENT' ? { isDraft: false } : {}) },
    }),
    prisma.assignment.count({ where: { courseId } }),
  ]);

  return { course, announcements, questions, materialsCount, assignmentsCount };
}

export async function createAnnouncement(
  actor: Actor,
  courseId: string,
  input: { title: string; body: string; isPinned?: boolean },
) {
  const course = await assertCourseAccess(actor, courseId, true);
  const announcement = await prisma.courseAnnouncement.create({
    data: {
      courseId,
      authorId: actor.id,
      title: input.title,
      body: input.body,
      isPinned: input.isPinned ?? false,
    },
    include: { author: { select: { id: true, name: true, role: true } } },
  });

  const enrollments = await prisma.enrollment.findMany({
    where: { courseId },
    select: { studentId: true },
  });
  if (enrollments.length > 0) {
    await notify(
      enrollments.map((e) => e.studentId),
      {
        type: 'COURSE_ANNOUNCEMENT',
        title: `${course.code}: ${input.title}`,
        body: input.body.slice(0, 140),
        link: `/courses/${courseId}`,
      },
    ).catch(() => undefined);
  }

  return announcement;
}

export async function listQuestions(actor: Actor, courseId: string) {
  await assertCourseAccess(actor, courseId, false);
  const isTeacherOrAdmin = actor.role === 'TEACHER' || actor.role === 'ADMIN';

  const questions = await prisma.courseQuestion.findMany({
    where: { courseId, ...(isTeacherOrAdmin ? {} : { isHidden: false }) },
    orderBy: [{ isResolved: 'asc' }, { createdAt: 'desc' }],
    include: {
      author: { select: { id: true, name: true, role: true } },
      answers: {
        where: isTeacherOrAdmin ? {} : { isHidden: false },
        orderBy: [{ isAccepted: 'desc' }, { createdAt: 'asc' }],
        include: { author: { select: { id: true, name: true, role: true } } },
      },
      _count: { select: { reports: true } },
    },
  });

  return questions.map((q) => {
    const hideIdentity = q.isAnonymous && !isTeacherOrAdmin && q.authorId !== actor.id;
    return {
      ...q,
      author: hideIdentity
        ? { id: 'anonymous', name: 'Anonymous Student', role: 'STUDENT' }
        : q.author,
    };
  });
}

export async function createQuestion(
  actor: Actor,
  courseId: string,
  input: { title: string; body: string; isAnonymous?: boolean },
) {
  await assertCourseAccess(actor, courseId, false);
  return prisma.courseQuestion.create({
    data: {
      courseId,
      authorId: actor.id,
      title: input.title,
      body: input.body,
      isAnonymous: input.isAnonymous ?? false,
    },
    include: { author: { select: { id: true, name: true, role: true } } },
  });
}

export async function createAnswer(actor: Actor, questionId: string, body: string) {
  const question = await prisma.courseQuestion.findUnique({ where: { id: questionId } });
  if (!question) throw new AppError('Question not found', 404);
  await assertCourseAccess(actor, question.courseId, false);

  return prisma.courseAnswer.create({
    data: { questionId, authorId: actor.id, body },
    include: { author: { select: { id: true, name: true, role: true } } },
  });
}

export async function acceptAnswer(actor: Actor, questionId: string, answerId: string) {
  const question = await prisma.courseQuestion.findUnique({ where: { id: questionId } });
  if (!question) throw new AppError('Question not found', 404);
  const course = await assertCourseAccess(actor, question.courseId, false);

  const isOwner = question.authorId === actor.id;
  const isTeacher = actor.role === 'ADMIN' || course.teacherId === actor.id;
  if (!isOwner && !isTeacher) {
    throw new AppError('Only the question author or course teacher can accept an answer', 403);
  }

  await prisma.$transaction([
    prisma.courseAnswer.updateMany({ where: { questionId }, data: { isAccepted: false } }),
    prisma.courseAnswer.update({ where: { id: answerId }, data: { isAccepted: true } }),
    prisma.courseQuestion.update({ where: { id: questionId }, data: { isResolved: true } }),
  ]);

  return { accepted: true };
}

export async function reportQuestion(actor: Actor, questionId: string, reason: string) {
  const question = await prisma.courseQuestion.findUnique({ where: { id: questionId } });
  if (!question) throw new AppError('Question not found', 404);
  await assertCourseAccess(actor, question.courseId, false);

  return prisma.courseQuestionReport.create({
    data: { questionId, reporterId: actor.id, reason },
  });
}

export async function moderateQuestion(actor: Actor, questionId: string, isHidden: boolean) {
  const question = await prisma.courseQuestion.findUnique({ where: { id: questionId } });
  if (!question) throw new AppError('Question not found', 404);
  await assertCourseAccess(actor, question.courseId, true);

  return prisma.courseQuestion.update({
    where: { id: questionId },
    data: { isHidden },
  });
}

export async function getStudentProgress(actor: Actor, courseId: string) {
  await assertCourseAccess(actor, courseId, false);

  const assignments = await prisma.assignment.findMany({
    where: { courseId },
    select: { id: true, title: true, maxMarks: true, dueDate: true },
  });

  const submissions = await prisma.assignmentSubmission.findMany({
    where: {
      studentId: actor.id,
      assignmentId: { in: assignments.map((a) => a.id) },
    },
    select: { assignmentId: true, status: true, isLate: true, marks: true, gradesPublished: true },
  });

  const totalAssignments = assignments.length;
  const submittedCount = submissions.length;
  const lateCount = submissions.filter((s) => s.isLate).length;
  const publishedGraded = submissions.filter((s) => s.gradesPublished && s.marks !== null);

  let averagePercent: number | null = null;
  if (publishedGraded.length > 0) {
    const maxMap = new Map(assignments.map((a) => [a.id, a.maxMarks]));
    const sumPct = publishedGraded.reduce((acc, s) => {
      const max = maxMap.get(s.assignmentId) || 100;
      return acc + ((s.marks ?? 0) / max) * 100;
    }, 0);
    averagePercent = Number((sumPct / publishedGraded.length).toFixed(1));
  }

  return {
    totalAssignments,
    submittedCount,
    lateCount,
    completionRate:
      totalAssignments > 0 ? Math.round((submittedCount / totalAssignments) * 100) : 0,
    averagePercent,
  };
}

export async function getTeacherAnalytics(actor: Actor, courseId: string) {
  await assertCourseAccess(actor, courseId, true);

  const [enrollments, assignments] = await Promise.all([
    prisma.enrollment.findMany({
      where: { courseId },
      include: { student: { select: { id: true, name: true, rollNumber: true } } },
    }),
    prisma.assignment.findMany({
      where: { courseId },
      include: {
        submissions: {
          select: { studentId: true, isLate: true, marks: true, status: true },
        },
      },
      orderBy: { dueDate: 'asc' },
    }),
  ]);

  const totalStudents = enrollments.length;
  const submissionRates = assignments.map((a) => ({
    assignmentId: a.id,
    title: a.title,
    submittedCount: a.submissions.length,
    totalStudents,
    ratePercent: totalStudents > 0 ? Math.round((a.submissions.length / totalStudents) * 100) : 0,
  }));

  const buckets = { '0-39%': 0, '40-59%': 0, '60-79%': 0, '80-100%': 0 };
  for (const a of assignments) {
    for (const s of a.submissions) {
      if (s.marks === null) continue;
      const pct = (s.marks / (a.maxMarks || 100)) * 100;
      if (pct < 40) buckets['0-39%']++;
      else if (pct < 60) buckets['40-59%']++;
      else if (pct < 80) buckets['60-79%']++;
      else buckets['80-100%']++;
    }
  }

  const now = new Date();
  const pastAssignments = assignments.filter((a) => a.dueDate < now);
  const atRiskStudents = enrollments
    .map((e) => {
      let missed = 0;
      let late = 0;
      for (const a of pastAssignments) {
        const sub = a.submissions.find((s) => s.studentId === e.studentId);
        if (!sub) missed++;
        else if (sub.isLate) late++;
      }
      return {
        studentId: e.student.id,
        name: e.student.name,
        rollNumber: e.student.rollNumber,
        missedCount: missed,
        lateCount: late,
      };
    })
    .filter((s) => s.missedCount + s.lateCount >= 2)
    .sort((a, b) => b.missedCount + b.lateCount - (a.missedCount + a.lateCount));

  return { submissionRates, gradeDistribution: buckets, atRiskStudents };
}
