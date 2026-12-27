import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, BarChart3, CheckCircle2, Clock, RotateCcw } from 'lucide-react';
import FormModal from '../../components/ui/FormModal';
import ProtectedImage from '../../components/ui/ProtectedImage';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import { hostelComplaintsApi, type HostelComplaintRecord } from './hostelcomplaints.api';

const CATEGORIES = [
  'ELECTRICITY',
  'PLUMBING',
  'WATER',
  'CLEANING',
  'FURNITURE',
  'INTERNET',
  'WIFI',
  'MESS',
  'OTHER',
] as const;

export default function HostelComplaintsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isStaff = user?.role === 'WARDEN' || user?.role === 'ADMIN';

  const [tab, setTab] = useState<'list' | 'sla'>('list');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [form, setForm] = useState({
    category: 'ELECTRICITY',
    priority: 'MEDIUM',
    title: '',
    description: '',
  });
  const [photos, setPhotos] = useState<File[]>([]);

  const [assignTarget, setAssignTarget] = useState<HostelComplaintRecord | null>(null);
  const [assignForm, setAssignForm] = useState({
    assignedToName: '',
    expectedCompletionDate: '',
    note: '',
  });
  const [reopenTarget, setReopenTarget] = useState<HostelComplaintRecord | null>(null);
  const [reopenReason, setReopenReason] = useState('');

  const listQuery = useQuery({
    queryKey: ['hostelcomplaints', 'list'],
    queryFn: hostelComplaintsApi.list,
    enabled: Boolean(user),
  });
  const slaQuery = useQuery({
    queryKey: ['hostelcomplaints', 'sla'],
    queryFn: hostelComplaintsApi.getSla,
    enabled: Boolean(user) && isStaff && tab === 'sla',
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['hostelcomplaints'] });

  const createMut = useMutation({
    mutationFn: hostelComplaintsApi.create,
    onSuccess: () => {
      setForm({ category: 'ELECTRICITY', priority: 'MEDIUM', title: '', description: '' });
      setPhotos([]);
      invalidate();
      setToast({ type: 'success', message: 'Complaint submitted.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const assignMut = useMutation({
    mutationFn: () => hostelComplaintsApi.assign(assignTarget!.id, assignForm),
    onSuccess: () => {
      setAssignTarget(null);
      setAssignForm({ assignedToName: '', expectedCompletionDate: '', note: '' });
      invalidate();
      setToast({ type: 'success', message: 'Complaint assigned.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      hostelComplaintsApi.updateStatus(id, { status }),
    onSuccess: () => {
      invalidate();
      setToast({ type: 'success', message: 'Status updated.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const confirmMut = useMutation({
    mutationFn: (id: string) => hostelComplaintsApi.confirm(id, { rating: 5 }),
    onSuccess: () => {
      invalidate();
      setToast({ type: 'success', message: 'Resolution confirmed and closed.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const reopenMut = useMutation({
    mutationFn: () => hostelComplaintsApi.reopen(reopenTarget!.id, reopenReason),
    onSuccess: () => {
      setReopenTarget(null);
      setReopenReason('');
      invalidate();
      setToast({ type: 'success', message: 'Complaint reopened.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Hostel Complaints &amp; Maintenance
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track maintenance tickets with timelines, assignments, photos, and SLA analytics
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('list')}
            className={`rounded-xl px-3.5 py-2 text-sm font-medium ${tab === 'list' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
          >
            Complaints
          </button>
          {isStaff && (
            <button
              type="button"
              onClick={() => setTab('sla')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium ${tab === 'sla' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
            >
              <BarChart3 className="h-4 w-4" /> SLA Stats
            </button>
          )}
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

      {tab === 'list' && (
        <div className="space-y-6">
          {!isStaff && (
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                const fd = new FormData();
                fd.append('category', form.category);
                fd.append('priority', form.priority);
                fd.append('title', form.title);
                fd.append('description', form.description);
                photos.slice(0, 3).forEach((p) => fd.append('photos', p));
                createMut.mutate(fd);
              }}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <h2 className="font-semibold text-slate-900 dark:text-white">
                Raise Maintenance Complaint (Room auto-filled)
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={form.priority}
                  onChange={(e) => setForm({ ...form, priority: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="LOW">Low</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent</option>
                </select>
                <input
                  required
                  placeholder="Title"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <textarea
                  required
                  placeholder="Describe the issue..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  rows={3}
                />
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => setPhotos(Array.from(e.target.files ?? []).slice(0, 3))}
                  className="text-xs sm:col-span-2"
                />
              </div>
              <button
                type="submit"
                disabled={createMut.isPending}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
              >
                Submit Complaint
              </button>
            </form>
          )}

          <div className="space-y-4">
            {listQuery.data?.map((c) => (
              <div
                key={c.id}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white">{c.title}</h3>
                    <p className="text-xs text-slate-500">
                      {c.category} • {c.priority} • Room {c.room?.roomNumber ?? 'N/A'} •{' '}
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        {c.status}
                      </span>
                    </p>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                      {c.description}
                    </p>
                    {c.assignedToName && (
                      <p className="mt-1 text-xs text-slate-500">
                        Assigned to: <strong>{c.assignedToName}</strong>
                        {c.expectedCompletionDate
                          ? ` • ETA ${new Date(c.expectedCompletionDate).toLocaleDateString()}`
                          : ''}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {isStaff && c.status !== 'CLOSED' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setAssignTarget(c)}
                          className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          Assign
                        </button>
                        {c.status !== 'IN_PROGRESS' && c.status !== 'RESOLVED' && (
                          <button
                            type="button"
                            onClick={() => statusMut.mutate({ id: c.id, status: 'IN_PROGRESS' })}
                            className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-medium text-white"
                          >
                            Start Work
                          </button>
                        )}
                        {c.status !== 'RESOLVED' && (
                          <button
                            type="button"
                            onClick={() => statusMut.mutate({ id: c.id, status: 'RESOLVED' })}
                            className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white"
                          >
                            Mark Resolved
                          </button>
                        )}
                      </>
                    )}
                    {!isStaff && c.status === 'RESOLVED' && (
                      <>
                        <button
                          type="button"
                          onClick={() => confirmMut.mutate(c.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Fixed
                        </button>
                        <button
                          type="button"
                          onClick={() => setReopenTarget(c)}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Reopen
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {c.photoKeys?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {c.photoKeys.map((_, idx) => (
                      <ProtectedImage
                        key={`${c.id}-${idx}`}
                        apiPath={`/hostelcomplaints/${c.id}/photos/${idx}`}
                        alt={`Complaint photo ${idx + 1}`}
                        className="h-20 w-20 rounded-xl border object-cover"
                      />
                    ))}
                  </div>
                )}

                {c.timelines?.length > 0 && (
                  <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                    <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-slate-500">
                      <Clock className="h-3 w-3" /> Timeline
                    </p>
                    <ul className="space-y-1 text-xs text-slate-500">
                      {c.timelines.map((t) => (
                        <li key={t.id}>
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {t.toStatus}
                          </span>{' '}
                          — {t.note ?? ''} ({new Date(t.createdAt).toLocaleString()})
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))}
            {!listQuery.data?.length && (
              <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">
                No complaints recorded yet.
              </p>
            )}
          </div>
        </div>
      )}

      {tab === 'sla' && isStaff && slaQuery.data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Avg Resolution Time</p>
              <p className="mt-1 text-2xl font-bold text-indigo-600">
                {slaQuery.data.avgResolutionHours} hrs
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Total Pending</p>
              <p className="mt-1 text-2xl font-bold text-amber-600">{slaQuery.data.totalPending}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Overdue</p>
              <p className="mt-1 text-2xl font-bold text-rose-600">{slaQuery.data.overdueCount}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Resolved Tickets</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {slaQuery.data.resolvedCount}
              </p>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 font-semibold text-slate-900 dark:text-white">
                Pending by Category
              </h3>
              <ul className="space-y-2 text-sm">
                {slaQuery.data.pendingByCategory.map((row: { category: string; count: number }) => (
                  <li key={row.category} className="flex justify-between">
                    <span>{row.category}</span>
                    <span className="font-semibold">{row.count}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 flex items-center gap-1.5 font-semibold text-rose-600">
                <AlertCircle className="h-4 w-4" /> Overdue Complaints
              </h3>
              <ul className="space-y-2 text-xs">
                {slaQuery.data.overdueComplaints.map(
                  (o: { id: string; title: string; expectedCompletionDate: string }) => (
                    <li key={o.id} className="flex justify-between">
                      <span>{o.title}</span>
                      <span className="text-rose-500">
                        Due {new Date(o.expectedCompletionDate).toLocaleDateString()}
                      </span>
                    </li>
                  ),
                )}
                {!slaQuery.data.overdueComplaints.length && (
                  <p className="text-slate-500">No overdue complaints!</p>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      <FormModal
        open={Boolean(assignTarget)}
        title={`Assign Complaint — ${assignTarget?.title ?? ''}`}
        onClose={() => setAssignTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            assignMut.mutate();
          }}
          className="space-y-3"
        >
          <input
            required
            placeholder="Maintenance Staff Name"
            value={assignForm.assignedToName}
            onChange={(e) => setAssignForm({ ...assignForm, assignedToName: e.target.value })}
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <label className="block text-xs text-slate-500">
            Expected Completion Date
            <input
              required
              type="date"
              value={assignForm.expectedCompletionDate}
              onChange={(e) =>
                setAssignForm({ ...assignForm, expectedCompletionDate: e.target.value })
              }
              className="mt-1 w-full rounded-xl border px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <input
            placeholder="Assignment note (optional)"
            value={assignForm.note}
            onChange={(e) => setAssignForm({ ...assignForm, note: e.target.value })}
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
          <button type="submit" className="w-full rounded-xl bg-indigo-600 py-2 text-sm text-white">
            Assign Staff
          </button>
        </form>
      </FormModal>

      <FormModal
        open={Boolean(reopenTarget)}
        title="Reopen Complaint"
        onClose={() => setReopenTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            reopenMut.mutate();
          }}
          className="space-y-3"
        >
          <textarea
            required
            placeholder="Why does this need to be reopened?"
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            rows={3}
          />
          <button type="submit" className="w-full rounded-xl bg-rose-600 py-2 text-sm text-white">
            Reopen Ticket
          </button>
        </form>
      </FormModal>
    </div>
  );
}
