import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Clock, MapPin, Pencil, Plus, Trash2, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import {
  DAYS_OF_WEEK,
  createTimetableEntry,
  deleteTimetableEntry,
  fetchTimetable,
  fetchTimetableMeta,
  fetchTodayTimetable,
  updateTimetableEntry,
  type DayOfWeek,
  type TimetableEntry,
  type TimetableFilters,
  type TimetableMutationPayload,
} from './api';
import TimetableEntryModal from './components/TimetableEntryModal';

const statusBadge: Record<string, string> = {
  current: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  next: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  completed: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  upcoming: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
};

export default function TimetablePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const queryClient = useQueryClient();

  const [view, setView] = useState<'weekly' | 'today'>('weekly');
  const [dayFilter, setDayFilter] = useState<DayOfWeek | ''>('');
  const [courseFilter, setCourseFilter] = useState('');
  const [teacherFilter, setTeacherFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimetableEntry | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const filters = useMemo<TimetableFilters>(
    () => ({
      ...(dayFilter ? { dayOfWeek: dayFilter } : {}),
      ...(courseFilter ? { courseId: courseFilter } : {}),
      ...(teacherFilter ? { teacherId: teacherFilter } : {}),
    }),
    [dayFilter, courseFilter, teacherFilter],
  );

  const metaQuery = useQuery({
    queryKey: ['timetable', 'meta'],
    queryFn: fetchTimetableMeta,
  });

  const weeklyQuery = useQuery({
    queryKey: ['timetable', 'list', filters],
    queryFn: () => fetchTimetable(filters),
  });

  const todayQuery = useQuery({
    queryKey: ['timetable', 'today'],
    queryFn: fetchTodayTimetable,
    refetchInterval: 60_000,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['timetable'] });
  };

  const createMutation = useMutation({
    mutationFn: (payload: TimetableMutationPayload) => createTimetableEntry(payload),
    onSuccess: () => {
      setModalOpen(false);
      setFormError(null);
      invalidate();
    },
    onError: (err) => setFormError(extractApiErrorMessage(err)),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: TimetableMutationPayload }) =>
      updateTimetableEntry(id, payload),
    onSuccess: () => {
      setModalOpen(false);
      setEditingEntry(null);
      setFormError(null);
      invalidate();
    },
    onError: (err) => setFormError(extractApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteTimetableEntry(id),
    onSuccess: invalidate,
  });

  const entriesByDay = useMemo(() => {
    const grouped = new Map<DayOfWeek, TimetableEntry[]>();
    for (const day of DAYS_OF_WEEK) grouped.set(day, []);
    for (const entry of weeklyQuery.data ?? []) {
      const list = grouped.get(entry.dayOfWeek) ?? [];
      list.push(entry);
      grouped.set(entry.dayOfWeek, list);
    }
    return grouped;
  }, [weeklyQuery.data]);

  const handleOpenCreate = () => {
    setEditingEntry(null);
    setFormError(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (entry: TimetableEntry) => {
    setEditingEntry(entry);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmitModal = (payload: TimetableMutationPayload) => {
    if (editingEntry) {
      updateMutation.mutate({ id: editingEntry.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const visibleDays = dayFilter ? [dayFilter] : DAYS_OF_WEEK;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <CalendarDays className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Timetable
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Weekly schedule, today&apos;s live classes, and conflict-checked administration.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setView('weekly')}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                view === 'weekly'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              Weekly Grid
            </button>
            <button
              type="button"
              onClick={() => setView('today')}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                view === 'today'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              Today
            </button>
          </div>

          {isAdmin && metaQuery.data && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Add Entry
            </button>
          )}
        </div>
      </div>

      {view === 'weekly' && (
        <>
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3">
            <select
              aria-label="Filter by day"
              value={dayFilter}
              onChange={(e) => setDayFilter(e.target.value as DayOfWeek | '')}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">All Days</option>
              {DAYS_OF_WEEK.map((day) => (
                <option key={day} value={day}>
                  {day}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by course"
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">All Courses</option>
              {metaQuery.data?.courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.code} — {course.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by teacher"
              value={teacherFilter}
              onChange={(e) => setTeacherFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">All Teachers</option>
              {metaQuery.data?.teachers.map((teacher) => (
                <option key={teacher.id} value={teacher.id}>
                  {teacher.name}
                </option>
              ))}
            </select>
          </div>

          {weeklyQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading timetable...</p>
          ) : weeklyQuery.isError ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              {extractApiErrorMessage(weeklyQuery.error, 'Failed to load timetable')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visibleDays.map((day) => {
                const items = entriesByDay.get(day) ?? [];
                return (
                  <section
                    key={day}
                    className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <h2 className="mb-3 flex items-center justify-between text-sm font-semibold tracking-wide text-slate-700 dark:text-slate-200">
                      <span>{day}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        {items.length}
                      </span>
                    </h2>

                    {items.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400 dark:border-slate-800">
                        No classes scheduled
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {items.map((entry) => (
                          <article
                            key={entry.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/60"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                                  {entry.course.code}
                                </span>
                                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                                  {entry.course.name}
                                </h3>
                              </div>
                              {isAdmin && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEdit(entry)}
                                    className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700"
                                    aria-label="Edit entry"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteMutation.mutate(entry.id)}
                                    className="rounded-lg p-1 text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-950"
                                    aria-label="Delete entry"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>

                            <div className="mt-2.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                              <p className="flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5" />
                                {entry.startTime} – {entry.endTime}
                              </p>
                              <p className="flex items-center gap-1.5">
                                <MapPin className="h-3.5 w-3.5" />
                                {entry.room} • Sem {entry.semester} Sec {entry.section}
                              </p>
                              <p className="flex items-center gap-1.5">
                                <User className="h-3.5 w-3.5" />
                                {entry.teacher.name}
                              </p>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}

      {view === 'today' && (
        <div className="space-y-4">
          {todayQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading today&apos;s schedule...</p>
          ) : todayQuery.isError ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              {extractApiErrorMessage(todayQuery.error, "Failed to load today's timetable")}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-900 dark:bg-emerald-950/30">
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Current Class
                  </p>
                  {todayQuery.data?.currentClass ? (
                    <div className="mt-2">
                      <p className="text-lg font-bold text-slate-900 dark:text-white">
                        {todayQuery.data.currentClass.course.code} —{' '}
                        {todayQuery.data.currentClass.course.name}
                      </p>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                        {todayQuery.data.currentClass.startTime} –{' '}
                        {todayQuery.data.currentClass.endTime} • {todayQuery.data.currentClass.room}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                      No class in session right now.
                    </p>
                  )}
                </div>

                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 dark:border-indigo-900 dark:bg-indigo-950/30">
                  <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Next Class
                  </p>
                  {todayQuery.data?.nextClass ? (
                    <div className="mt-2">
                      <p className="text-lg font-bold text-slate-900 dark:text-white">
                        {todayQuery.data.nextClass.course.code} —{' '}
                        {todayQuery.data.nextClass.course.name}
                      </p>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                        {todayQuery.data.nextClass.startTime} – {todayQuery.data.nextClass.endTime}{' '}
                        • {todayQuery.data.nextClass.room}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                      No more classes remaining today.
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    {todayQuery.data?.dayOfWeek} Schedule
                  </h2>
                  <span className="text-xs text-slate-500">
                    Updated at {todayQuery.data?.currentTime}
                  </span>
                </div>

                {(todayQuery.data?.entries ?? []).length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">
                    No classes scheduled for today.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {todayQuery.data?.entries.map((entry) => (
                      <div
                        key={entry.id}
                        className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                          entry.status === 'current'
                            ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20'
                            : entry.status === 'next'
                              ? 'border-indigo-300 bg-indigo-50/40 dark:border-indigo-800 dark:bg-indigo-950/20'
                              : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                              {entry.course.code}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                                statusBadge[entry.status]
                              }`}
                            >
                              {entry.status}
                            </span>
                          </div>
                          <h3 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                            {entry.course.name}
                          </h3>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {entry.teacher.name} • {entry.room}
                          </p>
                        </div>

                        <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                          {entry.startTime} – {entry.endTime}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {modalOpen && metaQuery.data && (
        <TimetableEntryModal
          meta={metaQuery.data}
          initial={editingEntry}
          isSubmitting={createMutation.isPending || updateMutation.isPending}
          errorMessage={formError}
          onClose={() => {
            setModalOpen(false);
            setEditingEntry(null);
            setFormError(null);
          }}
          onSubmit={handleSubmitModal}
        />
      )}
    </div>
  );
}
