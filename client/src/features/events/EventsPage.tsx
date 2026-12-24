import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Bell,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  List,
  MapPin,
  Pencil,
  Plus,
  Search,
  Ticket,
  Users,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import DataTable, { type DataTableColumn } from '../../components/ui/DataTable';
import FormModal from '../../components/ui/FormModal';
import ProtectedImage from '../../components/ui/ProtectedImage';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import { createCampuslySocket } from '../../lib/socket';
import {
  cancelEvent,
  cancelEventRegistration,
  checkInEventAttendee,
  createEvent,
  exportEventAttendeesCsv,
  fetchEventAttendees,
  fetchEvents,
  fetchEventsMeta,
  registerForEvent,
  updateEvent,
  type EventAttendee,
  type EventItem,
  type EventRegistrationStatus,
  type EventStatus,
} from './api';

export default function EventsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [clubId, setClubId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [status, setStatus] = useState<EventStatus | ''>('');

  const [createOpen, setCreateOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [cancelTarget, setCancelTarget] = useState<EventItem | null>(null);
  const [attendeesEvent, setAttendeesEvent] = useState<EventItem | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [liveAlert, setLiveAlert] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const socket = createCampuslySocket();

    const refresh = (msg: string) => {
      setLiveAlert(msg);
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    };

    socket.on('event:published', (p: { title: string }) =>
      refresh(`New event published: ${p.title}`),
    );
    socket.on('event:updated', (p: { title: string }) => refresh(`Event updated: ${p.title}`));
    socket.on('event:cancelled', (p: { title: string }) => refresh(`Event cancelled: ${p.title}`));
    socket.on('event:waitlist:promoted', (p: { title: string }) =>
      refresh(`Good news! You moved off the waitlist for ${p.title}.`),
    );

    return () => {
      socket.disconnect();
    };
  }, [queryClient, user]);

  const metaQuery = useQuery({
    queryKey: ['events', 'meta'],
    queryFn: fetchEventsMeta,
    enabled: Boolean(user),
  });

  const eventsQuery = useQuery({
    queryKey: ['events', 'list', { search, category, clubId, dateFrom, status }],
    queryFn: () =>
      fetchEvents({
        search: search.trim() || undefined,
        category: category || undefined,
        clubId: clubId || undefined,
        dateFrom: dateFrom || undefined,
        status: status || undefined,
        limit: 50,
      }),
    enabled: Boolean(user),
  });

  const registerMutation = useMutation({
    mutationFn: registerForEvent,
    onSuccess: (res) => {
      setToast({
        type: 'success',
        message:
          res.status === 'WAITLISTED'
            ? `Event is full — added to waitlist (#${res.waitlistPosition}).`
            : 'Registration confirmed!',
      });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const cancelRegMutation = useMutation({
    mutationFn: cancelEventRegistration,
    onSuccess: () => {
      setToast({ type: 'success', message: 'Registration cancelled.' });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const cancelEventMutation = useMutation({
    mutationFn: cancelEvent,
    onSuccess: () => {
      setCancelTarget(null);
      setToast({ type: 'success', message: 'Event cancelled.' });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        Please sign in on the Profile page to browse and register for campus events.
      </div>
    );
  }

  const events = eventsQuery.data?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <CalendarIcon className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Campus Events
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Browse workshops, hackathons, and talks, reserve your seat, or manage club events.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                viewMode === 'list'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                viewMode === 'calendar'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              Calendar
            </button>
          </div>

          {metaQuery.data?.canCreate && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Publish Event
            </button>
          )}
        </div>
      </div>

      {liveAlert && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 shrink-0" />
            <span>{liveAlert}</span>
          </div>
          <button
            type="button"
            onClick={() => setLiveAlert(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search events by title, venue, or description..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          <option value="">All Categories</option>
          {(metaQuery.data?.categories ?? []).map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          value={clubId}
          onChange={(e) => setClubId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          <option value="">All Clubs</option>
          {(metaQuery.data?.clubs ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            aria-label="Filter from date"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as EventStatus | '')}
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            aria-label="Filter status"
          >
            <option value="">All</option>
            <option value="PUBLISHED">Active</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      {eventsQuery.isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Loading events...
        </div>
      ) : viewMode === 'calendar' ? (
        <EventsCalendarView
          events={events}
          onRegister={(id) => registerMutation.mutate(id)}
          onCancelReg={(id) => cancelRegMutation.mutate(id)}
        />
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          No events match your filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {events.map((ev) => (
            <EventCard
              key={ev.id}
              event={ev}
              busy={registerMutation.isPending || cancelRegMutation.isPending}
              onRegister={() => registerMutation.mutate(ev.id)}
              onCancelReg={() => cancelRegMutation.mutate(ev.id)}
              onEdit={() => setEditingEvent(ev)}
              onCancelEvent={() => setCancelTarget(ev)}
              onViewAttendees={() => setAttendeesEvent(ev)}
            />
          ))}
        </div>
      )}

      {(createOpen || editingEvent) && metaQuery.data && (
        <EventFormModal
          meta={metaQuery.data}
          initial={editingEvent ?? undefined}
          onClose={() => {
            setCreateOpen(false);
            setEditingEvent(null);
          }}
          onSaved={() => {
            setCreateOpen(false);
            setEditingEvent(null);
            setToast({
              type: 'success',
              message: editingEvent ? 'Event updated.' : 'Event published!',
            });
            void queryClient.invalidateQueries({ queryKey: ['events'] });
          }}
        />
      )}

      {attendeesEvent && (
        <AttendeesModal
          event={attendeesEvent}
          onClose={() => setAttendeesEvent(null)}
          onToast={setToast}
        />
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Event"
        description={`Cancel "${cancelTarget?.title ?? ''}"? Registered attendees will be notified in real time.`}
        confirmLabel="Cancel Event"
        isLoading={cancelEventMutation.isPending}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) cancelEventMutation.mutate(cancelTarget.id);
        }}
      />
    </div>
  );
}

function EventCard({
  event,
  busy,
  onRegister,
  onCancelReg,
  onEdit,
  onCancelEvent,
  onViewAttendees,
}: {
  event: EventItem;
  busy: boolean;
  onRegister: () => void;
  onCancelReg: () => void;
  onEdit: () => void;
  onCancelEvent: () => void;
  onViewAttendees: () => void;
}) {
  const isCancelled = event.status === 'CANCELLED';
  const isFull = event.seatsRemaining <= 0;

  return (
    <div className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div>
        {event.hasBanner && event.bannerUrl && (
          <ProtectedImage
            apiPath={event.bannerUrl}
            alt={event.title}
            className="h-40 w-full object-cover"
          />
        )}

        <div className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                {event.category}
              </span>
              {event.club && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {event.club.name}
                </span>
              )}
            </div>

            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isCancelled
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}
            >
              {isCancelled ? 'CANCELLED' : 'PUBLISHED'}
            </span>
          </div>

          <h2 className="mt-2.5 text-lg font-semibold text-slate-900 dark:text-white">
            {event.title}
          </h2>
          <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
            {event.description}
          </p>

          <div className="mt-4 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
            <p className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-indigo-500" />
              {new Date(event.startTime).toLocaleString()} –{' '}
              {new Date(event.endTime).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-indigo-500" />
              {event.venue}
            </p>
            <p className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-indigo-500" />
              {event.registeredCount} / {event.capacity} registered
              {event.waitlistedCount > 0 ? ` • ${event.waitlistedCount} waitlisted` : ''}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3.5 dark:border-slate-800">
        {!isCancelled ? (
          event.myRegistration ? (
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                  event.myRegistration.status === 'REGISTERED'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                }`}
              >
                <Ticket className="h-3.5 w-3.5" />
                {event.myRegistration.status === 'WAITLISTED'
                  ? `Waitlisted #${event.myRegistration.waitlistPosition ?? '?'}`
                  : 'Registered'}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={onCancelReg}
                className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
              >
                Cancel Seat
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={onRegister}
              className={`rounded-xl px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                isFull ? 'bg-amber-600 hover:bg-amber-700' : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {isFull ? 'Join Waitlist' : 'Register Now'}
            </button>
          )
        ) : (
          <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
            Registration closed
          </span>
        )}

        {event.canManage && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onViewAttendees}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Attendees
            </button>
            <button
              type="button"
              onClick={onEdit}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              title="Edit event"
            >
              <Pencil className="h-4 w-4" />
            </button>
            {!isCancelled && (
              <button
                type="button"
                onClick={onCancelEvent}
                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                title="Cancel event"
              >
                <Ban className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function EventsCalendarView({
  events,
  onRegister,
  onCancelReg,
}: {
  events: EventItem[];
  onRegister: (id: string) => void;
  onCancelReg: (id: string) => void;
}) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDayOffset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const eventsByDay = useMemo(() => {
    const map = new Map<number, EventItem[]>();
    for (const ev of events) {
      const d = new Date(ev.startTime);
      if (d.getFullYear() === year && d.getMonth() === month) {
        const day = d.getDate();
        const list = map.get(day) ?? [];
        list.push(ev);
        map.set(day, list);
      }
    }
    return map;
  }, [events, month, year]);

  const cells: Array<number | null> = [];
  for (let i = 0; i < firstDayOffset; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {cursor.toLocaleString(undefined, { month: 'long', year: 'numeric' })}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month - 1, 1))}
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setCursor(new Date(year, month + 1, 1))}
              className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-500">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>

        <div className="mt-2 grid grid-cols-7 gap-2">
          {cells.map((day, idx) => (
            <div
              key={idx}
              className={`min-h-24 rounded-xl border p-1.5 text-left ${
                day
                  ? 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40'
                  : 'border-transparent bg-transparent'
              }`}
            >
              {day && (
                <>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{day}</p>
                  <div className="mt-1 space-y-1">
                    {(eventsByDay.get(day) ?? []).map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setSelectedEvent(ev)}
                        className={`block w-full truncate rounded-md px-1.5 py-0.5 text-left text-[11px] font-medium ${
                          ev.status === 'CANCELLED'
                            ? 'bg-rose-100 text-rose-700 line-through dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-indigo-100 text-indigo-800 hover:bg-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200'
                        }`}
                      >
                        {ev.title}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {selectedEvent && (
        <FormModal
          open
          title={selectedEvent.title}
          subtitle={`${selectedEvent.category} • ${selectedEvent.venue}`}
          onClose={() => setSelectedEvent(null)}
        >
          <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
            <p>{selectedEvent.description}</p>
            <p className="text-xs text-slate-500">
              {new Date(selectedEvent.startTime).toLocaleString()} –{' '}
              {new Date(selectedEvent.endTime).toLocaleString()}
            </p>
            <p className="text-xs text-slate-500">
              Capacity: {selectedEvent.registeredCount}/{selectedEvent.capacity} (
              {selectedEvent.waitlistedCount} waitlisted)
            </p>
            <div className="flex justify-end gap-2 pt-2">
              {selectedEvent.status !== 'CANCELLED' &&
                (selectedEvent.myRegistration ? (
                  <button
                    type="button"
                    onClick={() => {
                      onCancelReg(selectedEvent.id);
                      setSelectedEvent(null);
                    }}
                    className="rounded-xl border border-rose-300 px-4 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:text-rose-300"
                  >
                    Cancel Registration
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onRegister(selectedEvent.id);
                      setSelectedEvent(null);
                    }}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white"
                  >
                    {selectedEvent.seatsRemaining > 0 ? 'Register' : 'Join Waitlist'}
                  </button>
                ))}
            </div>
          </div>
        </FormModal>
      )}
    </div>
  );
}

function toDatetimeLocal(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function EventFormModal({
  meta,
  initial,
  onClose,
  onSaved,
}: {
  meta: {
    clubs: Array<{ id: string; name: string }>;
    ledClubs: Array<{ id: string; name: string }>;
  };
  initial?: EventItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { user } = useAuth();
  const isAdminOrTeacher = user?.role === 'ADMIN' || user?.role === 'TEACHER';
  const clubOptions = isAdminOrTeacher ? meta.clubs : meta.ledClubs;

  const [title, setTitle] = useState(initial?.title ?? '');
  const [category, setCategory] = useState(initial?.category ?? 'Workshop');
  const [venue, setVenue] = useState(initial?.venue ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [startTime, setStartTime] = useState(toDatetimeLocal(initial?.startTime));
  const [endTime, setEndTime] = useState(toDatetimeLocal(initial?.endTime));
  const [capacity, setCapacity] = useState(String(initial?.capacity ?? 50));
  const [clubId, setClubId] = useState(
    initial?.club?.id ?? (!isAdminOrTeacher && clubOptions[0] ? clubOptions[0].id : ''),
  );
  const [banner, setBanner] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => {
      const startIso = new Date(startTime).toISOString();
      const endIso = new Date(endTime).toISOString();
      return initial
        ? updateEvent(initial.id, {
            title,
            category,
            venue,
            description,
            startTime: startIso,
            endTime: endIso,
            capacity: Number(capacity),
            clubId: clubId || null,
            banner,
          })
        : createEvent({
            title,
            category,
            venue,
            description,
            startTime: startIso,
            endTime: endIso,
            capacity: Number(capacity),
            clubId: clubId || null,
            banner,
          });
    },
    onSuccess: onSaved,
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    mutation.mutate();
  };

  return (
    <FormModal
      open
      title={initial ? 'Edit Event' : 'Publish Event'}
      maxWidthClass="max-w-xl"
      errorMessage={error}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Title
          </span>
          <input
            required
            minLength={3}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Category
            </span>
            <input
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Workshop, Hackathon, Seminar..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Venue
            </span>
            <input
              required
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Start Date & Time
            </span>
            <input
              type="datetime-local"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              End Date & Time
            </span>
            <input
              type="datetime-local"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Capacity
            </span>
            <input
              type="number"
              required
              min={1}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Host Club {isAdminOrTeacher ? '(optional)' : '(required for club leaders)'}
            </span>
            <select
              required={!isAdminOrTeacher}
              value={clubId}
              onChange={(e) => setClubId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {isAdminOrTeacher && <option value="">Campus-wide (no club)</option>}
              {clubOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Description
          </span>
          <textarea
            required
            minLength={10}
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Banner Image (optional PNG/JPG/WebP, max 5 MB)
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => setBanner(e.target.files?.[0] ?? null)}
            className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {mutation.isPending ? 'Saving...' : initial ? 'Save Changes' : 'Publish Event'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}

function AttendeesModal({
  event,
  onClose,
  onToast,
}: {
  event: EventItem;
  onClose: () => void;
  onToast: (t: { type: 'success' | 'error'; message: string }) => void;
}) {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<EventRegistrationStatus | ''>('');
  const [search, setSearch] = useState('');

  const attendeesQuery = useQuery({
    queryKey: ['events', 'attendees', event.id, { statusFilter, search }],
    queryFn: () =>
      fetchEventAttendees(event.id, {
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      }),
  });

  const checkInMutation = useMutation({
    mutationFn: ({ registrationId, checkedIn }: { registrationId: string; checkedIn: boolean }) =>
      checkInEventAttendee(event.id, registrationId, checkedIn),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['events', 'attendees', event.id] });
    },
    onError: (err) => onToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const columns: DataTableColumn<EventAttendee>[] = [
    {
      key: 'attendee',
      header: 'Attendee',
      render: (a) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">{a.user.name}</p>
          <p className="text-xs text-slate-500">
            {a.user.email} {a.user.rollNumber ? `• ${a.user.rollNumber}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (a) => (
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            a.status === 'REGISTERED'
              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              : a.status === 'WAITLISTED'
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
          }`}
        >
          {a.status === 'WAITLISTED' ? `WAITLIST #${a.waitlistPosition ?? '?'}` : a.status}
        </span>
      ),
    },
    {
      key: 'checkIn',
      header: 'Check-In',
      render: (a) =>
        a.status !== 'REGISTERED' ? (
          <span className="text-xs text-slate-400">—</span>
        ) : a.checkedInAt ? (
          <button
            type="button"
            onClick={() => checkInMutation.mutate({ registrationId: a.id, checkedIn: false })}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Checked In
          </button>
        ) : (
          <button
            type="button"
            onClick={() => checkInMutation.mutate({ registrationId: a.id, checkedIn: true })}
            className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700"
          >
            Check In
          </button>
        ),
    },
  ];

  return (
    <FormModal
      open
      title={`Attendees — ${event.title}`}
      subtitle={`Capacity ${event.capacity}`}
      maxWidthClass="max-w-3xl"
      onClose={onClose}
    >
      <DataTable
        columns={columns}
        data={attendeesQuery.data?.attendees ?? []}
        rowKey={(a) => a.id}
        isLoading={attendeesQuery.isLoading}
        emptyMessage="No registrations yet."
        toolbar={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search attendee name, email, roll no..."
                className="min-w-[180px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as EventRegistrationStatus | '')}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All Statuses</option>
                <option value="REGISTERED">Registered</option>
                <option value="WAITLISTED">Waitlisted</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => void exportEventAttendeesCsv(event.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        }
      />
    </FormModal>
  );
}
