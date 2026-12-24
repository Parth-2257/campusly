import { AssignmentSubmissionStatus, type Prisma } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  ASSIGNMENT_UPLOAD_POLICY,
  persistUploadedFile,
  removeStoredFile,
  type StoredFileMeta,
} from '../../utils/storage.util.js';
import type {
  CreateAssignmentInput,
  GradeSubmissionInput,
  ListAssignmentsQuery,
  SubmitAssignmentInput,
  UpdateAssignmentInput,
} from './assignments.validation.js';

export type DerivedAssignmentStatus = 'PENDING' | 'SUBMITTED' | 'LATE' | 'GRADED';

export interface SubmissionDecision {
  allowed: boolean;
  isLate: boolean;
  status: AssignmentSubmissionStatus;
  reason?: string;
  code?: string;
  statusCode?: number;
}

export function deriveStudentAssignmentStatus(
  submission: { status: AssignmentSubmissionStatus } | null | undefined,
): DerivedAssignmentStatus {
  if (!submission) return 'PENDING';
  return submission.status;
}

export function evaluateSubmissionEligibility(params: {
  dueDate: Date;
  allowLateSubmission: boolean;
  now?: Date;
  existingStatus?: AssignmentSubmissionStatus | null;
}): SubmissionDecision {
  const now = params.now ?? new Date();

  if (params.existingStatus === AssignmentSubmissionStatus.GRADED) {
    return {
      allowed: false,
      isLate: false,
      status: AssignmentSubmissionStatus.GRADED,
      reason: 'This submission has already been graded and cannot be resubmitted.',
      code: 'ALREADY_GRADED',
      statusCode: 409,
    };
  }

  const isPastDeadline = now.getTime() > params.dueDate.getTime();
  if (isPastDeadline && !params.allowLateSubmission) {
    return {
      allowed: false,
      isLate: true,
      status: AssignmentSubmissionStatus.LATE,
      reason: 'The deadline has passed and late submissions are disabled for this assignment.',
      code: 'DEADLINE_PASSED',
      statusCode: 403,
    };
  }

  return {
    allowed: true,
    isLate: isPastDeadline,
    status: isPastDeadline ? AssignmentSubmissionStatus.LATE : AssignmentSubmissionStatus.SUBMITTED,
  };
}

export function assertValidGradeMarks(marks: number, maxMarks: number): void {
  if (!Number.isInteger(marks) || marks < 0 || marks > maxMarks) {
    throw new AppError(
      `Marks must be a whole number between 0 and ${maxMarks}`,
      400,
      'INVALID_MARKS',
    );
  }
}

export function assertCanManageCourseAssignments(
  user: AuthUser,
  course: { teacherId: string | null },
): void {
  if (user.role === 'ADMIN') return;
  if (user.role === 'TEACHER' && course.teacherId === user.id) return;
  throw new AppError(
    'You can only manage assignments for courses you teach',
    403,
    'COURSE_ACCESS_DENIED',
  );
}

export function assertCanManageAssignment(
  user: AuthUser,
  assignment: { teacherId: string; course: { teacherId: string | null } },
): void {
  if (user.role === 'ADMIN') return;
  if (
    user.role === 'TEACHER' &&
    (assignment.teacherId === user.id || assignment.course.teacherId === user.id)
  ) {
    return;
  }
  throw new AppError(
    'You do not have permission to manage this assignment',
    403,
    'ASSIGNMENT_ACCESS_DENIED',
  );
}

async function assertStudentEnrolled(studentId: string, courseId: string): Promise<void> {
  const enrollment = await prisma.enrollment.findUnique({
    where: { studentId_courseId: { studentId, courseId } },
    select: { id: true },
  });
  if (!enrollment) {
    throw new AppError('You are not enrolled in this course', 403, 'NOT_ENROLLED');
  }
}

