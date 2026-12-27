import { Prisma, Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { hashPassword, verifyPassword } from '../../utils/password.util.js';
import type {
  ChangePasswordInput,
  DevSessionInput,
  PublicDirectoryQuery,
  UpdateMyProfileInput,
} from './users.validation.js';

export const ownProfileSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  departmentId: true,
  semester: true,
  section: true,
  rollNumber: true,
  enrollmentNumber: true,
  year: true,
  phone: true,
  bio: true,
  avatarUrl: true,
  designation: true,
  employeeId: true,
  tokenVersion: true,
  lastLogoutAllAt: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  department: {
    select: { id: true, code: true, name: true },
  },
} satisfies Prisma.UserSelect;

/**
 * Non-sensitive fields only — never exposes email, phone, passwordHash, rollNumber,
 * enrollmentNumber, employeeId, or token metadata.
 */
export const publicProfileSelect = {
  id: true,
  name: true,
  role: true,
  bio: true,
  avatarUrl: true,
  year: true,
  semester: true,
  section: true,
  designation: true,
  department: {
    select: { id: true, code: true, name: true },
  },
} satisfies Prisma.UserSelect;

export async function getMyProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: ownProfileSelect,
  });

  if (!user) {
    throw new AppError('User profile not found', 404, 'USER_NOT_FOUND');
  }

  return user;
}

export async function updateMyProfile(authUser: AuthUser, input: UpdateMyProfileInput) {
  const existing = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { id: true, role: true, isActive: true },
  });

  if (!existing || !existing.isActive) {
    throw new AppError('Active user account not found', 404, 'USER_NOT_FOUND');
  }

  if (input.departmentId) {
    const dept = await prisma.department.findUnique({
      where: { id: input.departmentId },
      select: { id: true },
    });
    if (!dept) {
      throw new AppError('Department not found', 404, 'DEPARTMENT_NOT_FOUND');
    }
  }

  const data: Prisma.UserUpdateInput = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.phone !== undefined) data.phone = input.phone;
  if (input.bio !== undefined) data.bio = input.bio;
  if (input.avatarUrl !== undefined) data.avatarUrl = input.avatarUrl;
  if (input.departmentId !== undefined) {
    data.department = input.departmentId
      ? { connect: { id: input.departmentId } }
      : { disconnect: true };
  }

  const effectiveRole = existing.role;
  if (effectiveRole === Role.STUDENT || effectiveRole === Role.ADMIN) {
    if (input.enrollmentNumber !== undefined) data.enrollmentNumber = input.enrollmentNumber;
    if (input.year !== undefined) data.year = input.year;
    if (input.semester !== undefined) data.semester = input.semester;
    if (input.section !== undefined) data.section = input.section;
  }

  if (effectiveRole === Role.TEACHER || effectiveRole === Role.ADMIN) {
    if (input.designation !== undefined) data.designation = input.designation;
    if (input.employeeId !== undefined) data.employeeId = input.employeeId;
  }

  try {
    return await prisma.user.update({
      where: { id: authUser.id },
      data,
      select: ownProfileSelect,
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(
        'Enrollment number or Employee ID is already assigned to another user',
        409,
        'CONFLICT',
      );
    }
    throw err;
  }
}

export async function changeMyPassword(userId: string, input: ChangePasswordInput) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true, isActive: true },
  });

  if (!user || !user.isActive) {
    throw new AppError('Active user account not found', 404, 'USER_NOT_FOUND');
  }

  const matches = verifyPassword(input.currentPassword, user.passwordHash);
  if (!matches) {
    throw new AppError('Current password is incorrect', 401, 'INVALID_CREDENTIALS');
  }

  const nextHash = hashPassword(input.newPassword);
  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: nextHash,
      tokenVersion: { increment: 1 },
    },
    select: { id: true, tokenVersion: true },
  });

  return {
    id: updated.id,
    tokenVersion: updated.tokenVersion,
    passwordChanged: true,
  };
}

export async function logoutAllDevices(userId: string) {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      tokenVersion: { increment: 1 },
      lastLogoutAllAt: new Date(),
    },
    select: {
      id: true,
      tokenVersion: true,
      lastLogoutAllAt: true,
    },
  });

  return {
    id: updated.id,
    tokenVersion: updated.tokenVersion,
    lastLogoutAllAt: updated.lastLogoutAllAt,
    revokedAllSessions: true,
  };
}

export function sanitizePublicProfile<
  T extends {
    id: string;
    name: string;
    role: Role;
    bio: string | null;
    avatarUrl: string | null;
    year: number | null;
    semester: number | null;
    section: string | null;
    designation: string | null;
    department: { id: string; code: string; name: string } | null;
  },
>(user: T) {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    bio: user.bio,
    avatarUrl: user.avatarUrl,
    department: user.department,
    ...(user.role === Role.STUDENT
      ? {
          year: user.year,
          semester: user.semester,
          section: user.section,
        }
      : {}),
    ...(user.role === Role.TEACHER || user.role === Role.ADMIN
      ? {
          designation: user.designation,
        }
      : {}),
  };
}

export async function getPublicProfile(targetUserId: string) {
  const user = await prisma.user.findFirst({
    where: { id: targetUserId, isActive: true },
    select: publicProfileSelect,
  });

  if (!user) {
    throw new AppError('Public profile not found', 404, 'USER_NOT_FOUND');
  }

  return sanitizePublicProfile(user);
}

export async function listPublicProfiles(query: PublicDirectoryQuery) {
  const where: Prisma.UserWhereInput = { isActive: true };

  if (query.role) where.role = query.role;
  if (query.departmentId) where.departmentId = query.departmentId;
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { designation: { contains: query.search, mode: 'insensitive' } },
      { department: { name: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      select: publicProfileSelect,
      orderBy: { name: 'asc' },
      skip,
      take: query.limit,
    }),
  ]);

  return {
    items: users.map(sanitizePublicProfile),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function listProfileDepartments() {
  return prisma.department.findMany({
    orderBy: { code: 'asc' },
    select: { id: true, code: true, name: true },
  });
}

/**
 * Session login endpoint (used directly and as /auth/login when no separate Auth module is mounted).
 */
export async function createDevSession(input: DevSessionInput) {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) {
    throw new AppError(
      'JWT_ACCESS_SECRET is not configured on the server',
      500,
      'SERVER_CONFIG_ERROR',
    );
  }

  const user = await prisma.user.findUnique({
    where: { email: input.email.toLowerCase() },
    select: {
      ...ownProfileSelect,
      passwordHash: true,
    },
  });

  if (!user || !user.isActive) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (!verifyPassword(input.password, user.passwordHash)) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const accessToken = jwt.sign(
    {
      sub: user.id,
      userId: user.id,
      email: user.email,
      role: user.role,
      departmentId: user.departmentId,
      semester: user.semester,
      section: user.section,
      tokenVersion: user.tokenVersion,
    },
    secret,
    { expiresIn: '7d' },
  );

  const { passwordHash: _ignored, ...safeUser } = user;
  void _ignored;

  return {
    accessToken,
    user: safeUser,
  };
}
