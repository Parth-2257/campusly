import { ReEvaluationStatus, Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { registerScheduledJob } from '../../utils/jobRunner.util.js';
import { generateSimplePdf } from '../../utils/pdf.util.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CreateExamInput,
  CreateReEvalInput,
  EnterMarkInput,
  ListExamsQuery,
  ReviewReEvalInput,
  UpdateExamInput,
  UpdateGradeScaleInput,
} from './exams.validation.js';

export interface GradeBand {
  grade: string;
  minPercent: number;
  maxPercent: number;
  gradePoint: number;
  isPassing: boolean;
  description?: string | null;
  sortOrder?: number;
}

export const DEFAULT_GRADE_SCALE: GradeBand[] = [
  {
    grade: 'O',
    minPercent: 90,
    maxPercent: 100,
    gradePoint: 10,
    isPassing: true,
    description: 'Outstanding',
    sortOrder: 1,
  },
  {
    grade: 'A+',
    minPercent: 80,
    maxPercent: 89.99,
    gradePoint: 9,
    isPassing: true,
    description: 'Excellent',
    sortOrder: 2,
  },
  {
    grade: 'A',
    minPercent: 70,
    maxPercent: 79.99,
    gradePoint: 8,
    isPassing: true,
    description: 'Very Good',
    sortOrder: 3,
  },
  {
    grade: 'B+',
    minPercent: 60,
    maxPercent: 69.99,
    gradePoint: 7,
    isPassing: true,
    description: 'Good',
    sortOrder: 4,
  },
  {
    grade: 'B',
    minPercent: 50,
    maxPercent: 59.99,
    gradePoint: 6,
    isPassing: true,
    description: 'Above Average',
    sortOrder: 5,
  },
  {
    grade: 'C',
    minPercent: 45,
    maxPercent: 49.99,
    gradePoint: 5,
    isPassing: true,
    description: 'Average',
    sortOrder: 6,
  },
  {
    grade: 'P',
    minPercent: 40,
    maxPercent: 44.99,
    gradePoint: 4,
    isPassing: true,
    description: 'Pass',
    sortOrder: 7,
  },
  {
    grade: 'F',
    minPercent: 0,
    maxPercent: 39.99,
    gradePoint: 0,
    isPassing: false,
    description: 'Fail',
    sortOrder: 8,
  },
];

export function timesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
  return startA < endB && startB < endA;
}

export function normalizeDateUtc(input: Date | string): Date {
  const d = typeof input === 'string' ? new Date(input) : input;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function calculateGrade(
  marksObtained: number,
  maxMarks: number,
  passingMarks: number,
  isAbsent: boolean,
  scale: GradeBand[] = DEFAULT_GRADE_SCALE,
): { grade: string; gradePoint: number; percentage: number; isPassed: boolean } {
  if (isAbsent) {
    return { grade: 'AB', gradePoint: 0, percentage: 0, isPassed: false };
  }

  const safeMax = maxMarks > 0 ? maxMarks : 100;
  const clampedMarks = Math.max(0, Math.min(marksObtained, safeMax));
  const percentage = Math.round((clampedMarks / safeMax) * 10000) / 100;

  const sorted = [...scale].sort((a, b) => b.minPercent - a.minPercent);
  const matched = sorted.find(
    (band) => percentage >= band.minPercent && percentage <= band.maxPercent + 0.001,
  ) ??
    sorted[sorted.length - 1] ?? {
      grade: 'F',
      gradePoint: 0,
      isPassing: false,
    };

  const meetsPassingMarks = clampedMarks >= passingMarks;
  const isPassed = Boolean(matched.isPassing && meetsPassingMarks);

  if (!isPassed) {
    const failBand = sorted.find((b) => !b.isPassing) ?? { grade: 'F', gradePoint: 0 };
    return {
      grade: failBand.grade,
      gradePoint: failBand.gradePoint,
      percentage,
      isPassed: false,
    };
  }

  return {
    grade: matched.grade,
    gradePoint: matched.gradePoint,
    percentage,
    isPassed: true,
  };
}

export function calculateSGPA(entries: Array<{ credits: number; gradePoint: number }>): number {
  const totalCredits = entries.reduce((sum, e) => sum + Math.max(0, e.credits), 0);
  if (totalCredits === 0) return 0;
  const weighted = entries.reduce((sum, e) => sum + Math.max(0, e.credits) * e.gradePoint, 0);
  return Math.round((weighted / totalCredits) * 100) / 100;
}

export function calculateCGPA(
  semesterGroups: Array<Array<{ credits: number; gradePoint: number }>>,
): number {
  const flattened = semesterGroups.flat();
  return calculateSGPA(flattened);
}

export interface ParsedMarkCsvRow {
  lineNumber: number;
  identifier: string;
  marksObtained: number;
  isAbsent: boolean;
  remarks: string | null;
}

export function parseMarksCsv(csvText: string): {
  rows: ParsedMarkCsvRow[];
  errors: Array<{ line: number; message: string }>;
} {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      rows: [],
      errors: [{ line: 1, message: 'CSV must include a header row and at least one student row' }],
    };
  }

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const idIdx = headers.findIndex((h) =>
    [
      'email',
      'rollnumber',
      'roll_number',
      'enrollmentnumber',
      'enrollment_number',
      'studentid',
      'student_id',
      'student',
    ].includes(h),
  );
  const marksIdx = headers.findIndex((h) =>
    ['marks', 'marksobtained', 'marks_obtained', 'score'].includes(h),
  );
  const absentIdx = headers.findIndex((h) => ['absent', 'isabsent', 'is_absent'].includes(h));
  const remarksIdx = headers.findIndex((h) => ['remarks', 'remark', 'note'].includes(h));

  if (idIdx === -1 || marksIdx === -1) {
    return {
      rows: [],
      errors: [
        {
          line: 1,
          message:
            'CSV header must contain a student identifier column (email, rollNumber, enrollmentNumber, or studentId) and a marks column (marks or marksObtained)',
        },
      ],
    };
  }

  const rows: ParsedMarkCsvRow[] = [];
  const errors: Array<{ line: number; message: string }> = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const identifier = cols[idIdx] ?? '';
    const marksRaw = cols[marksIdx] ?? '';
    const absentRaw = absentIdx >= 0 ? (cols[absentIdx] ?? '').toLowerCase() : '';
    const remarks = remarksIdx >= 0 && cols[remarksIdx] ? cols[remarksIdx] : null;

    if (!identifier) {
      errors.push({ line: i + 1, message: 'Missing student identifier' });
      continue;
    }

    const isAbsent =
      ['true', '1', 'yes', 'y', 'ab'].includes(absentRaw) || marksRaw.toUpperCase() === 'AB';
    const marksObtained = isAbsent ? 0 : Number(marksRaw);

    if (!isAbsent && (marksRaw === '' || Number.isNaN(marksObtained) || marksObtained < 0)) {
      errors.push({ line: i + 1, message: `Invalid marks value "${marksRaw}" for ${identifier}` });
      continue;
    }

    rows.push({
      lineNumber: i + 1,
      identifier,
      marksObtained,
      isAbsent,
      remarks,
    });
  }

  return { rows, errors };
}