export async function getAssignmentsMeta(user: AuthUser) {
  let courses;
  if (user.role === 'ADMIN') {
    courses = await prisma.course.findMany({
      include: { department: { select: { id: true, code: true, name: true } } },
      orderBy: { code: 'asc' },
    });
  } else if (user.role === 'TEACHER') {
    courses = await prisma.course.findMany({
      where: { teacherId: user.id },
      include: { department: { select: { id: true, code: true, name: true } } },
      orderBy: { code: 'asc' },
    });
  } else {
    const enrollments = await prisma.enrollment.findMany({
      where: { studentId: user.id },
      include: {
        course: {
          include: { department: { select: { id: true, code: true, name: true } } },
        },
      },
      orderBy: { course: { code: 'asc' } },
    });
    courses = enrollments.map((e) => e.course);
  }

  return { courses };
}

export async function getDashboardWidgets(user: AuthUser) {
  if (user.role === 'STUDENT') {
    const enrollments = await prisma.enrollment.findMany({
      where: { studentId: user.id },
      select: { courseId: true },
    });
    const courseIds = enrollments.map((e) => e.courseId);

    const assignments =
      courseIds.length === 0
        ? []
        : await prisma.assignment.findMany({
            where: { courseId: { in: courseIds } },
            include: {
              course: { select: { id: true, code: true, name: true } },
              submissions: {
                where: { studentId: user.id },
                select: { status: true, marks: true, isLate: true, submittedAt: true },
              },
            },
            orderBy: { dueDate: 'asc' },
          });

    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    let pendingCount = 0;
    let submittedCount = 0;
    let lateCount = 0;
    let gradedCount = 0;

    const dueSoon = assignments
      .map((a) => {
        const sub = a.submissions[0] ?? null;
        const status = deriveStudentAssignmentStatus(sub);
        if (status === 'PENDING') pendingCount += 1;
        else if (status === 'SUBMITTED') submittedCount += 1;
        else if (status === 'LATE') lateCount += 1;
        else if (status === 'GRADED') gradedCount += 1;

        return {
          id: a.id,
          title: a.title,
          dueDate: a.dueDate,
          maxMarks: a.maxMarks,
          allowLateSubmission: a.allowLateSubmission,
          course: a.course,
          status,
          marks: sub?.marks ?? null,
        };
      })
      .filter((a) => {
        const dueMs = new Date(a.dueDate).getTime();
        return (
          a.status === 'PENDING' && dueMs >= now - 24 * 60 * 60 * 1000 && dueMs <= now + sevenDaysMs
        );
      })
      .slice(0, 5);

    return {
      role: 'STUDENT' as const,
      dueSoon,
      stats: { pendingCount, submittedCount, lateCount, gradedCount },
    };
  }

  const courseWhere: Prisma.AssignmentWhereInput =
    user.role === 'ADMIN'
      ? {}
      : { OR: [{ teacherId: user.id }, { course: { teacherId: user.id } }] };

  const assignments = await prisma.assignment.findMany({
    where: courseWhere,
    include: {
      course: { select: { id: true, code: true, name: true } },
      submissions: { select: { status: true } },
    },
    orderBy: { dueDate: 'asc' },
  });

  const needsGrading = assignments
    .map((a) => {
      const ungradedCount = a.submissions.filter(
        (s) => s.status !== AssignmentSubmissionStatus.GRADED,
      ).length;
      const gradedCount = a.submissions.filter(
        (s) => s.status === AssignmentSubmissionStatus.GRADED,
      ).length;
      return {
        id: a.id,
        title: a.title,
        dueDate: a.dueDate,
        maxMarks: a.maxMarks,
        course: a.course,
        ungradedCount,
        gradedCount,
        totalSubmissions: a.submissions.length,
      };
    })
    .filter((a) => a.ungradedCount > 0)
    .slice(0, 5);

  const totalUngraded = assignments.reduce(
    (sum, a) =>
      sum + a.submissions.filter((s) => s.status !== AssignmentSubmissionStatus.GRADED).length,
    0,
  );

  return {
    role: user.role,
    needsGrading,
    stats: {
      totalAssignments: assignments.length,
      totalUngraded,
    },
  };
}

