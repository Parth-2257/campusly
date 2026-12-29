import { Prisma, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import { hashPassword } from '../../utils/password.util.js';
import type {
  BulkEnrollmentInput,
  CreateCourseInput,
  CreateDepartmentInput,
  CreateEnrollmentInput,
  CreateUserInput,
  ImportUsersCsvInput,
  ListAuditLogsQuery,
  ListCoursesQuery,
  ListUsersQuery,
  UpdateCourseInput,
  UpdateDepartmentInput,
  UpdateUserInput,
} from './admin.validation.js';

const adminUserSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  departmentId: true,
  semester: true,
  section: true,
  year: true,
  rollNumber: true,
  enrollmentNumber: true,
  designation: true,
  employeeId: true,
  phone: true,
  bio: true,
  avatarUrl: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  department: { select: { id: true, code: true, name: true } },
} satisfies Prisma.UserSelect;

async function recordAuditLog(params: {
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  metadata?: Prisma.InputJsonValue;
}) {
  await prisma.adminAuditLog.create({
    data: {
      actorId: params.actorId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      summary: params.summary,
      metadata: params.metadata,
    },
  });
}

async function assertDepartmentExists(departmentId: string) {
  const dept = await prisma.department.findUnique({
    where: { id: departmentId },
    select: { id: true, code: true, name: true },
  });
  if (!dept) {
    throw new AppError('Department not found', 404, 'DEPARTMENT_NOT_FOUND');
  }
  return dept;
}

async function assertTeacherExists(teacherId: string) {
  const teacher = await prisma.user.findUnique({
    where: { id: teacherId },
    select: { id: true, name: true, role: true },
  });
  if (!teacher || (teacher.role !== Role.TEACHER && teacher.role !== Role.ADMIN)) {
    throw new AppError('Valid teacher not found', 404, 'TEACHER_NOT_FOUND');
  }
  return teacher;
}

// ============================================================================
// Dashboard
// ============================================================================

export async function getAdminDashboard() {
  const [
    roleGroups,
    activeCount,
    inactiveCount,
    departmentsCount,
    coursesCount,
    enrollmentsCount,
    recentSignups,
    recentAuditLogs,
  ] = await Promise.all([
    prisma.user.groupBy({
      by: ['role'],
      _count: { _all: true },
    }),
    prisma.user.count({ where: { isActive: true } }),
    prisma.user.count({ where: { isActive: false } }),
    prisma.department.count(),
    prisma.course.count(),
    prisma.enrollment.count(),
    prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        department: { select: { id: true, code: true, name: true } },
      },
    }),
    prisma.adminAuditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: {
        actor: { select: { id: true, name: true, email: true, role: true } },
      },
    }),
  ]);

  const usersByRole: Record<Role, number> = {
    STUDENT: 0,
    TEACHER: 0,
    MODERATOR: 0,
    ADMIN: 0,
    CANTEEN_STAFF: 0,
    LIBRARIAN: 0,
    WARDEN: 0,
    PLACEMENT_OFFICER: 0,
    ALUMNI: 0,
    COUNSELLOR: 0,
    SECURITY: 0,
    SPORTS_STAFF: 0,
    DOCTOR: 0,
    TRANSPORT_MANAGER: 0,
    BUS_DRIVER: 0,
  };
  for (const row of roleGroups) {
    usersByRole[row.role] = row._count._all;
  }

  return {
    usersByRole: {
      ...usersByRole,
      total:
        usersByRole.STUDENT +
        usersByRole.TEACHER +
        usersByRole.MODERATOR +
        usersByRole.ADMIN +
        usersByRole.CANTEEN_STAFF +
        usersByRole.LIBRARIAN +
        usersByRole.WARDEN +
        usersByRole.PLACEMENT_OFFICER +
        usersByRole.ALUMNI +
        usersByRole.COUNSELLOR +
        usersByRole.SECURITY +
        usersByRole.SPORTS_STAFF +
        usersByRole.DOCTOR +
        usersByRole.TRANSPORT_MANAGER +
        usersByRole.BUS_DRIVER,
      active: activeCount,
      inactive: inactiveCount,
    },
    departmentsCount,
    coursesCount,
    enrollmentsCount,
    recentSignups,
    recentAuditLogs,
  };
}

