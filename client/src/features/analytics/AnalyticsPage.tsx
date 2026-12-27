import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Download, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { formatLocaleDate, formatLocaleNumber } from '../../lib/i18n';
import { downloadAnalyticsCsv, fetchAnalyticsOverview } from './api';

const CHART_COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#8b5cf6'];

function ChartCard({
  title,
  reportKey,
  available,
  onExport,
  children,
}: {
  title: string;
  reportKey: string;
  available: boolean;
  onExport: (report: string) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation('common');
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h2>
        {available && (
          <button
            type="button"
            onClick={() => onExport(reportKey)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            {t('exportCsv')}
          </button>
        )}
      </div>
      {available ? (
        children
      ) : (
        <p className="py-8 text-center text-xs text-slate-400">{t('moduleUnavailable')}</p>
      )}
    </div>
  );
}

export default function AnalyticsPage() {
  const { user } = useAuth();
  const { t } = useTranslation(['analytics', 'common']);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [departmentId, setDepartmentId] = useState('');

  const allowed = user?.role === 'ADMIN' || user?.role === 'TEACHER';

  const query = useQuery({
    queryKey: ['analytics', 'overview', from, to, departmentId],
    queryFn: () =>
      fetchAnalyticsOverview({
        from: from || undefined,
        to: to || undefined,
        departmentId: departmentId || undefined,
      }),
    enabled: allowed,
  });

  if (!allowed) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
        {t('analytics:accessDenied')}
      </div>
    );
  }

  const handleExport = (report: string) => {
    void downloadAnalyticsCsv(report, {
      from: from || undefined,
      to: to || undefined,
      departmentId: departmentId || undefined,
    });
  };

  const data = query.data;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <BarChart3 className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            {t('analytics:title')}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t('analytics:subtitle')}
          </p>
          {data?.lastUpdated && (
            <p className="mt-1 text-xs text-slate-400">
              {t('common:lastUpdated')}:{' '}
              {formatLocaleDate(data.lastUpdated, { dateStyle: 'medium', timeStyle: 'short' })}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            aria-label={t('analytics:fromDate')}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            aria-label={t('analytics:toDate')}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
          />
          {user?.role === 'ADMIN' && (
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">{t('analytics:allDepartments')}</option>
              {(data?.departments ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{t('analytics:privacyNote', { count: data?.privacyThreshold ?? 5 })}</span>
      </div>

      {query.isLoading && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800"
            />
          ))}
        </div>
      )}

      {data && (
        <>
          {/* KPI strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">{t('analytics:totalUsers')}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                {formatLocaleNumber(data.users.total)}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {t('analytics:dau')}: {formatLocaleNumber(data.users.dailyActive)} ·{' '}
                {t('analytics:mau')}: {formatLocaleNumber(data.users.monthlyActive)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">{t('analytics:attendanceRate')}</p>
              <p className="mt-1 text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                {data.attendance.overallRate}%
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {formatLocaleNumber(data.attendance.sessions)} sessions
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">{t('analytics:notificationReadRate')}</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {data.notifications.readRate}%
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {formatLocaleNumber(data.notifications.totalRead)} /{' '}
                {formatLocaleNumber(data.notifications.totalSent)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">{t('analytics:canteenRevenue')}</p>
              <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
                ₹{formatLocaleNumber(data.canteen.revenue)}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {formatLocaleNumber(data.canteen.totalOrders)} orders
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard
              title={t('analytics:usersByRole')}
              reportKey="users"
              available={data.users.available}
              onExport={handleExport}
            >
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.users.byRole}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="role" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title={t('analytics:attendanceByStatus')}
              reportKey="attendance"
              available={data.attendance.available}
              onExport={handleExport}
            >
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.attendance.byStatus}
                      dataKey="count"
                      nameKey="status"
                      outerRadius={80}
                      label
                    >
                      {data.attendance.byStatus.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title={t('analytics:feeStats')}
              reportKey="fees"
              available={data.fees.available}
              onExport={handleExport}
            >
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { name: t('analytics:feeCollected'), amount: data.fees.collectedRupees },
                      { name: t('analytics:feePending'), amount: data.fees.pendingRupees },
                    ]}
                  >
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="amount" fill="#10b981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title={t('analytics:libraryStats')}
              reportKey="library"
              available={data.library.available}
              onExport={handleExport}
            >
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.library.byStatus}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title={t('analytics:placementStats')}
              reportKey="placements"
              available={data.placements.available}
              onExport={handleExport}
            >
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.placements.byStatus}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title={t('analytics:feedbackStats')}
              reportKey="feedback"
              available={data.feedback.available}
              onExport={handleExport}
            >
              {data.feedback.byCategory.length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-400">
                  {t('analytics:suppressed', { count: data.privacyThreshold })}
                </p>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.feedback.byCategory}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>

            <ChartCard
              title={t('analytics:examStats')}
              reportKey="exams"
              available={data.exams.available}
              onExport={handleExport}
            >
              {data.exams.gradeDistribution.length === 0 ? (
                <p className="py-12 text-center text-xs text-slate-400">
                  {t('analytics:suppressed', { count: data.privacyThreshold })}
                </p>
              ) : (
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.exams.gradeDistribution}>
                      <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                      <XAxis dataKey="grade" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" fill="#ef4444" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>

            <ChartCard
              title={t('analytics:counsellingCount')}
              reportKey="feedback"
              available={data.counselling.available}
              onExport={handleExport}
            >
              <div className="flex h-60 items-center justify-center">
                {data.counselling.suppressed ? (
                  <p className="text-xs text-slate-400">
                    {t('analytics:suppressed', { count: data.privacyThreshold })}
                  </p>
                ) : (
                  <div className="text-center">
                    <p className="text-4xl font-bold text-indigo-600 dark:text-indigo-400">
                      {formatLocaleNumber(data.counselling.bookingsCount ?? 0)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{t('analytics:counsellingCount')}</p>
                  </div>
                )}
              </div>
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
}
