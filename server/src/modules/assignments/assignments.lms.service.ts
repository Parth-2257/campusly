import fs from 'node:fs/promises';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { resolveSafeLocalPath } from '../../utils/storage.util.js';
import { buildZipBuffer } from '../../utils/zip.util.js';
import { notify } from '../notifications/notifications.service.js';
import { findSimilarSubmissionPairs } from './assignments.similarity.js';

type Actor = Pick<AuthUser, 'id' | 'role'>;

async function assertAssignmentManager(actor: Actor, assignmentId: string) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { course: { select: { id: true, code: true, name: true, teacherId: true } } },
  });
  if (!assignment) throw new AppError('Assignment not found', 404);
  if (
    actor.role !== 'ADMIN' &&
    assignment.course.teacherId !== actor.id &&
    assignment.teacherId !== actor.id
  ) {
    throw new AppError('You do not have permission to manage this assignment', 403);
  }
  return assignment;
}

export async function returnSubmissionForResubmission(
  actor: Actor,
  assignmentId: string,
  submissionId: string,
  returnComment: string,
) {
  const assignment = await assertAssignmentManager(actor, assignmentId);
  const submission = await prisma.assignmentSubmission.findFirst({
    where: { id: submissionId, assignmentId },
  });
  if (!submission) throw new AppError('Submission not found', 404);

  const updated = await prisma.assignmentSubmission.update({
    where: { id: submissionId },
    data: {
      returnedForResubmission: true,
      returnComment,
    },
  });

  await notify(submission.studentId, {
    type: 'ASSIGNMENT_RETURNED',
    title: `Resubmission requested: ${assignment.title}`,
    body: returnComment,
    link: `/assignments`,
  }).catch(() => undefined);

  return updated;
}

export async function bulkPublishGrades(
  actor: Actor,
  assignmentId: string,
  submissionIds?: string[],
) {
  const assignment = await assertAssignmentManager(actor, assignmentId);
  const now = new Date();

  const where = {
    assignmentId,
    status: 'GRADED' as const,
    ...(submissionIds && submissionIds.length > 0 ? { id: { in: submissionIds } } : {}),
  };

  const toPublish = await prisma.assignmentSubmission.findMany({
    where,
    select: { id: true, studentId: true },
  });

  if (toPublish.length === 0) {
    return { publishedCount: 0 };
  }

  await prisma.assignmentSubmission.updateMany({
    where: { id: { in: toPublish.map((s) => s.id) } },
    data: { gradesPublished: true, publishedAt: now },
  });

  await notify(
    toPublish.map((s) => s.studentId),
    {
      type: 'ASSIGNMENT_GRADED',
      title: `Grades published: ${assignment.title}`,
      body: `Your grade for ${assignment.course.code} - ${assignment.title} is now available.`,
      link: `/assignments`,
    },
  ).catch(() => undefined);

  return { publishedCount: toPublish.length };
}

export async function getAssignmentSimilarity(actor: Actor, assignmentId: string) {
  await assertAssignmentManager(actor, assignmentId);
  const submissions = await prisma.assignmentSubmission.findMany({
    where: { assignmentId },
    include: { student: { select: { id: true, name: true } } },
  });

  const pairs = findSimilarSubmissionPairs(
    submissions.map((s) => ({
      submissionId: s.id,
      studentId: s.studentId,
      studentName: s.student.name,
      textContent: s.textContent,
    })),
  );

  return { pairs, checkedCount: submissions.length };
}

export async function remindPendingStudents(actor: Actor, assignmentId: string) {
  const assignment = await assertAssignmentManager(actor, assignmentId);
  const [enrollments, submissions] = await Promise.all([
    prisma.enrollment.findMany({
      where: { courseId: assignment.courseId },
      select: { studentId: true },
    }),
    prisma.assignmentSubmission.findMany({
      where: { assignmentId },
      select: { studentId: true },
    }),
  ]);

  const submittedIds = new Set(submissions.map((s) => s.studentId));
  const pendingIds = enrollments.map((e) => e.studentId).filter((id) => !submittedIds.has(id));

  if (pendingIds.length === 0) {
    return { remindedCount: 0 };
  }

  await notify(pendingIds, {
    type: 'ASSIGNMENT_REMINDER',
    title: `Reminder: ${assignment.title}`,
    body: `Due ${assignment.dueDate.toLocaleString()} for ${assignment.course.code}.`,
    link: `/assignments`,
  }).catch(() => undefined);

  return { remindedCount: pendingIds.length };
}

