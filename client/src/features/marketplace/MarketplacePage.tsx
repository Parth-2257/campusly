import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  CheckCircle2,
  EyeOff,
  Flag,
  Heart,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  ShieldAlert,
  ShoppingBag,
  Star,
  Tag,
  Trash2,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import FormModal from '../../components/ui/FormModal';
import ProtectedImage from '../../components/ui/ProtectedImage';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import { createCampuslySocket } from '../../lib/socket';
import {
  createMarketplaceListing,
  deleteMarketplaceListing,
  fetchListingInterests,
  fetchMarketplaceBans,
  fetchMarketplaceListings,
  fetchMarketplaceMeta,
  fetchMarketplaceReports,
  fetchSavedListings,
  hideMarketplaceListing,
  rateMarketplaceSeller,
  resolveMarketplaceReport,
  submitMarketplaceInterest,
  submitMarketplaceReport,
  toggleSaveListing,
  unbanMarketplaceUser,
  updateListingInterest,
  updateMarketplaceListing,
  type MarketplaceCategory,
  type MarketplaceCondition,
  type MarketplaceListing,
  type MarketplaceListingStatus,
} from './api';

const statusBadgeClasses: Record<MarketplaceListingStatus, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  RESERVED: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
  SOLD: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
  EXPIRED: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  HIDDEN: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
};

function formatPrice(item: Pick<MarketplaceListing, 'isFree' | 'price'>): string {
  if (item.isFree || item.price <= 0) return 'Free';
  return `₹${item.price.toLocaleString('en-IN')}`;
}