export async function getActiveGradeScale(): Promise<GradeBand[]> {
  const rows = await prisma.gradeScale.findMany({
    orderBy: { sortOrder: 'asc' },
  });
  if (rows.length === 0) return DEFAULT_GRADE_SCALE;
  return rows;
}

export async function updateGradeScale(authUser: AuthUser, input: UpdateGradeScaleInput) {
  if (authUser.role !== Role.ADMIN) {
    throw new AppError('Only admins can update the grade scale', 403, 'FORBIDDEN');
  }

  await prisma.$transaction(async (tx) => {
    await tx.gradeScale.deleteMany();
    await tx.gradeScale.createMany({
      data: input.scales.map((s, idx) => ({
        grade: s.grade.toUpperCase(),
        minPercent: s.minPercent,
        maxPercent: s.maxPercent,
        gradePoint: s.gradePoint,
        isPassing: s.isPassing,
        description: s.description ?? null,
        sortOrder: s.sortOrder || idx + 1,
      })),
    });
  });

  return getActiveGradeScale();
}

async function assertCanManageCourse(authUser: AuthUser, courseId: string) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    include: { department: { select: { id: true, code: true, name: true } } },
  });

  if (!course) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  if (authUser.role === Role.TEACHER && course.teacherId !== authUser.id) {
    throw new AppError('You can only manage exams for your own courses', 403, 'FORBIDDEN');
  }

  if (authUser.role !== Role.ADMIN && authUser.role !== Role.TEACHER) {
    throw new AppError('Only teachers or admins can manage exams', 403, 'FORBIDDEN');
  }

  return course;
}

