import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  BookOpen,
  Bot,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  CreditCard,
  Eye,
  EyeOff,
  IdCard,
  Search,
  Settings2,
  UtensilsCrossed,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { formatLocaleDate, formatLocaleNumber, LANGUAGE_STORAGE_KEY } from '../../lib/i18n';
import {
  fetchDashboardSummary,
  fetchPreferences,
  savePreferences,
  searchCampus,
  type WidgetConfig,
} from './api';

export default function DashboardHomePage() {
  const { user } = useAuth();
  const { t, i18n } = useTranslation(['dashboard', 'nav', 'common']);
  const queryClient = useQueryClient();
  const [customizing, setCustomizing] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const prefsQuery = useQuery({
    queryKey: ['dashboard', 'preferences'],
    queryFn: () => fetchPreferences(user?.id),
    enabled: Boolean(user),
    networkMode: 'offlineFirst',
  });

  // Apply persisted language preference once per user session without fighting manual toggles
  const syncedLangRef = useRef<string | null>(null);
  useEffect(() => {
    const remoteLang = prefsQuery.data?.preferredLanguage;
    if (!user?.id || !remoteLang) return;
    const sessionKey = `${user.id}:${remoteLang}`;
    if (syncedLangRef.current === sessionKey) return;
    syncedLangRef.current = sessionKey;
    if (!i18n.language?.startsWith(remoteLang)) {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, remoteLang);
      void i18n.changeLanguage(remoteLang);
    }
  }, [prefsQuery.data?.preferredLanguage, user?.id, i18n]);

  const summaryQuery = useQuery({
    queryKey: ['dashboard', 'summary'],
    queryFn: () => fetchDashboardSummary(user?.id),
    enabled: Boolean(user),
    networkMode: 'offlineFirst',
  });

  const searchQuery = useQuery({
    queryKey: ['dashboard', 'search', debouncedQ],
    queryFn: () => searchCampus(debouncedQ),
    enabled: Boolean(user && debouncedQ.length >= 2),
  });

  const widgets: WidgetConfig[] = [...(prefsQuery.data?.dashboardWidgets ?? [])].sort(
    (a, b) => a.order - b.order,
  );

  const persistWidgets = async (next: WidgetConfig[]) => {
    const normalized = next.map((w, idx) => ({ ...w, order: idx }));
    queryClient.setQueryData(['dashboard', 'preferences'], {
      preferredLanguage: prefsQuery.data?.preferredLanguage ?? 'en',
      dashboardWidgets: normalized,
    });
    await savePreferences({ dashboardWidgets: normalized });
  };

  const toggleWidget = (id: string) => {
    const next = widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w));
    void persistWidgets(next);
  };

  const moveWidget = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= widgets.length) return;
    const copy = [...widgets];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    void persistWidgets(copy);
  };

  const summary = summaryQuery.data;

  const renderWidgetBody = (id: string): ReactNode => {
    if (!summary) return null;
    switch (id) {
      case 'timetable':
        return summary.todayClasses.length === 0 ? (
          <p className="text-xs text-slate-400">{t('dashboard:noClassesToday')}</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {summary.todayClasses.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/70"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{c.courseCode}</p>
                  <p className="text-slate-500">{c.courseName}</p>
                </div>
                <div className="text-right text-slate-600 dark:text-slate-300">
                  <p>
                    {c.startTime}–{c.endTime}
                  </p>
                  <p className="text-slate-400">{c.room}</p>
                </div>
              </li>
            ))}
          </ul>
        );
      case 'attendance':
        return summary.attendanceAlerts.length === 0 ? (
          <p className="text-xs text-slate-400">{t('dashboard:noAttendanceData')}</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {summary.attendanceAlerts.slice(0, 4).map((a) => (
              <li
                key={a.courseCode}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/70"
              >
                <span className="font-medium text-slate-800 dark:text-slate-100">
                  {a.courseCode} — {a.courseName}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 font-semibold ${
                    a.percentage < 75
                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                      : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                  }`}
                >
                  {a.percentage}%
                </span>
              </li>
            ))}
          </ul>
        );
      case 'exams':
        return summary.upcomingExams.length === 0 ? (
          <p className="text-xs text-slate-400">{t('dashboard:noUpcomingExams')}</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {summary.upcomingExams.map((e) => (
              <li
                key={e.id}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/70"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {e.courseCode}: {e.title}
                  </p>
                  <p className="text-slate-500">{e.room}</p>
                </div>
                <span className="text-slate-500">{formatLocaleDate(e.examDate)}</span>
              </li>
            ))}
          </ul>
        );
      case 'fees':
        return summary.pendingFees.length === 0 ? (
          <p className="text-xs text-emerald-600">{t('dashboard:noPendingFees')}</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {summary.pendingFees.map((f) => (
              <li
                key={f.id}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/70"
              >
                <span className="font-medium text-slate-800 dark:text-slate-100">{f.name}</span>
                <span className="font-semibold text-amber-600">
                  ₹{formatLocaleNumber(f.dueRupees)}
                </span>
              </li>
            ))}
          </ul>
        );
      case 'library':
        return summary.libraryDues.length === 0 ? (
          <p className="text-xs text-slate-400">{t('dashboard:noLibraryDues')}</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {summary.libraryDues.map((b) => (
              <li
                key={b.id}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/70"
              >
                <span className="font-medium text-slate-800 dark:text-slate-100">{b.title}</span>
                <span className={b.status === 'OVERDUE' ? 'text-rose-600' : 'text-slate-500'}>
                  {formatLocaleDate(b.dueDate)}
                </span>
              </li>
            ))}
          </ul>
        );
      case 'announcements':
        return summary.announcements.length === 0 ? (
          <p className="text-xs text-slate-400">{t('dashboard:noAnnouncements')}</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {summary.announcements.map((a) => (
              <li key={a.id} className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/70">
                <p className="font-semibold text-slate-900 dark:text-white">{a.title}</p>
                <p className="text-slate-500">
                  {a.club.name} · {formatLocaleDate(a.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        );
      case 'events':
        return summary.upcomingEvents.length === 0 ? (
          <p className="text-xs text-slate-400">{t('dashboard:noUpcomingEvents')}</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {summary.upcomingEvents.map((e) => (
              <li
                key={e.id}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/70"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{e.title}</p>
                  <p className="text-slate-500">{e.venue}</p>
                </div>
                <span className="text-slate-500">{formatLocaleDate(e.startTime)}</span>
              </li>
            ))}
          </ul>
        );
      case 'canteen':
        return (
          <div className="grid grid-cols-2 gap-2 text-xs">
            {summary.canteenPopular.map((item) => (
              <Link
                key={item.id}
                to="/canteen"
                className="rounded-xl bg-slate-50 p-2.5 hover:bg-indigo-50 dark:bg-slate-800/70 dark:hover:bg-indigo-950/40"
              >
                <p className="truncate font-semibold text-slate-900 dark:text-white">{item.name}</p>
                <p className="text-slate-500">₹{item.price}</p>
              </Link>
            ))}
          </div>
        );
      case 'admin_stats':
        return summary.adminStats ? (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <p className="text-slate-500">{t('dashboard:totalUsers')}</p>
              <p className="text-xl font-bold text-slate-900 dark:text-white">
                {formatLocaleNumber(summary.adminStats.totalUsers)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <p className="text-slate-500">{t('dashboard:pendingFeedback')}</p>
              <p className="text-xl font-bold text-amber-600">
                {formatLocaleNumber(summary.adminStats.pendingFeedback)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <p className="text-slate-500">{t('dashboard:openPlacements')}</p>
              <p className="text-xl font-bold text-indigo-600">
                {formatLocaleNumber(summary.adminStats.openPlacements)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <p className="text-slate-500">{t('dashboard:upcomingEventsCount')}</p>
              <p className="text-xl font-bold text-emerald-600">
                {formatLocaleNumber(summary.adminStats.activeEvents)}
              </p>
            </div>
          </div>
        ) : null;
      case 'teacher_pending':
        return summary.teacherPending ? (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <p className="text-slate-500">{t('dashboard:activeSessions')}</p>
              <p className="text-xl font-bold text-indigo-600">
                {summary.teacherPending.activeSessions}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <p className="text-slate-500">{t('dashboard:pendingSubmissions')}</p>
              <p className="text-xl font-bold text-amber-600">
                {summary.teacherPending.pendingSubmissions}
              </p>
            </div>
          </div>
        ) : null;
      default:
        return null;
    }
  };

  const quickActions = [
    { to: '/timetable', label: t('nav:timetable'), icon: CalendarDays },
    { to: '/attendance', label: t('nav:attendance'), icon: ClipboardCheck },
    { to: '/chatbot', label: t('nav:chatbot'), icon: Bot },
    { to: '/id-card', label: t('nav:idCard'), icon: IdCard },
    { to: '/exams', label: t('nav:exams'), icon: Award },
    { to: '/fees', label: t('nav:fees'), icon: CreditCard },
    { to: '/library', label: t('nav:library'), icon: BookOpen },
    { to: '/canteen', label: t('nav:canteen'), icon: UtensilsCrossed },
    { to: '/events', label: t('nav:events'), icon: CalendarRange },
    ...(user?.role === 'ADMIN' || user?.role === 'TEACHER'
      ? [{ to: '/analytics', label: t('nav:analytics'), icon: BarChart3 }]
      : []),
  ];

  const allSearchItems = searchQuery.data
    ? [
        ...searchQuery.data.events,
        ...searchQuery.data.clubs,
        ...searchQuery.data.places,
        ...searchQuery.data.books,
        ...searchQuery.data.courses,
      ]
    : [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {user ? t('dashboard:greeting', { name: user.name }) : t('dashboard:title')}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {t('dashboard:subtitle')}
          </p>
        </div>

        {user && (
          <button
            type="button"
            onClick={() => setCustomizing((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Settings2 className="h-4 w-4" />
            {customizing ? t('dashboard:done') : t('dashboard:customize')}
          </button>
        )}
      </div>

      {/* Global debounced search */}
      {user && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t('dashboard:searchPlaceholder')}
            className="w-full rounded-2xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
          />
          {debouncedQ.length >= 2 && (
            <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
              {allSearchItems.length === 0 ? (
                <p className="px-3 py-2 text-xs text-slate-400">{t('dashboard:noSearchResults')}</p>
              ) : (
                allSearchItems.map((item) => (
                  <Link
                    key={`${item.link}-${item.id}`}
                    to={item.link}
                    onClick={() => setSearchInput('')}
                    className="block rounded-xl px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <p className="font-semibold text-slate-900 dark:text-white">{item.title}</p>
                    <p className="text-slate-500">{item.subtitle}</p>
                  </Link>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Quick actions row */}
      <div className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
          {t('dashboard:quickActions')}
        </h2>
        <div className="flex flex-wrap gap-2">
          {quickActions.map((a) => {
            const Icon = a.icon;
            return (
              <Link
                key={a.to}
                to={a.to}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-700"
              >
                <Icon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                {a.label}
              </Link>
            );
          })}
        </div>
      </div>

      {!user && (
        <Link
          to="/profile"
          className="block rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
        >
          {t('dashboard:signInToPersonalize')}
        </Link>
      )}

      {user && summaryQuery.isLoading && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-40 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800"
            />
          ))}
        </div>
      )}

      {user && summary && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {widgets.map((widget, idx) => {
            if (!widget.visible && !customizing) return null;
            return (
              <div
                key={widget.id}
                className={`rounded-2xl border bg-white p-5 dark:bg-slate-900 ${
                  widget.visible
                    ? 'border-slate-200 dark:border-slate-800'
                    : 'border-dashed border-slate-300 opacity-60 dark:border-slate-700'
                }`}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {t(`dashboard:widgets.${widget.id}`)}
                  </h3>
                  {customizing && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveWidget(idx, -1)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title={t('dashboard:moveUp')}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveWidget(idx, 1)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title={t('dashboard:moveDown')}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleWidget(widget.id)}
                        className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title={t('dashboard:toggleVisibility')}
                      >
                        {widget.visible ? (
                          <Eye className="h-3.5 w-3.5" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
                {renderWidgetBody(widget.id)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