// ============================================================================
// User Management & Bulk CSV Import
// ============================================================================

export async function listUsers(query: ListUsersQuery) {
  const where: Prisma.UserWhereInput = {};
  if (query.role) where.role = query.role;
  if (query.departmentId) where.departmentId = query.departmentId;
  if (query.isActive !== undefined) where.isActive = query.isActive;
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { email: { contains: query.search, mode: 'insensitive' } },
      { rollNumber: { contains: query.search, mode: 'insensitive' } },
      { enrollmentNumber: { contains: query.search, mode: 'insensitive' } },
      { employeeId: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [total, items] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: adminUserSelect,
      orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
      skip,
      take: query.limit,
    }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function createUser(actorId: string, input: CreateUserInput) {
  if (input.departmentId) {
    await assertDepartmentExists(input.departmentId);
  }

  const created = await prisma.user.create({
    data: {
      name: input.name,
      email: input.email,
      passwordHash: hashPassword(input.password),
      role: input.role,
      departmentId: input.departmentId ?? null,
      semester: input.semester ?? null,
      section: input.section ?? null,
      year: input.year ?? null,
      rollNumber: input.rollNumber ?? null,
      enrollmentNumber: input.enrollmentNumber ?? null,
      designation: input.designation ?? null,
      employeeId: input.employeeId ?? null,
      phone: input.phone ?? null,
      bio: input.bio ?? null,
      isActive: input.isActive,
    },
    select: adminUserSelect,
  });

  await recordAuditLog({
    actorId,
    action: 'USER_CREATE',
    entityType: 'USER',
    entityId: created.id,
    summary: `Created ${created.role} account for ${created.name} (${created.email})`,
    metadata: { role: created.role, departmentId: created.departmentId },
  });

  return created;
}

export async function updateUser(actorId: string, userId: string, input: UpdateUserInput) {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true, isActive: true },
  });
  if (!existing) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  if (actorId === userId && input.isActive === false) {
    throw new AppError('You cannot deactivate your own admin account', 400, 'SELF_DEACTIVATE');
  }
  if (actorId === userId && input.role && input.role !== Role.ADMIN) {
    throw new AppError('You cannot change your own admin role', 400, 'SELF_ROLE_CHANGE');
  }

  if (input.departmentId) {
    await assertDepartmentExists(input.departmentId);
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      name: input.name,
      email: input.email,
      role: input.role,
      departmentId: input.departmentId,
      semester: input.semester,
      section: input.section,
      year: input.year,
      rollNumber: input.rollNumber,
      enrollmentNumber: input.enrollmentNumber,
      designation: input.designation,
      employeeId: input.employeeId,
      phone: input.phone,
      bio: input.bio,
      isActive: input.isActive,
    },
    select: adminUserSelect,
  });

  await recordAuditLog({
    actorId,
    action: 'USER_UPDATE',
    entityType: 'USER',
    entityId: updated.id,
    summary: `Updated user ${updated.name} (${updated.email})`,
    metadata: {
      changedFields: Object.keys(input),
    },
  });

  return updated;
}

export async function setUserStatus(actorId: string, userId: string, isActive: boolean) {
  if (actorId === userId && !isActive) {
    throw new AppError('You cannot deactivate your own admin account', 400, 'SELF_DEACTIVATE');
  }

  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, isActive: true },
  });
  if (!existing) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      isActive,
      ...(isActive ? {} : { tokenVersion: { increment: 1 } }),
    },
    select: adminUserSelect,
  });

  await recordAuditLog({
    actorId,
    action: isActive ? 'USER_ACTIVATE' : 'USER_DEACTIVATE',
    entityType: 'USER',
    entityId: updated.id,
    summary: `${isActive ? 'Activated' : 'Deactivated'} account for ${updated.name} (${updated.email})`,
  });

  return updated;
}