async function checkExamClashes(params: {
  courseId: string;
  examDate: Date;
  startTime: string;
  endTime: string;
  room: string;
  excludeExamId?: string;
}) {
  const dayStart = normalizeDateUtc(params.examDate);
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  const sameDayExams = await prisma.exam.findMany({
    where: {
      examDate: { gte: dayStart, lt: dayEnd },
      ...(params.excludeExamId ? { id: { not: params.excludeExamId } } : {}),
    },
    include: {
      course: { select: { id: true, code: true, name: true } },
    },
  });

  // 1. Room clash check
  const overlappingSameDay = sameDayExams.filter((ex) =>
    timesOverlap(params.startTime, params.endTime, ex.startTime, ex.endTime),
  );

  const roomClash = overlappingSameDay.find(
    (ex) => ex.room.trim().toLowerCase() === params.room.trim().toLowerCase(),
  );
  if (roomClash) {
    throw new AppError(
      `Room "${params.room}" is already booked for ${roomClash.course.code} (${roomClash.title}) from ${roomClash.startTime} to ${roomClash.endTime}`,
      409,
      'EXAM_ROOM_CLASH',
    );
  }

  // 2. Student clash check
  if (overlappingSameDay.length > 0) {
    const targetEnrollments = await prisma.enrollment.findMany({
      where: { courseId: params.courseId },
      select: { studentId: true },
    });
    const targetStudentIds = targetEnrollments.map((e) => e.studentId);

    if (targetStudentIds.length > 0) {
      const otherCourseIds = overlappingSameDay.map((ex) => ex.courseId);
      const clashingEnrollments = await prisma.enrollment.findMany({
        where: {
          courseId: { in: otherCourseIds },
          studentId: { in: targetStudentIds },
        },
        include: {
          course: { select: { code: true, name: true } },
        },
      });

      if (clashingEnrollments.length > 0) {
        const affectedCount = new Set(clashingEnrollments.map((c) => c.studentId)).size;
        const firstCourse = clashingEnrollments[0].course.code;
        throw new AppError(
          `Student schedule clash: ${affectedCount} enrolled student(s) already have an overlapping exam for ${firstCourse} at this time`,
          409,
          'EXAM_STUDENT_CLASH',
        );
      }
    }
  }
}

export async function createExam(authUser: AuthUser, input: CreateExamInput) {
  const course = await assertCanManageCourse(authUser, input.courseId);
  const examDate = normalizeDateUtc(input.examDate);
  const passingMarks = input.passingMarks ?? Math.ceil(input.maxMarks * 0.4);

  await checkExamClashes({
    courseId: input.courseId,
    examDate,
    startTime: input.startTime,
    endTime: input.endTime,
    room: input.room,
  });

  const exam = await prisma.exam.create({
    data: {
      courseId: input.courseId,
      createdById: authUser.id,
      title: input.title,
      type: input.type,
      examDate,
      startTime: input.startTime,
      endTime: input.endTime,
      room: input.room,
      maxMarks: input.maxMarks,
      passingMarks,
      syllabusNote: input.syllabusNote ?? null,
      semester: input.semester ?? course.semester,
    },
    include: {
      course: {
        select: { id: true, code: true, name: true, semester: true, credits: true },
      },
    },
  });

  // Notify enrolled students (non-blocking)
  const enrollments = await prisma.enrollment.findMany({
    where: { courseId: input.courseId },
    select: { studentId: true },
  });
  const studentIds = enrollments.map((e) => e.studentId);
  if (studentIds.length > 0) {
    void notify(studentIds, {
      type: 'EXAM',
      title: `New Exam Scheduled: ${course.code} ${exam.title}`,
      body: `${exam.type} on ${exam.examDate.toISOString().slice(0, 10)} (${exam.startTime}–${exam.endTime}) in ${exam.room}.`,
      link: '/exams',
      metadata: { examId: exam.id, courseId: course.id },
    }).catch(() => {});
  }

  return exam;
}

export async function updateExam(authUser: AuthUser, examId: string, input: UpdateExamInput) {
  const existing = await prisma.exam.findUnique({ where: { id: examId } });
  if (!existing) {
    throw new AppError('Exam not found', 404, 'EXAM_NOT_FOUND');
  }
  await assertCanManageCourse(authUser, existing.courseId);

  const nextDate = input.examDate ? normalizeDateUtc(input.examDate) : existing.examDate;
  const nextStart = input.startTime ?? existing.startTime;
  const nextEnd = input.endTime ?? existing.endTime;
  const nextRoom = input.room ?? existing.room;

  if (nextEnd <= nextStart) {
    throw new AppError('End time must be after start time', 400, 'VALIDATION_ERROR');
  }

  await checkExamClashes({
    courseId: existing.courseId,
    examDate: nextDate,
    startTime: nextStart,
    endTime: nextEnd,
    room: nextRoom,
    excludeExamId: examId,
  });

  return prisma.exam.update({
    where: { id: examId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      examDate: nextDate,
      startTime: nextStart,
      endTime: nextEnd,
      room: nextRoom,
      ...(input.maxMarks !== undefined ? { maxMarks: input.maxMarks } : {}),
      ...(input.passingMarks !== undefined ? { passingMarks: input.passingMarks } : {}),
      ...(input.syllabusNote !== undefined ? { syllabusNote: input.syllabusNote } : {}),
      ...(input.semester !== undefined ? { semester: input.semester } : {}),
    },
    include: {
      course: { select: { id: true, code: true, name: true, semester: true, credits: true } },
    },
  });
}

