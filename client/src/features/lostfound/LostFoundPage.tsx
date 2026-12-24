import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Flag,
  HandHelping,
  MapPin,
  PackageSearch,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import DataTable, { type DataTableColumn } from '../../components/ui/DataTable';
import FormModal from '../../components/ui/FormModal';
import ProtectedImage from '../../components/ui/ProtectedImage';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import { createCampuslySocket } from '../../lib/socket';
import {
  createLostFoundItem,
  deleteLostFoundItem,
  fetchItemClaims,
  fetchLostFoundItems,
  fetchLostFoundMeta,
  fetchLostFoundReports,
  fetchMyClaims,
  reportLostFoundItem,
  resolveLostFoundReport,
  reviewClaim,
  submitLostFoundClaim,
  updateLostFoundStatus,
  type LostFoundItem,
  type LostFoundReportItem,
  type LostFoundStatus,
  type LostFoundType,
} from './api';

export default function LostFoundPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState<'browse' | 'mine' | 'claims' | 'reports'>('browse');
  const [search, setSearch] = useState('');
  const [type, setType] = useState<LostFoundType | ''>('');
  const [category, setCategory] = useState('');
  const [location, setLocation] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [status, setStatus] = useState<LostFoundStatus | ''>('');

  const [createOpen, setCreateOpen] = useState(false);
  const [claimTarget, setClaimTarget] = useState<LostFoundItem | null>(null);
  const [claimsViewTarget, setClaimsViewTarget] = useState<LostFoundItem | null>(null);
  const [reportTarget, setReportTarget] = useState<LostFoundItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LostFoundItem | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    const socket = createCampuslySocket();
    socket.on('lostfound:claim:created', (p: { itemTitle: string; claimantName: string }) => {
      setToast({
        type: 'success',
        message: `New claim request from ${p.claimantName} on "${p.itemTitle}".`,
      });
      void queryClient.invalidateQueries({ queryKey: ['lostfound'] });
    });
    socket.on('lostfound:claim:updated', (p: { itemTitle: string; status: string }) => {
      setToast({
        type: 'success',
        message: `Your claim on "${p.itemTitle}" was ${p.status.toLowerCase()}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['lostfound'] });
    });
    return () => {
      socket.disconnect();
    };
  }, [queryClient, user]);

  const metaQuery = useQuery({
    queryKey: ['lostfound', 'meta'],
    queryFn: fetchLostFoundMeta,
    enabled: Boolean(user),
  });

  const itemsQuery = useQuery({
    queryKey: [
      'lostfound',
      'list',
      { search, type, category, location, dateFrom, status, mineOnly: tab === 'mine' },
    ],
    queryFn: () =>
      fetchLostFoundItems({
        search: search.trim() || undefined,
        type: type || undefined,
        category: category || undefined,
        location: location.trim() || undefined,
        dateFrom: dateFrom || undefined,
        status: status || undefined,
        mineOnly: tab === 'mine' ? true : undefined,
        limit: 30,
      }),
    enabled: Boolean(user) && (tab === 'browse' || tab === 'mine'),
  });

  const myClaimsQuery = useQuery({
    queryKey: ['lostfound', 'my-claims'],
    queryFn: fetchMyClaims,
    enabled: Boolean(user) && tab === 'claims',
  });

  const reportsQuery = useQuery({
    queryKey: ['lostfound', 'reports'],
    queryFn: fetchLostFoundReports,
    enabled: Boolean(user) && isAdmin && tab === 'reports',
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: LostFoundStatus }) =>
      updateLostFoundStatus(id, next),
    onSuccess: () => {
      setToast({ type: 'success', message: 'Post status updated.' });
      void queryClient.invalidateQueries({ queryKey: ['lostfound'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteLostFoundItem,
    onSuccess: () => {
      setDeleteTarget(null);
      setToast({ type: 'success', message: 'Post deleted.' });
      void queryClient.invalidateQueries({ queryKey: ['lostfound'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const resolveReportMutation = useMutation({
    mutationFn: ({ reportId, next }: { reportId: string; next: 'REVIEWED' | 'DISMISSED' }) =>
      resolveLostFoundReport(reportId, next),
    onSuccess: () => {
      setToast({ type: 'success', message: 'Report updated.' });
      void queryClient.invalidateQueries({ queryKey: ['lostfound', 'reports'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        Please sign in on the Profile page to post or claim lost &amp; found items.
      </div>
    );
  }

  const reportColumns: DataTableColumn<LostFoundReportItem>[] = [
    {
      key: 'item',
      header: 'Reported Post',
      render: (r) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">{r.item.title}</p>
          <p className="text-xs text-slate-500">
            {r.item.type} • {r.item.location} • Posted by {r.item.poster.name}
          </p>
        </div>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      render: (r) => <p className="max-w-xs text-xs">{r.reason}</p>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {r.status}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Moderation',
      render: (r) => (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => resolveReportMutation.mutate({ reportId: r.id, next: 'REVIEWED' })}
            className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
          >
            Mark Reviewed
          </button>
          <button
            type="button"
            onClick={() => resolveReportMutation.mutate({ reportId: r.id, next: 'DISMISSED' })}
            className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Dismiss
          </button>
          <button
            type="button"
            onClick={() => deleteMutation.mutate(r.item.id)}
            className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700"
          >
            Delete Post
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <PackageSearch className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Lost &amp; Found
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Report lost or found belongings with photos and verify ownership safely through in-app
            claim requests.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Report Item
        </button>
      </div>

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

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {[
          { id: 'browse', label: 'Browse All' },
          { id: 'mine', label: 'My Posts' },
          { id: 'claims', label: 'My Claim Requests' },
          ...(isAdmin ? [{ id: 'reports', label: 'Moderation Reports' }] : []),
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.id
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {(tab === 'browse' || tab === 'mine') && (
        <>
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, description, location..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <select
              value={type}
              onChange={(e) => setType(e.target.value as LostFoundType | '')}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Lost &amp; Found</option>
              <option value="LOST">Lost Only</option>
              <option value="FOUND">Found Only</option>
            </select>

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

            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location..."
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />

            <div className="flex gap-2">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                aria-label="Date from"
              />
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as LostFoundStatus | '')}
                className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                aria-label="Status filter"
              >
                <option value="">All</option>
                <option value="OPEN">Open</option>
                <option value="RESOLVED">Resolved</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </div>
          </div>

          {itemsQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading posts...
            </div>
          ) : (itemsQuery.data?.items.length ?? 0) === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No lost or found posts match your filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {itemsQuery.data!.items.map((item) => (
                <LostFoundCard
                  key={item.id}
                  item={item}
                  onClaim={() => setClaimTarget(item)}
                  onViewClaims={() => setClaimsViewTarget(item)}
                  onResolve={() => statusMutation.mutate({ id: item.id, next: 'RESOLVED' })}
                  onReport={() => setReportTarget(item)}
                  onDelete={() => setDeleteTarget(item)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'claims' && (
        <div className="space-y-3">
          {myClaimsQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading your claims...
            </div>
          ) : (myClaimsQuery.data?.length ?? 0) === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              You have not submitted any claim requests yet.
            </div>
          ) : (
            myClaimsQuery.data!.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="mr-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {c.item.type}
                    </span>
                    <span className="text-base font-semibold text-slate-900 dark:text-white">
                      {c.item.title}
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      c.status === 'APPROVED'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : c.status === 'REJECTED'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {c.status}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  Your message: {c.message}
                </p>
                {c.reviewerNote && (
                  <p className="mt-1 text-xs text-indigo-600 dark:text-indigo-400">
                    Poster note: {c.reviewerNote}
                  </p>
                )}
                <p className="mt-2 text-xs text-slate-400">
                  Posted by {c.item.poster.name} • {c.item.location}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'reports' && isAdmin && (
        <DataTable
          columns={reportColumns}
          data={reportsQuery.data ?? []}
          rowKey={(r) => r.id}
          isLoading={reportsQuery.isLoading}
          emptyMessage="No reports filed."
          toolbar={
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-500" />
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                Moderation Queue
              </span>
            </div>
          }
        />
      )}

      {createOpen && (
        <CreatePostModal
          defaultExpiryDays={metaQuery.data?.defaultExpiryDays ?? 30}
          onClose={() => setCreateOpen(false)}
          onSaved={() => {
            setCreateOpen(false);
            setToast({ type: 'success', message: 'Post published!' });
            void queryClient.invalidateQueries({ queryKey: ['lostfound'] });
          }}
        />
      )}

      {claimTarget && (
        <ClaimModal
          item={claimTarget}
          onClose={() => setClaimTarget(null)}
          onSaved={() => {
            setClaimTarget(null);
            setToast({ type: 'success', message: 'In-app claim request sent to poster!' });
            void queryClient.invalidateQueries({ queryKey: ['lostfound'] });
          }}
        />
      )}

      {claimsViewTarget && (
        <ReviewClaimsModal
          item={claimsViewTarget}
          onClose={() => setClaimsViewTarget(null)}
          onUpdated={() => {
            setToast({ type: 'success', message: 'Claim decision saved.' });
            void queryClient.invalidateQueries({ queryKey: ['lostfound'] });
          }}
        />
      )}

      {reportTarget && (
        <ReportModal
          item={reportTarget}
          onClose={() => setReportTarget(null)}
          onSaved={() => {
            setReportTarget(null);
            setToast({ type: 'success', message: 'Post reported to admins.' });
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Lost & Found Post"
        description={`Delete "${deleteTarget?.title ?? ''}" permanently?`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}

function LostFoundCard({
  item,
  onClaim,
  onViewClaims,
  onResolve,
  onReport,
  onDelete,
}: {
  item: LostFoundItem;
  onClaim: () => void;
  onViewClaims: () => void;
  onResolve: () => void;
  onReport: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div>
        {item.photos.length > 0 && (
          <div
            className={`grid gap-1 bg-slate-100 dark:bg-slate-800 ${
              item.photos.length === 1
                ? 'grid-cols-1'
                : item.photos.length === 2
                  ? 'grid-cols-2'
                  : 'grid-cols-3'
            }`}
          >
            {item.photos.map((photo) => (
              <ProtectedImage
                key={photo.id}
                apiPath={photo.url}
                alt={item.title}
                className="h-36 w-full object-cover"
              />
            ))}
          </div>
        )}

        <div className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  item.type === 'LOST'
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    : 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                }`}
              >
                {item.type}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {item.category}
              </span>
            </div>

            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                item.status === 'OPEN'
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : item.status === 'RESOLVED'
                    ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              {item.status}
            </span>
          </div>

          <h2 className="mt-2.5 text-base font-semibold text-slate-900 dark:text-white">
            {item.title}
          </h2>
          <p className="mt-1 line-clamp-3 text-sm text-slate-600 dark:text-slate-300">
            {item.description}
          </p>

          <div className="mt-3 space-y-1 text-xs text-slate-500 dark:text-slate-400">
            <p className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-indigo-500" />
              {item.location}
            </p>
            <p className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-indigo-500" />
              {new Date(item.itemDate).toLocaleDateString()} • Posted by {item.poster.name}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-3 dark:border-slate-800">
        {item.isOwner ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onViewClaims}
              className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Claims ({item.claimCount})
            </button>
            {item.status === 'OPEN' && (
              <button
                type="button"
                onClick={onResolve}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-300 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Resolve
              </button>
            )}
          </div>
        ) : item.myClaim ? (
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
              item.myClaim.status === 'APPROVED'
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                : item.myClaim.status === 'REJECTED'
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
            }`}
          >
            Claim: {item.myClaim.status}
          </span>
        ) : item.status === 'OPEN' ? (
          <button
            type="button"
            onClick={onClaim}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <HandHelping className="h-3.5 w-3.5" />
            Claim / Contact
          </button>
        ) : (
          <span className="text-xs text-slate-400">Closed</span>
        )}

        <div className="flex items-center gap-1">
          {item.canModerate && (
            <>
              {!item.isOwner && (
                <button
                  type="button"
                  onClick={onViewClaims}
                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-700 dark:border-slate-700 dark:text-slate-200"
                >
                  Claims ({item.claimCount})
                </button>
              )}
              <button
                type="button"
                onClick={onDelete}
                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                title="Delete post"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
          {!item.isOwner && (
            <button
              type="button"
              onClick={onReport}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-800"
              title="Report post"
            >
              <Flag className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function CreatePostModal({
  defaultExpiryDays,
  onClose,
  onSaved,
}: {
  defaultExpiryDays: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [type, setType] = useState<LostFoundType>('LOST');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Electronics');
  const [location, setLocation] = useState('');
  const [itemDate, setItemDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiryDays, setExpiryDays] = useState(String(defaultExpiryDays));
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      createLostFoundItem({
        type,
        title,
        category,
        location,
        itemDate: new Date(`${itemDate}T12:00:00.000Z`).toISOString(),
        expiryDays: Number(expiryDays) || defaultExpiryDays,
        description,
        photos,
      }),
    onSuccess: onSaved,
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    mutation.mutate();
  };

  return (
    <FormModal open title="Post Lost or Found Item" errorMessage={error} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {(['LOST', 'FOUND'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={`rounded-xl border px-3 py-2 text-sm font-semibold ${
                type === t
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              {t === 'LOST' ? 'I Lost Something' : 'I Found Something'}
            </button>
          ))}
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Title
          </span>
          <input
            required
            minLength={3}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Black Lenovo USB-C Charger"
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
              placeholder="Electronics, ID & Cards, Keys..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Location
            </span>
            <input
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Block A, Central Library..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Date Lost/Found
            </span>
            <input
              type="date"
              required
              value={itemDate}
              onChange={(e) => setItemDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Auto-archive after (days)
            </span>
            <input
              type="number"
              min={1}
              max={90}
              value={expiryDays}
              onChange={(e) => setExpiryDays(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Description
          </span>
          <textarea
            required
            minLength={10}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe color, markings, and where it was seen..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Photos (up to 3 images, max 5 MB each)
          </span>
          <input
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => setPhotos(Array.from(e.target.files ?? []).slice(0, 3))}
            className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
          {photos.length > 0 && (
            <p className="mt-1 text-xs text-slate-500">{photos.length} photo(s) selected</p>
          )}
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
            {mutation.isPending ? 'Posting...' : 'Publish Post'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}

function ClaimModal({
  item,
  onClose,
  onSaved,
}: {
  item: LostFoundItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [message, setMessage] = useState('');
  const [contactNote, setContactNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => submitLostFoundClaim(item.id, { message, contactNote }),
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
      title={`Claim Request — ${item.title}`}
      subtitle="Poster email and phone remain private; coordinate safely in-app."
      errorMessage={error}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Identifying Details / Message
          </span>
          <textarea
            required
            minLength={5}
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share serial number, sticker details, or where/when you lost or found it..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Optional Campus Meetup Note (visible only to poster)
          </span>
          <input
            value={contactNote}
            onChange={(e) => setContactNote(e.target.value)}
            placeholder="e.g., Available near Main Library desk 3-5 PM"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
            {mutation.isPending ? 'Sending...' : 'Send Claim Request'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}

function ReviewClaimsModal({
  item,
  onClose,
  onUpdated,
}: {
  item: LostFoundItem;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const claimsQuery = useQuery({
    queryKey: ['lostfound', 'claims', item.id],
    queryFn: () => fetchItemClaims(item.id),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ claimId, status }: { claimId: string; status: 'APPROVED' | 'REJECTED' }) =>
      reviewClaim(item.id, claimId, { status, reviewerNote: notes[claimId] }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['lostfound', 'claims', item.id] });
      onUpdated();
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  return (
    <FormModal
      open
      title={`Claims for ${item.title}`}
      subtitle="Approving a claim automatically marks this post as RESOLVED."
      maxWidthClass="max-w-xl"
      errorMessage={error}
      onClose={onClose}
    >
      {claimsQuery.isLoading ? (
        <p className="text-sm text-slate-500">Loading claims...</p>
      ) : (claimsQuery.data?.length ?? 0) === 0 ? (
        <p className="text-sm text-slate-500">No claim requests received yet.</p>
      ) : (
        <div className="space-y-3">
          {claimsQuery.data!.map((c) => (
            <div
              key={c.id}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {c.claimant.name}{' '}
                  <span className="text-xs font-normal text-slate-500">({c.claimant.role})</span>
                </p>
                <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                  {c.status}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{c.message}</p>
              {c.contactNote && (
                <p className="mt-1 text-xs text-slate-500">Meetup note: {c.contactNote}</p>
              )}

              {c.status === 'PENDING' && (
                <div className="mt-3 space-y-2">
                  <input
                    value={notes[c.id] ?? ''}
                    onChange={(e) => setNotes((s) => ({ ...s, [c.id]: e.target.value }))}
                    placeholder="Optional response note (e.g., Pick up at CS Dept desk)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate({ claimId: c.id, status: 'APPROVED' })}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      Approve &amp; Resolve
                    </button>
                    <button
                      type="button"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate({ claimId: c.id, status: 'REJECTED' })}
                      className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </FormModal>
  );
}

function ReportModal({
  item,
  onClose,
  onSaved,
}: {
  item: LostFoundItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => reportLostFoundItem(item.id, reason),
    onSuccess: onSaved,
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    mutation.mutate();
  };

  return (
    <FormModal open title={`Report "${item.title}"`} errorMessage={error} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Reason for reporting
          </span>
          <textarea
            required
            minLength={5}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Spam, inappropriate content, or duplicate post..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
          >
            Submit Report
          </button>
        </div>
      </form>
    </FormModal>
  );
}
