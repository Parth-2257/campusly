import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BedDouble,
  Building2,
  ClipboardList,
  CreditCard,
  Download,
  LogOut,
  Megaphone,
  MessageSquareWarning,
  Plus,
  Users,
  Utensils,
} from 'lucide-react';
import DataTable from '../../components/ui/DataTable';
import FormModal from '../../components/ui/FormModal';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import {
  hostelApi,
  type AllocationRecord,
  type ApplicationRecord,
  type RoomRecord,
} from './hostel.api';

type Tab = 'my-hostel' | 'apply' | 'dashboard' | 'manage' | 'applications' | 'residents';

export default function HostelPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isWarden = user?.role === 'WARDEN' || user?.role === 'ADMIN';

  const [tab, setTab] = useState<Tab>(isWarden ? 'dashboard' : 'my-hostel');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Student application & room change forms
  const [appForm, setAppForm] = useState({
    preferredHostelId: '',
    preferredRoomType: 'DOUBLE' as 'SINGLE' | 'DOUBLE' | 'TRIPLE',
    notes: '',
  });
  const [changeForm, setChangeForm] = useState({ requestedRoomId: '', reason: '' });

  // Warden modals
  const [hostelModal, setHostelModal] = useState(false);
  const [hostelForm, setHostelForm] = useState({
    name: '',
    type: 'BOYS' as 'BOYS' | 'GIRLS' | 'COED',
    address: '',
    rules: '',
  });
  const [roomModal, setRoomModal] = useState(false);
  const [roomForm, setRoomForm] = useState({
    hostelId: '',
    floorId: '',
    blockId: '',
    roomNumber: '',
    capacity: 2,
    type: 'DOUBLE',
    amenities: 'Fan, Desk, Wardrobe',
    fee: 25000,
  });
  const [blockForm, setBlockForm] = useState({ hostelId: '', name: '', code: '' });
  const [floorForm, setFloorForm] = useState({
    hostelId: '',
    blockId: '',
    floorNumber: 1,
    name: '',
  });
  const [annForm, setAnnForm] = useState({ hostelId: '', title: '', content: '' });

  // Review application modal
  const [reviewAppTarget, setReviewAppTarget] = useState<ApplicationRecord | null>(null);
  const [reviewRoomId, setReviewRoomId] = useState('');
  const [reviewReason, setReviewReason] = useState('');

  // Checkout clearance modal
  const [vacateTarget, setVacateTarget] = useState<AllocationRecord | null>(null);
  const [clearance, setClearance] = useState({
    keysReturned: true,
    furnitureIntact: true,
    duesCleared: true,
    roomCleaned: true,
  });
  const [checkoutNote, setCheckoutNote] = useState('');

  const myHostelQuery = useQuery({
    queryKey: ['hostel', 'my'],
    queryFn: hostelApi.getMyHostel,
    enabled: Boolean(user),
  });
  const hostelsQuery = useQuery({
    queryKey: ['hostel', 'list'],
    queryFn: hostelApi.listHostels,
    enabled: Boolean(user),
  });
  const roomsQuery = useQuery({
    queryKey: ['hostel', 'rooms'],
    queryFn: () => hostelApi.listRooms(),
    enabled: Boolean(user),
  });
  const blocksQuery = useQuery({
    queryKey: ['hostel', 'blocks'],
    queryFn: () => hostelApi.listBlocks(),
    enabled: Boolean(user) && isWarden,
  });
  const floorsQuery = useQuery({
    queryKey: ['hostel', 'floors'],
    queryFn: () => hostelApi.listFloors(),
    enabled: Boolean(user) && isWarden,
  });
  const dashboardQuery = useQuery({
    queryKey: ['hostel', 'dashboard'],
    queryFn: hostelApi.getDashboard,
    enabled: Boolean(user) && isWarden && tab === 'dashboard',
  });
  const applicationsQuery = useQuery({
    queryKey: ['hostel', 'applications'],
    queryFn: () => hostelApi.listApplications(),
    enabled: Boolean(user) && isWarden && tab === 'applications',
  });
  const roomChangesQuery = useQuery({
    queryKey: ['hostel', 'room-changes'],
    queryFn: hostelApi.listRoomChanges,
    enabled: Boolean(user) && isWarden && tab === 'applications',
  });
  const allocationsQuery = useQuery({
    queryKey: ['hostel', 'allocations'],
    queryFn: () => hostelApi.listAllocations(),
    enabled: Boolean(user) && isWarden && tab === 'residents',
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['hostel'] });
  };

  const notifyOk = (message: string) => setToast({ type: 'success', message });
  const notifyErr = (err: unknown) =>
    setToast({ type: 'error', message: extractApiErrorMessage(err) });

  const createAppMut = useMutation({
    mutationFn: hostelApi.createApplication,
    onSuccess: () => {
      setAppForm({ preferredHostelId: '', preferredRoomType: 'DOUBLE', notes: '' });
      invalidateAll();
      notifyOk('Hostel application submitted.');
    },
    onError: notifyErr,
  });

  const roomChangeMut = useMutation({
    mutationFn: hostelApi.requestRoomChange,
    onSuccess: () => {
      setChangeForm({ requestedRoomId: '', reason: '' });
      invalidateAll();
      notifyOk('Room change request submitted.');
    },
    onError: notifyErr,
  });

  const createHostelMut = useMutation({
    mutationFn: hostelApi.createHostel,
    onSuccess: () => {
      setHostelModal(false);
      setHostelForm({ name: '', type: 'BOYS', address: '', rules: '' });
      invalidateAll();
      notifyOk('Hostel created.');
    },
    onError: notifyErr,
  });

  const createBlockMut = useMutation({
    mutationFn: hostelApi.createBlock,
    onSuccess: () => {
      setBlockForm({ hostelId: '', name: '', code: '' });
      invalidateAll();
      notifyOk('Block added.');
    },
    onError: notifyErr,
  });

  const createFloorMut = useMutation({
    mutationFn: hostelApi.createFloor,
    onSuccess: () => {
      setFloorForm({ hostelId: '', blockId: '', floorNumber: 1, name: '' });
      invalidateAll();
      notifyOk('Floor added.');
    },
    onError: notifyErr,
  });

  const createRoomMut = useMutation({
    mutationFn: () =>
      hostelApi.createRoom({
        hostelId: roomForm.hostelId,
        floorId: roomForm.floorId,
        blockId: roomForm.blockId || undefined,
        roomNumber: roomForm.roomNumber,
        capacity: Number(roomForm.capacity),
        type: roomForm.type,
        amenities: roomForm.amenities
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        fee: roomForm.fee ? Number(roomForm.fee) : undefined,
      }),
    onSuccess: () => {
      setRoomModal(false);
      invalidateAll();
      notifyOk('Room and beds created.');
    },
    onError: notifyErr,
  });

  const reviewAppMut = useMutation({
    mutationFn: (payload: { status: 'APPROVED' | 'REJECTED' }) =>
      hostelApi.reviewApplication(reviewAppTarget!.id, {
        status: payload.status,
        roomId: payload.status === 'APPROVED' ? reviewRoomId : undefined,
        reviewReason: reviewReason || undefined,
      }),
    onSuccess: () => {
      setReviewAppTarget(null);
      setReviewRoomId('');
      setReviewReason('');
      invalidateAll();
      notifyOk('Application updated.');
    },
    onError: notifyErr,
  });

  const reviewChangeMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      hostelApi.reviewRoomChange(id, status),
    onSuccess: () => {
      invalidateAll();
      notifyOk('Room change request reviewed.');
    },
    onError: notifyErr,
  });

  const vacateMut = useMutation({
    mutationFn: () =>
      hostelApi.vacateStudent(vacateTarget!.id, {
        clearanceChecklist: clearance,
        checkoutNote: checkoutNote || undefined,
      }),
    onSuccess: () => {
      setVacateTarget(null);
      setCheckoutNote('');
      invalidateAll();
      notifyOk('Resident checked out with clearance checklist.');
    },
    onError: notifyErr,
  });

  const annMut = useMutation({
    mutationFn: hostelApi.createAnnouncement,
    onSuccess: () => {
      setAnnForm({ hostelId: '', title: '', content: '' });
      invalidateAll();
      notifyOk('Hostel notice published.');
    },
    onError: notifyErr,
  });

  const tabs: { id: Tab; label: string; show: boolean }[] = [
    { id: 'my-hostel', label: 'My Hostel', show: true },
    { id: 'apply', label: 'Apply / Change', show: true },
    { id: 'dashboard', label: 'Warden Dashboard', show: isWarden },
    { id: 'applications', label: 'Applications', show: isWarden },
    { id: 'residents', label: 'Residents', show: isWarden },
    { id: 'manage', label: 'Manage Hostels', show: isWarden },
  ];

  const myData = myHostelQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Hostel Management</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Room allotments, hostel rules, notices, applications, and resident directory
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/outpass"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ClipboardList className="h-3.5 w-3.5 text-indigo-500" /> Outpass &amp; Leave
          </Link>
          <Link
            to="/hostelcomplaints"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <MessageSquareWarning className="h-3.5 w-3.5 text-amber-500" /> Complaints
          </Link>
          <Link
            to="/mess"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Utensils className="h-3.5 w-3.5 text-emerald-500" /> Hostel Mess
          </Link>
          <Link
            to="/fees"
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300"
          >
            <CreditCard className="h-3.5 w-3.5" /> Hostel Fee Status
          </Link>
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
          }`}
        >
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {tabs
          .filter((t) => t.show)
          .map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                tab === t.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {tab === 'my-hostel' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
              <Building2 className="h-5 w-5" />
              <h2 className="font-semibold text-slate-900 dark:text-white">My Room &amp; Warden</h2>
            </div>
            {myData?.allocation ? (
              <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
                  <div>
                    <p className="text-xs text-slate-500">Hostel</p>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {myData.allocation.hostel.name}
                    </p>
                    <p className="text-xs text-slate-500">{myData.allocation.hostel.type}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Room / Bed</p>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {myData.allocation.room.roomNumber} ({myData.allocation.room.type})
                    </p>
                    <p className="text-xs text-slate-500">
                      {myData.allocation.room.block?.name
                        ? `Block ${myData.allocation.room.block.name} • `
                        : ''}
                      Bed {myData.allocation.bed?.bedNumber ?? 'Assigned'}
                    </p>
                  </div>
                </div>
                {myData.allocation.room.amenities?.length > 0 && (
                  <p className="text-xs text-slate-500">
                    Amenities: {myData.allocation.room.amenities.join(', ')}
                  </p>
                )}
                {myData.allocation.room.fee != null && (
                  <div className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/30">
                    <span>
                      Reference Hostel Fee: ₹{myData.allocation.room.fee.toLocaleString()}
                    </span>
                    <Link
                      to="/fees"
                      className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      View / Pay in Fees →
                    </Link>
                  </div>
                )}
                {myData.allocation.hostel.warden && (
                  <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Warden Contact
                    </p>
                    <p className="mt-1 font-medium text-slate-900 dark:text-white">
                      {myData.allocation.hostel.warden.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {myData.allocation.hostel.warden.email}
                      {myData.allocation.hostel.warden.phone
                        ? ` • ${myData.allocation.hostel.warden.phone}`
                        : ''}
                    </p>
                  </div>
                )}
                <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <Users className="h-3.5 w-3.5" /> Roommates
                  </p>
                  {myData.roommates?.length > 0 ? (
                    <ul className="mt-2 space-y-1.5">
                      {myData.roommates.map(
                        (r: {
                          id: string;
                          name: string;
                          year?: number | null;
                          department?: { code: string; name: string } | null;
                        }) => (
                          <li
                            key={r.id}
                            className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60"
                          >
                            <span className="font-medium text-slate-900 dark:text-white">
                              {r.name}
                            </span>
                            <span className="text-slate-500">
                              {r.department?.code ?? 'N/A'}
                              {r.year ? ` • Year ${r.year}` : ''}
                            </span>
                          </li>
                        ),
                      )}
                    </ul>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">
                      No other roommates currently assigned.
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-500">
                <p>You do not have an active hostel room allocation yet.</p>
                <button
                  type="button"
                  onClick={() => setTab('apply')}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white"
                >
                  Apply for a Hostel Room
                </button>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="font-semibold text-slate-900 dark:text-white">Hostel Rules</h2>
              <p className="mt-2 whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">
                {myData?.allocation?.hostel?.rules ||
                  'Main gate closes at 10:30 PM. Keep rooms clean and follow mess timings. All overnight leaves require an approved outpass.'}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400">
                <Megaphone className="h-4 w-4" />
                <h2 className="font-semibold text-slate-900 dark:text-white">Hostel Notices</h2>
              </div>
              <div className="mt-3 space-y-2.5">
                {myData?.announcements?.map(
                  (a: { id: string; title: string; content: string; createdAt: string }) => (
                    <div
                      key={a.id}
                      className="rounded-xl border border-slate-100 p-3 dark:border-slate-800"
                    >
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {a.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{a.content}</p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {new Date(a.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  ),
                )}
                {!myData?.announcements?.length && (
                  <p className="text-xs text-slate-500">No notices posted yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'apply' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              createAppMut.mutate({
                preferredHostelId: appForm.preferredHostelId || undefined,
                preferredRoomType: appForm.preferredRoomType,
                notes: appForm.notes || undefined,
              });
            }}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="font-semibold text-slate-900 dark:text-white">Apply for Hostel Room</h2>
            <select
              value={appForm.preferredHostelId}
              onChange={(e) => setAppForm({ ...appForm, preferredHostelId: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Any suitable hostel</option>
              {hostelsQuery.data?.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.type})
                </option>
              ))}
            </select>
            <select
              value={appForm.preferredRoomType}
              onChange={(e) =>
                setAppForm({
                  ...appForm,
                  preferredRoomType: e.target.value as 'SINGLE' | 'DOUBLE' | 'TRIPLE',
                })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="SINGLE">Single Room</option>
              <option value="DOUBLE">Double Sharing</option>
              <option value="TRIPLE">Triple Sharing</option>
            </select>
            <textarea
              placeholder="Preferences or notes (optional)"
              value={appForm.notes}
              onChange={(e) => setAppForm({ ...appForm, notes: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              rows={3}
            />
            <button
              type="submit"
              disabled={createAppMut.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              Submit Application
            </button>

            <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                My Applications
              </p>
              <ul className="mt-2 space-y-2 text-xs">
                {myData?.applications?.map((a: ApplicationRecord) => (
                  <li
                    key={a.id}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60"
                  >
                    <span>
                      {a.preferredHostel?.name ?? 'Any Hostel'} • {a.preferredRoomType ?? 'Any'}
                    </span>
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      {a.status}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </form>

          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              roomChangeMut.mutate({
                requestedRoomId: changeForm.requestedRoomId || undefined,
                reason: changeForm.reason,
              });
            }}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="font-semibold text-slate-900 dark:text-white">Request Room Change</h2>
            <select
              value={changeForm.requestedRoomId}
              onChange={(e) => setChangeForm({ ...changeForm, requestedRoomId: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">No specific room preference</option>
              {roomsQuery.data
                ?.filter((r) => r.status === 'AVAILABLE')
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.hostel?.name} — Room {r.roomNumber} ({r.type})
                  </option>
                ))}
            </select>
            <textarea
              required
              placeholder="Reason for room change (min 5 chars)"
              value={changeForm.reason}
              onChange={(e) => setChangeForm({ ...changeForm, reason: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              rows={3}
            />
            <button
              type="submit"
              disabled={roomChangeMut.isPending}
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white dark:bg-indigo-600"
            >
              Request Change
            </button>
          </form>
        </div>
      )}

      {tab === 'dashboard' && isWarden && dashboardQuery.data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Overall Occupancy</p>
              <p className="mt-1 flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
                <BedDouble className="h-5 w-5 text-indigo-500" />
                {dashboardQuery.data.occupancyRate}%
              </p>
              <p className="text-xs text-slate-500">
                {dashboardQuery.data.occupiedBeds} / {dashboardQuery.data.totalBeds} beds occupied
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Vacant Beds</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {dashboardQuery.data.vacantBeds}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Pending Applications</p>
              <p className="mt-1 text-2xl font-bold text-indigo-600">
                {dashboardQuery.data.pendingApplications}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Open Complaints / Outpasses</p>
              <p className="mt-1 text-2xl font-bold text-amber-600">
                {dashboardQuery.data.openComplaints} / {dashboardQuery.data.pendingOutpasses}
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {dashboardQuery.data.occupancyByHostel.map((h) => (
              <div
                key={h.hostelId}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white">{h.hostelName}</h3>
                    <p className="text-xs text-slate-500">{h.type}</p>
                  </div>
                  <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {h.occupancyRate}% full
                  </span>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-indigo-600"
                    style={{ width: `${h.occupancyRate}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  {h.occupiedBeds} occupied • {h.vacantBeds} vacant
                </p>
                {h.blocks.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                    {h.blocks.map((b) => (
                      <div key={b.blockId} className="flex justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {b.blockName}
                        </span>
                        <span className="text-slate-500">
                          {b.occupiedBeds}/{b.totalBeds} ({b.vacantBeds} vacant)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'applications' && isWarden && (
        <div className="space-y-6">
          <DataTable
            columns={[
              {
                key: 'student',
                header: 'Student',
                render: (a: ApplicationRecord) => (
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{a.student?.name}</p>
                    <p className="text-xs text-slate-500">
                      {a.student?.rollNumber ?? a.student?.email} • {a.student?.gender ?? 'N/A'}
                    </p>
                  </div>
                ),
              },
              {
                key: 'pref',
                header: 'Preference',
                render: (a: ApplicationRecord) =>
                  `${a.preferredHostel?.name ?? 'Any'} • ${a.preferredRoomType ?? 'Any'}`,
              },
              { key: 'status', header: 'Status', render: (a: ApplicationRecord) => a.status },
              {
                key: 'action',
                header: 'Action',
                render: (a: ApplicationRecord) =>
                  a.status === 'PENDING' ? (
                    <button
                      type="button"
                      onClick={() => setReviewAppTarget(a)}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white"
                    >
                      Review / Allot
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500">
                      {a.allocatedRoom
                        ? `Room ${a.allocatedRoom.roomNumber}`
                        : (a.reviewReason ?? '—')}
                    </span>
                  ),
              },
            ]}
            data={applicationsQuery.data ?? []}
            rowKey={(a) => a.id}
            isLoading={applicationsQuery.isLoading}
            emptyMessage="No hostel applications yet."
          />

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 font-semibold text-slate-900 dark:text-white">
              Room Change Requests
            </h2>
            <div className="space-y-2">
              {roomChangesQuery.data?.map(
                (rc: {
                  id: string;
                  reason: string;
                  status: string;
                  student?: { name: string };
                  currentRoom?: { roomNumber: string };
                  requestedRoom?: { roomNumber: string } | null;
                }) => (
                  <div
                    key={rc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 p-3 text-sm dark:border-slate-800"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">
                        {rc.student?.name}: {rc.currentRoom?.roomNumber} →{' '}
                        {rc.requestedRoom?.roomNumber ?? 'Any'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {rc.reason} • {rc.status}
                      </p>
                    </div>
                    {rc.status === 'PENDING' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => reviewChangeMut.mutate({ id: rc.id, status: 'APPROVED' })}
                          className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-medium text-white"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewChangeMut.mutate({ id: rc.id, status: 'REJECTED' })}
                          className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-medium text-white"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ),
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'residents' && isWarden && (
        <DataTable
          toolbar={
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-900 dark:text-white">Active Residents</p>
              <button
                type="button"
                onClick={() => void hostelApi.exportResidentsCsv()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            </div>
          }
          columns={[
            {
              key: 'student',
              header: 'Resident',
              render: (a: AllocationRecord) => (
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{a.student.name}</p>
                  <p className="text-xs text-slate-500">
                    {a.student.rollNumber ?? a.student.email} • {a.student.department?.code ?? ''}
                  </p>
                </div>
              ),
            },
            {
              key: 'room',
              header: 'Hostel / Room',
              render: (a: AllocationRecord) =>
                `${a.hostel.name} • ${a.room.roomNumber}${a.bed ? ` (${a.bed.bedNumber})` : ''}`,
            },
            {
              key: 'date',
              header: 'Allotted On',
              render: (a: AllocationRecord) => new Date(a.allocatedAt).toLocaleDateString(),
            },
            {
              key: 'actions',
              header: 'Checkout',
              render: (a: AllocationRecord) => (
                <button
                  type="button"
                  onClick={() => setVacateTarget(a)}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300"
                >
                  <LogOut className="h-3.5 w-3.5" /> Vacate
                </button>
              ),
            },
          ]}
          data={allocationsQuery.data ?? []}
          rowKey={(a) => a.id}
          isLoading={allocationsQuery.isLoading}
          emptyMessage="No active residents."
        />
      )}

      {tab === 'manage' && isWarden && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setHostelModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white"
            >
              <Plus className="h-4 w-4" /> New Hostel
            </button>
            <button
              type="button"
              onClick={() => setRoomModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white"
            >
              <Plus className="h-4 w-4" /> New Room (+ Beds)
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                createBlockMut.mutate(blockForm);
              }}
              className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Add Block</h3>
              <select
                required
                value={blockForm.hostelId}
                onChange={(e) => setBlockForm({ ...blockForm, hostelId: e.target.value })}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Select hostel</option>
                {hostelsQuery.data?.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Block Name (e.g. Block A)"
                value={blockForm.name}
                onChange={(e) => setBlockForm({ ...blockForm, name: e.target.value })}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs text-white"
              >
                Add Block
              </button>
            </form>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                createFloorMut.mutate({
                  hostelId: floorForm.hostelId,
                  blockId: floorForm.blockId || undefined,
                  floorNumber: Number(floorForm.floorNumber),
                  name: floorForm.name || undefined,
                });
              }}
              className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Add Floor</h3>
              <select
                required
                value={floorForm.hostelId}
                onChange={(e) => setFloorForm({ ...floorForm, hostelId: e.target.value })}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Select hostel</option>
                {hostelsQuery.data?.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
              <input
                required
                type="number"
                placeholder="Floor number"
                value={floorForm.floorNumber}
                onChange={(e) =>
                  setFloorForm({ ...floorForm, floorNumber: Number(e.target.value) })
                }
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs text-white"
              >
                Add Floor
              </button>
            </form>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                annMut.mutate(annForm);
              }}
              className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Post Notice</h3>
              <select
                required
                value={annForm.hostelId}
                onChange={(e) => setAnnForm({ ...annForm, hostelId: e.target.value })}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Select hostel</option>
                {hostelsQuery.data?.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Notice title"
                value={annForm.title}
                onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                required
                placeholder="Notice content"
                value={annForm.content}
                onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs text-white"
              >
                Publish Notice
              </button>
            </form>
          </div>

          <DataTable
            columns={[
              {
                key: 'room',
                header: 'Room',
                render: (r: RoomRecord) => (
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">
                      {r.hostel?.name} — {r.roomNumber}
                    </p>
                    <p className="text-xs text-slate-500">
                      {r.block?.name ? `${r.block.name} • ` : ''}Floor {r.floor?.floorNumber ?? 0}
                    </p>
                  </div>
                ),
              },
              {
                key: 'type',
                header: 'Type',
                render: (r: RoomRecord) => `${r.type} (${r.capacity})`,
              },
              {
                key: 'beds',
                header: 'Beds Occupied',
                render: (r: RoomRecord) =>
                  `${r.beds.filter((b) => b.isOccupied).length} / ${r.beds.length}`,
              },
              {
                key: 'fee',
                header: 'Fee Ref',
                render: (r: RoomRecord) => (r.fee != null ? `₹${r.fee.toLocaleString()}` : '—'),
              },
              { key: 'status', header: 'Status', render: (r: RoomRecord) => r.status },
            ]}
            data={roomsQuery.data ?? []}
            rowKey={(r) => r.id}
            isLoading={roomsQuery.isLoading}
          />
        </div>
      )}

      <FormModal open={hostelModal} title="Create Hostel" onClose={() => setHostelModal(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createHostelMut.mutate(hostelForm);
          }}
          className="space-y-3"
        >
          <input
            required
            placeholder="Hostel Name"
            value={hostelForm.name}
            onChange={(e) => setHostelForm({ ...hostelForm, name: e.target.value })}
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <select
            value={hostelForm.type}
            onChange={(e) =>
              setHostelForm({ ...hostelForm, type: e.target.value as 'BOYS' | 'GIRLS' | 'COED' })
            }
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="BOYS">Boys Hostel</option>
            <option value="GIRLS">Girls Hostel</option>
            <option value="COED">Co-Ed Hostel</option>
          </select>
          <input
            placeholder="Address"
            value={hostelForm.address}
            onChange={(e) => setHostelForm({ ...hostelForm, address: e.target.value })}
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <textarea
            placeholder="Hostel rules"
            value={hostelForm.rules}
            onChange={(e) => setHostelForm({ ...hostelForm, rules: e.target.value })}
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2 text-sm text-white">
            Create Hostel
          </button>
        </form>
      </FormModal>

      <FormModal
        open={roomModal}
        title="Create Room (+ Auto Beds)"
        onClose={() => setRoomModal(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createRoomMut.mutate();
          }}
          className="space-y-3"
        >
          <select
            required
            value={roomForm.hostelId}
            onChange={(e) => setRoomForm({ ...roomForm, hostelId: e.target.value })}
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">Select hostel</option>
            {hostelsQuery.data?.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
          <select
            value={roomForm.blockId}
            onChange={(e) => setRoomForm({ ...roomForm, blockId: e.target.value })}
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">Select block (optional)</option>
            {blocksQuery.data
              ?.filter(
                (b: { hostelId: string }) => !roomForm.hostelId || b.hostelId === roomForm.hostelId,
              )
              .map((b: { id: string; name: string }) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
          </select>
          <select
            required
            value={roomForm.floorId}
            onChange={(e) => setRoomForm({ ...roomForm, floorId: e.target.value })}
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">Select floor</option>
            {floorsQuery.data
              ?.filter(
                (f: { hostelId: string }) => !roomForm.hostelId || f.hostelId === roomForm.hostelId,
              )
              .map((f: { id: string; floorNumber: number; name?: string }) => (
                <option key={f.id} value={f.id}>
                  Floor {f.floorNumber} {f.name ? `(${f.name})` : ''}
                </option>
              ))}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <input
              required
              placeholder="Room Number"
              value={roomForm.roomNumber}
              onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })}
              className="rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              required
              type="number"
              min={1}
              max={10}
              value={roomForm.capacity}
              onChange={(e) => setRoomForm({ ...roomForm, capacity: Number(e.target.value) })}
              className="rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={roomForm.type}
              onChange={(e) => setRoomForm({ ...roomForm, type: e.target.value })}
              className="rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="SINGLE">Single</option>
              <option value="DOUBLE">Double</option>
              <option value="TRIPLE">Triple</option>
            </select>
            <input
              type="number"
              placeholder="Fee (INR)"
              value={roomForm.fee}
              onChange={(e) => setRoomForm({ ...roomForm, fee: Number(e.target.value) })}
              className="rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <input
            placeholder="Amenities (comma-separated)"
            value={roomForm.amenities}
            onChange={(e) => setRoomForm({ ...roomForm, amenities: e.target.value })}
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2 text-sm text-white">
            Create Room
          </button>
        </form>
      </FormModal>

      <FormModal
        open={Boolean(reviewAppTarget)}
        title={`Review Application — ${reviewAppTarget?.student?.name ?? ''}`}
        onClose={() => setReviewAppTarget(null)}
      >
        <div className="space-y-3">
          <select
            value={reviewRoomId}
            onChange={(e) => setReviewRoomId(e.target.value)}
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">Select available room to allot</option>
            {roomsQuery.data
              ?.filter((r) => r.status === 'AVAILABLE')
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.hostel?.name} — {r.roomNumber} ({r.type})
                </option>
              ))}
          </select>
          <input
            placeholder="Review remark (optional)"
            value={reviewReason}
            onChange={(e) => setReviewReason(e.target.value)}
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!reviewRoomId || reviewAppMut.isPending}
              onClick={() => reviewAppMut.mutate({ status: 'APPROVED' })}
              className="flex-1 rounded-xl bg-emerald-600 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              Approve &amp; Allot
            </button>
            <button
              type="button"
              disabled={reviewAppMut.isPending}
              onClick={() => reviewAppMut.mutate({ status: 'REJECTED' })}
              className="flex-1 rounded-xl bg-rose-600 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        </div>
      </FormModal>

      <FormModal
        open={Boolean(vacateTarget)}
        title={`Checkout Clearance — ${vacateTarget?.student.name ?? ''}`}
        onClose={() => setVacateTarget(null)}
      >
        <div className="space-y-3 text-sm">
          {(
            [
              ['keysReturned', 'Room keys returned'],
              ['furnitureIntact', 'Furniture & fixtures intact'],
              ['duesCleared', 'Hostel dues cleared'],
              ['roomCleaned', 'Room inspected & clean'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={clearance[key]}
                onChange={(e) => setClearance({ ...clearance, [key]: e.target.checked })}
              />
              <span>{label}</span>
            </label>
          ))}
          <textarea
            placeholder="Checkout remarks (optional)"
            value={checkoutNote}
            onChange={(e) => setCheckoutNote(e.target.value)}
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="button"
            disabled={vacateMut.isPending}
            onClick={() => vacateMut.mutate()}
            className="w-full rounded-xl bg-rose-600 py-2 text-sm font-medium text-white"
          >
            Confirm Checkout &amp; Free Bed
          </button>
        </div>
      </FormModal>
    </div>
  );
}