export async function deleteExam(authUser: AuthUser, examId: string) {
  const existing = await prisma.exam.findUnique({ where: { id: examId } });
  if (!existing) {
    throw new AppError('Exam not found', 404, 'EXAM_NOT_FOUND');
  }
  await assertCanManageCourse(authUser, existing.courseId);
  await prisma.exam.delete({ where: { id: examId } });
  return { id: examId, deleted: true };
}

export async function listExams(authUser: AuthUser, query: ListExamsQuery) {
  const todayUtc = normalizeDateUtc(new Date());

  let allowedCourseIds: string[] | undefined;
  if (authUser.role === Role.STUDENT) {
    const enrollments = await prisma.enrollment.findMany({
      where: { studentId: authUser.id },
      select: { courseId: true },
    });
    allowedCourseIds = enrollments.map((e) => e.courseId);
    if (allowedCourseIds.length === 0) return [];
  } else if (authUser.role === Role.TEACHER) {
    const taught = await prisma.course.findMany({
      where: { teacherId: authUser.id },
      select: { id: true },
    });
    allowedCourseIds = taught.map((c) => c.id);
    if (allowedCourseIds.length === 0) return [];
  }

  return prisma.exam.findMany({
    where: {
      ...(allowedCourseIds ? { courseId: { in: allowedCourseIds } } : {}),
      ...(query.courseId ? { courseId: query.courseId } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.semester ? { semester: query.semester } : {}),
      ...(query.upcomingOnly ? { examDate: { gte: todayUtc } } : {}),
    },
    orderBy: [{ examDate: 'asc' }, { startTime: 'asc' }],
    include: {
      course: {
        select: {
          id: true,
          code: true,
          name: true,
          semester: true,
          credits: true,
          department: { select: { code: true, name: true } },
          teacher: { select: { id: true, name: true } },
        },
      },
      _count: { select: { results: true } },
    },
  });
}

export async function listManageableCourses(authUser: AuthUser) {
  if (authUser.role === Role.ADMIN) {
    return prisma.course.findMany({
      orderBy: [{ semester: 'asc' }, { code: 'asc' }],
      include: {
        department: { select: { code: true, name: true } },
        teacher: { select: { id: true, name: true } },
      },
    });
  }
  if (authUser.role === Role.TEACHER) {
    return prisma.course.findMany({
      where: { teacherId: authUser.id },
      orderBy: [{ semester: 'asc' }, { code: 'asc' }],
      include: {
        department: { select: { code: true, name: true } },
        teacher: { select: { id: true, name: true } },
      },
    });
  }
  return [];
}

export async function enterSingleResult(authUser: AuthUser, examId: string, input: EnterMarkInput) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) {
    throw new AppError('Exam not found', 404, 'EXAM_NOT_FOUND');
  }
  await assertCanManageCourse(authUser, exam.courseId);

  if (!input.isAbsent && input.marksObtained > exam.maxMarks) {
    throw new AppError(
      `Marks obtained (${input.marksObtained}) cannot exceed max marks (${exam.maxMarks})`,
      400,
      'INVALID_MARKS',
    );
  }

  const enrollment = await prisma.enrollment.findUnique({
    where: { studentId_courseId: { studentId: input.studentId, courseId: exam.courseId } },
  });
  if (!enrollment) {
    throw new AppError('Student is not enrolled in this course', 400, 'STUDENT_NOT_ENROLLED');
  }

  const scale = await getActiveGradeScale();
  const calc = calculateGrade(
    input.isAbsent ? 0 : input.marksObtained,
    exam.maxMarks,
    exam.passingMarks,
    Boolean(input.isAbsent),
    scale,
  );

  return prisma.examResult.upsert({
    where: { examId_studentId: { examId, studentId: input.studentId } },
    create: {
      examId,
      studentId: input.studentId,
      marksObtained: input.isAbsent ? 0 : input.marksObtained,
      isAbsent: Boolean(input.isAbsent),
      grade: calc.grade,
      gradePoint: calc.gradePoint,
      isPassed: calc.isPassed,
      remarks: input.remarks ?? null,
      enteredById: authUser.id,
    },
    update: {
      marksObtained: input.isAbsent ? 0 : input.marksObtained,
      isAbsent: Boolean(input.isAbsent),
      grade: calc.grade,
      gradePoint: calc.gradePoint,
      isPassed: calc.isPassed,
      remarks: input.remarks ?? null,
      enteredById: authUser.id,
    },
    include: {
      student: {
        select: { id: true, name: true, email: true, rollNumber: true, enrollmentNumber: true },
      },
    },
  });
}

