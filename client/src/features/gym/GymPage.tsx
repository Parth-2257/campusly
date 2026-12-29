import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { Activity, CheckCircle2, CreditCard, Dumbbell, LogIn, LogOut, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import DataTable from '../../components/ui/DataTable';
import {
  bookGymSlot,
  cancelGymBooking,
  checkInGymBooking,
  checkOutGymBooking,
  fetchAllMemberships,
  fetchGymPlans,
  fetchGymSlots,
  fetchMyGymBookings,
  fetchMyMembership,
  fetchMyWorkouts,
  fetchStaffGymBookings,
  fetchWorkoutPlans,
  logWorkout,
  requestMembership,
  reviewMembership,
} from './api';

type Tab = 'slots' | 'membership' | 'workouts' | 'staff';

export default function GymPage() {
  const { user, token } = useAuth();
  const qc = useQueryClient();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'SPORTS_STAFF';

  const [tab, setTab] = useState<Tab>('slots');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [msg, setMsg] = useState<string | null>(null);

  const [workoutForm, setWorkoutForm] = useState({
    exercise: '',
    sets: 3,
    reps: 10,
    weightKg: 20,
    notes: '',
  });

  useEffect(() => {
    if (!token) return;
    const socket = io(import.meta.env.VITE_SOCKET_URL || undefined, { auth: { token } });
    socket.on('gym:occupancy', () => {
      void qc.invalidateQueries({ queryKey: ['gym', 'slots'] });
    });
    return () => {
      socket.disconnect();
    };
  }, [token, qc]);

  const plansQuery = useQuery({ queryKey: ['gym', 'plans'], queryFn: fetchGymPlans });
  const myMemQuery = useQuery({ queryKey: ['gym', 'my-mem'], queryFn: fetchMyMembership });
  const slotsQuery = useQuery({
    queryKey: ['gym', 'slots', date],
    queryFn: () => fetchGymSlots(date),
  });
  const myBookingsQuery = useQuery({
    queryKey: ['gym', 'my-bookings'],
    queryFn: fetchMyGymBookings,
    enabled: tab === 'slots',
  });
  const workoutPlansQuery = useQuery({
    queryKey: ['gym', 'workout-plans'],
    queryFn: fetchWorkoutPlans,
    enabled: tab === 'workouts',
  });
  const myWorkoutsQuery = useQuery({
    queryKey: ['gym', 'my-workouts'],
    queryFn: fetchMyWorkouts,
    enabled: tab === 'workouts',
  });
  const staffMemQuery = useQuery({
    queryKey: ['gym', 'all-mem'],
    queryFn: fetchAllMemberships,
    enabled: tab === 'staff' && isStaff,
  });
  const staffBookingsQuery = useQuery({
    queryKey: ['gym', 'staff-bookings', date],
    queryFn: () => fetchStaffGymBookings(date),
    enabled: tab === 'staff' && isStaff,
  });

  const reqMemMut = useMutation({
    mutationFn: (planId: string) => requestMembership({ planId, startDate }),
    onSuccess: () => {
      setMsg('Membership requested! Complete fee payment in Fees if applicable.');
      void qc.invalidateQueries({ queryKey: ['gym'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const reviewMemMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'REJECTED' }) =>
      reviewMembership(id, status),
    onSuccess: () => {
      setMsg('Membership status updated.');
      void qc.invalidateQueries({ queryKey: ['gym'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const bookMut = useMutation({
    mutationFn: (slotConfigId: string) => bookGymSlot(slotConfigId, date),
    onSuccess: () => {
      setMsg('Gym slot booked!');
      void qc.invalidateQueries({ queryKey: ['gym'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const cancelMut = useMutation({
    mutationFn: cancelGymBooking,
    onSuccess: () => {
      setMsg('Booking cancelled.');
      void qc.invalidateQueries({ queryKey: ['gym'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const checkInMut = useMutation({
    mutationFn: checkInGymBooking,
    onSuccess: () => {
      setMsg('Checked in. Live occupancy updated.');
      void qc.invalidateQueries({ queryKey: ['gym'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const checkOutMut = useMutation({
    mutationFn: checkOutGymBooking,
    onSuccess: () => {
      setMsg('Checked out. Live occupancy updated.');
      void qc.invalidateQueries({ queryKey: ['gym'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const logMut = useMutation({
    mutationFn: () =>
      logWorkout({
        exercise: workoutForm.exercise,
        sets: workoutForm.sets,
        reps: workoutForm.reps,
        weightKg: workoutForm.weightKg || undefined,
        notes: workoutForm.notes || undefined,
      }),
    onSuccess: () => {
      setMsg('Workout logged!');
      setWorkoutForm({ ...workoutForm, exercise: '', notes: '' });
      void qc.invalidateQueries({ queryKey: ['gym', 'my-workouts'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const occ = slotsQuery.data?.occupancy;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Campus Gym</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Memberships, capacity-controlled slots, live occupancy, and workout tracking.
          </p>
        </div>
        {occ && (
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <Activity
              className={`h-5 w-5 ${
                occ.level === 'CROWDED'
                  ? 'text-rose-500'
                  : occ.level === 'MODERATE'
                    ? 'text-amber-500'
                    : 'text-emerald-500'
              }`}
            />
            <div>
              <p className="text-xs text-slate-500">Live Occupancy</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                {occ.currentCount} / {occ.maxCapacity} ({occ.level})
              </p>
            </div>
          </div>
        )}
      </div>

      {msg && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {(
          [
            { id: 'slots', label: 'Slot Entry', icon: Users },
            { id: 'membership', label: 'Membership', icon: CreditCard },
            { id: 'workouts', label: 'Workout Tracker', icon: Dumbbell },
            ...(isStaff ? [{ id: 'staff', label: 'Staff Desk', icon: CheckCircle2 }] : []),
          ] as Array<{ id: Tab; label: string; icon: typeof Users }>
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${
                tab === t.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'slots' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            {!myMemQuery.data?.active && !isStaff && (
              <button
                type="button"
                onClick={() => setTab('membership')}
                className="text-xs font-medium text-amber-700 underline dark:text-amber-300"
              >
                Active membership required to book — request one
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {slotsQuery.data?.slots.map((s) => (
              <div
                key={s.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="font-semibold text-slate-900 dark:text-white">{s.name}</p>
                <p className="text-xs text-slate-500">
                  {s.startTime} – {s.endTime}
                </p>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full ${s.isFull ? 'bg-rose-500' : 'bg-emerald-500'}`}
                    style={{ width: `${Math.min(100, (s.bookedCount / s.capacity) * 100)}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span>
                    {s.availableSpots} / {s.capacity} spots left
                  </span>
                  <button
                    type="button"
                    disabled={s.isFull || bookMut.isPending}
                    onClick={() => bookMut.mutate(s.id)}
                    className="rounded-lg bg-indigo-600 px-3 py-1 font-medium text-white hover:bg-indigo-700 disabled:opacity-40"
                  >
                    {s.isFull ? 'Full' : 'Book'}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            My Slot Bookings
          </h3>
          <DataTable
            data={myBookingsQuery.data ?? []}
            rowKey={(b) => b.id}
            emptyMessage="No gym slot bookings yet."
            columns={[
              { key: 'slot', header: 'Slot', render: (b) => b.slotConfig.name },
              {
                key: 'date',
                header: 'Date',
                render: (b) => b.bookingDate.slice(0, 10),
              },
              { key: 'status', header: 'Status', render: (b) => b.status },
              {
                key: 'act',
                header: 'Action',
                render: (b) =>
                  b.status === 'BOOKED' ? (
                    <button
                      type="button"
                      onClick={() => cancelMut.mutate(b.id)}
                      className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs text-rose-700"
                    >
                      Cancel
                    </button>
                  ) : null,
              },
            ]}
          />
        </div>
      )}

      {tab === 'membership' && (
        <div className="space-y-6">
          {myMemQuery.data?.active && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/40">
              <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                Active Membership: {myMemQuery.data.active.plan.name}
              </p>
              <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-300">
                Valid until {myMemQuery.data.active.endDate.slice(0, 10)}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Preferred Start Date:
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <Link to="/fees" className="text-xs font-medium text-indigo-600 underline">
              Pay gym dues via Fees module →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {plansQuery.data?.map((plan) => (
              <div
                key={plan.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{plan.name}</h3>
                  <p className="mt-1 text-2xl font-bold text-indigo-600">
                    ₹{(plan.pricePaise / 100).toFixed(0)}
                  </p>
                  <p className="text-xs text-slate-500">{plan.durationDays} days</p>
                  <ul className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {plan.features.map((f) => (
                      <li key={f}>• {f}</li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => reqMemMut.mutate(plan.id)}
                  className="mt-5 w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                >
                  Request Membership
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'workouts' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                logMut.mutate();
              }}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="font-semibold text-slate-900 dark:text-white">Log Workout</h3>
              <input
                required
                placeholder="Exercise (e.g. Bench Press)"
                value={workoutForm.exercise}
                onChange={(e) => setWorkoutForm({ ...workoutForm, exercise: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={1}
                  placeholder="Sets"
                  value={workoutForm.sets}
                  onChange={(e) => setWorkoutForm({ ...workoutForm, sets: Number(e.target.value) })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Reps"
                  value={workoutForm.reps}
                  onChange={(e) => setWorkoutForm({ ...workoutForm, reps: Number(e.target.value) })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  placeholder="kg"
                  value={workoutForm.weightKg}
                  onChange={(e) =>
                    setWorkoutForm({ ...workoutForm, weightKg: Number(e.target.value) })
                  }
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Save Log
              </button>
            </form>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 font-semibold text-slate-900 dark:text-white">
                Training Volume Progress
              </h3>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={myWorkoutsQuery.data?.progress ?? []}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="totalVolume"
                      stroke="#4f46e5"
                      fill="#4f46e5"
                      fillOpacity={0.2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {workoutPlansQuery.data?.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-slate-900 dark:text-white">{p.title}</h4>
                  <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {p.level}
                  </span>
                </div>
                <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {p.exercises.map((ex, idx) => (
                    <li key={idx}>
                      • {ex.name} — {ex.sets} × {ex.reps}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <DataTable
            data={myWorkoutsQuery.data?.logs ?? []}
            rowKey={(l) => l.id}
            emptyMessage="No workouts logged yet."
            columns={[
              { key: 'date', header: 'Date', render: (l) => l.workoutDate.slice(0, 10) },
              { key: 'ex', header: 'Exercise', render: (l) => l.exercise },
              { key: 'sr', header: 'Sets × Reps', render: (l) => `${l.sets} × ${l.reps}` },
              {
                key: 'wt',
                header: 'Weight',
                render: (l) => (l.weightKg ? `${l.weightKg} kg` : '-'),
              },
            ]}
          />
        </div>
      )}

      {tab === 'staff' && isStaff && (
        <div className="space-y-6">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Membership Requests
          </h3>
          <DataTable
            data={staffMemQuery.data ?? []}
            rowKey={(m) => m.id}
            columns={[
              { key: 'u', header: 'Student', render: (m) => m.user?.name },
              { key: 'p', header: 'Plan', render: (m) => m.plan.name },
              { key: 'st', header: 'Status', render: (m) => m.status },
              {
                key: 'act',
                header: 'Review',
                render: (m) =>
                  m.status === 'PENDING' ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => reviewMemMut.mutate({ id: m.id, status: 'ACTIVE' })}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs text-white"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => reviewMemMut.mutate({ id: m.id, status: 'REJECTED' })}
                        className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs text-white"
                      >
                        Reject
                      </button>
                    </div>
                  ) : null,
              },
            ]}
          />

          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Today&apos;s Gym Slot Check-Ins ({date})
          </h3>
          <DataTable
            data={staffBookingsQuery.data ?? []}
            rowKey={(b) => b.id}
            columns={[
              { key: 'u', header: 'Member', render: (b) => b.user?.name },
              { key: 's', header: 'Slot', render: (b) => b.slotConfig.name },
              { key: 'st', header: 'Status', render: (b) => b.status },
              {
                key: 'act',
                header: 'Entry',
                render: (b) => (
                  <div className="flex gap-2">
                    {b.status === 'BOOKED' && (
                      <button
                        type="button"
                        onClick={() => checkInMut.mutate(b.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs text-white"
                      >
                        <LogIn className="h-3.5 w-3.5" /> Check In
                      </button>
                    )}
                    {b.status === 'CHECKED_IN' && (
                      <button
                        type="button"
                        onClick={() => checkOutMut.mutate(b.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-700 px-2.5 py-1 text-xs text-white"
                      >
                        <LogOut className="h-3.5 w-3.5" /> Check Out
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}
    </div>
  );
}