export async function listAssignments(user: AuthUser, query: ListAssignmentsQuery) {
  const where: Prisma.AssignmentWhereInput = {};

  if (query.courseId) {
    where.courseId = query.courseId;
  }

  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  if (user.role === 'STUDENT') {
    const enrollments = await prisma.enrollment.findMany({
      where: { studentId: user.id },
      select: { courseId: true },
    });
    const enrolledIds = enrollments.map((e) => e.courseId);

    if (query.courseId && !enrolledIds.includes(query.courseId)) {
      throw new AppError('You are not enrolled in this course', 403, 'NOT_ENROLLED');
    }

    if (enrolledIds.length === 0) {
      return [];
    }

    where.courseId = query.courseId ? query.courseId : { in: enrolledIds };

    const items = await prisma.assignment.findMany({
      where,
      include: {
        course: { select: { id: true, code: true, name: true, semester: true } },
        teacher: { select: { id: true, name: true, email: true } },
        submissions: {
          where: { studentId: user.id },
          take: 1,
        },
      },
      orderBy: { dueDate: 'asc' },
    });

    const mapped = items.map((a) => {
      const mySubmission = a.submissions[0] ?? null;
      const derivedStatus = deriveStudentAssignmentStatus(mySubmission);
      return {
        id: a.id,
        courseId: a.courseId,
        teacherId: a.teacherId,
        title: a.title,
        description: a.description,
        dueDate: a.dueDate,
        maxMarks: a.maxMarks,
        allowLateSubmission: a.allowLateSubmission,
        attachmentUrl: a.attachmentUrl,
        attachmentName: a.attachmentName,
        attachmentMimeType: a.attachmentMimeType,
        attachmentSize: a.attachmentSize,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
        course: a.course,
        teacher: a.teacher,
        status: derivedStatus,
        mySubmission,
      };
    });

    return query.status ? mapped.filter((a) => a.status === query.status) : mapped;
  }

  if (user.role === 'TEACHER') {
    where.AND = [
      {
        OR: [{ teacherId: user.id }, { course: { teacherId: user.id } }],
      },
    ];
  }

  const items = await prisma.assignment.findMany({
    where,
    include: {
      course: {
        select: {
          id: true,
          code: true,
          name: true,
          semester: true,
          _count: { select: { enrollments: true } },
        },
      },
      teacher: { select: { id: true, name: true, email: true } },
      submissions: { select: { status: true } },
    },
    orderBy: { dueDate: 'desc' },
  });

  return items.map((a) => {
    const totalSubmissions = a.submissions.length;
    const gradedCount = a.submissions.filter(
      (s) => s.status === AssignmentSubmissionStatus.GRADED,
    ).length;
    const lateCount = a.submissions.filter(
      (s) => s.status === AssignmentSubmissionStatus.LATE,
    ).length;
    const ungradedCount = totalSubmissions - gradedCount;

    return {
      id: a.id,
      courseId: a.courseId,
      teacherId: a.teacherId,
      title: a.title,
      description: a.description,
      dueDate: a.dueDate,
      maxMarks: a.maxMarks,
      allowLateSubmission: a.allowLateSubmission,
      attachmentUrl: a.attachmentUrl,
      attachmentName: a.attachmentName,
      attachmentMimeType: a.attachmentMimeType,
      attachmentSize: a.attachmentSize,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      course: {
        id: a.course.id,
        code: a.course.code,
        name: a.course.name,
        semester: a.course.semester,
      },
      teacher: a.teacher,
      stats: {
        enrolledCount: a.course._count.enrollments,
        totalSubmissions,
        gradedCount,
        ungradedCount,
        lateCount,
      },
    };
  });
}