export async function bulkUploadMarksCsv(authUser: AuthUser, examId: string, csvText: string) {
  const exam = await prisma.exam.findUnique({ where: { id: examId } });
  if (!exam) {
    throw new AppError('Exam not found', 404, 'EXAM_NOT_FOUND');
  }
  await assertCanManageCourse(authUser, exam.courseId);

  const parsed = parseMarksCsv(csvText);
  const errors = [...parsed.errors];

  const enrollments = await prisma.enrollment.findMany({
    where: { courseId: exam.courseId },
    include: {
      student: {
        select: { id: true, email: true, rollNumber: true, enrollmentNumber: true },
      },
    },
  });

  const lookup = new Map<string, string>();
  for (const e of enrollments) {
    lookup.set(e.student.id.toLowerCase(), e.student.id);
    lookup.set(e.student.email.toLowerCase(), e.student.id);
    if (e.student.rollNumber) lookup.set(e.student.rollNumber.toLowerCase(), e.student.id);
    if (e.student.enrollmentNumber)
      lookup.set(e.student.enrollmentNumber.toLowerCase(), e.student.id);
  }

  const scale = await getActiveGradeScale();
  let updatedCount = 0;

  for (const row of parsed.rows) {
    const studentId = lookup.get(row.identifier.toLowerCase());
    if (!studentId) {
      errors.push({
        line: row.lineNumber,
        message: `Student "${row.identifier}" is not enrolled in this course`,
      });
      continue;
    }

    if (!row.isAbsent && row.marksObtained > exam.maxMarks) {
      errors.push({
        line: row.lineNumber,
        message: `Marks ${row.marksObtained} exceed max marks (${exam.maxMarks}) for ${row.identifier}`,
      });
      continue;
    }

    const calc = calculateGrade(
      row.isAbsent ? 0 : row.marksObtained,
      exam.maxMarks,
      exam.passingMarks,
      row.isAbsent,
      scale,
    );

    await prisma.examResult.upsert({
      where: { examId_studentId: { examId, studentId } },
      create: {
        examId,
        studentId,
        marksObtained: row.isAbsent ? 0 : row.marksObtained,
        isAbsent: row.isAbsent,
        grade: calc.grade,
        gradePoint: calc.gradePoint,
        isPassed: calc.isPassed,
        remarks: row.remarks,
        enteredById: authUser.id,
      },
      update: {
        marksObtained: row.isAbsent ? 0 : row.marksObtained,
        isAbsent: row.isAbsent,
        grade: calc.grade,
        gradePoint: calc.gradePoint,
        isPassed: calc.isPassed,
        remarks: row.remarks,
        enteredById: authUser.id,
      },
    });
    updatedCount += 1;
  }

  return { updatedCount, errorCount: errors.length, errors };
}

export async function setResultsPublished(authUser: AuthUser, examId: string, publish: boolean) {
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: { course: { select: { code: true, name: true } } },
  });
  if (!exam) {
    throw new AppError('Exam not found', 404, 'EXAM_NOT_FOUND');
  }
  await assertCanManageCourse(authUser, exam.courseId);

  const updated = await prisma.exam.update({
    where: { id: examId },
    data: {
      resultsPublished: publish,
      publishedAt: publish ? new Date() : null,
      publishedById: publish ? authUser.id : null,
    },
  });

  if (publish) {
    const results = await prisma.examResult.findMany({
      where: { examId },
      select: { studentId: true },
    });
    const studentIds = results.map((r) => r.studentId);
    if (studentIds.length > 0) {
      void notify(studentIds, {
        type: 'EXAM',
        title: `Results Published: ${exam.course.code} ${exam.title}`,
        body: 'Your exam marks and grades are now available to view.',
        link: '/exams',
        metadata: { examId: exam.id },
      }).catch(() => {});
    }
  }

  return updated;
}

export async function getExamResultsForStaff(authUser: AuthUser, examId: string) {
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: {
      course: { select: { id: true, code: true, name: true, credits: true, semester: true } },
    },
  });
  if (!exam) {
    throw new AppError('Exam not found', 404, 'EXAM_NOT_FOUND');
  }
  await assertCanManageCourse(authUser, exam.courseId);

  const [enrollments, results] = await Promise.all([
    prisma.enrollment.findMany({
      where: { courseId: exam.courseId },
      include: {
        student: {
          select: { id: true, name: true, email: true, rollNumber: true, enrollmentNumber: true },
        },
      },
      orderBy: { student: { name: 'asc' } },
    }),
    prisma.examResult.findMany({
      where: { examId },
      include: {
        student: {
          select: { id: true, name: true, email: true, rollNumber: true, enrollmentNumber: true },
        },
      },
    }),
  ]);

  const resultByStudent = new Map(results.map((r) => [r.studentId, r]));

  const roster = enrollments.map((e) => ({
    student: e.student,
    result: resultByStudent.get(e.studentId) ?? null,
  }));

  return { exam, roster };
}

