import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Package,
  Plus,
  QrCode,
  ShieldAlert,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import DataTable from '../../components/ui/DataTable';
import FormModal from '../../components/ui/FormModal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import {
  addFacilityBlock,
  bookSlot,
  cancelSportsBooking,
  checkInBooking,
  checkInByQr,
  createEquipment,
  createFacility,
  fetchAllLoans,
  fetchAvailability,
  fetchBookingQr,
  fetchEquipment,
  fetchFacilities,
  fetchMyBookings,
  fetchMyLoans,
  fetchStaffBookings,
  flagOverdueLoans,
  issueLoan,
  markNoShow,
  reserveEquipment,
  returnLoan,
  searchUsers,
  type AvailabilitySlot,
  type SearchUser,
  type SportFacilityType,
  type SportsBooking,
  type SportsEquipment,
} from './api';

type Tab = 'facilities' | 'bookings' | 'equipment' | 'staff';

const SPORT_TYPES: SportFacilityType[] = [
  'BADMINTON',
  'BASKETBALL',
  'CRICKET',
  'FOOTBALL',
  'TABLE_TENNIS',
  'SWIMMING',
  'INDOOR_GAMES',
  'OTHER',
];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function formatLabel(s: string) {
  return s.replace(/_/g, ' ');
}

export default function SportsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'SPORTS_STAFF';

  const [tab, setTab] = useState<Tab>('facilities');
  const [selectedSport, setSelectedSport] = useState<string>('');
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso());
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Booking modal
  const [bookingSlotTarget, setBookingSlotTarget] = useState<AvailabilitySlot | null>(null);
  const [bookingNotes, setBookingNotes] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<SearchUser[]>([]);

  // QR modal
  const [qrData, setQrData] = useState<{ url: string; token: string; facility: string } | null>(
    null,
  );

  // Cancel confirm
  const [cancelTarget, setCancelTarget] = useState<SportsBooking | null>(null);

  // Staff modals
  const [facilityModalOpen, setFacilityModalOpen] = useState(false);
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [equipmentModalOpen, setEquipmentModalOpen] = useState(false);
  const [reserveTarget, setReserveTarget] = useState<SportsEquipment | null>(null);
  const [reserveQty, setReserveQty] = useState(1);

  // Facility form state
  const [facForm, setFacForm] = useState({
    name: '',
    sportType: 'BADMINTON' as SportFacilityType,
    location: '',
    rules: '',
    openTime: '06:00',
    closeTime: '22:00',
    slotDurationMinutes: 60,
    capacityPerSlot: 4,
  });
  const [facPhoto, setFacPhoto] = useState<File | null>(null);

  const [blockForm, setBlockForm] = useState({
    startDate: todayIso(),
    endDate: todayIso(),
    reason: '',
  });

  const [eqForm, setEqForm] = useState({
    name: '',
    category: 'Racket',
    description: '',
    totalQuantity: 10,
    defaultLoanHours: 2,
  });

  // QR scanner state
  const [qrTokenInput, setQrTokenInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrCheckInRef = useRef<(token: string) => void>(() => {});

  const notifyUser = (type: 'ok' | 'err', msg: string) => {
    setToast({ type, msg });
    window.setTimeout(() => setToast(null), 4000);
  };

  const facilitiesQuery = useQuery({
    queryKey: ['sports', 'facilities', selectedSport],
    queryFn: () => fetchFacilities(selectedSport || undefined),
  });

  useEffect(() => {
    if (
      facilitiesQuery.data &&
      facilitiesQuery.data.length > 0 &&
      !facilitiesQuery.data.some((f) => f.id === selectedFacilityId)
    ) {
      setSelectedFacilityId(facilitiesQuery.data[0].id);
    }
  }, [facilitiesQuery.data, selectedFacilityId]);

  const availabilityQuery = useQuery({
    queryKey: ['sports', 'availability', selectedFacilityId, selectedDate],
    queryFn: () => fetchAvailability(selectedFacilityId, selectedDate),
    enabled: Boolean(selectedFacilityId && selectedDate && tab === 'facilities'),
  });

  const myBookingsQuery = useQuery({
    queryKey: ['sports', 'my-bookings'],
    queryFn: fetchMyBookings,
  });

  const equipmentQuery = useQuery({
    queryKey: ['sports', 'equipment'],
    queryFn: fetchEquipment,
    enabled: tab === 'equipment',
  });

  const myLoansQuery = useQuery({
    queryKey: ['sports', 'my-loans'],
    queryFn: fetchMyLoans,
    enabled: tab === 'equipment',
  });

  const allLoansQuery = useQuery({
    queryKey: ['sports', 'all-loans'],
    queryFn: () => fetchAllLoans(false),
    enabled: tab === 'equipment' && isStaff,
  });

  const staffBookingsQuery = useQuery({
    queryKey: ['sports', 'staff-bookings', selectedDate],
    queryFn: () => fetchStaffBookings(selectedDate),
    enabled: tab === 'staff' && isStaff,
  });

  const userSearchQuery = useQuery({
    queryKey: ['sports', 'user-search', memberQuery],
    queryFn: () => searchUsers(memberQuery),
    enabled: memberQuery.trim().length >= 2 && Boolean(bookingSlotTarget),
  });

  // Camera QR scan loop
  useEffect(() => {
    if (!scanning) return;
    let active = true;
    let stream: MediaStream | null = null;
    let raf = 0;

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!active || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();

        const tick = () => {
          if (!active || !videoRef.current || !canvasRef.current) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v.readyState === v.HAVE_ENOUGH_DATA) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d');
            if (ctx) {
              ctx.drawImage(v, 0, 0, c.width, c.height);
              const img = ctx.getImageData(0, 0, c.width, c.height);
              const code = jsQR(img.data, img.width, img.height);
              if (code?.data) {
                setQrTokenInput(code.data);
                setScanning(false);
                qrCheckInRef.current(code.data);
                return;
              }
            }
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      } catch {
        notifyUser('err', 'Camera access unavailable. Paste the QR token manually.');
        setScanning(false);
      }
    }

    void start();
    return () => {
      active = false;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [scanning]);

  const bookMut = useMutation({
    mutationFn: bookSlot,
    onSuccess: () => {
      notifyUser('ok', 'Slot booked successfully!');
      setBookingSlotTarget(null);
      setBookingNotes('');
      setSelectedMembers([]);
      void qc.invalidateQueries({ queryKey: ['sports'] });
    },
    onError: (err) => notifyUser('err', extractApiErrorMessage(err)),
  });

  const cancelMut = useMutation({
    mutationFn: cancelSportsBooking,
    onSuccess: () => {
      notifyUser('ok', 'Booking cancelled.');
      setCancelTarget(null);
      void qc.invalidateQueries({ queryKey: ['sports'] });
    },
    onError: (err) => notifyUser('err', extractApiErrorMessage(err)),
  });

  const createFacMut = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      Object.entries(facForm).forEach(([k, v]) => fd.append(k, String(v)));
      if (facPhoto) fd.append('photo', facPhoto);
      return createFacility(fd);
    },
    onSuccess: () => {
      notifyUser('ok', 'Facility created.');
      setFacilityModalOpen(false);
      void qc.invalidateQueries({ queryKey: ['sports', 'facilities'] });
    },
    onError: (err) => notifyUser('err', extractApiErrorMessage(err)),
  });

  const blockMut = useMutation({
    mutationFn: () => addFacilityBlock(selectedFacilityId, blockForm),
    onSuccess: () => {
      notifyUser('ok', 'Maintenance block added.');
      setBlockModalOpen(false);
      void qc.invalidateQueries({ queryKey: ['sports'] });
    },
    onError: (err) => notifyUser('err', extractApiErrorMessage(err)),
  });

  const createEqMut = useMutation({
    mutationFn: () => createEquipment(eqForm),
    onSuccess: () => {
      notifyUser('ok', 'Equipment added.');
      setEquipmentModalOpen(false);
      void qc.invalidateQueries({ queryKey: ['sports', 'equipment'] });
    },
    onError: (err) => notifyUser('err', extractApiErrorMessage(err)),
  });

  const reserveEqMut = useMutation({
    mutationFn: () => reserveEquipment({ equipmentId: reserveTarget!.id, quantity: reserveQty }),
    onSuccess: () => {
      notifyUser('ok', 'Equipment reserved! Pick up at the sports desk.');
      setReserveTarget(null);
      void qc.invalidateQueries({ queryKey: ['sports'] });
    },
    onError: (err) => notifyUser('err', extractApiErrorMessage(err)),
  });

  const qrCheckInMut = useMutation({
    mutationFn: checkInByQr,
    onSuccess: (b) => {
      notifyUser('ok', `Checked in ${b.user?.name || 'student'} at ${b.facility.name}`);
      setQrTokenInput('');
      void qc.invalidateQueries({ queryKey: ['sports', 'staff-bookings'] });
    },
    onError: (err) => notifyUser('err', extractApiErrorMessage(err)),
  });
  qrCheckInRef.current = qrCheckInMut.mutate;

  const checkInMut = useMutation({
    mutationFn: checkInBooking,
    onSuccess: () => {
      notifyUser('ok', 'Checked in successfully.');
      void qc.invalidateQueries({ queryKey: ['sports', 'staff-bookings'] });
    },
    onError: (err) => notifyUser('err', extractApiErrorMessage(err)),
  });

  const noShowMut = useMutation({
    mutationFn: markNoShow,
    onSuccess: () => {
      notifyUser('ok', 'Marked as no-show.');
      void qc.invalidateQueries({ queryKey: ['sports', 'staff-bookings'] });
    },
    onError: (err) => notifyUser('err', extractApiErrorMessage(err)),
  });

  const issueLoanMut = useMutation({
    mutationFn: issueLoan,
    onSuccess: () => {
      notifyUser('ok', 'Equipment issued.');
      void qc.invalidateQueries({ queryKey: ['sports'] });
    },
    onError: (err) => notifyUser('err', extractApiErrorMessage(err)),
  });

  const returnLoanMut = useMutation({
    mutationFn: returnLoan,
    onSuccess: () => {
      notifyUser('ok', 'Equipment returned.');
      void qc.invalidateQueries({ queryKey: ['sports'] });
    },
    onError: (err) => notifyUser('err', extractApiErrorMessage(err)),
  });

  const flagOverdueMut = useMutation({
    mutationFn: flagOverdueLoans,
    onSuccess: (r) => {
      notifyUser('ok', `Overdue scan complete (${r.flaggedCount} flagged).`);
      void qc.invalidateQueries({ queryKey: ['sports'] });
    },
    onError: (err) => notifyUser('err', extractApiErrorMessage(err)),
  });

  const openQr = async (b: SportsBooking) => {
    try {
      const res = await fetchBookingQr(b.id);
      setQrData({ url: res.qrDataUrl, token: res.token, facility: b.facility.name });
    } catch (err) {
      notifyUser('err', extractApiErrorMessage(err));
    }
  };

  const activeRestriction = myBookingsQuery.data?.activeRestriction;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Sports Facilities &amp; Equipment
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Book courts, reserve gear, manage group slots, and check in with QR.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/tournaments"
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300"
          >
            <Trophy className="h-4 w-4" /> Tournaments
          </Link>
          {isStaff && (
            <button
              type="button"
              onClick={() => setFacilityModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> Add Facility
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            toast.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {activeRestriction && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">
              Booking restricted until {activeRestriction.endsAt.slice(0, 10)}
            </p>
            <p className="mt-0.5 text-xs">{activeRestriction.reason}</p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {(
          [
            { id: 'facilities', label: 'Live Availability Grid', icon: Calendar },
            { id: 'bookings', label: 'My Bookings', icon: Clock },
            { id: 'equipment', label: 'Equipment', icon: Package },
            ...(isStaff ? [{ id: 'staff', label: 'Staff Desk & QR', icon: QrCode }] : []),
          ] as Array<{ id: Tab; label: string; icon: typeof Calendar }>
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                tab === t.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB: FACILITIES & GRID */}
      {tab === 'facilities' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-3">
            <select
              value={selectedSport}
              onChange={(e) => setSelectedSport(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">All Sports</option>
              {SPORT_TYPES.map((s) => (
                <option key={s} value={s}>
                  {formatLabel(s)}
                </option>
              ))}
            </select>

            <div className="space-y-2.5">
              {facilitiesQuery.data?.map((fac) => (
                <button
                  key={fac.id}
                  type="button"
                  onClick={() => setSelectedFacilityId(fac.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition-all ${
                    selectedFacilityId === fac.id
                      ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-500 dark:bg-indigo-950/40'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{fac.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {formatLabel(fac.sportType)} • {fac.openTime}–{fac.closeTime}
                      </p>
                    </div>
                    <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      Cap {fac.capacityPerSlot}
                    </span>
                  </div>
                  {fac.location && (
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      {fac.location}
                    </p>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Date
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Limits: {myBookingsQuery.data?.limits.maxPerDay ?? 2}/day,{' '}
                  {myBookingsQuery.data?.limits.maxPerWeek ?? 6}/week
                </span>
                {isStaff && selectedFacilityId && (
                  <button
                    type="button"
                    onClick={() => setBlockModalOpen(true)}
                    className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                  >
                    Block Maintenance
                  </button>
                )}
              </div>
            </div>

            {availabilityQuery.data?.blockedReason && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Closed for maintenance: {availabilityQuery.data.blockedReason}
              </div>
            )}

            {availabilityQuery.data?.facility.rules && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300">
                <strong>Rules:</strong> {availabilityQuery.data.facility.rules}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {availabilityQuery.data?.slots.map((slot) => {
                const disabled = slot.status !== 'AVAILABLE' || Boolean(activeRestriction);
                const statusColor =
                  slot.status === 'AVAILABLE'
                    ? 'border-emerald-200 bg-emerald-50 hover:border-emerald-400 dark:border-emerald-900 dark:bg-emerald-950/30'
                    : slot.status === 'FULL'
                      ? 'border-rose-200 bg-rose-50 dark:border-rose-900 dark:bg-rose-950/30'
                      : 'border-slate-200 bg-slate-100 opacity-65 dark:border-slate-800 dark:bg-slate-800/50';
                return (
                  <button
                    key={slot.startTime}
                    type="button"
                    disabled={disabled}
                    onClick={() => setBookingSlotTarget(slot)}
                    className={`rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed ${statusColor}`}
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {slot.label}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      {slot.status === 'AVAILABLE'
                        ? `${slot.availableSpots}/${slot.capacity} spots left`
                        : formatLabel(slot.status)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB: MY BOOKINGS */}
      {tab === 'bookings' && (
        <DataTable
          data={myBookingsQuery.data?.bookings ?? []}
          rowKey={(b) => b.id}
          isLoading={myBookingsQuery.isLoading}
          emptyMessage="No sports bookings yet."
          columns={[
            {
              key: 'facility',
              header: 'Facility',
              render: (b) => (
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{b.facility.name}</p>
                  <p className="text-xs text-slate-500">
                    {b.isGroup ? `Group (${b.partySize})` : 'Solo'}
                  </p>
                </div>
              ),
            },
            {
              key: 'time',
              header: 'Slot',
              render: (b) => (
                <span className="text-xs">
                  {b.startTime.slice(0, 10)} • {b.startTime.slice(11, 16)}–{b.endTime.slice(11, 16)}{' '}
                  UTC
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (b) => (
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium dark:bg-slate-800">
                  {formatLabel(b.status)}
                </span>
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (b) => (
                <div className="flex gap-2">
                  {b.status === 'BOOKED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void openQr(b)}
                        className="rounded-lg border border-indigo-200 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300"
                      >
                        Show QR
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancelTarget(b)}
                        className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              ),
            },
          ]}
        />
      )}

      {/* TAB: EQUIPMENT */}
      {tab === 'equipment' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Equipment Inventory
            </h2>
            {isStaff && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => flagOverdueMut.mutate()}
                  className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200"
                >
                  Flag Overdue Loans
                </button>
                <button
                  type="button"
                  onClick={() => setEquipmentModalOpen(true)}
                  className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  + Add Equipment
                </button>
              </div>
            )}
          </div>

          <DataTable
            data={equipmentQuery.data ?? []}
            rowKey={(e) => e.id}
            isLoading={equipmentQuery.isLoading}
            columns={[
              {
                key: 'name',
                header: 'Item',
                render: (e) => (
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{e.name}</p>
                    <p className="text-xs text-slate-500">{e.category}</p>
                  </div>
                ),
              },
              {
                key: 'stock',
                header: 'Available',
                render: (e) => (
                  <span>
                    {e.availableQuantity} / {e.totalQuantity}
                  </span>
                ),
              },
              {
                key: 'condition',
                header: 'Condition',
                render: (e) => <span className="text-xs">{e.condition}</span>,
              },
              {
                key: 'action',
                header: 'Action',
                render: (e) => (
                  <button
                    type="button"
                    disabled={e.availableQuantity <= 0}
                    onClick={() => {
                      setReserveTarget(e);
                      setReserveQty(1);
                    }}
                    className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-40"
                  >
                    Reserve
                  </button>
                ),
              },
            ]}
          />

          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            {isStaff ? 'All Equipment Loans' : 'My Equipment Loans'}
          </h3>
          <DataTable
            data={(isStaff ? allLoansQuery.data : myLoansQuery.data) ?? []}
            rowKey={(l) => l.id}
            emptyMessage="No equipment loans found."
            columns={[
              {
                key: 'item',
                header: 'Item',
                render: (l) => (
                  <div>
                    <p className="font-medium">{l.equipment.name}</p>
                    {l.user && <p className="text-xs text-slate-500">{l.user.name}</p>}
                  </div>
                ),
              },
              { key: 'qty', header: 'Qty', render: (l) => l.quantity },
              {
                key: 'due',
                header: 'Due Back',
                render: (l) => (
                  <span className="text-xs">{l.dueAt.slice(0, 16).replace('T', ' ')}</span>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (l) => (
                  <span
                    className={`rounded-lg px-2 py-0.5 text-xs font-medium ${
                      l.status === 'OVERDUE'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {l.status}
                  </span>
                ),
              },
              ...(isStaff
                ? [
                    {
                      key: 'staffAct',
                      header: 'Staff',
                      render: (
                        l: typeof myLoansQuery.data extends Array<infer U> | undefined ? U : never,
                      ) => (
                        <div className="flex gap-2">
                          {l.status === 'RESERVED' && (
                            <button
                              type="button"
                              onClick={() => issueLoanMut.mutate(l.id)}
                              className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs text-white"
                            >
                              Issue
                            </button>
                          )}
                          {(l.status === 'ISSUED' ||
                            l.status === 'OVERDUE' ||
                            l.status === 'RESERVED') && (
                            <button
                              type="button"
                              onClick={() => returnLoanMut.mutate(l.id)}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs text-white"
                            >
                              Return
                            </button>
                          )}
                        </div>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      )}

      {/* TAB: STAFF DESK & QR SCANNER */}
      {tab === 'staff' && isStaff && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <QrCode className="h-5 w-5 text-indigo-600" /> QR Check-In Scanner
            </h2>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={qrTokenInput}
                onChange={(e) => setQrTokenInput(e.target.value)}
                placeholder="Paste signed QR token or use camera..."
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                onClick={() => qrCheckInMut.mutate(qrTokenInput)}
                disabled={!qrTokenInput.trim() || qrCheckInMut.isPending}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                Verify &amp; Check In
              </button>
              <button
                type="button"
                onClick={() => setScanning((s) => !s)}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium dark:border-slate-700 dark:text-white"
              >
                <Camera className="h-4 w-4" /> {scanning ? 'Stop Camera' : 'Scan Camera'}
              </button>
            </div>
            {scanning && (
              <div className="mt-4 max-w-sm overflow-hidden rounded-xl border border-slate-200">
                <video ref={videoRef} className="w-full" muted playsInline />
                <canvas ref={canvasRef} className="hidden" />
              </div>
            )}
          </div>

          <DataTable
            data={staffBookingsQuery.data ?? []}
            rowKey={(b) => b.id}
            toolbar={
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Bookings for {selectedDate}
                </span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            }
            columns={[
              {
                key: 'student',
                header: 'Student',
                render: (b) => (
                  <div>
                    <p className="font-medium">{b.user?.name}</p>
                    <p className="text-xs text-slate-500">{b.user?.rollNumber || b.user?.email}</p>
                  </div>
                ),
              },
              { key: 'facility', header: 'Facility', render: (b) => b.facility.name },
              {
                key: 'slot',
                header: 'Time',
                render: (b) => `${b.startTime.slice(11, 16)}–${b.endTime.slice(11, 16)}`,
              },
              { key: 'status', header: 'Status', render: (b) => formatLabel(b.status) },
              {
                key: 'actions',
                header: 'Desk Actions',
                render: (b) => (
                  <div className="flex gap-2">
                    {b.status === 'BOOKED' && (
                      <>
                        <button
                          type="button"
                          onClick={() => checkInMut.mutate(b.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Check In
                        </button>
                        <button
                          type="button"
                          onClick={() => noShowMut.mutate(b.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs text-white"
                        >
                          <XCircle className="h-3.5 w-3.5" /> No-Show
                        </button>
                      </>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* Booking Modal */}
      <FormModal
        open={Boolean(bookingSlotTarget)}
        title={`Book ${availabilityQuery.data?.facility.name ?? ''}`}
        subtitle={bookingSlotTarget ? `${selectedDate} • ${bookingSlotTarget.label}` : ''}
        onClose={() => {
          setBookingSlotTarget(null);
          setSelectedMembers([]);
          setMemberQuery('');
        }}
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-200">
              <Users className="h-4 w-4" /> Add Group Members (optional)
            </label>
            <input
              type="text"
              value={memberQuery}
              onChange={(e) => setMemberQuery(e.target.value)}
              placeholder="Search registered students by name, email or roll..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            {userSearchQuery.data && userSearchQuery.data.length > 0 && (
              <div className="mt-1 max-h-36 overflow-y-auto rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                {userSearchQuery.data
                  .filter((u) => u.id !== user?.id && !selectedMembers.some((m) => m.id === u.id))
                  .map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setSelectedMembers((prev) => [...prev, u]);
                        setMemberQuery('');
                      }}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span>{u.name}</span>
                      <span className="text-slate-500">{u.email}</span>
                    </button>
                  ))}
              </div>
            )}
            {selectedMembers.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {selectedMembers.map((m) => (
                  <span
                    key={m.id}
                    className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200"
                  >
                    {m.name}
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedMembers((prev) => prev.filter((x) => x.id !== m.id))
                      }
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
              Notes (optional)
            </label>
            <textarea
              value={bookingNotes}
              onChange={(e) => setBookingNotes(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <button
            type="button"
            disabled={bookMut.isPending}
            onClick={() =>
              bookingSlotTarget &&
              bookMut.mutate({
                facilityId: selectedFacilityId,
                startTime: bookingSlotTarget.startTime,
                endTime: bookingSlotTarget.endTime,
                isGroup: selectedMembers.length > 0,
                memberIds: selectedMembers.map((m) => m.id),
                notes: bookingNotes || undefined,
              })
            }
            className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {bookMut.isPending ? 'Booking...' : 'Confirm Booking'}
          </button>
        </div>
      </FormModal>

      {/* QR Pass Modal */}
      <FormModal
        open={Boolean(qrData)}
        title="Sports Check-In QR Pass"
        subtitle={qrData?.facility}
        onClose={() => setQrData(null)}
      >
        {qrData && (
          <div className="flex flex-col items-center space-y-3 text-center">
            <img src={qrData.url} alt="Booking QR Code" className="h-56 w-56 rounded-xl border" />
            <p className="text-xs text-slate-500">Show this QR code to sports staff at check-in.</p>
            <code className="max-w-full break-all rounded-lg bg-slate-100 p-2 text-[10px] dark:bg-slate-800">
              {qrData.token}
            </code>
          </div>
        )}
      </FormModal>

      {/* Cancel Confirmation */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel booking?"
        description="Cancellations are allowed only up to the configured cut-off time before the slot starts."
        confirmLabel="Cancel Booking"
        isLoading={cancelMut.isPending}
        onConfirm={() => cancelTarget && cancelMut.mutate(cancelTarget.id)}
        onCancel={() => setCancelTarget(null)}
      />

      {/* Add Facility Modal */}
      <FormModal
        open={facilityModalOpen}
        title="Add Sports Facility"
        onClose={() => setFacilityModalOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createFacMut.mutate();
          }}
          className="space-y-3"
        >
          <input
            required
            placeholder="Facility Name (e.g. Badminton Court 1)"
            value={facForm.name}
            onChange={(e) => setFacForm({ ...facForm, name: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <select
            value={facForm.sportType}
            onChange={(e) =>
              setFacForm({ ...facForm, sportType: e.target.value as SportFacilityType })
            }
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {SPORT_TYPES.map((s) => (
              <option key={s} value={s}>
                {formatLabel(s)}
              </option>
            ))}
          </select>
          <input
            placeholder="Location"
            value={facForm.location}
            onChange={(e) => setFacForm({ ...facForm, location: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="time"
              value={facForm.openTime}
              onChange={(e) => setFacForm({ ...facForm, openTime: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="time"
              value={facForm.closeTime}
              onChange={(e) => setFacForm({ ...facForm, closeTime: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={15}
              max={240}
              placeholder="Slot mins"
              value={facForm.slotDurationMinutes}
              onChange={(e) =>
                setFacForm({ ...facForm, slotDurationMinutes: Number(e.target.value) })
              }
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="number"
              min={1}
              max={200}
              placeholder="Capacity"
              value={facForm.capacityPerSlot}
              onChange={(e) => setFacForm({ ...facForm, capacityPerSlot: Number(e.target.value) })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <textarea
            placeholder="Rules"
            value={facForm.rules}
            onChange={(e) => setFacForm({ ...facForm, rules: e.target.value })}
            rows={2}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setFacPhoto(e.target.files?.[0] ?? null)}
            className="text-xs text-slate-600 dark:text-slate-300"
          />
          <button
            type="submit"
            disabled={createFacMut.isPending}
            className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Save Facility
          </button>
        </form>
      </FormModal>

      {/* Maintenance Block Modal */}
      <FormModal
        open={blockModalOpen}
        title="Add Maintenance Block"
        onClose={() => setBlockModalOpen(false)}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={blockForm.startDate}
              onChange={(e) => setBlockForm({ ...blockForm, startDate: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="date"
              value={blockForm.endDate}
              onChange={(e) => setBlockForm({ ...blockForm, endDate: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <input
            placeholder="Reason (e.g. Court resurfacing)"
            value={blockForm.reason}
            onChange={(e) => setBlockForm({ ...blockForm, reason: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="button"
            onClick={() => blockMut.mutate()}
            className="w-full rounded-xl bg-amber-600 py-2 text-sm font-medium text-white hover:bg-amber-700"
          >
            Save Block
          </button>
        </div>
      </FormModal>

      {/* Add Equipment Modal */}
      <FormModal
        open={equipmentModalOpen}
        title="Add Sports Equipment"
        onClose={() => setEquipmentModalOpen(false)}
      >
        <div className="space-y-3">
          <input
            placeholder="Name (e.g. Yonex Badminton Racket)"
            value={eqForm.name}
            onChange={(e) => setEqForm({ ...eqForm, name: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            placeholder="Category (e.g. Racket, Ball, Net)"
            value={eqForm.category}
            onChange={(e) => setEqForm({ ...eqForm, category: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={1}
              value={eqForm.totalQuantity}
              onChange={(e) => setEqForm({ ...eqForm, totalQuantity: Number(e.target.value) })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="number"
              min={1}
              value={eqForm.defaultLoanHours}
              onChange={(e) => setEqForm({ ...eqForm, defaultLoanHours: Number(e.target.value) })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={() => createEqMut.mutate()}
            className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Save Equipment
          </button>
        </div>
      </FormModal>

      {/* Reserve Equipment Modal */}
      <FormModal
        open={Boolean(reserveTarget)}
        title={`Reserve ${reserveTarget?.name ?? ''}`}
        subtitle={`Available: ${reserveTarget?.availableQuantity ?? 0}`}
        onClose={() => setReserveTarget(null)}
      >
        <div className="space-y-3">
          <input
            type="number"
            min={1}
            max={reserveTarget?.availableQuantity ?? 1}
            value={reserveQty}
            onChange={(e) => setReserveQty(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="button"
            onClick={() => reserveEqMut.mutate()}
            className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Confirm Reservation
          </button>
        </div>
      </FormModal>
    </div>
  );
}
