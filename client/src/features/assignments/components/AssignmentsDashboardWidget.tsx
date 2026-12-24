import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { fetchAssignmentsDashboard } from '../api';

export default function AssignmentsDashboardWidget() {
  const { user } = useAuth();
  const dashboardQuery = useQuery({
    queryKey: ['assignments', 'dashboard'],
    queryFn: fetchAssignmentsDashboard,
    enabled: Boolean(user),
  });

  if (!user || dashboardQuery.isLoading || dashboardQuery.isError || !dashboardQuery.data) {
    return null;
  }

  const data = dashboardQuery.data;
  const isStudent = data.role === 'STUDENT';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isStudent ? (
            <Clock className="h-5 w-5 text-amber-500" />
          ) : (
            <AlertCircle className="h-5 w-5 text-indigo-500" />
          )}
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {isStudent ? 'Due Soon' : 'Needs Grading'}
          </h2>
        </div>
        <Link
          to="/assignments"
          className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
        >
          View all
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {isStudent ? (
        <div className="mt-4 space-y-2.5">
          {data.dueSoon && data.dueSoon.length > 0 ? (
            data.dueSoon.map((item) => (
              <Link
                key={item.id}
                to="/assignments"
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 transition-colors hover:border-indigo-200 hover:bg-indigo-50/40 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-indigo-800"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {item.course.code} • Due {new Date(item.dueDate).toLocaleString()}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  {item.maxMarks} pts
                </span>
              </Link>
            ))
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-3 text-xs text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              All caught up! No pending assignments due in the next 7 days.
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          {data.needsGrading && data.needsGrading.length > 0 ? (
            data.needsGrading.map((item) => (
              <Link
                key={item.id}
                to="/assignments"
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 transition-colors hover:border-indigo-200 hover:bg-indigo-50/40 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-indigo-800"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                    {item.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {item.course.code} • {item.gradedCount}/{item.totalSubmissions} graded
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {item.ungradedCount} ungraded
                </span>
              </Link>
            ))
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3.5 py-3 text-xs text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              No ungraded submissions waiting right now.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