export async function changeUserRole(actorId: string, userId: string, role: Role) {
  if (actorId === userId && role !== Role.ADMIN) {
    throw new AppError('You cannot remove your own ADMIN role', 400, 'SELF_ROLE_CHANGE');
  }

  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, role: true },
  });
  if (!existing) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { role },
    select: adminUserSelect,
  });

  await recordAuditLog({
    actorId,
    action: 'USER_ROLE_CHANGE',
    entityType: 'USER',
    entityId: updated.id,
    summary: `Changed role of ${updated.name} from ${existing.role} to ${role}`,
    metadata: { previousRole: existing.role, newRole: role },
  });

  return updated;
}

export async function resetUserPassword(actorId: string, userId: string, newPassword: string) {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true },
  });
  if (!existing) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: hashPassword(newPassword),
      tokenVersion: { increment: 1 },
    },
  });

  await recordAuditLog({
    actorId,
    action: 'USER_PASSWORD_RESET',
    entityType: 'USER',
    entityId: existing.id,
    summary: `Reset password for ${existing.name} (${existing.email})`,
  });

  return { id: existing.id, passwordReset: true };
}

/**
 * RFC-4180 compliant lightweight CSV parser (supports quoted fields & escaped quotes).
 */
export function parseCsvRows(csvText: string): string[][] {
  const normalized = csvText
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((v) => v.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((v) => v.length > 0)) {
    rows.push(row);
  }

  return rows;
}

const csvRowSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z
    .string()
    .trim()
    .email('Invalid email address')
    .transform((v) => v.toLowerCase()),
  role: z.nativeEnum(Role).default(Role.STUDENT),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  departmentCode: z.string().trim().optional(),
  semester: z.coerce.number().int().min(1).max(12).optional(),
  section: z
    .string()
    .trim()
    .max(10)
    .transform((v) => v.toUpperCase())
    .optional(),
  year: z.coerce.number().int().min(1).max(8).optional(),
  enrollmentNumber: z.string().trim().max(40).optional(),
  rollNumber: z.string().trim().max(40).optional(),
  designation: z.string().trim().max(80).optional(),
  employeeId: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(24).optional(),
});

export interface CsvImportErrorItem {
  row: number;
  email?: string;
  message: string;
}

