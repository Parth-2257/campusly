import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import request from 'supertest';
import { Role } from '@prisma/client';
import { createApp } from '../app.js';
import { prisma } from '../config/db.js';
import { hashPassword } from '../utils/password.util.js';

export const TEST_PASSWORD = process.env.SEED_DEFAULT_PASSWORD || 'Campusly@123';

export const SEEDED_ACCOUNTS = {
  ADMIN: 'admin@campusly.local',
  TEACHER: 'anita.sharma@campusly.local',
  TEACHER_2: 'rajesh.verma@campusly.local',
  STUDENT: 'aarav.patel@campusly.local',
  STUDENT_2: 'meera.nair@campusly.local',
  STUDENT_3: 'rohan.das@campusly.local',
  MODERATOR: 'moderator@campusly.local',
  CANTEEN_STAFF: 'canteen@campusly.local',
  LIBRARIAN: 'librarian@campusly.local',
  WARDEN: 'warden@campusly.local',
  PLACEMENT_OFFICER: 'placement@campusly.local',
  ALUMNI: 'rohan.kapoor@campusly.local',
  COUNSELLOR: 'counsellor@campusly.local',
  SECURITY: 'security@campusly.local',
  SPORTS_STAFF: 'sports.staff@campusly.local',
  DOCTOR: 'dr.sharma@campusly.local',
  TRANSPORT_MANAGER: 'transport@campusly.local',
  BUS_DRIVER: 'driver@campusly.local',
} as const;

export type SeededAccountKey = keyof typeof SEEDED_ACCOUNTS;

export interface LoggedInSession {
  accessToken: string;
  refreshToken: string;
  authHeader: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: Role;
    departmentId: string | null;
    semester: number | null;
    section: string | null;
  };
}

let cachedApp: Express | null = null;

export function getTestApp(): Express {
  if (!cachedApp) {
    cachedApp = createApp();
  }
  return cachedApp;
}

const sessionCache = new Map<string, LoggedInSession>();

export function clearSessionCache() {
  sessionCache.clear();
}

export async function loginAs(
  roleOrKey: SeededAccountKey | Role,
  app: Express = getTestApp(),
): Promise<LoggedInSession> {
  const email = SEEDED_ACCOUNTS[roleOrKey as SeededAccountKey];
  if (!email) {
    throw new Error(`No seeded account configured for ${roleOrKey}`);
  }

  const cached = sessionCache.get(email);
  if (cached) return cached;

  const session = await loginWithEmail(email, TEST_PASSWORD, app);
  sessionCache.set(email, session);
  return session;
}

export async function loginWithEmail(
  email: string,
  password: string = TEST_PASSWORD,
  app: Express = getTestApp(),
): Promise<LoggedInSession> {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password });

  if (res.status !== 200 || !res.body?.data?.accessToken) {
    throw new Error(
      `Failed to log in as ${email}: status=${res.status} body=${JSON.stringify(res.body)}`,
    );
  }

  const { accessToken, refreshToken, user } = res.body.data;
  return {
    accessToken,
    refreshToken,
    authHeader: `Bearer ${accessToken}`,
    user,
  };
}

export function uniqueSuffix(): string {
  return randomUUID().slice(0, 8);
}

export async function createTestDepartment(overrides?: { code?: string; name?: string }) {
  const suffix = uniqueSuffix().toUpperCase();
  return prisma.department.create({
    data: {
      code: overrides?.code ?? `T${suffix}`,
      name: overrides?.name ?? `Test Department ${suffix}`,
    },
  });
}

export async function createTestUser(overrides?: {
  email?: string;
  name?: string;
  role?: Role;
  departmentId?: string | null;
  semester?: number | null;
  section?: string | null;
  password?: string;
}) {
  const suffix = uniqueSuffix();
  const dept =
    overrides?.departmentId !== undefined
      ? overrides.departmentId
      : ((await prisma.department.findFirst({ where: { code: 'CSE' } }))?.id ?? null);

  return prisma.user.create({
    data: {
      email: overrides?.email ?? `test.${suffix}@campusly.local`,
      name: overrides?.name ?? `Test User ${suffix}`,
      passwordHash: hashPassword(overrides?.password ?? TEST_PASSWORD),
      role: overrides?.role ?? Role.STUDENT,
      departmentId: dept,
      semester: overrides?.semester ?? 4,
      section: overrides?.section ?? 'A',
    },
  });
}

export async function createTestCourse(overrides?: {
  code?: string;
  name?: string;
  departmentId?: string;
  semester?: number;
  credits?: number;
}) {
  const suffix = uniqueSuffix().toUpperCase();
  const deptId =
    overrides?.departmentId ??
    (await prisma.department.findFirstOrThrow({ where: { code: 'CSE' } })).id;

  return prisma.course.create({
    data: {
      code: overrides?.code ?? `TST-${suffix}`,
      name: overrides?.name ?? `Test Course ${suffix}`,
      departmentId: deptId,
      semester: overrides?.semester ?? 4,
      credits: overrides?.credits ?? 4,
    },
  });
}
