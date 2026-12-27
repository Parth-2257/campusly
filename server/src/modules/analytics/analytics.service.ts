import { prisma } from '../../config/db.js';
import { AppError } from '../../utils/AppError.js';
import type { AuthUser } from '../../types/express.js';
import type { AnalyticsQuery, AnalyticsReportKey } from './analytics.validation.js';

export const MIN_PRIVACY_GROUP_SIZE = 5;

// Short-TTL in-memory cache (avoids touching shared redis.ts; also safe when Redis is offline)
const analyticsCache = new Map<string, { value: unknown; expiresAt: number }>();

function getCacheTtlMs(): number {
  const sec = Number(process.env.ANALYTICS_CACHE_TTL_SECONDS);
  return (Number.isFinite(sec) && sec > 0 ? sec : 120) * 1000;
}

export function suppressSmallGroups<T extends { count: number }>(
  rows: T[],
  threshold = MIN_PRIVACY_GROUP_SIZE,
): Array<T & { suppressed?: boolean }> {
  return rows.filter((r) => r.count >= threshold);
}

function parseDateRange(query: AnalyticsQuery): { from: Date; to: Date } {
  const to = query.to ? new Date(query.to) : new Date();
  const validTo = Number.isNaN(to.getTime()) ? new Date() : to;
  const defaultFrom = new Date(validTo.getTime() - 30 * 86_400_000);
  const from = query.from ? new Date(query.from) : defaultFrom;
  const validFrom = Number.isNaN(from.getTime()) ? defaultFrom : from;
  return { from: validFrom, to: validTo };
}

function resolveEffectiveDepartment(
  user: AuthUser,
  requestedDepartmentId?: string,
): string | undefined {
  // Admins can view all departments or filter to one.
  // HODs (represented as TEACHER with designation containing HOD in this schema) are scoped strictly to their own department.
  if (user.role === 'ADMIN') {
    return requestedDepartmentId || undefined;
  }
  if (!user.departmentId) {
    throw new AppError(
      'Department scope is required for non-admin analytics access',
      403,
      'FORBIDDEN',
    );
  }
  return user.departmentId;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\n');
}