export async function importUsersCsv(actorId: string, input: ImportUsersCsvInput) {
  const rows = parseCsvRows(input.csv);
  if (rows.length < 2) {
    throw new AppError(
      'CSV must include a header row and at least one data row',
      400,
      'INVALID_CSV',
    );
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const headerIdx = new Map<string, number>();
  headers.forEach((h, idx) => headerIdx.set(h, idx));

  if (!headerIdx.has('name') || !headerIdx.has('email')) {
    throw new AppError('CSV header must include "name" and "email" columns', 400, 'INVALID_CSV');
  }

  const departments = await prisma.department.findMany({ select: { id: true, code: true } });
  const deptByCode = new Map(departments.map((d) => [d.code.toUpperCase(), d.id]));

  const existingUsers = await prisma.user.findMany({
    select: { email: true, rollNumber: true, enrollmentNumber: true, employeeId: true },
  });
  const usedEmails = new Set(existingUsers.map((u) => u.email.toLowerCase()));
  const usedRolls = new Set(existingUsers.map((u) => u.rollNumber).filter(Boolean) as string[]);
  const usedEnrollments = new Set(
    existingUsers.map((u) => u.enrollmentNumber).filter(Boolean) as string[],
  );
  const usedEmployeeIds = new Set(
    existingUsers.map((u) => u.employeeId).filter(Boolean) as string[],
  );

  const getVal = (cells: string[], ...names: string[]): string | undefined => {
    for (const n of names) {
      const idx = headerIdx.get(n.toLowerCase());
      if (idx !== undefined) {
        const val = cells[idx]?.trim();
        if (val) return val;
      }
    }
    return undefined;
  };

  const errors: CsvImportErrorItem[] = [];
  const created: Array<{ id: string; name: string; email: string; role: Role }> = [];

  for (let r = 1; r < rows.length; r += 1) {
    const cells = rows[r];
    const rowNum = r + 1;
    const rawEmail = getVal(cells, 'email');

    const candidate = {
      name: getVal(cells, 'name') ?? '',
      email: rawEmail ?? '',
      role: (getVal(cells, 'role')?.toUpperCase() as Role | undefined) ?? Role.STUDENT,
      password: getVal(cells, 'password') ?? input.defaultPassword ?? '',
      departmentCode: getVal(cells, 'departmentcode', 'department'),
      semester: getVal(cells, 'semester'),
      section: getVal(cells, 'section'),
      year: getVal(cells, 'year'),
      enrollmentNumber: getVal(cells, 'enrollmentnumber', 'enrollment_number'),
      rollNumber: getVal(cells, 'rollnumber', 'roll_number'),
      designation: getVal(cells, 'designation'),
      employeeId: getVal(cells, 'employeeid', 'employee_id'),
      phone: getVal(cells, 'phone'),
    };

    const parsed = csvRowSchema.safeParse(candidate);
    if (!parsed.success) {
      errors.push({
        row: rowNum,
        email: rawEmail,
        message: parsed.error.issues.map((i) => i.message).join('; '),
      });
      continue;
    }

    const rowData = parsed.data;
    let departmentId: string | null = null;
    if (rowData.departmentCode) {
      const foundDept = deptByCode.get(rowData.departmentCode.toUpperCase());
      if (!foundDept) {
        errors.push({
          row: rowNum,
          email: rowData.email,
          message: `Unknown department code "${rowData.departmentCode}"`,
        });
        continue;
      }
      departmentId = foundDept;
    }

    if (usedEmails.has(rowData.email)) {
      errors.push({ row: rowNum, email: rowData.email, message: 'Duplicate email address' });
      continue;
    }
    if (rowData.rollNumber && usedRolls.has(rowData.rollNumber)) {
      errors.push({
        row: rowNum,
        email: rowData.email,
        message: `Duplicate rollNumber "${rowData.rollNumber}"`,
      });
      continue;
    }
    if (rowData.enrollmentNumber && usedEnrollments.has(rowData.enrollmentNumber)) {
      errors.push({
        row: rowNum,
        email: rowData.email,
        message: `Duplicate enrollmentNumber "${rowData.enrollmentNumber}"`,
      });
      continue;
    }
    if (rowData.employeeId && usedEmployeeIds.has(rowData.employeeId)) {
      errors.push({
        row: rowNum,
        email: rowData.email,
        message: `Duplicate employeeId "${rowData.employeeId}"`,
      });
      continue;
    }

    const user = await prisma.user.create({
      data: {
        name: rowData.name,
        email: rowData.email,
        passwordHash: hashPassword(rowData.password),
        role: rowData.role,
        departmentId,
        semester: rowData.semester ?? null,
        section: rowData.section ?? null,
        year: rowData.year ?? null,
        rollNumber: rowData.rollNumber ?? null,
        enrollmentNumber: rowData.enrollmentNumber ?? null,
        designation: rowData.designation ?? null,
        employeeId: rowData.employeeId ?? null,
        phone: rowData.phone ?? null,
        isActive: true,
      },
      select: { id: true, name: true, email: true, role: true },
    });

    usedEmails.add(rowData.email);
    if (rowData.rollNumber) usedRolls.add(rowData.rollNumber);
    if (rowData.enrollmentNumber) usedEnrollments.add(rowData.enrollmentNumber);
    if (rowData.employeeId) usedEmployeeIds.add(rowData.employeeId);
    created.push(user);
  }

  await recordAuditLog({
    actorId,
    action: 'USER_BULK_IMPORT',
    entityType: 'USER',
    summary: `Bulk CSV import: ${created.length} created, ${errors.length} failed`,
    metadata: {
      totalRows: rows.length - 1,
      createdCount: created.length,
      failedCount: errors.length,
    },
  });

  return {
    totalRows: rows.length - 1,
    createdCount: created.length,
    failedCount: errors.length,
    created,
    errors,
  };
}

// ============================================================================
// Departments CRUD (with deletion guard)
// ============================================================================

export async function listDepartments() {
  return prisma.department.findMany({
    orderBy: { code: 'asc' },
    include: {
      _count: {
        select: { users: true, courses: true, timetableEntries: true },
      },
    },
  });
}

export async function createDepartment(actorId: string, input: CreateDepartmentInput) {
  const dept = await prisma.department.create({
    data: { code: input.code, name: input.name },
    include: { _count: { select: { users: true, courses: true, timetableEntries: true } } },
  });

  await recordAuditLog({
    actorId,
    action: 'DEPARTMENT_CREATE',
    entityType: 'DEPARTMENT',
    entityId: dept.id,
    summary: `Created department ${dept.code} — ${dept.name}`,
  });

  return dept;
}

export async function updateDepartment(actorId: string, id: string, input: UpdateDepartmentInput) {
  const existing = await assertDepartmentExists(id);
  const dept = await prisma.department.update({
    where: { id },
    data: {
      code: input.code,
      name: input.name,
    },
    include: { _count: { select: { users: true, courses: true, timetableEntries: true } } },
  });

  await recordAuditLog({
    actorId,
    action: 'DEPARTMENT_UPDATE',
    entityType: 'DEPARTMENT',
    entityId: dept.id,
    summary: `Updated department ${existing.code} to ${dept.code} — ${dept.name}`,
  });

  return dept;
}

export async function deleteDepartment(actorId: string, id: string) {
  const existing = await assertDepartmentExists(id);

  const [userCount, courseCount, timetableCount] = await Promise.all([
    prisma.user.count({ where: { departmentId: id } }),
    prisma.course.count({ where: { departmentId: id } }),
    prisma.timetableEntry.count({ where: { departmentId: id } }),
  ]);

  if (userCount > 0 || courseCount > 0 || timetableCount > 0) {
    throw new AppError(
      `Cannot delete department "${existing.code}": ${userCount} user(s), ${courseCount} course(s), and ${timetableCount} timetable entry(ies) are still attached.`,
      409,
      'DEPARTMENT_IN_USE',
      { userCount, courseCount, timetableCount },
    );
  }

  await prisma.department.delete({ where: { id } });

  await recordAuditLog({
    actorId,
    action: 'DEPARTMENT_DELETE',
    entityType: 'DEPARTMENT',
    entityId: id,
    summary: `Deleted department ${existing.code} — ${existing.name}`,
  });

  return { id };
}

// ============================================================================
// Courses CRUD & Student Enrollments
// ============================================================================

const courseInclude = {
  department: { select: { id: true, code: true, name: true } },
  teacher: { select: { id: true, name: true, email: true } },
  _count: { select: { enrollments: true } },
} satisfies Prisma.CourseInclude;

export async function listCourses(query: ListCoursesQuery) {
  const where: Prisma.CourseWhereInput = {};
  if (query.departmentId) where.departmentId = query.departmentId;
  if (query.semester) where.semester = query.semester;
  if (query.teacherId) where.teacherId = query.teacherId;
  if (query.search) {
    where.OR = [
      { code: { contains: query.search, mode: 'insensitive' } },
      { name: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [total, items] = await Promise.all([
    prisma.course.count({ where }),
    prisma.course.findMany({
      where,
      include: courseInclude,
      orderBy: [{ code: 'asc' }],
      skip,
      take: query.limit,
    }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function createCourse(actorId: string, input: CreateCourseInput) {
  await assertDepartmentExists(input.departmentId);
  if (input.teacherId) {
    await assertTeacherExists(input.teacherId);
  }

  const course = await prisma.course.create({
    data: {
      code: input.code,
      name: input.name,
      credits: input.credits,
      departmentId: input.departmentId,
      semester: input.semester,
      teacherId: input.teacherId ?? null,
    },
    include: courseInclude,
  });

  await recordAuditLog({
    actorId,
    action: 'COURSE_CREATE',
    entityType: 'COURSE',
    entityId: course.id,
    summary: `Created course ${course.code} — ${course.name}`,
    metadata: { departmentId: course.departmentId, semester: course.semester },
  });

  return course;
}

export async function updateCourse(actorId: string, id: string, input: UpdateCourseInput) {
  const existing = await prisma.course.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  if (input.departmentId) {
    await assertDepartmentExists(input.departmentId);
  }
  if (input.teacherId) {
    await assertTeacherExists(input.teacherId);
  }

  const updated = await prisma.course.update({
    where: { id },
    data: {
      code: input.code,
      name: input.name,
      credits: input.credits,
      departmentId: input.departmentId,
      semester: input.semester,
      teacherId: input.teacherId,
    },
    include: courseInclude,
  });

  await recordAuditLog({
    actorId,
    action: 'COURSE_UPDATE',
    entityType: 'COURSE',
    entityId: updated.id,
    summary: `Updated course ${updated.code} — ${updated.name}`,
  });

  return updated;
}

export async function deleteCourse(actorId: string, id: string) {
  const existing = await prisma.course.findUnique({
    where: { id },
    select: { id: true, code: true, name: true },
  });
  if (!existing) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  await prisma.course.delete({ where: { id } });

  await recordAuditLog({
    actorId,
    action: 'COURSE_DELETE',
    entityType: 'COURSE',
    entityId: id,
    summary: `Deleted course ${existing.code} — ${existing.name}`,
  });

  return { id };
}

export async function listCourseEnrollments(courseId: string) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { id: true, code: true, name: true, semester: true, departmentId: true },
  });
  if (!course) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  const enrollments = await prisma.enrollment.findMany({
    where: { courseId },
    orderBy: { createdAt: 'desc' },
    include: {
      student: {
        select: {
          id: true,
          name: true,
          email: true,
          rollNumber: true,
          enrollmentNumber: true,
          semester: true,
          section: true,
          department: { select: { id: true, code: true, name: true } },
        },
      },
    },
  });

  return { course, enrollments };
}

export async function enrollStudent(actorId: string, input: CreateEnrollmentInput) {
  const [student, course] = await Promise.all([
    prisma.user.findUnique({
      where: { id: input.studentId },
      select: { id: true, name: true, email: true, role: true, isActive: true },
    }),
    prisma.course.findUnique({
      where: { id: input.courseId },
      select: { id: true, code: true, name: true },
    }),
  ]);

  if (!student) {
    throw new AppError('Student not found', 404, 'STUDENT_NOT_FOUND');
  }
  if (student.role !== Role.STUDENT) {
    throw new AppError('Only STUDENT users can be enrolled in courses', 400, 'INVALID_ROLE');
  }
  if (!course) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  const existing = await prisma.enrollment.findUnique({
    where: { studentId_courseId: { studentId: input.studentId, courseId: input.courseId } },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(
      `${student.name} is already enrolled in ${course.code}`,
      409,
      'ALREADY_ENROLLED',
    );
  }

  const enrollment = await prisma.enrollment.create({
    data: { studentId: input.studentId, courseId: input.courseId },
    include: {
      student: {
        select: { id: true, name: true, email: true, rollNumber: true, enrollmentNumber: true },
      },
    },
  });

  await recordAuditLog({
    actorId,
    action: 'ENROLLMENT_CREATE',
    entityType: 'ENROLLMENT',
    entityId: enrollment.id,
    summary: `Enrolled ${student.name} into ${course.code}`,
    metadata: { courseId: course.id, studentId: student.id },
  });

  return enrollment;
}

export async function bulkEnrollStudents(actorId: string, input: BulkEnrollmentInput) {
  const course = await prisma.course.findUnique({
    where: { id: input.courseId },
    select: { id: true, code: true, name: true },
  });
  if (!course) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  const uniqueIds = Array.from(new Set(input.studentIds));
  const users = await prisma.user.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true, name: true, role: true },
  });
  const userMap = new Map(users.map((u) => [u.id, u]));

  const errors: Array<{ studentId: string; message: string }> = [];
  const validStudentIds: string[] = [];

  for (const id of uniqueIds) {
    const u = userMap.get(id);
    if (!u) {
      errors.push({ studentId: id, message: 'Student not found' });
    } else if (u.role !== Role.STUDENT) {
      errors.push({ studentId: id, message: `${u.name} is not a STUDENT` });
    } else {
      validStudentIds.push(id);
    }
  }

  const existing = validStudentIds.length
    ? await prisma.enrollment.findMany({
        where: { courseId: input.courseId, studentId: { in: validStudentIds } },
        select: { studentId: true },
      })
    : [];
  const alreadySet = new Set(existing.map((e) => e.studentId));
  const toCreate = validStudentIds.filter((id) => !alreadySet.has(id));

  if (toCreate.length > 0) {
    await prisma.enrollment.createMany({
      data: toCreate.map((studentId) => ({ studentId, courseId: input.courseId })),
      skipDuplicates: true,
    });
  }

  const skippedCount = alreadySet.size;
  await recordAuditLog({
    actorId,
    action: 'ENROLLMENT_BULK',
    entityType: 'ENROLLMENT',
    entityId: course.id,
    summary: `Bulk enrolled ${toCreate.length} student(s) into ${course.code} (${skippedCount} already enrolled)`,
    metadata: {
      courseId: course.id,
      enrolledCount: toCreate.length,
      skippedCount,
      errorCount: errors.length,
    },
  });

  return {
    courseId: course.id,
    courseCode: course.code,
    enrolledCount: toCreate.length,
    skippedCount,
    errors,
  };
}

export async function unenrollStudent(actorId: string, enrollmentId: string) {
  const existing = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      student: { select: { name: true } },
      course: { select: { code: true } },
    },
  });
  if (!existing) {
    throw new AppError('Enrollment not found', 404, 'ENROLLMENT_NOT_FOUND');
  }

  await prisma.enrollment.delete({ where: { id: enrollmentId } });

  await recordAuditLog({
    actorId,
    action: 'ENROLLMENT_DELETE',
    entityType: 'ENROLLMENT',
    entityId: enrollmentId,
    summary: `Removed ${existing.student.name} from ${existing.course.code}`,
  });

  return { id: enrollmentId };
}

// ============================================================================
// Audit Logs
// ============================================================================

export async function listAuditLogs(query: ListAuditLogsQuery) {
  const where: Prisma.AdminAuditLogWhereInput = {};
  if (query.action) where.action = query.action;
  if (query.entityType) where.entityType = query.entityType;
  if (query.actorId) where.actorId = query.actorId;
  if (query.search) {
    where.OR = [
      { summary: { contains: query.search, mode: 'insensitive' } },
      { action: { contains: query.search, mode: 'insensitive' } },
      { actor: { name: { contains: query.search, mode: 'insensitive' } } },
    ];
  }
  if (query.startDate || query.endDate) {
    where.createdAt = {
      ...(query.startDate ? { gte: new Date(`${query.startDate}T00:00:00.000Z`) } : {}),
      ...(query.endDate ? { lte: new Date(`${query.endDate}T23:59:59.999Z`) } : {}),
    };
  }

  const skip = (query.page - 1) * query.limit;
  const [total, items] = await Promise.all([
    prisma.adminAuditLog.count({ where }),
    prisma.adminAuditLog.findMany({
      where,
      include: {
        actor: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.limit,
    }),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}