function formatLabel(value: string): string {
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export default function MarketplacePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState<'browse' | 'saved' | 'mine' | 'moderation'>('browse');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<MarketplaceCategory | ''>('');
  const [condition, setCondition] = useState<MarketplaceCondition | ''>('');
  const [freeOnly, setFreeOnly] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState<'newest' | 'price_asc' | 'price_desc'>('newest');

  const [createOpen, setCreateOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<MarketplaceListing | null>(null);
  const [interestsTarget, setInterestsTarget] = useState<MarketplaceListing | null>(null);
  const [soldTarget, setSoldTarget] = useState<MarketplaceListing | null>(null);
  const [rateTarget, setRateTarget] = useState<MarketplaceListing | null>(null);
  const [reportTarget, setReportTarget] = useState<MarketplaceListing | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MarketplaceListing | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    const socket = createCampuslySocket();
    socket.on('marketplace:interest:created', (p: { listingTitle: string; buyerName: string }) => {
      setToast({
        type: 'success',
        message: `${p.buyerName} is interested in "${p.listingTitle}".`,
      });
      void queryClient.invalidateQueries({ queryKey: ['marketplace'] });
    });
    socket.on('marketplace:interest:updated', (p: { listingTitle: string; status: string }) => {
      setToast({
        type: 'success',
        message: `Your request on "${p.listingTitle}" was ${p.status.toLowerCase()}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['marketplace'] });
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
    queryKey: ['marketplace', 'meta'],
    queryFn: fetchMarketplaceMeta,
    enabled: Boolean(user),
  });

  const listingsQuery = useQuery({
    queryKey: [
      'marketplace',
      'list',
      { tab, search, category, condition, freeOnly, minPrice, maxPrice, sort },
    ],
    queryFn: () =>
      fetchMarketplaceListings({
        search: search.trim() || undefined,
        category: category || undefined,
        condition: condition || undefined,
        isFree: freeOnly ? true : undefined,
        minPrice: minPrice ? Number(minPrice) : undefined,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        mineOnly: tab === 'mine' ? true : undefined,
        includeHidden: isAdmin && tab === 'moderation' ? true : undefined,
        sort,
        limit: 36,
      }),
    enabled: Boolean(user) && (tab === 'browse' || tab === 'mine'),
  });

  const savedQuery = useQuery({
    queryKey: ['marketplace', 'saved'],
    queryFn: fetchSavedListings,
    enabled: Boolean(user) && tab === 'saved',
  });

  const reportsQuery = useQuery({
    queryKey: ['marketplace', 'reports'],
    queryFn: fetchMarketplaceReports,
    enabled: Boolean(user) && isAdmin && tab === 'moderation',
  });

  const bansQuery = useQuery({
    queryKey: ['marketplace', 'bans'],
    queryFn: fetchMarketplaceBans,
    enabled: Boolean(user) && isAdmin && tab === 'moderation',
  });

  const interestsQuery = useQuery({
    queryKey: ['marketplace', 'interests', interestsTarget?.id ?? soldTarget?.id],
    queryFn: () => fetchListingInterests((interestsTarget ?? soldTarget)!.id),
    enabled: Boolean(interestsTarget || soldTarget),
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['marketplace'] });
  };

  const saveMutation = useMutation({
    mutationFn: ({ id, save }: { id: string; save: boolean }) => toggleSaveListing(id, save),
    onSuccess: invalidateAll,
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
      buyerId,
    }: {
      id: string;
      status: 'ACTIVE' | 'RESERVED' | 'SOLD';
      buyerId?: string;
    }) => updateMarketplaceListing(id, { status, buyerId }),
    onSuccess: () => {
      setSoldTarget(null);
      setToast({ type: 'success', message: 'Listing status updated.' });
      invalidateAll();
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const hideMutation = useMutation({
    mutationFn: ({ id, hidden }: { id: string; hidden: boolean }) =>
      hideMarketplaceListing(id, hidden, hidden ? 'Hidden by moderator' : undefined),
    onSuccess: () => {
      setToast({ type: 'success', message: 'Listing visibility updated.' });
      invalidateAll();
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteMarketplaceListing,
    onSuccess: () => {
      setDeleteTarget(null);
      setDetailTarget(null);
      setToast({ type: 'success', message: 'Listing deleted.' });
      invalidateAll();
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const interestStatusMutation = useMutation({
    mutationFn: ({
      listingId,
      interestId,
      status,
    }: {
      listingId: string;
      interestId: string;
      status: 'ACCEPTED' | 'DECLINED';
    }) => updateListingInterest(listingId, interestId, status),
    onSuccess: () => {
      setToast({ type: 'success', message: 'Interest request updated.' });
      invalidateAll();
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const resolveReportMutation = useMutation({
    mutationFn: ({
      reportId,
      status,
      hideListing,
      banUser,
    }: {
      reportId: string;
      status: 'REVIEWED' | 'DISMISSED';
      hideListing?: boolean;
      banUser?: boolean;
    }) => resolveMarketplaceReport(reportId, { status, hideListing, banUser }),
    onSuccess: () => {
      setToast({ type: 'success', message: 'Moderation report updated.' });
      invalidateAll();
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const unbanMutation = useMutation({
    mutationFn: unbanMarketplaceUser,
    onSuccess: () => {
      setToast({ type: 'success', message: 'User unbanned.' });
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
        to browse or post items on the Campusly Marketplace.
      </div>
    );
  }

  const displayedItems =
    tab === 'saved' ? (savedQuery.data ?? []) : (listingsQuery.data?.items ?? []);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <ShoppingBag className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Campus Marketplace
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Buy, sell, or give away textbooks, cycles, electronics, and essentials safely on campus.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          New Listing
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {[
          { key: 'browse', label: 'Browse' },
          { key: 'saved', label: 'Saved Items' },
          { key: 'mine', label: 'My Listings' },
          ...(isAdmin ? [{ key: 'moderation', label: 'Moderation' }] : []),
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

      {/* Filters */}
      {(tab === 'browse' || tab === 'mine') && (
        <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items or pickup location..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as MarketplaceCategory | '')}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">All Categories</option>
            {(metaQuery.data?.categories ?? []).map((c) => (
              <option key={c} value={c}>
                {formatLabel(c)}
              </option>
            ))}
          </select>
          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value as MarketplaceCondition | '')}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">Any Condition</option>
            {(metaQuery.data?.conditions ?? []).map((c) => (
              <option key={c} value={c}>
                {formatLabel(c)}
              </option>
            ))}
          </select>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="newest">Newest First</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={freeOnly}
              onChange={(e) => setFreeOnly(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Free items only
          </label>
          {!freeOnly && (
            <>
              <input
                type="number"
                min="0"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="Min ₹"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="number"
                min="0"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Max ₹"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </>
          )}
        </div>
      )}

      {/* Grid */}
      {tab !== 'moderation' && (
        <>
          {(listingsQuery.isLoading || savedQuery.isLoading) && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-72 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800"
                />
              ))}
            </div>
          )}

          {!listingsQuery.isLoading && !savedQuery.isLoading && displayedItems.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
              No listings match your current view.
            </div>
          )}

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {displayedItems.map((item) => {
              const isOwner = item.sellerId === user.id;
              const isBuyer = item.buyerId === user.id;
              return (
                <article
                  key={item.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                >
                  <div
                    className="relative h-44 w-full cursor-pointer bg-slate-100 dark:bg-slate-800"
                    onClick={() => setDetailTarget(item)}
                  >
                    {item.photos[0] ? (
                      <ProtectedImage
                        apiPath={item.photos[0].url}
                        alt={item.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-slate-400">
                        <Tag className="h-10 w-10" />
                      </div>
                    )}
                    <span
                      className={`absolute top-3 left-3 rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClasses[item.status]}`}
                    >
                      {formatLabel(item.status)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        saveMutation.mutate({ id: item.id, save: !item.isSaved });
                      }}
                      className="absolute top-3 right-3 rounded-full bg-white/90 p-2 text-slate-700 shadow-sm hover:text-rose-600 dark:bg-slate-900/90 dark:text-slate-200"
                      aria-label={item.isSaved ? 'Remove from saved' : 'Save item'}
                    >
                      <Heart
                        className={`h-4 w-4 ${item.isSaved ? 'fill-rose-500 text-rose-500' : ''}`}
                      />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setDetailTarget(item)}
                        className="line-clamp-1 text-left text-base font-semibold text-slate-900 hover:text-indigo-600 dark:text-white"
                      >
                        {item.title}
                      </button>
                      <span className="shrink-0 text-base font-bold text-indigo-600 dark:text-indigo-400">
                        {formatPrice(item)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                      {item.description}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                        {formatLabel(item.category)}
                      </span>
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                        {formatLabel(item.condition)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {item.pickupLocation}
                      </span>
                    </div>

                    <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                      <div>
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          {item.seller.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.seller.department?.code ?? 'Campus'}
                          {item.seller.ratingAverage !== null &&
                          item.seller.ratingAverage !== undefined
                            ? ` • ★ ${item.seller.ratingAverage} (${item.seller.ratingCount})`
                            : ' • No ratings yet'}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isOwner ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setInterestsTarget(item)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                            >
                              Requests ({item._count.interests})
                            </button>
                            {item.status === 'ACTIVE' && (
                              <button
                                type="button"
                                onClick={() =>
                                  statusMutation.mutate({ id: item.id, status: 'RESERVED' })
                                }
                                className="rounded-lg bg-amber-100 px-2 py-1 font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
                              >
                                Reserve
                              </button>
                            )}
                            {(item.status === 'ACTIVE' || item.status === 'RESERVED') && (
                              <button
                                type="button"
                                onClick={() => setSoldTarget(item)}
                                className="rounded-lg bg-indigo-100 px-2 py-1 font-medium text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200"
                              >
                                Mark Sold
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              aria-label="Delete listing"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <>
                            {isBuyer && item.status === 'SOLD' && !item.rating && (
                              <button
                                type="button"
                                onClick={() => setRateTarget(item)}
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 font-medium text-white hover:bg-amber-600"
                              >
                                <Star className="h-3.5 w-3.5" />
                                Rate Seller
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setDetailTarget(item)}
                              className="rounded-lg bg-indigo-600 px-2.5 py-1 font-medium text-white hover:bg-indigo-700"
                            >
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => setReportTarget(item)}
                              className="rounded-lg p-1 text-slate-400 hover:text-rose-500"
                              aria-label="Report listing"
                            >
                              <Flag className="h-3.5 w-3.5" />
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  hideMutation.mutate({
                                    id: item.id,
                                    hidden: item.status !== 'HIDDEN',
                                  })
                                }
                                className="rounded-lg p-1 text-slate-400 hover:text-amber-600"
                                aria-label="Hide listing"
                              >
                                <EyeOff className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      {/* Admin Moderation */}
      {tab === 'moderation' && isAdmin && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
              <ShieldAlert className="h-5 w-5 text-rose-500" />
              Safety Reports
            </h2>
            <div className="mt-4 space-y-3">
              {(reportsQuery.data ?? []).length === 0 && (
                <p className="text-sm text-slate-500">No marketplace reports yet.</p>
              )}
              {(reportsQuery.data ?? []).map((report) => (
                <div
                  key={report.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center dark:border-slate-800"
                >
                  <div className="text-sm">
                    <p className="font-medium text-slate-900 dark:text-white">
                      {report.targetType === 'LISTING'
                        ? `Listing: ${report.listing?.title ?? 'Deleted listing'}`
                        : `User: ${report.reportedUser?.name ?? 'Unknown'}`}{' '}
                      <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">
                        {report.status}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                      Reason: {report.reason}
                    </p>
                    <p className="text-[11px] text-slate-400">Reported by {report.reporter.name}</p>
                  </div>
                  {report.status === 'OPEN' && (
                    <div className="flex flex-wrap gap-2">
                      {report.listing && (
                        <button
                          type="button"
                          onClick={() =>
                            resolveReportMutation.mutate({
                              reportId: report.id,
                              status: 'REVIEWED',
                              hideListing: true,
                            })
                          }
                          className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                        >
                          Hide Listing
                        </button>
                      )}
                      {report.reportedUser && (
                        <button
                          type="button"
                          onClick={() =>
                            resolveReportMutation.mutate({
                              reportId: report.id,
                              status: 'REVIEWED',
                              banUser: true,
                            })
                          }
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                        >
                          Ban User
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          resolveReportMutation.mutate({
                            reportId: report.id,
                            status: 'DISMISSED',
                          })
                        }
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Banned Users</h2>
            <div className="mt-4 space-y-2">
              {(bansQuery.data ?? []).length === 0 && (
                <p className="text-sm text-slate-500">No users are currently banned.</p>
              )}
              {(bansQuery.data ?? []).map((ban) => (
                <div
                  key={ban.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
                >
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{ban.user.name}</p>
                    <p className="text-xs text-slate-500">{ban.reason}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => unbanMutation.mutate(ban.userId)}
                    className="rounded-lg border border-emerald-300 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:text-emerald-300"
                  >
                    Unban
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Create Listing Modal */}
      <CreateListingModal
        open={createOpen}
        categories={metaQuery.data?.categories ?? []}
        conditions={metaQuery.data?.conditions ?? []}
        pickupLocations={metaQuery.data?.pickupLocations ?? []}
        prohibitedCategories={metaQuery.data?.prohibitedCategories ?? []}
        maxPhotos={metaQuery.data?.maxPhotos ?? 5}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setCreateOpen(false);
          setToast({ type: 'success', message: 'Listing published!' });
          invalidateAll();
        }}
      />

      {/* Detail & Express Interest Modal */}
      <ListingDetailModal
        listing={detailTarget}
        currentUserId={user.id}
        onClose={() => setDetailTarget(null)}
        onInterestSent={() => {
          setToast({
            type: 'success',
            message: 'Interest request sent! You can also message them in Chat.',
          });
          invalidateAll();
        }}
        onSaveToggle={(id, save) => saveMutation.mutate({ id, save })}
      />

      {/* Seller Interests Modal */}
      <FormModal
        open={Boolean(interestsTarget)}
        title={`Interest Requests — ${interestsTarget?.title ?? ''}`}
        subtitle="Buyer contact stays private through in-app Chat."
        onClose={() => setInterestsTarget(null)}
      >
        <div className="space-y-3">
          {interestsQuery.isLoading && <p className="text-sm text-slate-500">Loading...</p>}
          {!interestsQuery.isLoading && (interestsQuery.data ?? []).length === 0 && (
            <p className="text-sm text-slate-500">No interest requests yet.</p>
          )}
          {(interestsQuery.data ?? []).map((interest) => (
            <div
              key={interest.id}
              className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {interest.buyer.name}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      ({interest.buyer.department?.code ?? 'Campus'})
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {interest.message}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">
                  {interest.status}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {interest.status === 'OPEN' && interestsTarget && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        interestStatusMutation.mutate({
                          listingId: interestsTarget.id,
                          interestId: interest.id,
                          status: 'ACCEPTED',
                        })
                      }
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        interestStatusMutation.mutate({
                          listingId: interestsTarget.id,
                          interestId: interest.id,
                          status: 'DECLINED',
                        })
                      }
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700"
                    >
                      Decline
                    </button>
                  </>
                )}
                {interest.conversationId && (
                  <Link
                    to="/chat"
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Open Chat
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      </FormModal>

      {/* Mark Sold Modal */}
      <FormModal
        open={Boolean(soldTarget)}
        title={`Mark "${soldTarget?.title ?? ''}" as Sold`}
        subtitle="Select the buyer so they can leave a verified seller rating."
        onClose={() => setSoldTarget(null)}
      >
        <div className="space-y-3">
          {(interestsQuery.data ?? []).map((interest) => (
            <button
              key={interest.id}
              type="button"
              onClick={() =>
                soldTarget &&
                statusMutation.mutate({
                  id: soldTarget.id,
                  status: 'SOLD',
                  buyerId: interest.buyerId,
                })
              }
              className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-left text-sm hover:border-indigo-400 hover:bg-indigo-50/40 dark:border-slate-700 dark:hover:bg-indigo-950/30"
            >
              <span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {interest.buyer.name}
                </span>
                <span className="ml-2 text-xs text-slate-500">
                  {interest.buyer.department?.code ?? 'Campus'}
                </span>
              </span>
              <CheckCircle2 className="h-4 w-4 text-indigo-600" />
            </button>
          ))}
          <button
            type="button"
            onClick={() =>
              soldTarget && statusMutation.mutate({ id: soldTarget.id, status: 'SOLD' })
            }
            className="w-full rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Mark sold without specifying buyer
          </button>
        </div>
      </FormModal>

      {/* Rate Seller Modal */}
      <RateSellerModal
        listing={rateTarget}
        onClose={() => setRateTarget(null)}
        onSubmitted={() => {
          setRateTarget(null);
          setToast({ type: 'success', message: 'Thanks for rating the seller!' });
          invalidateAll();
        }}
      />

      {/* Report Modal */}
      <ReportModal
        listing={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmitted={() => {
          setReportTarget(null);
          setToast({ type: 'success', message: 'Report submitted for moderation.' });
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete listing?"
        description={`This will permanently remove "${deleteTarget?.title ?? ''}" and its photos.`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function CreateListingModal({
  open,
  categories,
  conditions,
  pickupLocations,
  prohibitedCategories,
  maxPhotos,
  onClose,
  onCreated,
}: {
  open: boolean;
  categories: MarketplaceCategory[];
  conditions: MarketplaceCondition[];
  pickupLocations: string[];
  prohibitedCategories: string[];
  maxPhotos: number;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<MarketplaceCategory>('BOOKS');
  const [condition, setCondition] = useState<MarketplaceCondition>('USED');
  const [isFree, setIsFree] = useState(false);
  const [price, setPrice] = useState('');
  const [pickupLocation, setPickupLocation] = useState('Central Library Steps');
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: createMarketplaceListing,
    onSuccess: () => {
      setTitle('');
      setDescription('');
      setPrice('');
      setIsFree(false);
      setPhotos([]);
      setError(null);
      onCreated();
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.append('title', title);
    fd.append('description', description);
    fd.append('category', category);
    fd.append('condition', condition);
    fd.append('isFree', String(isFree));
    fd.append('price', isFree ? '0' : price || '0');
    fd.append('pickupLocation', pickupLocation);
    photos.slice(0, maxPhotos).forEach((file) => fd.append('photos', file));
    mutation.mutate(fd);
  };

  return (
    <FormModal
      open={open}
      title="Create Marketplace Listing"
      subtitle={`Upload up to ${maxPhotos} photos. Prohibited: ${prohibitedCategories.slice(0, 3).join(', ')}.`}
      errorMessage={error}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Title
          </label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Operating Systems textbook (Galvin)"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Description
          </label>
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Share condition details, edition, accessories included..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as MarketplaceCategory)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {formatLabel(c)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Condition
            </label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as MarketplaceCondition)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {conditions.map((c) => (
                <option key={c} value={c}>
                  {formatLabel(c)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Price (₹)
            </label>
            <input
              type="number"
              min="0"
              disabled={isFree}
              required={!isFree}
              value={isFree ? '0' : price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={isFree}
                onChange={(e) => setIsFree(e.target.checked)}
              />
              Give away for free
            </label>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Campus Pickup Location
          </label>
          <input
            required
            list="marketplace-pickup-locations"
            value={pickupLocation}
            onChange={(e) => setPickupLocation(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <datalist id="marketplace-pickup-locations">
            {pickupLocations.map((loc) => (
              <option key={loc} value={loc} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Photos (up to {maxPhotos})
          </label>
          <input
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => setPhotos(Array.from(e.target.files ?? []).slice(0, maxPhotos))}
            className="w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-indigo-700"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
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
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {mutation.isPending ? 'Publishing...' : 'Publish Listing'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}

function ListingDetailModal({
  listing,
  currentUserId,
  onClose,
  onInterestSent,
  onSaveToggle,
}: {
  listing: MarketplaceListing | null;
  currentUserId: string;
  onClose: () => void;
  onInterestSent: () => void;
  onSaveToggle: (id: string, save: boolean) => void;
}) {
  const [message, setMessage] = useState('Hi! Is this item still available?');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => submitMarketplaceInterest(listing!.id, message),
    onSuccess: () => {
      setError(null);
      onInterestSent();
      onClose();
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  if (!listing) return null;
  const isOwner = listing.sellerId === currentUserId;

  return (
    <FormModal
      open={Boolean(listing)}
      title={listing.title}
      subtitle={`${formatLabel(listing.category)} • ${formatLabel(listing.condition)} • Pickup: ${listing.pickupLocation}`}
      maxWidthClass="max-w-2xl"
      errorMessage={error}
      onClose={onClose}
    >
      <div className="space-y-4">
        {listing.photos.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {listing.photos.map((photo) => (
              <ProtectedImage
                key={photo.id}
                apiPath={photo.url}
                alt={listing.title}
                className="h-32 w-full rounded-xl object-cover"
              />
            ))}
          </div>
        )}

        <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
          <div>
            <p className="text-xl font-bold text-indigo-600 dark:text-indigo-400">
              {formatPrice(listing)}
            </p>
            <p className="text-xs text-slate-500">
              Expires {new Date(listing.expiresAt).toLocaleDateString()}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSaveToggle(listing.id, !listing.isSaved)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-slate-700"
          >
            <Bookmark className={`h-3.5 w-3.5 ${listing.isSaved ? 'fill-indigo-600' : ''}`} />
            {listing.isSaved ? 'Saved' : 'Save Item'}
          </button>
        </div>

        <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-300">
          {listing.description}
        </p>

        <div className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500">
            Seller (contact details stay private)
          </p>
          <p className="mt-0.5 font-semibold text-slate-900 dark:text-white">
            {listing.seller.name}
          </p>
          <p className="text-xs text-slate-500">
            {listing.seller.department?.name ?? 'Campus Member'} •{' '}
            {listing.seller.ratingAverage !== null && listing.seller.ratingAverage !== undefined
              ? `★ ${listing.seller.ratingAverage} (${listing.seller.ratingCount} reviews)`
              : 'No seller ratings yet'}
          </p>
        </div>

        {!isOwner && listing.status === 'ACTIVE' && (
          <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Send a message to express interest (opens in-app chat)
            </label>
            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="button"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate()}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <MessageCircle className="h-4 w-4" />
              {mutation.isPending ? 'Sending...' : "I'm interested"}
            </button>
          </div>
        )}
      </div>
    </FormModal>
  );
}

function RateSellerModal({
  listing,
  onClose,
  onSubmitted,
}: {
  listing: MarketplaceListing | null;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => rateMarketplaceSeller(listing!.id, rating, review.trim() || undefined),
    onSuccess: () => {
      setReview('');
      setError(null);
      onSubmitted();
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  if (!listing) return null;

  return (
    <FormModal
      open={Boolean(listing)}
      title={`Rate ${listing.seller.name}`}
      subtitle={`For "${listing.title}" (one rating per sale)`}
      errorMessage={error}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setRating(value)}
              className={`rounded-xl px-3 py-2 text-sm font-semibold ${
                rating >= value
                  ? 'bg-amber-400 text-slate-900'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
              }`}
            >
              ★ {value}
            </button>
          ))}
        </div>
        <textarea
          rows={3}
          value={review}
          onChange={(e) => setReview(e.target.value)}
          placeholder="Optional short review..."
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

function ReportModal({
  listing,
  onClose,
  onSubmitted,
}: {
  listing: MarketplaceListing | null;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      submitMarketplaceReport({
        targetType: 'LISTING',
        listingId: listing!.id,
        reason,
      }),
    onSuccess: () => {
      setReason('');
      setError(null);
      onSubmitted();
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  if (!listing) return null;

  return (
    <FormModal
      open={Boolean(listing)}
      title="Report Listing"
      subtitle={`Flag "${listing.title}" for moderation review`}
      errorMessage={error}
      onClose={onClose}
    >
      <div className="space-y-4">
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Describe why this listing violates campus marketplace guidelines..."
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
