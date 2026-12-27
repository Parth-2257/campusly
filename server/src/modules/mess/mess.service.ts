import { DayOfWeek, MealType, Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { MESS_ISSUE_IMAGE_POLICY, persistUploadedFile } from '../../utils/storage.util.js';
import { notify } from '../notifications/notifications.service.js';
import {
  assertCanManageHostel,
  dayOfWeekFromDate,
  getManagedHostelIds,
  toUtcDateOnly,
} from '../hostel/hostel.shared.js';

const MEAL_START_HOURS: Record<MealType, number> = {
  BREAKFAST: 8,
  LUNCH: 13,
  SNACKS: 17,
  DINNER: 20,
};

export function getMessSkipCutoffHours(): number {
  const raw = Number(process.env.MESS_SKIP_CUTOFF_HOURS ?? 2);
  return Number.isFinite(raw) && raw >= 0 ? raw : 2;
}

export function isBeforeSkipCutoff(
  mealDate: Date,
  mealType: MealType,
  now: Date = new Date(),
  cutoffHours: number = getMessSkipCutoffHours(),
): boolean {
  const mealStart = new Date(
    Date.UTC(
      mealDate.getUTCFullYear(),
      mealDate.getUTCMonth(),
      mealDate.getUTCDate(),
      MEAL_START_HOURS[mealType],
      0,
      0,
    ),
  );
  const cutoffMs = mealStart.getTime() - cutoffHours * 3_600_000;
  return now.getTime() < cutoffMs;
}

async function resolveStudentHostelId(userId: string): Promise<string> {
  const alloc = await prisma.hostelAllocation.findFirst({
    where: { studentId: userId, isActive: true },
    select: { hostelId: true },
  });
  if (!alloc) {
    throw new AppError(
      'You must be allocated to a hostel to access its mess',
      400,
      'NO_ALLOCATION',
    );
  }
  return alloc.hostelId;
}

export async function getMenu(actor: AuthUser, hostelIdParam?: string) {
  let hostelId = hostelIdParam;
  if (!hostelId) {
    if (actor.role === Role.STUDENT) {
      hostelId = await resolveStudentHostelId(actor.id);
    } else {
      const ids = await getManagedHostelIds(actor);
      hostelId = ids[0];
    }
  }
  if (!hostelId) {
    return { hostelId: null, todayDay: dayOfWeekFromDate(new Date()), today: null, week: [] };
  }

  const week = await prisma.hostelMessMenu.findMany({
    where: { hostelId },
    orderBy: { dayOfWeek: 'asc' },
  });
  const dayOrder: DayOfWeek[] = [
    DayOfWeek.MONDAY,
    DayOfWeek.TUESDAY,
    DayOfWeek.WEDNESDAY,
    DayOfWeek.THURSDAY,
    DayOfWeek.FRIDAY,
    DayOfWeek.SATURDAY,
    DayOfWeek.SUNDAY,
  ];
  week.sort((a, b) => dayOrder.indexOf(a.dayOfWeek) - dayOrder.indexOf(b.dayOfWeek));
  const todayDay = dayOfWeekFromDate(new Date());
  const today = week.find((m) => m.dayOfWeek === todayDay) ?? null;

  return { hostelId, todayDay, today, week };
}

export async function upsertMenu(
  actor: AuthUser,
  data: {
    hostelId: string;
    dayOfWeek: DayOfWeek;
    breakfast: string;
    lunch: string;
    snacks: string;
    dinner: string;
  },
) {
  await assertCanManageHostel(actor, data.hostelId);
  return prisma.hostelMessMenu.upsert({
    where: { hostelId_dayOfWeek: { hostelId: data.hostelId, dayOfWeek: data.dayOfWeek } },
    create: { ...data, updatedById: actor.id },
    update: { ...data, updatedById: actor.id },
  });
}

export async function skipMeal(
  actor: AuthUser,
  data: { mealDate: string; mealType: MealType; reason?: string },
) {
  const hostelId = await resolveStudentHostelId(actor.id);
  const mealDate = toUtcDateOnly(data.mealDate);
  const cutoffHours = getMessSkipCutoffHours();
  if (!isBeforeSkipCutoff(mealDate, data.mealType, new Date(), cutoffHours)) {
    throw new AppError(
      `Meal skip cut-off has passed (must skip at least ${cutoffHours}h before meal start)`,
      400,
      'CUTOFF_PASSED',
    );
  }

  return prisma.hostelMealSkip.upsert({
    where: {
      studentId_mealDate_mealType: {
        studentId: actor.id,
        mealDate,
        mealType: data.mealType,
      },
    },
    create: {
      hostelId,
      studentId: actor.id,
      mealDate,
      mealType: data.mealType,
      reason: data.reason,
    },
    update: { reason: data.reason },
  });
}

export async function cancelMealSkip(actor: AuthUser, skipId: string) {
  const skip = await prisma.hostelMealSkip.findUnique({ where: { id: skipId } });
  if (!skip || skip.studentId !== actor.id) {
    throw new AppError('Meal skip not found', 404, 'NOT_FOUND');
  }
  await prisma.hostelMealSkip.delete({ where: { id: skipId } });
  return { id: skipId, cancelled: true };
}

export async function getMySkips(actor: AuthUser) {
  const skips = await prisma.hostelMealSkip.findMany({
    where: { studentId: actor.id },
    orderBy: { mealDate: 'desc' },
    take: 60,
  });
  return { skips, rebateEligibleMeals: skips.length };
}

export async function getExpectedCounts(actor: AuthUser, hostelIdParam?: string, dateStr?: string) {
  if (actor.role !== Role.WARDEN && actor.role !== Role.ADMIN) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  const managedIds = await getManagedHostelIds(actor);
  const hostelId = hostelIdParam
    ? managedIds.includes(hostelIdParam)
      ? hostelIdParam
      : undefined
    : managedIds[0];
  if (!hostelId) {
    return { hostelId: null, date: null, totalResidents: 0, meals: [] };
  }

  const mealDate = toUtcDateOnly(dateStr || new Date());
  const [totalResidents, skips] = await Promise.all([
    prisma.hostelAllocation.count({ where: { hostelId, isActive: true } }),
    prisma.hostelMealSkip.groupBy({
      by: ['mealType'],
      where: { hostelId, mealDate },
      _count: { _all: true },
    }),
  ]);
  const skipMap = new Map(skips.map((s) => [s.mealType, s._count._all]));
  const meals = (['BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER'] as MealType[]).map((mealType) => {
    const skipped = skipMap.get(mealType) ?? 0;
    return {
      mealType,
      totalResidents,
      skipped,
      expectedCount: Math.max(0, totalResidents - skipped),
    };
  });

  return { hostelId, date: mealDate.toISOString().slice(0, 10), totalResidents, meals };
}

export async function rateMeal(
  actor: AuthUser,
  data: { mealDate: string; mealType: MealType; rating: number; comment?: string },
) {
  const hostelId = await resolveStudentHostelId(actor.id);
  const mealDate = toUtcDateOnly(data.mealDate);
  return prisma.hostelMealRating.upsert({
    where: {
      studentId_mealDate_mealType: {
        studentId: actor.id,
        mealDate,
        mealType: data.mealType,
      },
    },
    create: {
      hostelId,
      studentId: actor.id,
      mealDate,
      mealType: data.mealType,
      rating: data.rating,
      comment: data.comment,
    },
    update: { rating: data.rating, comment: data.comment },
  });
}

export async function getFeedbackSummary(actor: AuthUser, hostelIdParam?: string) {
  if (actor.role !== Role.WARDEN && actor.role !== Role.ADMIN) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  const managedIds = await getManagedHostelIds(actor);
  const hostelIds = hostelIdParam ? managedIds.filter((id) => id === hostelIdParam) : managedIds;

  const [grouped, recent] = await Promise.all([
    prisma.hostelMealRating.groupBy({
      by: ['mealDate', 'mealType'],
      where: { hostelId: { in: hostelIds } },
      _avg: { rating: true },
      _count: { _all: true },
      orderBy: { mealDate: 'desc' },
      take: 40,
    }),
    prisma.hostelMealRating.findMany({
      where: { hostelId: { in: hostelIds }, comment: { not: null } },
      include: { student: { select: { id: true, name: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 25,
    }),
  ]);

  return {
    byMealAndDay: grouped.map((g) => ({
      mealDate: g.mealDate.toISOString().slice(0, 10),
      mealType: g.mealType,
      avgRating: Math.round((g._avg.rating ?? 0) * 10) / 10,
      count: g._count._all,
    })),
    recentComments: recent,
  };
}

export async function reportFoodIssue(
  actor: AuthUser,
  data: { mealDate: string; mealType: MealType; description: string },
  file?: Express.Multer.File,
) {
  const hostelId = await resolveStudentHostelId(actor.id);
  const mealDate = toUtcDateOnly(data.mealDate);
  const stored = file ? await persistUploadedFile(file, MESS_ISSUE_IMAGE_POLICY) : null;

  const issue = await prisma.hostelFoodQualityIssue.create({
    data: {
      hostelId,
      studentId: actor.id,
      mealDate,
      mealType: data.mealType,
      description: data.description,
      photoKey: stored?.url ?? null,
      photoName: stored?.name ?? null,
      photoMimeType: stored?.mimeType ?? null,
    },
  });

  const hostel = await prisma.hostel.findUnique({
    where: { id: hostelId },
    select: { wardenId: true },
  });
  if (hostel?.wardenId) {
    void notify([hostel.wardenId], {
      type: 'HOSTEL_MESS',
      title: 'Food Quality Issue Reported',
      body: `${data.mealType}: ${data.description.slice(0, 100)}`,
      link: '/mess',
      metadata: { issueId: issue.id },
    }).catch(() => {});
  }

  return issue;
}

export async function listFoodIssues(actor: AuthUser, hostelIdParam?: string) {
  if (actor.role === Role.WARDEN || actor.role === Role.ADMIN) {
    const managedIds = await getManagedHostelIds(actor);
    const hostelIds = hostelIdParam ? managedIds.filter((id) => id === hostelIdParam) : managedIds;
    return prisma.hostelFoodQualityIssue.findMany({
      where: { hostelId: { in: hostelIds } },
      include: {
        hostel: { select: { id: true, name: true } },
        student: { select: { id: true, name: true, rollNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
  return prisma.hostelFoodQualityIssue.findMany({
    where: { studentId: actor.id },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}

export async function getFoodIssuePhoto(actor: AuthUser, issueId: string) {
  const issue = await prisma.hostelFoodQualityIssue.findUnique({ where: { id: issueId } });
  if (!issue || !issue.photoKey) throw new AppError('Photo not found', 404, 'PHOTO_NOT_FOUND');
  if (actor.role !== Role.ADMIN && actor.role !== Role.WARDEN && issue.studentId !== actor.id) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  return {
    url: issue.photoKey,
    name: issue.photoName ?? `mess-issue-${issueId}.png`,
    mimeType: issue.photoMimeType ?? 'image/png',
  };
}

export async function updateFoodIssue(
  actor: AuthUser,
  issueId: string,
  data: { status: string; wardenNote?: string },
) {
  const issue = await prisma.hostelFoodQualityIssue.findUnique({ where: { id: issueId } });
  if (!issue) throw new AppError('Issue not found', 404, 'NOT_FOUND');
  await assertCanManageHostel(actor, issue.hostelId);
  return prisma.hostelFoodQualityIssue.update({
    where: { id: issueId },
    data: { status: data.status, wardenNote: data.wardenNote },
  });
}