export async function getAssignmentById(user: AuthUser, id: string) {
  const assignment = await prisma.assignment.findUnique({
    where: { id },
    include: {
      course: {
        select: {
          id: true,
          code: true,
          name: true,
          semester: true,
          teacherId: true,
          _count: { select: { enrollments: true } },
        },
      },
      teacher: { select: { id: true, name: true, email: true } },
    },
  });

  if (!assignment) {
    throw new AppError('Assignment not found', 404, 'NOT_FOUND');
  }

  if (user.role === 'STUDENT') {
    await assertStudentEnrolled(user.id, assignment.courseId);
    const mySubmission = await prisma.assignmentSubmission.findUnique({
      where: { assignmentId_studentId: { assignmentId: id, studentId: user.id } },
      include: { gradedBy: { select: { id: true, name: true } } },
    });
    return {
      ...assignment,
      status: deriveStudentAssignmentStatus(mySubmission),
      mySubmission,
    };
  }

  assertCanManageAssignment(user, assignment);
  const submissions = await prisma.assignmentSubmission.findMany({
    where: { assignmentId: id },
    select: { status: true },
  });
  const totalSubmissions = submissions.length;
  const gradedCount = submissions.filter(
    (s) => s.status === AssignmentSubmissionStatus.GRADED,
  ).length;

  return {
    ...assignment,
    stats: {
      enrolledCount: assignment.course._count.enrollments,
      totalSubmissions,
      gradedCount,
      ungradedCount: totalSubmissions - gradedCount,
    },
  };
}

export async function createAssignment(
  user: AuthUser,
  input: CreateAssignmentInput,
  file?: Express.Multer.File,
) {
  const course = await prisma.course.findUnique({
    where: { id: input.courseId },
    select: { id: true, teacherId: true, code: true, name: true },
  });

  if (!course) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  assertCanManageCourseAssignments(user, course);

  let stored: StoredFileMeta | null = null;
  if (file) {
    stored = await persistUploadedFile(file, ASSIGNMENT_UPLOAD_POLICY);
  }

  return prisma.assignment.create({
    data: {
      courseId: input.courseId,
      teacherId: user.id,
      title: input.title,
      description: input.description,
      dueDate: input.dueDate,
      maxMarks: input.maxMarks,
      allowLateSubmission: input.allowLateSubmission,
      attachmentUrl: stored?.url ?? null,
      attachmentName: stored?.name ?? null,
      attachmentMimeType: stored?.mimeType ?? null,
      attachmentSize: stored?.size ?? null,
    },
    include: {
      course: { select: { id: true, code: true, name: true, semester: true } },
      teacher: { select: { id: true, name: true, email: true } },
    },
  });
}

export async function updateAssignment(
  user: AuthUser,
  id: string,
  input: UpdateAssignmentInput,
  file?: Express.Multer.File,
) {
  const existing = await prisma.assignment.findUnique({
    where: { id },
    include: { course: { select: { teacherId: true } } },
  });

  if (!existing) {
    throw new AppError('Assignment not found', 404, 'NOT_FOUND');
  }

  assertCanManageAssignment(user, existing);

  let attachmentUpdate: Prisma.AssignmentUpdateInput = {};
  let oldAttachmentToRemove: string | null = null;

  if (file) {
    const stored = await persistUploadedFile(file, ASSIGNMENT_UPLOAD_POLICY);
    oldAttachmentToRemove = existing.attachmentUrl;
    attachmentUpdate = {
      attachmentUrl: stored.url,
      attachmentName: stored.name,
      attachmentMimeType: stored.mimeType,
      attachmentSize: stored.size,
    };
  } else if (input.removeAttachment && existing.attachmentUrl) {
    oldAttachmentToRemove = existing.attachmentUrl;
    attachmentUpdate = {
      attachmentUrl: null,
      attachmentName: null,
      attachmentMimeType: null,
      attachmentSize: null,
    };
  }

  const updated = await prisma.assignment.update({
    where: { id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
      ...(input.maxMarks !== undefined ? { maxMarks: input.maxMarks } : {}),
      ...(input.allowLateSubmission !== undefined
        ? { allowLateSubmission: input.allowLateSubmission }
        : {}),
      ...attachmentUpdate,
    },
    include: {
      course: { select: { id: true, code: true, name: true, semester: true } },
      teacher: { select: { id: true, name: true, email: true } },
    },
  });

  if (oldAttachmentToRemove) {
    await removeStoredFile(oldAttachmentToRemove);
  }

  return updated;
}

