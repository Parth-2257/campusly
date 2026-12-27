import { api, downloadProtectedFile, type ApiResponse } from '../../lib/api';

export interface AnalyticsOverview {
  lastUpdated: string;
  filters: {
    from: string;
    to: string;
    departmentId: string | null;
  };
  privacyThreshold: number;
  departments: Array<{ id: string; code: string; name: string }>;
  users: {
    available: boolean;
    total: number;
    dailyActive: number;
    monthlyActive: number;
    byRole: Array<{ role: string; count: number }>;
    byDepartment: Array<{ departmentId: string; department: string; count: number }>;
  };
  attendance: {
    available: boolean;
    sessions: number;
    totalRecords: number;
    overallRate: number;
    byStatus: Array<{ status: string; count: number }>;
  };
  notifications: {
    available: boolean;
    note?: string;
    totalSent: number;
    totalRead: number;
    readRate: number;
  };
  library: {
    available: boolean;
    totalTitles: number;
    byStatus: Array<{ status: string; count: number }>;
  };
  canteen: {
    available: boolean;
    totalOrders: number;
    revenue: number;
    byStatus: Array<{ status: string; count: number }>;
  };
  fees: {
    available: boolean;
    totalRupees: number;
    collectedRupees: number;
    pendingRupees: number;
    byStatus: Array<{ status: string; count: number }>;
  };
  placements: {
    available: boolean;
    openPostings: number;
    byStatus: Array<{ status: string; count: number }>;
  };
  feedback: {
    available: boolean;
    byCategory: Array<{ category: string; count: number }>;
    byStatus: Array<{ status: string; count: number }>;
    suppressedNotice: string;
  };
  counselling: {
    available: boolean;
    bookingsCount: number | null;
    suppressed: boolean;
  };
  exams: {
    available: boolean;
    totalExams: number;
    gradeDistribution: Array<{ grade: string; count: number }>;
  };
}

export async function fetchAnalyticsOverview(params: {
  from?: string;
  to?: string;
  departmentId?: string;
}): Promise<AnalyticsOverview> {
  const { data } = await api.get<ApiResponse<AnalyticsOverview>>('/analytics/overview', { params });
  return data.data;
}

export async function downloadAnalyticsCsv(
  report: string,
  params: { from?: string; to?: string; departmentId?: string },
): Promise<void> {
  const qs = new URLSearchParams();
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);
  if (params.departmentId) qs.set('departmentId', params.departmentId);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  await downloadProtectedFile(`/analytics/export/${report}${query}`, `campusly-${report}.csv`);
}
