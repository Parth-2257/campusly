import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  Car,
  CheckCircle2,
  Clock,
  Flag,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  ShieldAlert,
  Star,
  Users,
} from 'lucide-react';
import FormModal from '../../components/ui/FormModal';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import { createCampuslySocket } from '../../lib/socket';
import {
  blockCarpoolUser,
  createCarpoolRide,
  fetchCarpoolBlocks,
  fetchCarpoolMeta,
  fetchCarpoolReports,
  fetchCarpoolRides,
  fetchMyRides,
  rateCarpoolParticipant,
  reportCarpoolUser,
  requestCarpoolSeats,
  resolveCarpoolReport,
  unblockCarpoolUser,
  updateCarpoolRequestStatus,
  updateCarpoolRide,
  type CarpoolRide,
  type CarpoolRideStatus,
  type CarpoolVehicleType,
} from './api';

const rideStatusStyles: Record<CarpoolRideStatus, string> = {
  OPEN: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  FULL: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  COMPLETED: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
  CANCELLED: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
};

function formatCost(ride: Pick<CarpoolRide, 'isFree' | 'costPerSeat'>): string {
  if (ride.isFree || ride.costPerSeat <= 0) return 'Free';
  return `₹${ride.costPerSeat}/seat`;
}

export default function CarpoolPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState<'find' | 'my-rides' | 'safety'>('find');
  const [myTab, setMyTab] = useState<'offered' | 'requested' | 'history'>('offered');

  const [fromFilter, setFromFilter] = useState('');
  const [toFilter, setToFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [timeFrom, setTimeFrom] = useState('');
  const [timeTo, setTimeTo] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [womenOnlyFilter, setWomenOnlyFilter] = useState(false);

  const [postOpen, setPostOpen] = useState(false);
  const [requestTarget, setRequestTarget] = useState<CarpoolRide | null>(null);
  const [rateTarget, setRateTarget] = useState<{
    rideId: string;
    rateeId: string;
    rateeName: string;
  } | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    rideId?: string;
    userId: string;
    userName: string;
  } | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    const socket = createCampuslySocket();
    socket.on('carpool:request:created', (p: { riderName: string; route: string }) => {
      setToast({
        type: 'success',
        message: `${p.riderName} requested a seat on ${p.route}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['carpool'] });
    });
    socket.on('carpool:request:updated', (p: { status: string; route: string }) => {
      setToast({
        type: 'success',
        message: `Seat request ${p.status.toLowerCase()} for ${p.route}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['carpool'] });
    });
    socket.on('carpool:ride:updated', (p: { status: string; route: string }) => {
      setToast({
        type: 'success',
        message: `Ride ${p.route} marked ${p.status.toLowerCase()}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['carpool'] });
    });
    return () => {
      socket.disconnect();
    };
  }, [queryClient, user]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const metaQuery = useQuery({
    queryKey: ['carpool', 'meta'],
    queryFn: fetchCarpoolMeta,
    enabled: Boolean(user),
  });

  const ridesQuery = useQuery({
    queryKey: [
      'carpool',
      'list',
      { fromFilter, toFilter, dateFilter, timeFrom, timeTo, maxPrice, womenOnlyFilter },
    ],
    queryFn: () =>
      fetchCarpoolRides({
        from: fromFilter.trim() || undefined,
        to: toFilter.trim() || undefined,
        date: dateFilter || undefined,
        timeFrom: timeFrom || undefined,
        timeTo: timeTo || undefined,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        womenOnly: womenOnlyFilter ? true : undefined,
      }),
    enabled: Boolean(user) && tab === 'find',
  });

  const myRidesQuery = useQuery({
    queryKey: ['carpool', 'my-rides'],
    queryFn: fetchMyRides,
    enabled: Boolean(user) && tab === 'my-rides',
  });

  const blocksQuery = useQuery({
    queryKey: ['carpool', 'blocks'],
    queryFn: fetchCarpoolBlocks,
    enabled: Boolean(user) && tab === 'safety',
  });

  const reportsQuery = useQuery({
    queryKey: ['carpool', 'reports'],
    queryFn: fetchCarpoolReports,
    enabled: Boolean(user) && isAdmin && tab === 'safety',
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['carpool'] });
  };

  const rideStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'COMPLETED' | 'CANCELLED' }) =>
      updateCarpoolRide(id, { status }),
    onSuccess: () => {
      setToast({ type: 'success', message: 'Ride status updated.' });
      invalidateAll();
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const requestStatusMutation = useMutation({
    mutationFn: ({
      rideId,
      requestId,
      status,
    }: {
      rideId: string;
      requestId: string;
      status: 'ACCEPTED' | 'REJECTED' | 'CANCELLED';
    }) => updateCarpoolRequestStatus(rideId, requestId, status),
    onSuccess: () => {
      setToast({ type: 'success', message: 'Request updated.' });
      invalidateAll();
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const blockMutation = useMutation({
    mutationFn: (userId: string) => blockCarpoolUser(userId),
    onSuccess: () => {
      setToast({ type: 'success', message: 'User blocked from your carpool results.' });
      invalidateAll();
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const unblockMutation = useMutation({
    mutationFn: unblockCarpoolUser,
    onSuccess: () => {
      setToast({ type: 'success', message: 'User unblocked.' });
      invalidateAll();
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const resolveReportMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'REVIEWED' | 'DISMISSED' }) =>
      resolveCarpoolReport(id, status),
    onSuccess: () => {
      setToast({ type: 'success', message: 'Report updated.' });
      invalidateAll();
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        Please{' '}
        <Link to="/profile" className="font-semibold underline">
          sign in
        </Link>{' '}
        to find or offer rides on Campusly Carpool.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <Car className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Carpool &amp; Ride Sharing
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Share rides safely with verified campus peers. Contact info is revealed only after
            acceptance.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPostOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Post a Ride
        </button>
      </div>

      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
          }`}
        >
          {toast.message}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {[
          { key: 'find', label: 'Find Rides' },
          { key: 'my-rides', label: 'My Rides' },
          { key: 'safety', label: isAdmin ? 'Safety & Reports' : 'Blocked Users' },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key as typeof tab)}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
              tab === item.key
                ? 'bg-indigo-600 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <datalist id="carpool-popular-places">
        {(metaQuery.data?.popularPlaces ?? []).map((place) => (
          <option key={place} value={place} />
        ))}
      </datalist>

      {/* Find Rides Tab */}
      {tab === 'find' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                list="carpool-popular-places"
                value={fromFilter}
                onChange={(e) => setFromFilter(e.target.value)}
                placeholder="From (e.g., College Campus)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <input
              list="carpool-popular-places"
              value={toFilter}
              onChange={(e) => setToFilter(e.target.value)}
              placeholder="To (e.g., Railway Station)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="number"
              min="0"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max ₹ per seat"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="time"
              value={timeFrom}
              onChange={(e) => setTimeFrom(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              aria-label="Earliest departure time"
            />
            <input
              type="time"
              value={timeTo}
              onChange={(e) => setTimeTo(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              aria-label="Latest departure time"
            />
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={womenOnlyFilter}
                onChange={(e) => setWomenOnlyFilter(e.target.checked)}
              />
              Women-only rides
            </label>
          </div>

          {ridesQuery.isLoading && (
            <div className="space-y-3">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-32 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800"
                />
              ))}
            </div>
          )}

          {!ridesQuery.isLoading && (ridesQuery.data?.items ?? []).length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
              No upcoming rides match your filters. Try posting one!
            </div>
          )}

          <div className="space-y-4">
            {(ridesQuery.data?.items ?? []).map((ride) => {
              const isDriver = ride.driverId === user.id;
              return (
                <article
                  key={ride.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${rideStatusStyles[ride.status]}`}
                      >
                        {ride.status}
                      </span>
                      {ride.womenOnly && (
                        <span className="rounded-full bg-pink-50 px-2.5 py-0.5 text-xs font-semibold text-pink-700 dark:bg-pink-950/50 dark:text-pink-300">
                          Women Only
                        </span>
                      )}
                      {ride.isRecurring && (
                        <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                          Recurring: {ride.recurringDays.join(', ')}
                        </span>
                      )}
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {ride.vehicleType}
                      </span>
                    </div>
                    <h3 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
                      <MapPin className="h-4 w-4 text-indigo-600" />
                      {ride.fromLocation} → {ride.toLocation}
                    </h3>
                    <div className="flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {new Date(ride.departureTime).toLocaleString()}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {ride.availableSeats}/{ride.totalSeats} seats left
                      </span>
                      <span>
                        Driver:{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {ride.driver.name}
                        </strong>{' '}
                        ({ride.driver.department?.code ?? 'Campus'})
                        {ride.driver.ratingAverage !== null &&
                        ride.driver.ratingAverage !== undefined
                          ? ` • ★ ${ride.driver.ratingAverage}`
                          : ''}
                      </span>
                    </div>
                    {ride.notes && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">{ride.notes}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
                    <p className="text-xl font-bold text-indigo-600 dark:text-indigo-400">
                      {formatCost(ride)}
                    </p>
                    {isDriver ? (
                      <button
                        type="button"
                        onClick={() => {
                          setTab('my-rides');
                          setMyTab('offered');
                        }}
                        className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-slate-700"
                      >
                        Manage Ride
                      </button>
                    ) : ride.myRequest ? (
                      <span className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        Request: {ride.myRequest.status}
                      </span>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={ride.status !== 'OPEN'}
                          onClick={() => setRequestTarget(ride)}
                          className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          Request Seat
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              rideId: ride.id,
                              userId: ride.driverId,
                              userName: ride.driver.name,
                            })
                          }
                          className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500"
                          aria-label="Report ride"
                        >
                          <Flag className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => blockMutation.mutate(ride.driverId)}
                          className="rounded-lg p-1.5 text-slate-400 hover:text-rose-500"
                          aria-label="Block driver"
                        >
                          <Ban className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* My Rides Tab */}
      {tab === 'my-rides' && (
        <div className="space-y-4">
          <div className="flex gap-2">
            {(['offered', 'requested', 'history'] as const).map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setMyTab(sub)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold capitalize ${
                  myTab === sub
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>

          {myRidesQuery.isLoading && (
            <p className="text-sm text-slate-500">Loading your rides...</p>
          )}

          {myTab === 'offered' && (
            <div className="space-y-4">
              {(myRidesQuery.data?.offered ?? []).length === 0 && (
                <p className="text-sm text-slate-500">You have no active offered rides.</p>
              )}
              {(myRidesQuery.data?.offered ?? []).map((ride) => (
                <div
                  key={ride.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {ride.fromLocation} → {ride.toLocation}
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(ride.departureTime).toLocaleString()} • {ride.availableSeats}/
                        {ride.totalSeats} seats left • {formatCost(ride)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          rideStatusMutation.mutate({ id: ride.id, status: 'COMPLETED' })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Complete
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          rideStatusMutation.mutate({ id: ride.id, status: 'CANCELLED' })
                        }
                        className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-medium text-rose-700 dark:border-rose-800 dark:text-rose-300"
                      >
                        Cancel Ride
                      </button>
                    </div>
                  </div>
                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Seat Requests ({(ride.requests ?? []).length})
                    </p>
                    {(ride.requests ?? []).map((req) => (
                      <div
                        key={req.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/70"
                      >
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {req.rider?.name} • {req.seatsRequested} seat(s) •{' '}
                            <span className="text-indigo-600 dark:text-indigo-400">
                              {req.status}
                            </span>
                          </p>
                          {req.status === 'ACCEPTED' && req.rider?.email && (
                            <p className="text-slate-500">
                              Contact: {req.rider.email}
                              {req.rider.phone ? ` • ${req.rider.phone}` : ''}
                            </p>
                          )}
                          {req.message && <p className="text-slate-500">{req.message}</p>}
                        </div>
                        <div className="flex gap-2">
                          {req.status === 'PENDING' && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  requestStatusMutation.mutate({
                                    rideId: ride.id,
                                    requestId: req.id,
                                    status: 'ACCEPTED',
                                  })
                                }
                                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-white"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  requestStatusMutation.mutate({
                                    rideId: ride.id,
                                    requestId: req.id,
                                    status: 'REJECTED',
                                  })
                                }
                                className="rounded-lg border border-slate-300 px-2.5 py-1 dark:border-slate-700"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          {req.status === 'ACCEPTED' && (
                            <>
                              {req.conversationId && (
                                <Link
                                  to="/chat"
                                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-100 px-2.5 py-1 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                                >
                                  <MessageCircle className="h-3 w-3" />
                                  Chat
                                </Link>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  requestStatusMutation.mutate({
                                    rideId: ride.id,
                                    requestId: req.id,
                                    status: 'CANCELLED',
                                  })
                                }
                                className="rounded-lg border border-rose-300 px-2.5 py-1 text-rose-600 dark:border-rose-800"
                              >
                                Cancel
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {myTab === 'requested' && (
            <div className="space-y-3">
              {(myRidesQuery.data?.requested ?? []).length === 0 && (
                <p className="text-sm text-slate-500">You have no active ride requests.</p>
              )}
              {(myRidesQuery.data?.requested ?? []).map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {req.ride?.fromLocation} → {req.ride?.toLocation}
                    </p>
                    <p className="text-xs text-slate-500">
                      Driver: {req.ride?.driver.name} • {req.seatsRequested} seat(s) • Status:{' '}
                      <strong>{req.status}</strong>
                    </p>
                    {req.status === 'ACCEPTED' && req.ride?.driver.email && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-300">
                        Driver Contact: {req.ride.driver.email}
                        {req.ride.driver.phone ? ` • ${req.ride.driver.phone}` : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {req.status === 'ACCEPTED' && req.conversationId && (
                      <Link
                        to="/chat"
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Chat
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        requestStatusMutation.mutate({
                          rideId: req.rideId,
                          requestId: req.id,
                          status: 'CANCELLED',
                        })
                      }
                      className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-medium text-rose-700 dark:border-rose-800 dark:text-rose-300"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {myTab === 'history' && (
            <div className="space-y-4">
              {(myRidesQuery.data?.history.offered ?? []).map((ride) => (
                <div
                  key={ride.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <p className="font-semibold text-slate-900 dark:text-white">
                    [Offered • {ride.status}] {ride.fromLocation} → {ride.toLocation}
                  </p>
                  {ride.status === 'COMPLETED' && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {(ride.requests ?? [])
                        .filter((r) => r.status === 'ACCEPTED')
                        .map((r) => {
                          const alreadyRated = (ride.ratings ?? []).some(
                            (rt) => rt.rateeId === r.riderId,
                          );
                          return alreadyRated ? (
                            <span key={r.id} className="text-xs text-emerald-600">
                              Rated {r.rider?.name}
                            </span>
                          ) : (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() =>
                                setRateTarget({
                                  rideId: ride.id,
                                  rateeId: r.riderId,
                                  rateeName: r.rider?.name ?? 'Rider',
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-medium text-white"
                            >
                              <Star className="h-3 w-3" />
                              Rate {r.rider?.name}
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              ))}

              {(myRidesQuery.data?.history.requested ?? []).map((req) => {
                const alreadyRated = (req.ride?.ratings ?? []).some(
                  (rt) => rt.rateeId === req.ride?.driverId,
                );
                return (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        [Rider • {req.ride?.status}] {req.ride?.fromLocation} →{' '}
                        {req.ride?.toLocation}
                      </p>
                      <p className="text-xs text-slate-500">Driver: {req.ride?.driver.name}</p>
                    </div>
                    {req.status === 'ACCEPTED' &&
                      req.ride?.status === 'COMPLETED' &&
                      !alreadyRated && (
                        <button
                          type="button"
                          onClick={() =>
                            setRateTarget({
                              rideId: req.rideId,
                              rateeId: req.ride!.driverId,
                              rateeName: req.ride!.driver.name,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-medium text-white"
                        >
                          <Star className="h-3.5 w-3.5" />
                          Rate Driver
                        </button>
                      )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Safety & Blocks Tab */}
      {tab === 'safety' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Blocked Users</h2>
            <div className="mt-3 space-y-2">
              {(blocksQuery.data ?? []).length === 0 && (
                <p className="text-sm text-slate-500">You have not blocked anyone.</p>
              )}
              {(blocksQuery.data ?? []).map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
                >
                  <span>{b.blocked.name}</span>
                  <button
                    type="button"
                    onClick={() => unblockMutation.mutate(b.blockedId)}
                    className="rounded-lg border border-emerald-300 px-3 py-1 text-xs font-medium text-emerald-700"
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          </section>

          {isAdmin && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
                <ShieldAlert className="h-5 w-5 text-rose-500" />
                Carpool Safety Reports
              </h2>
              <div className="mt-3 space-y-2">
                {(reportsQuery.data ?? []).length === 0 && (
                  <p className="text-sm text-slate-500">No reports submitted.</p>
                )}
                {(reportsQuery.data ?? []).map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">
                        {r.reportedUser.name} — {r.status}
                      </p>
                      <p className="text-xs text-slate-500">{r.reason}</p>
                    </div>
                    {r.status === 'OPEN' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            resolveReportMutation.mutate({ id: r.id, status: 'REVIEWED' })
                          }
                          className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-medium text-white"
                        >
                          Mark Reviewed
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            resolveReportMutation.mutate({ id: r.id, status: 'DISMISSED' })
                          }
                          className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium dark:border-slate-700"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      <PostRideModal
        open={postOpen}
        vehicleTypes={
          metaQuery.data?.vehicleTypes ?? ['CAR', 'BIKE', 'SCOOTER', 'AUTO', 'VAN', 'OTHER']
        }
        weekdays={metaQuery.data?.weekdays ?? ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']}
        onClose={() => setPostOpen(false)}
        onCreated={() => {
          setPostOpen(false);
          setToast({ type: 'success', message: 'Ride posted!' });
          invalidateAll();
        }}
      />

      <RequestSeatModal
        ride={requestTarget}
        onClose={() => setRequestTarget(null)}
        onRequested={() => {
          setRequestTarget(null);
          setToast({ type: 'success', message: 'Seat request sent to driver!' });
          invalidateAll();
        }}
      />

      <RateRideModal
        target={rateTarget}
        onClose={() => setRateTarget(null)}
        onSubmitted={() => {
          setRateTarget(null);
          setToast({ type: 'success', message: 'Rating submitted!' });
          invalidateAll();
        }}
      />

      <ReportRideModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmitted={() => {
          setReportTarget(null);
          setToast({ type: 'success', message: 'Report submitted for review.' });
        }}
      />
    </div>
  );
}

function PostRideModal({
  open,
  vehicleTypes,
  weekdays,
  onClose,
  onCreated,
}: {
  open: boolean;
  vehicleTypes: CarpoolVehicleType[];
  weekdays: string[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [fromLocation, setFromLocation] = useState('College Campus Main Gate');
  const [toLocation, setToLocation] = useState('Railway Station');
  const [departureTime, setDepartureTime] = useState('');
  const [totalSeats, setTotalSeats] = useState(3);
  const [isFree, setIsFree] = useState(false);
  const [costPerSeat, setCostPerSeat] = useState('50');
  const [vehicleType, setVehicleType] = useState<CarpoolVehicleType>('CAR');
  const [notes, setNotes] = useState('');
  const [womenOnly, setWomenOnly] = useState(false);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurringDays, setRecurringDays] = useState<string[]>(['MON', 'TUE', 'WED', 'THU', 'FRI']);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: createCarpoolRide,
    onSuccess: () => {
      setError(null);
      setNotes('');
      onCreated();
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    mutation.mutate({
      fromLocation,
      toLocation,
      departureTime: new Date(departureTime).toISOString(),
      totalSeats,
      isFree,
      costPerSeat: isFree ? 0 : Number(costPerSeat || 0),
      vehicleType,
      notes: notes.trim() || undefined,
      womenOnly,
      isRecurring,
      recurringDays: isRecurring ? recurringDays : [],
    });
  };

  return (
    <FormModal
      open={open}
      title="Post a Carpool Ride"
      subtitle="Share your trip and split fuel costs with verified peers."
      errorMessage={error}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium">From</label>
            <input
              required
              list="carpool-popular-places"
              value={fromLocation}
              onChange={(e) => setFromLocation(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">To</label>
            <input
              required
              list="carpool-popular-places"
              value={toLocation}
              onChange={(e) => setToLocation(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Departure Date &amp; Time</label>
            <input
              type="datetime-local"
              required
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Available Seats</label>
            <input
              type="number"
              min="1"
              max="12"
              required
              value={totalSeats}
              onChange={(e) => setTotalSeats(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Vehicle</label>
            <select
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value as CarpoolVehicleType)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {vehicleTypes.map((vt) => (
                <option key={vt} value={vt}>
                  {vt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Cost / Seat (₹)</label>
            <input
              type="number"
              min="0"
              disabled={isFree}
              required={!isFree}
              value={isFree ? '0' : costPerSeat}
              onChange={(e) => setCostPerSeat(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <label className="flex items-end gap-2 pb-2 text-sm">
            <input type="checkbox" checked={isFree} onChange={(e) => setIsFree(e.target.checked)} />
            Free ride
          </label>
        </div>
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={womenOnly}
              onChange={(e) => setWomenOnly(e.target.checked)}
            />
            Women-only ride
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isRecurring}
              onChange={(e) => setIsRecurring(e.target.checked)}
            />
            Recurring schedule
          </label>
        </div>
        {isRecurring && (
          <div className="flex flex-wrap gap-2">
            {weekdays.map((day) => {
              const active = recurringDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() =>
                    setRecurringDays((prev) =>
                      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
                    )
                  }
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        )}
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Pickup landmark, luggage note, etc."
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          >
            {mutation.isPending ? 'Posting...' : 'Post Ride'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}

function RequestSeatModal({
  ride,
  onClose,
  onRequested,
}: {
  ride: CarpoolRide | null;
  onClose: () => void;
  onRequested: () => void;
}) {
  const [seats, setSeats] = useState(1);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => requestCarpoolSeats(ride!.id, seats, message.trim() || undefined),
    onSuccess: () => {
      setMessage('');
      setError(null);
      onRequested();
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  if (!ride) return null;

  return (
    <FormModal
      open={Boolean(ride)}
      title={`Request Seat — ${ride.fromLocation} → ${ride.toLocation}`}
      subtitle={`Driver: ${ride.driver.name} • ${ride.availableSeats} seat(s) left`}
      errorMessage={error}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium">Seats Needed</label>
          <input
            type="number"
            min="1"
            max={ride.availableSeats}
            value={seats}
            onChange={(e) => setSeats(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <textarea
          rows={2}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Optional note to the driver..."
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Send Request
          </button>
        </div>
      </div>
    </FormModal>
  );
}

function RateRideModal({
  target,
  onClose,
  onSubmitted,
}: {
  target: { rideId: string; rateeId: string; rateeName: string } | null;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      rateCarpoolParticipant(target!.rideId, target!.rateeId, rating, review.trim() || undefined),
    onSuccess: () => {
      setReview('');
      setError(null);
      onSubmitted();
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  if (!target) return null;

  return (
    <FormModal
      open={Boolean(target)}
      title={`Rate ${target.rateeName}`}
      subtitle="One rating per participant per completed ride"
      errorMessage={error}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setRating(v)}
              className={`rounded-xl px-3 py-2 text-sm font-semibold ${
                rating >= v
                  ? 'bg-amber-400 text-slate-900'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
              }`}
            >
              ★ {v}
            </button>
          ))}
        </div>
        <textarea
          rows={3}
          value={review}
          onChange={(e) => setReview(e.target.value)}
          placeholder="Optional feedback..."
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Submit Rating
          </button>
        </div>
      </div>
    </FormModal>
  );
}

function ReportRideModal({
  target,
  onClose,
  onSubmitted,
}: {
  target: { rideId?: string; userId: string; userName: string } | null;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      reportCarpoolUser({
        rideId: target!.rideId,
        reportedUserId: target!.userId,
        reason,
      }),
    onSuccess: () => {
      setReason('');
      setError(null);
      onSubmitted();
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  if (!target) return null;

  return (
    <FormModal
      open={Boolean(target)}
      title={`Report ${target.userName}`}
      errorMessage={error}
      onClose={onClose}
    >
      <div className="space-y-4">
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Describe the safety concern..."
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={mutation.isPending || reason.trim().length < 5}
            onClick={() => mutation.mutate()}
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            Submit Report
          </button>
        </div>
      </div>
    </FormModal>
  );
}
