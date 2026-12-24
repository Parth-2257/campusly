import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, MapPin, Ticket } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { fetchEventsDashboard } from '../api';

export default function EventsDashboardWidget() {
  const { user } = useAuth();
  const dashboardQuery = useQuery({
    queryKey: ['events', 'dashboard'],
    queryFn: fetchEventsDashboard,
    enabled: Boolean(user),
  });

  if (!user || dashboardQuery.isLoading || dashboardQuery.isError || !dashboardQuery.data) {
    return null;
  }

  const { upcomingEvents, myRegistrations } = dashboardQuery.data;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-indigo-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Upcoming Events
            </h2>
          </div>
          <Link
            to="/events"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
          >
            Browse all
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 space-y-2.5">
          {upcomingEvents.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
              No upcoming events scheduled right now.
            </p>
          ) : (
            upcomingEvents.map((ev) => (
              <Link
                key={ev.id}
                to="/events"
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 transition-colors hover:border-indigo-200 hover:bg-indigo-50/40 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-indigo-800"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                    {ev.title}
                  </p>
                  <p className="flex items-center gap-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    <MapPin className="h-3 w-3 shrink-0" />
                    {ev.venue} • {new Date(ev.startTime).toLocaleDateString()}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-medium text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {ev.registeredCount}/{ev.capacity}
                </span>
              </Link>
            ))
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Ticket className="h-5 w-5 text-emerald-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              My Registrations
            </h2>
          </div>
          <Link
            to="/events"
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
          >
            Manage
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 space-y-2.5">
          {myRegistrations.length === 0 ? (
            <p className="rounded-xl bg-slate-50 px-3.5 py-3 text-xs text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
              You have not registered for any upcoming events yet.
            </p>
          ) : (
            myRegistrations.map((reg) => (
              <Link
                key={reg.id}
                to="/events"
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 transition-colors hover:border-indigo-200 hover:bg-indigo-50/40 dark:border-slate-800 dark:bg-slate-800/50 dark:hover:border-indigo-800"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                    {reg.event.title}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {new Date(reg.event.startTime).toLocaleString()} • {reg.event.venue}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    reg.status === 'REGISTERED'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                  }`}
                >
                  {reg.status === 'WAITLISTED'
                    ? `Waitlist #${reg.waitlistPosition ?? '?'}`
                    : 'Confirmed'}
                </span>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