export async function deleteAssignment(user: AuthUser, id: string) {
  const existing = await prisma.assignment.findUnique({
    where: { id },
    include: {
      course: { select: { teacherId: true } },
      submissions: { select: { fileUrl: true } },
    },
  });

  if (!existing) {
    throw new AppError('Assignment not found', 404, 'NOT_FOUND');
  }

  assertCanManageAssignment(user, existing);

  await prisma.assignment.delete({ where: { id } });

  await removeStoredFile(existing.attachmentUrl);
  for (const sub of existing.submissions) {
    await removeStoredFile(sub.fileUrl);
  }

  return { id };
}

export async function submitAssignment(
  user: AuthUser,
  assignmentId: string,
  input: SubmitAssignmentInput,
  file?: Express.Multer.File,
) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    select: {
      id: true,
      courseId: true,
      dueDate: true,
      allowLateSubmission: true,
    },
  });

  if (!assignment) {
    throw new AppError('Assignment not found', 404, 'NOT_FOUND');
  }

  await assertStudentEnrolled(user.id, assignment.courseId);

  const existing = await prisma.assignmentSubmission.findUnique({
    where: { assignmentId_studentId: { assignmentId, studentId: user.id } },
  });

  const decision = evaluateSubmissionEligibility({
    dueDate: assignment.dueDate,
    allowLateSubmission: assignment.allowLateSubmission,
    existingStatus: existing?.status ?? null,
  });

  if (!decision.allowed) {
    throw new AppError(
      decision.reason ?? 'Submission not allowed',
      decision.statusCode ?? 403,
      decision.code ?? 'SUBMISSION_NOT_ALLOWED',
    );
  }

  const trimmedText = input.textContent?.trim() || null;
  const hasExistingFile = Boolean(existing?.fileUrl);
  if (!trimmedText && !file && !hasExistingFile) {
    throw new AppError(
      'Please provide a text response or attach a submission file',
      400,
      'EMPTY_SUBMISSION',
    );
  }

  let stored: StoredFileMeta | null = null;
  if (file) {
    stored = await persistUploadedFile(file, ASSIGNMENT_UPLOAD_POLICY);
  }

  const oldFileUrl = stored && existing?.fileUrl ? existing.fileUrl : null;
  const now = new Date();

  const submission = await prisma.assignmentSubmission.upsert({
    where: { assignmentId_studentId: { assignmentId, studentId: user.id } },
    create: {
      assignmentId,
      studentId: user.id,
      textContent: trimmedText,
      fileUrl: stored?.url ?? null,
      fileName: stored?.name ?? null,
      fileMimeType: stored?.mimeType ?? null,
      fileSize: stored?.size ?? null,
      status: decision.status,
      isLate: decision.isLate,
      submittedAt: now,
    },
    update: {
      textContent: trimmedText,
      ...(stored
        ? {
            fileUrl: stored.url,
            fileName: stored.name,
            fileMimeType: stored.mimeType,
            fileSize: stored.size,
          }
        : {}),
      status: decision.status,
      isLate: decision.isLate,
      submittedAt: now,
    },
  });

  if (oldFileUrl) {
    await removeStoredFile(oldFileUrl);
  }

  return submission;
}