export async function getAnalyticsOverview(user: AuthUser, query: AnalyticsQuery) {
  const departmentId = resolveEffectiveDepartment(user, query.departmentId);
  const { from, to } = parseDateRange(query);
  const cacheKey = `${user.role}:${departmentId ?? 'ALL'}:${from.toISOString().slice(0, 10)}:${to.toISOString().slice(0, 10)}`;

  const cached = analyticsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value as Record<string, unknown>;
  }

  const userWhere = departmentId ? { departmentId } : {};
  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 86_400_000);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 86_400_000);

  const [
    departments,
    usersByRoleRaw,
    usersByDeptRaw,
    totalUsers,
    dauCount,
    mauCount,
    attendanceByStatusRaw,
    attendanceSessionsCount,
    notificationsTotal,
    notificationsRead,
    libraryByStatusRaw,
    libraryTotalBooks,
    canteenByStatusRaw,
    canteenRevenueAgg,
    feesByStatusRaw,
    feesTotalsAgg,
    placementsByStatusRaw,
    placementsOpenPostings,
    feedbackByCategoryRaw,
    feedbackByStatusRaw,
    counsellingCountsOnly,
    examsTotal,
    examResultsByPassRaw,
  ] = await Promise.all([
    prisma.department.findMany({
      select: { id: true, code: true, name: true },
      orderBy: { code: 'asc' },
    }),
    prisma.user.groupBy({ by: ['role'], where: userWhere, _count: { _all: true } }),
    prisma.user.groupBy({ by: ['departmentId'], where: userWhere, _count: { _all: true } }),
    prisma.user.count({ where: userWhere }),
    prisma.user.count({ where: { ...userWhere, updatedAt: { gte: oneDayAgo } } }),
    prisma.user.count({ where: { ...userWhere, updatedAt: { gte: thirtyDaysAgo } } }),
    prisma.attendanceRecord.groupBy({
      by: ['status'],
      where: {
        checkedInAt: { gte: from, lte: to },
        ...(departmentId ? { session: { course: { departmentId } } } : {}),
      },
      _count: { _all: true },
    }),
    prisma.attendanceSession.count({
      where: {
        startedAt: { gte: from, lte: to },
        ...(departmentId ? { course: { departmentId } } : {}),
      },
    }),
    prisma.notification.count({ where: { createdAt: { gte: from, lte: to } } }),
    prisma.notification.count({ where: { createdAt: { gte: from, lte: to }, read: true } }),
    prisma.libraryIssue.groupBy({
      by: ['status'],
      where: { issuedAt: { gte: from, lte: to } },
      _count: { _all: true },
    }),
    prisma.libraryBook.count(),
    prisma.canteenOrder.groupBy({
      by: ['status'],
      where: { createdAt: { gte: from, lte: to } },
      _count: { _all: true },
    }),
    prisma.canteenOrder.aggregate({
      where: { createdAt: { gte: from, lte: to }, status: { not: 'CANCELLED' } },
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
    prisma.studentFee.groupBy({
      by: ['status'],
      where: departmentId ? { student: { departmentId } } : {},
      _count: { _all: true },
    }),
    prisma.studentFee.aggregate({
      where: departmentId ? { student: { departmentId } } : {},
      _sum: { amountPaise: true, paidPaise: true, lateFinePaise: true },
    }),
    prisma.placementApplication.groupBy({
      by: ['status'],
      where: { appliedAt: { gte: from, lte: to } },
      _count: { _all: true },
    }),
    prisma.placementPosting.count({ where: { status: 'OPEN' } }),
    prisma.feedbackItem.groupBy({
      by: ['category'],
      where: { createdAt: { gte: from, lte: to } },
      _count: { _all: true },
    }),
    prisma.feedbackItem.groupBy({
      by: ['status'],
      where: { createdAt: { gte: from, lte: to } },
      _count: { _all: true },
    }),
    // Privacy: Counselling ONLY exposes total count, never content or user identifiers
    prisma.counsellingBooking.count({ where: { createdAt: { gte: from, lte: to } } }),
    prisma.exam.count({
      where: {
        examDate: { gte: from, lte: to },
        ...(departmentId ? { course: { departmentId } } : {}),
      },
    }),
    prisma.examResult.groupBy({
      by: ['grade'],
      where: departmentId ? { exam: { course: { departmentId } } } : {},
      _count: { _all: true },
    }),
  ]);

  const deptMap = new Map(departments.map((d) => [d.id, `${d.code} — ${d.name}`]));

  const usersByRole = usersByRoleRaw.map((r) => ({ role: r.role, count: r._count._all }));
  const usersByDepartment = usersByDeptRaw.map((r) => ({
    departmentId: r.departmentId ?? 'UNASSIGNED',
    department: r.departmentId ? (deptMap.get(r.departmentId) ?? r.departmentId) : 'Unassigned',
    count: r._count._all,
  }));

  const attendanceByStatus = attendanceByStatusRaw.map((r) => ({
    status: r.status,
    count: r._count._all,
  }));
  const totalAttendanceRecords = attendanceByStatus.reduce((acc, r) => acc + r.count, 0);
  const presentRecords = attendanceByStatus
    .filter((r) => r.status === 'PRESENT' || r.status === 'LATE' || r.status === 'EXCUSED')
    .reduce((acc, r) => acc + r.count, 0);

  const feeTotalPaise =
    (feesTotalsAgg._sum.amountPaise ?? 0) + (feesTotalsAgg._sum.lateFinePaise ?? 0);
  const feePaidPaise = feesTotalsAgg._sum.paidPaise ?? 0;

  const data = {
    lastUpdated: now.toISOString(),
    filters: {
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
      departmentId: departmentId ?? null,
    },
    privacyThreshold: MIN_PRIVACY_GROUP_SIZE,
    departments,
    users: {
      available: true,
      total: totalUsers,
      dailyActive: dauCount,
      monthlyActive: mauCount,
      byRole: usersByRole,
      byDepartment: usersByDepartment,
    },
    attendance: {
      available: true,
      sessions: attendanceSessionsCount,
      totalRecords: totalAttendanceRecords,
      overallRate:
        totalAttendanceRecords > 0
          ? Math.round((presentRecords / totalAttendanceRecords) * 100)
          : 0,
      byStatus: attendanceByStatus,
    },
    notifications: {
      available: true,
      note: 'Using Notification read-rate metrics (Notices module is not on main yet).',
      totalSent: notificationsTotal,
      totalRead: notificationsRead,
      readRate:
        notificationsTotal > 0 ? Math.round((notificationsRead / notificationsTotal) * 100) : 0,
    },
    library: {
      available: true,
      totalTitles: libraryTotalBooks,
      byStatus: libraryByStatusRaw.map((r) => ({ status: r.status, count: r._count._all })),
    },
    canteen: {
      available: true,
      totalOrders: canteenRevenueAgg._count._all,
      revenue: Math.round((canteenRevenueAgg._sum.totalAmount ?? 0) * 100) / 100,
      byStatus: canteenByStatusRaw.map((r) => ({ status: r.status, count: r._count._all })),
    },
    fees: {
      available: true,
      totalRupees: Math.round(feeTotalPaise / 100),
      collectedRupees: Math.round(feePaidPaise / 100),
      pendingRupees: Math.max(0, Math.round((feeTotalPaise - feePaidPaise) / 100)),
      byStatus: feesByStatusRaw.map((r) => ({ status: r.status, count: r._count._all })),
    },
    placements: {
      available: true,
      openPostings: placementsOpenPostings,
      byStatus: placementsByStatusRaw.map((r) => ({ status: r.status, count: r._count._all })),
    },
    // Privacy: strictly aggregates only; groups < MIN_PRIVACY_GROUP_SIZE are suppressed
    feedback: {
      available: true,
      byCategory: suppressSmallGroups(
        feedbackByCategoryRaw.map((r) => ({ category: r.category, count: r._count._all })),
      ),
      byStatus: suppressSmallGroups(
        feedbackByStatusRaw.map((r) => ({ status: r.status, count: r._count._all })),
      ),
      suppressedNotice: `Groups with fewer than ${MIN_PRIVACY_GROUP_SIZE} items are hidden to protect anonymity.`,
    },
    counselling: {
      available: true,
      bookingsCount: counsellingCountsOnly >= MIN_PRIVACY_GROUP_SIZE ? counsellingCountsOnly : null,
      suppressed: counsellingCountsOnly < MIN_PRIVACY_GROUP_SIZE,
    },
    exams: {
      available: true,
      totalExams: examsTotal,
      gradeDistribution: suppressSmallGroups(
        examResultsByPassRaw.map((r) => ({ grade: r.grade, count: r._count._all })),
      ),
    },
  };

  analyticsCache.set(cacheKey, { value: data, expiresAt: Date.now() + getCacheTtlMs() });
  return data;
}

export async function exportAnalyticsCsv(
  user: AuthUser,
  report: AnalyticsReportKey,
  query: AnalyticsQuery,
): Promise<{ filename: string; csv: string }> {
  const overview = (await getAnalyticsOverview(user, query)) as {
    users: { byRole: Array<{ role: string; count: number }> };
    attendance: { byStatus: Array<{ status: string; count: number }> };
    notifications: { totalSent: number; totalRead: number; readRate: number };
    library: { byStatus: Array<{ status: string; count: number }> };
    canteen: { byStatus: Array<{ status: string; count: number }>; revenue: number };
    fees: { totalRupees: number; collectedRupees: number; pendingRupees: number };
    placements: { byStatus: Array<{ status: string; count: number }> };
    feedback: { byCategory: Array<{ category: string; count: number }> };
    exams: { gradeDistribution: Array<{ grade: string; count: number }> };
  };

  let csv = '';
  switch (report) {
    case 'users':
      csv = toCsv(
        ['Role', 'Count'],
        overview.users.byRole.map((r) => [r.role, r.count]),
      );
      break;
    case 'attendance':
      csv = toCsv(
        ['Status', 'Count'],
        overview.attendance.byStatus.map((r) => [r.status, r.count]),
      );
      break;
    case 'notifications':
      csv = toCsv(
        ['TotalSent', 'TotalRead', 'ReadRatePercent'],
        [
          [
            overview.notifications.totalSent,
            overview.notifications.totalRead,
            overview.notifications.readRate,
          ],
        ],
      );
      break;
    case 'library':
      csv = toCsv(
        ['Status', 'Count'],
        overview.library.byStatus.map((r) => [r.status, r.count]),
      );
      break;
    case 'canteen':
      csv = toCsv(
        ['Status', 'Count'],
        overview.canteen.byStatus.map((r) => [r.status, r.count]),
      );
      break;
    case 'fees':
      csv = toCsv(
        ['TotalRupees', 'CollectedRupees', 'PendingRupees'],
        [[overview.fees.totalRupees, overview.fees.collectedRupees, overview.fees.pendingRupees]],
      );
      break;
    case 'placements':
      csv = toCsv(
        ['Status', 'Count'],
        overview.placements.byStatus.map((r) => [r.status, r.count]),
      );
      break;
    case 'feedback':
      csv = toCsv(
        ['Category', 'Count'],
        overview.feedback.byCategory.map((r) => [r.category, r.count]),
      );
      break;
    case 'exams':
      csv = toCsv(
        ['Grade', 'Count'],
        overview.exams.gradeDistribution.map((r) => [r.grade, r.count]),
      );
      break;
  }

  return { filename: `campusly-analytics-${report}.csv`, csv };
}