export async function getAssignmentIcs(actor: Actor, assignmentId: string) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { course: { select: { code: true, name: true, teacherId: true } } },
  });
  if (!assignment) throw new AppError('Assignment not found', 404);

  if (actor.role === 'STUDENT') {
    const enrolled = await prisma.enrollment.findUnique({
      where: { studentId_courseId: { studentId: actor.id, courseId: assignment.courseId } },
      select: { id: true },
    });
    if (!enrolled) throw new AppError('Not enrolled in this course', 403);
  }

  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const start = new Date(assignment.dueDate.getTime() - 30 * 60 * 1000);
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Campusly//Assignments//EN',
    'BEGIN:VEVENT',
    `UID:assignment-${assignment.id}@campusly.local`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(assignment.dueDate)}`,
    `SUMMARY:${assignment.course.code}: ${assignment.title}`,
    `DESCRIPTION:${assignment.description.replace(/\r?\n/g, '\\n').slice(0, 500)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  return { ics, filename: `${assignment.course.code}-${assignment.id}.ics` };
}

export async function downloadAllSubmissionsZip(actor: Actor, assignmentId: string) {
  const assignment = await assertAssignmentManager(actor, assignmentId);
  const submissions = await prisma.assignmentSubmission.findMany({
    where: { assignmentId, fileUrl: { not: null } },
    include: { student: { select: { name: true, rollNumber: true } } },
  });

  const entries: { name: string; data: Buffer }[] = [];
  for (const sub of submissions) {
    if (!sub.fileUrl) continue;
    try {
      const localPath = resolveSafeLocalPath(sub.fileUrl);
      if (!localPath) continue;
      const data = await fs.readFile(localPath);
      const prefix = sub.student.rollNumber || sub.student.name.replace(/\s+/g, '_');
      entries.push({
        name: `${prefix}_${sub.fileName || 'submission'}`,
        data,
      });
    } catch {
      // Skip missing files on disk
    }
  }

  const buffer = buildZipBuffer(entries);
  return {
    buffer,
    filename: `${assignment.course.code}-${assignment.id}-submissions.zip`,
  };
}

export async function getUpcomingDeadlines(actor: Actor) {
  const now = new Date();
  if (actor.role === 'STUDENT') {
    const enrollments = await prisma.enrollment.findMany({
      where: { studentId: actor.id },
      select: { courseId: true },
    });
    const courseIds = enrollments.map((e) => e.courseId);
    return prisma.assignment.findMany({
      where: { courseId: { in: courseIds }, dueDate: { gte: now } },
      orderBy: { dueDate: 'asc' },
      take: 10,
      include: { course: { select: { id: true, code: true, name: true } } },
    });
  }

  return prisma.assignment.findMany({
    where: {
      ...(actor.role === 'TEACHER' ? { teacherId: actor.id } : {}),
      dueDate: { gte: now },
    },
    orderBy: { dueDate: 'asc' },
    take: 10,
    include: { course: { select: { id: true, code: true, name: true } } },
  });
}

export async function processAssignmentDeadlineReminders() {
  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const in2h = new Date(now.getTime() + 2 * 60 * 60 * 1000);

  const due24h = await prisma.assignment.findMany({
    where: { dueDate: { gt: now, lte: in24h }, reminder24hSentAt: null },
    include: { course: { select: { code: true } } },
  });

  for (const a of due24h) {
    const enrollments = await prisma.enrollment.findMany({
      where: { courseId: a.courseId },
      select: { studentId: true },
    });
    const submitted = await prisma.assignmentSubmission.findMany({
      where: { assignmentId: a.id },
      select: { studentId: true },
    });
    const submittedSet = new Set(submitted.map((s) => s.studentId));
    const pending = enrollments.map((e) => e.studentId).filter((id) => !submittedSet.has(id));
    if (pending.length > 0) {
      await notify(pending, {
        type: 'ASSIGNMENT_REMINDER_24H',
        title: `24h left: ${a.title}`,
        body: `${a.course.code} assignment is due in less than 24 hours.`,
        link: '/assignments',
      }).catch(() => undefined);
    }
    await prisma.assignment.update({ where: { id: a.id }, data: { reminder24hSentAt: now } });
  }

  const due2h = await prisma.assignment.findMany({
    where: { dueDate: { gt: now, lte: in2h }, reminder2hSentAt: null },
    include: { course: { select: { code: true } } },
  });

  for (const a of due2h) {
    const enrollments = await prisma.enrollment.findMany({
      where: { courseId: a.courseId },
      select: { studentId: true },
    });
    const submitted = await prisma.assignmentSubmission.findMany({
      where: { assignmentId: a.id },
      select: { studentId: true },
    });
    const submittedSet = new Set(submitted.map((s) => s.studentId));
    const pending = enrollments.map((e) => e.studentId).filter((id) => !submittedSet.has(id));
    if (pending.length > 0) {
      await notify(pending, {
        type: 'ASSIGNMENT_REMINDER_2H',
        title: `2h left: ${a.title}`,
        body: `${a.course.code} assignment is due in less than 2 hours!`,
        link: '/assignments',
      }).catch(() => undefined);
    }
    await prisma.assignment.update({ where: { id: a.id }, data: { reminder2hSentAt: now } });
  }
}