export async function listSubmissionsForAssignment(user: AuthUser, assignmentId: string) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: {
      course: { select: { id: true, code: true, name: true, teacherId: true } },
    },
  });

  if (!assignment) {
    throw new AppError('Assignment not found', 404, 'NOT_FOUND');
  }

  assertCanManageAssignment(user, assignment);

  const [submissions, enrollments] = await Promise.all([
    prisma.assignmentSubmission.findMany({
      where: { assignmentId },
      include: {
        student: {
          select: { id: true, name: true, email: true, rollNumber: true, section: true },
        },
        gradedBy: { select: { id: true, name: true } },
      },
      orderBy: { submittedAt: 'desc' },
    }),
    prisma.enrollment.findMany({
      where: { courseId: assignment.courseId },
      include: {
        student: {
          select: { id: true, name: true, email: true, rollNumber: true, section: true },
        },
      },
      orderBy: { student: { name: 'asc' } },
    }),
  ]);

  const submittedIds = new Set(submissions.map((s) => s.studentId));
  const pendingStudents = enrollments
    .filter((e) => !submittedIds.has(e.studentId))
    .map((e) => e.student);

  return {
    assignment: {
      id: assignment.id,
      title: assignment.title,
      dueDate: assignment.dueDate,
      maxMarks: assignment.maxMarks,
      allowLateSubmission: assignment.allowLateSubmission,
      course: assignment.course,
    },
    submissions,
    pendingStudents,
  };
}

export async function gradeSubmission(
  user: AuthUser,
  assignmentId: string,
  submissionId: string,
  input: GradeSubmissionInput,
) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { course: { select: { teacherId: true } } },
  });

  if (!assignment) {
    throw new AppError('Assignment not found', 404, 'NOT_FOUND');
  }

  assertCanManageAssignment(user, assignment);
  assertValidGradeMarks(input.marks, assignment.maxMarks);

  const submission = await prisma.assignmentSubmission.findFirst({
    where: { id: submissionId, assignmentId },
  });

  if (!submission) {
    throw new AppError('Submission not found for this assignment', 404, 'NOT_FOUND');
  }

  return prisma.assignmentSubmission.update({
    where: { id: submission.id },
    data: {
      marks: input.marks,
      feedback: input.feedback?.trim() || null,
      status: AssignmentSubmissionStatus.GRADED,
      gradedById: user.id,
      gradedAt: new Date(),
    },
    include: {
      student: {
        select: { id: true, name: true, email: true, rollNumber: true, section: true },
      },
      gradedBy: { select: { id: true, name: true } },
    },
  });
}

export async function getAssignmentAttachmentMeta(user: AuthUser, assignmentId: string) {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: { course: { select: { teacherId: true } } },
  });

  if (!assignment) {
    throw new AppError('Assignment not found', 404, 'NOT_FOUND');
  }

  if (user.role === 'STUDENT') {
    await assertStudentEnrolled(user.id, assignment.courseId);
  } else {
    assertCanManageAssignment(user, assignment);
  }

  if (!assignment.attachmentUrl || !assignment.attachmentName) {
    throw new AppError('This assignment does not have an attachment', 404, 'FILE_NOT_FOUND');
  }

  return {
    url: assignment.attachmentUrl,
    name: assignment.attachmentName,
    mimeType: assignment.attachmentMimeType ?? 'application/octet-stream',
  };
}

export async function getSubmissionFileMeta(
  user: AuthUser,
  assignmentId: string,
  submissionId: string,
) {
  const submission = await prisma.assignmentSubmission.findFirst({
    where: { id: submissionId, assignmentId },
    include: {
      assignment: {
        include: { course: { select: { teacherId: true } } },
      },
    },
  });

  if (!submission) {
    throw new AppError('Submission not found', 404, 'NOT_FOUND');
  }

  if (user.role === 'STUDENT') {
    if (submission.studentId !== user.id) {
      throw new AppError(
        'You can only download your own submission file',
        403,
        'SUBMISSION_ACCESS_DENIED',
      );
    }
  } else {
    assertCanManageAssignment(user, submission.assignment);
  }

  if (!submission.fileUrl || !submission.fileName) {
    throw new AppError('No file attached to this submission', 404, 'FILE_NOT_FOUND');
  }

  return {
    url: submission.fileUrl,
    name: submission.fileName,
    mimeType: submission.fileMimeType ?? 'application/octet-stream',
  };
}