export async function getExamStatistics(authUser: AuthUser, examId: string) {
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    include: { course: { select: { id: true, code: true, name: true } } },
  });
  if (!exam) {
    throw new AppError('Exam not found', 404, 'EXAM_NOT_FOUND');
  }
  await assertCanManageCourse(authUser, exam.courseId);

  const results = await prisma.examResult.findMany({
    where: { examId },
  });

  const appeared = results.filter((r) => !r.isAbsent);
  const absent = results.length - appeared.length;
  const marksList = appeared.map((r) => r.marksObtained);
  const average =
    marksList.length > 0
      ? Math.round((marksList.reduce((a, b) => a + b, 0) / marksList.length) * 100) / 100
      : 0;
  const highest = marksList.length > 0 ? Math.max(...marksList) : 0;
  const lowest = marksList.length > 0 ? Math.min(...marksList) : 0;
  const passCount = results.filter((r) => r.isPassed).length;
  const failCount = results.length - passCount;
  const passPercentage =
    results.length > 0 ? Math.round((passCount / results.length) * 10000) / 100 : 0;

  const distMap = new Map<string, number>();
  for (const r of results) {
    distMap.set(r.grade, (distMap.get(r.grade) ?? 0) + 1);
  }
  const scale = await getActiveGradeScale();
  const gradeOrder = [...scale.map((s) => s.grade), 'AB'];
  const gradeDistribution = gradeOrder
    .filter((g) => distMap.has(g) || g !== 'AB')
    .map((grade) => ({ grade, count: distMap.get(grade) ?? 0 }));

  return {
    exam: {
      id: exam.id,
      title: exam.title,
      course: exam.course,
      maxMarks: exam.maxMarks,
      passingMarks: exam.passingMarks,
      resultsPublished: exam.resultsPublished,
    },
    totalGraded: results.length,
    appeared: appeared.length,
    absent,
    average,
    highest,
    lowest,
    passCount,
    failCount,
    passPercentage,
    gradeDistribution,
  };
}

export async function getStudentPublishedResults(authUser: AuthUser, semesterFilter?: number) {
  if (authUser.role !== Role.STUDENT && authUser.role !== Role.ADMIN) {
    throw new AppError('Students can view their own published results here', 403, 'FORBIDDEN');
  }

  const results = await prisma.examResult.findMany({
    where: {
      studentId: authUser.id,
      exam: {
        resultsPublished: true,
        ...(semesterFilter ? { semester: semesterFilter } : {}),
      },
    },
    include: {
      exam: {
        include: {
          course: {
            select: { id: true, code: true, name: true, credits: true, semester: true },
          },
        },
      },
      reEvaluations: {
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
    orderBy: [{ exam: { semester: 'asc' } }, { exam: { examDate: 'asc' } }],
  });

  const bySemester = new Map<number, typeof results>();
  for (const r of results) {
    const sem = r.exam.semester;
    const list = bySemester.get(sem) ?? [];
    list.push(r);
    bySemester.set(sem, list);
  }

  const semesters = Array.from(bySemester.entries())
    .sort(([a], [b]) => a - b)
    .map(([semester, semResults]) => {
      // For SGPA, aggregate per-course best/latest exam gradePoint weighted by course credits
      const courseBest = new Map<
        string,
        { credits: number; gradePoint: number; isPassed: boolean }
      >();
      for (const r of semResults) {
        const prev = courseBest.get(r.exam.courseId);
        if (!prev || r.exam.type === 'FINAL') {
          courseBest.set(r.exam.courseId, {
            credits: r.exam.course.credits,
            gradePoint: r.gradePoint,
            isPassed: r.isPassed,
          });
        }
      }
      const courseEntries = Array.from(courseBest.values());
      const sgpa = calculateSGPA(courseEntries);
      const totalCredits = courseEntries.reduce((sum, c) => sum + c.credits, 0);
      const earnedCredits = courseEntries
        .filter((c) => c.isPassed)
        .reduce((sum, c) => sum + c.credits, 0);
      const allPassed = semResults.every((r) => r.isPassed);

      return {
        semester,
        sgpa,
        totalCredits,
        earnedCredits,
        status: allPassed ? 'PASS' : 'FAIL',
        results: semResults.map((r) => ({
          id: r.id,
          examId: r.examId,
          examTitle: r.exam.title,
          examType: r.exam.type,
          examDate: r.exam.examDate,
          courseCode: r.exam.course.code,
          courseName: r.exam.course.name,
          credits: r.exam.course.credits,
          maxMarks: r.exam.maxMarks,
          passingMarks: r.exam.passingMarks,
          marksObtained: r.marksObtained,
          isAbsent: r.isAbsent,
          percentage:
            r.exam.maxMarks > 0 ? Math.round((r.marksObtained / r.exam.maxMarks) * 10000) / 100 : 0,
          grade: r.grade,
          gradePoint: r.gradePoint,
          isPassed: r.isPassed,
          remarks: r.remarks,
          latestReEvaluation: r.reEvaluations[0] ?? null,
        })),
      };
    });

  // Overall CGPA across all semesters (need all published results even if semesterFilter was passed)
  const allForCgpa = semesterFilter
    ? await prisma.examResult.findMany({
        where: { studentId: authUser.id, exam: { resultsPublished: true } },
        include: { exam: { include: { course: { select: { credits: true } } } } },
      })
    : results;

  const cgpaByCourse = new Map<string, { credits: number; gradePoint: number }>();
  for (const r of allForCgpa) {
    cgpaByCourse.set(`${r.exam.semester}:${r.exam.courseId}`, {
      credits: r.exam.course.credits,
      gradePoint: r.gradePoint,
    });
  }
  const cgpa = calculateSGPA(Array.from(cgpaByCourse.values()));

  return {
    cgpa,
    semesters,
  };
}

export async function generateMarksheetPdf(authUser: AuthUser, semester: number) {
  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    include: { department: { select: { code: true, name: true } } },
  });
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const data = await getStudentPublishedResults(authUser, semester);
  const semData = data.semesters.find((s) => s.semester === semester);
  if (!semData || semData.results.length === 0) {
    throw new AppError(
      `No published results found for Semester ${semester}`,
      404,
      'NO_PUBLISHED_RESULTS',
    );
  }

  const pdfBuffer = generateSimplePdf({
    title: `STATEMENT OF MARKS — SEMESTER ${semester}`,
    subtitle: 'Official Electronic Marksheet (Published Results)',
    badge: semData.status,
    metadata: [
      { label: 'Student Name', value: user.name },
      {
        label: 'Roll / Enroll No',
        value: user.enrollmentNumber || user.rollNumber || user.id.slice(0, 10),
      },
      {
        label: 'Department',
        value: user.department ? `${user.department.code} - ${user.department.name}` : 'General',
      },
      { label: 'Semester', value: `Semester ${semester}` },
      { label: 'Email', value: user.email },
      { label: 'Issued Date', value: new Date().toISOString().slice(0, 10) },
    ],
    table: {
      columns: [
        { header: 'Course', width: 65 },
        { header: 'Exam', width: 135 },
        { header: 'Type', width: 60 },
        { header: 'Marks', width: 65 },
        { header: 'Grade', width: 45 },
        { header: 'GP', width: 35 },
        { header: 'Status', width: 55 },
      ],
      rows: semData.results.map((r) => [
        r.courseCode,
        r.examTitle,
        r.examType,
        r.isAbsent ? 'ABSENT' : `${r.marksObtained}/${r.maxMarks}`,
        r.grade,
        String(r.gradePoint),
        r.isPassed ? 'PASS' : 'FAIL',
      ]),
    },
    summaryLines: [
      { label: 'Semester SGPA', value: semData.sgpa.toFixed(2), highlight: true },
      { label: 'Cumulative CGPA', value: data.cgpa.toFixed(2), highlight: true },
      { label: 'Credits Earned', value: `${semData.earnedCredits} / ${semData.totalCredits}` },
      { label: 'Overall Result', value: semData.status },
    ],
    footerNote: `Verified electronic marksheet for ${user.name} • Campusly Examination Cell`,
  });

  return {
    buffer: pdfBuffer,
    filename: `marksheet-sem-${semester}-${user.rollNumber || user.id.slice(0, 8)}.pdf`,
  };
}

export async function createReEvaluationRequest(authUser: AuthUser, input: CreateReEvalInput) {
  if (authUser.role !== Role.STUDENT) {
    throw new AppError('Only students can submit re-evaluation requests', 403, 'FORBIDDEN');
  }

  const result = await prisma.examResult.findUnique({
    where: { id: input.resultId },
    include: {
      exam: {
        include: {
          course: { select: { id: true, code: true, name: true, teacherId: true } },
        },
      },
    },
  });

  if (!result || result.studentId !== authUser.id) {
    throw new AppError('Result not found', 404, 'RESULT_NOT_FOUND');
  }
  if (!result.exam.resultsPublished) {
    throw new AppError(
      'Cannot request re-evaluation before results are published',
      400,
      'RESULTS_NOT_PUBLISHED',
    );
  }

  const pending = await prisma.reEvaluationRequest.findFirst({
    where: { resultId: input.resultId, studentId: authUser.id, status: ReEvaluationStatus.PENDING },
  });
  if (pending) {
    throw new AppError(
      'A re-evaluation request is already pending for this exam',
      409,
      'REEVAL_ALREADY_PENDING',
    );
  }

  const created = await prisma.reEvaluationRequest.create({
    data: {
      resultId: input.resultId,
      studentId: authUser.id,
      reason: input.reason,
    },
  });

  if (result.exam.course.teacherId) {
    void notify([result.exam.course.teacherId], {
      type: 'EXAM',
      title: `Re-evaluation Requested: ${result.exam.course.code}`,
      body: `A student requested re-evaluation for ${result.exam.title}.`,
      link: '/exams',
      metadata: { reEvalId: created.id, examId: result.examId },
    }).catch(() => {});
  }

  return created;
}

export async function listReEvaluationRequests(authUser: AuthUser, status?: ReEvaluationStatus) {
  if (authUser.role === Role.STUDENT) {
    return prisma.reEvaluationRequest.findMany({
      where: { studentId: authUser.id, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
      include: {
        result: {
          include: {
            exam: { include: { course: { select: { code: true, name: true } } } },
          },
        },
        reviewer: { select: { id: true, name: true } },
      },
    });
  }

  if (authUser.role === Role.TEACHER) {
    return prisma.reEvaluationRequest.findMany({
      where: {
        ...(status ? { status } : {}),
        result: { exam: { course: { teacherId: authUser.id } } },
      },
      orderBy: { createdAt: 'desc' },
      include: {
        student: { select: { id: true, name: true, email: true, rollNumber: true } },
        result: {
          include: {
            exam: { include: { course: { select: { code: true, name: true } } } },
          },
        },
        reviewer: { select: { id: true, name: true } },
      },
    });
  }

  if (authUser.role === Role.ADMIN) {
    return prisma.reEvaluationRequest.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      include: {
        student: { select: { id: true, name: true, email: true, rollNumber: true } },
        result: {
          include: {
            exam: { include: { course: { select: { code: true, name: true } } } },
          },
        },
        reviewer: { select: { id: true, name: true } },
      },
    });
  }

  throw new AppError('Forbidden', 403, 'FORBIDDEN');
}

export async function reviewReEvaluationRequest(
  authUser: AuthUser,
  requestId: string,
  input: ReviewReEvalInput,
) {
  const existing = await prisma.reEvaluationRequest.findUnique({
    where: { id: requestId },
    include: {
      result: {
        include: {
          exam: { include: { course: { select: { id: true, code: true, teacherId: true } } } },
        },
      },
    },
  });

  if (!existing) {
    throw new AppError('Re-evaluation request not found', 404, 'REEVAL_NOT_FOUND');
  }

  await assertCanManageCourse(authUser, existing.result.exam.courseId);

  if (input.status === ReEvaluationStatus.APPROVED && input.revisedMarks !== undefined) {
    if (input.revisedMarks > existing.result.exam.maxMarks) {
      throw new AppError(
        `Revised marks cannot exceed max marks (${existing.result.exam.maxMarks})`,
        400,
        'INVALID_MARKS',
      );
    }

    const scale = await getActiveGradeScale();
    const calc = calculateGrade(
      input.revisedMarks,
      existing.result.exam.maxMarks,
      existing.result.exam.passingMarks,
      false,
      scale,
    );

    await prisma.examResult.update({
      where: { id: existing.resultId },
      data: {
        marksObtained: input.revisedMarks,
        isAbsent: false,
        grade: calc.grade,
        gradePoint: calc.gradePoint,
        isPassed: calc.isPassed,
        remarks: `Re-evaluated: ${input.reviewerRemark}`,
      },
    });
  }

  const updated = await prisma.reEvaluationRequest.update({
    where: { id: requestId },
    data: {
      status: input.status,
      reviewerId: authUser.id,
      reviewerRemark: input.reviewerRemark,
      revisedMarks: input.revisedMarks ?? null,
      reviewedAt: new Date(),
    },
  });

  void notify([existing.studentId], {
    type: 'EXAM',
    title: `Re-evaluation ${input.status}: ${existing.result.exam.course.code}`,
    body: input.reviewerRemark,
    link: '/exams',
    metadata: { reEvalId: updated.id, status: input.status },
  }).catch(() => {});

  return updated;
}

export async function dispatchUpcomingExamReminders() {
  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const upcoming = await prisma.exam.findMany({
    where: {
      examDate: { gte: normalizeDateUtc(now), lte: in24h },
      reminderSentAt: null,
    },
    include: {
      course: {
        select: {
          code: true,
          enrollments: { select: { studentId: true } },
        },
      },
    },
  });

  for (const exam of upcoming) {
    const studentIds = exam.course.enrollments.map((e) => e.studentId);
    if (studentIds.length > 0) {
      await notify(studentIds, {
        type: 'EXAM',
        title: `Upcoming Exam Reminder: ${exam.course.code} ${exam.title}`,
        body: `Scheduled on ${exam.examDate.toISOString().slice(0, 10)} at ${exam.startTime} in ${exam.room}.`,
        link: '/exams',
        metadata: { examId: exam.id },
      }).catch(() => {});
    }
    await prisma.exam.update({
      where: { id: exam.id },
      data: { reminderSentAt: new Date() },
    });
  }
}

export function startExamReminderCron() {
  registerScheduledJob({
    name: 'exam-reminders',
    intervalMs: 60 * 60 * 1000,
    intervalEnvVar: 'CRON_EXAM_INTERVAL_MS',
    enabledEnvVar: 'CRON_EXAM_ENABLED',
    run: dispatchUpcomingExamReminders,
  });
}
