import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Clock,
  Coffee,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import DataTable from '../../components/ui/DataTable';
import FormModal from '../../components/ui/FormModal';
import ProtectedImage from '../../components/ui/ProtectedImage';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import { createCampuslySocket } from '../../lib/socket';
import {
  cancelMyCanteenOrder,
  createCanteenCategory,
  createCanteenMenuItem,
  deleteCanteenCategory,
  deleteCanteenMenuItem,
  fetchCanteenMenu,
  fetchCanteenOrderQueue,
  fetchCanteenSalesSummary,
  fetchMyCanteenOrders,
  placeCanteenOrder,
  reorderCanteenOrder,
  updateCanteenMenuItem,
  updateCanteenOrderStatus,
  type CanteenCategory,
  type CanteenMenuItem,
  type CanteenOrder,
  type CanteenOrderStatus,
} from './api';

const ORDER_STATUS_STYLES: Record<CanteenOrderStatus, string> = {
  PLACED: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  PREPARING: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  READY: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  COLLECTED: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  CANCELLED: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
};

export default function CanteenPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'CANTEEN_STAFF';

  const [tab, setTab] = useState<'menu' | 'orders' | 'queue' | 'manage' | 'summary'>('menu');
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [vegFilter, setVegFilter] = useState<'' | 'true' | 'false'>('');

  const [cart, setCart] = useState<Record<string, number>>({});
  const [pickupSlot, setPickupSlot] = useState('');
  const [notes, setNotes] = useState('');
  const [reorderTarget, setReorderTarget] = useState<CanteenOrder | null>(null);
  const [queueFilter, setQueueFilter] = useState<CanteenOrderStatus | ''>('');
  const [summaryDate, setSummaryDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CanteenMenuItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<CanteenMenuItem | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    const socket = createCampuslySocket();

    socket.on('canteen:order:created', (order: CanteenOrder) => {
      setToast({
        type: 'success',
        message: `New canteen order ${order.orderNumber} (${order.pickupSlot})!`,
      });
      void queryClient.invalidateQueries({ queryKey: ['canteen'] });
    });

    socket.on('canteen:order:updated', (order: CanteenOrder) => {
      setToast({
        type: 'success',
        message: `Order ${order.orderNumber} is now ${order.status}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['canteen'] });
    });

    return () => {
      socket.disconnect();
    };
  }, [queryClient, user]);

  const menuQuery = useQuery({
    queryKey: ['canteen', 'menu', { search, categoryId, vegFilter }],
    queryFn: () =>
      fetchCanteenMenu({
        search: search.trim() || undefined,
        categoryId: categoryId || undefined,
        isVeg: vegFilter === '' ? undefined : vegFilter === 'true',
      }),
    enabled: Boolean(user),
  });

  const myOrdersQuery = useQuery({
    queryKey: ['canteen', 'my-orders'],
    queryFn: fetchMyCanteenOrders,
    enabled: Boolean(user) && tab === 'orders',
  });

  const queueQuery = useQuery({
    queryKey: ['canteen', 'queue', queueFilter],
    queryFn: () => fetchCanteenOrderQueue(queueFilter ? { status: queueFilter } : undefined),
    enabled: Boolean(user) && isStaff && tab === 'queue',
  });

  const summaryQuery = useQuery({
    queryKey: ['canteen', 'summary', summaryDate],
    queryFn: () => fetchCanteenSalesSummary(summaryDate),
    enabled: Boolean(user) && isStaff && tab === 'summary',
  });

  const effectiveSlot = pickupSlot || menuQuery.data?.pickupSlots[0] || '12:30 - 12:45';

  const cartLines = useMemo(() => {
    const itemMap = new Map((menuQuery.data?.items ?? []).map((i) => [i.id, i]));
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([menuItemId, quantity]) => {
        const item = itemMap.get(menuItemId);
        return item
          ? { item, quantity, subtotal: Math.round(item.price * quantity * 100) / 100 }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [cart, menuQuery.data?.items]);

  const cartTotal = useMemo(
    () => Math.round(cartLines.reduce((acc, l) => acc + l.subtotal, 0) * 100) / 100,
    [cartLines],
  );

  const placeOrderMutation = useMutation({
    mutationFn: () =>
      placeCanteenOrder({
        pickupSlot: effectiveSlot,
        notes: notes.trim() || undefined,
        items: cartLines.map((l) => ({ menuItemId: l.item.id, quantity: l.quantity })),
      }),
    onSuccess: (order) => {
      setCart({});
      setNotes('');
      setToast({
        type: 'success',
        message: `Order ${order.orderNumber} placed for ${order.pickupSlot}! Pay ₹${order.totalAmount} at counter.`,
      });
      setTab('orders');
      void queryClient.invalidateQueries({ queryKey: ['canteen'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const cancelOrderMutation = useMutation({
    mutationFn: cancelMyCanteenOrder,
    onSuccess: () => {
      setToast({ type: 'success', message: 'Order cancelled.' });
      void queryClient.invalidateQueries({ queryKey: ['canteen'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: CanteenOrderStatus }) =>
      updateCanteenOrderStatus(id, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['canteen'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const deleteItemMutation = useMutation({
    mutationFn: deleteCanteenMenuItem,
    onSuccess: () => {
      setDeletingItem(null);
      setToast({ type: 'success', message: 'Menu item updated.' });
      void queryClient.invalidateQueries({ queryKey: ['canteen'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: deleteCanteenCategory,
    onSuccess: () => {
      setToast({ type: 'success', message: 'Category removed.' });
      void queryClient.invalidateQueries({ queryKey: ['canteen'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const updateQty = (item: CanteenMenuItem, delta: number) => {
    setCart((prev) => {
      const nextQty = (prev[item.id] ?? 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[item.id];
        return copy;
      }
      if (item.remainingStock !== null && nextQty > item.remainingStock) {
        return prev;
      }
      return { ...prev, [item.id]: nextQty };
    });
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        Please sign in on the Profile page to pre-order from the campus canteen.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <UtensilsCrossed className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Canteen Pre-Order
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Pre-order meals for your pickup slot, track preparation live, and pay at the counter.
          </p>
        </div>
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
          { id: 'menu', label: 'Menu & Cart' },
          { id: 'orders', label: 'My Orders' },
          ...(isStaff
            ? [
                { id: 'queue', label: 'Live Order Queue' },
                { id: 'manage', label: 'Manage Menu' },
                { id: 'summary', label: 'Daily Sales Summary' },
              ]
            : []),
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

      {tab === 'menu' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search dishes..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All Categories</option>
                {(menuQuery.data?.categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={vegFilter}
                onChange={(e) => setVegFilter(e.target.value as '' | 'true' | 'false')}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">Veg &amp; Non-Veg</option>
                <option value="true">Veg Only</option>
                <option value="false">Non-Veg Only</option>
              </select>
            </div>

            {menuQuery.isLoading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                Loading menu...
              </div>
            ) : (menuQuery.data?.items.length ?? 0) === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                No menu items found.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {menuQuery.data!.items.map((item) => {
                  const qty = cart[item.id] ?? 0;
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div>
                        {item.hasPhoto && item.photoUrl ? (
                          <ProtectedImage
                            apiPath={item.photoUrl}
                            alt={item.name}
                            className="h-36 w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-24 items-center justify-center bg-slate-100 text-slate-400 dark:bg-slate-800">
                            <Coffee className="h-7 w-7" />
                          </div>
                        )}

                        <div className="p-4">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                item.isVeg
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              }`}
                            >
                              {item.isVeg ? 'VEG' : 'NON-VEG'}
                            </span>
                            <span className="text-xs text-slate-500">{item.category.name}</span>
                          </div>

                          <div className="mt-2 flex items-start justify-between gap-2">
                            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                              {item.name}
                            </h3>
                            <span className="shrink-0 text-base font-bold text-indigo-600 dark:text-indigo-400">
                              ₹{item.price}
                            </span>
                          </div>

                          {item.description && (
                            <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                              {item.description}
                            </p>
                          )}

                          {item.dailyStockLimit !== null && (
                            <p className="mt-2 text-[11px] text-slate-500">
                              Daily stock remaining: {item.remainingStock} / {item.dailyStockLimit}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                        {!item.isAvailable ? (
                          <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                            Currently Unavailable
                          </span>
                        ) : qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => updateQty(item, 1)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add to Cart
                          </button>
                        ) : (
                          <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 dark:border-indigo-900 dark:bg-indigo-950/40">
                            <button
                              type="button"
                              onClick={() => updateQty(item, -1)}
                              className="rounded-lg p-1 text-indigo-700 hover:bg-indigo-100 dark:text-indigo-300"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="text-sm font-bold text-indigo-700 dark:text-indigo-200">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQty(item, 1)}
                              className="rounded-lg p-1 text-indigo-700 hover:bg-indigo-100 dark:text-indigo-300"
                              aria-label="Increase quantity"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <ShoppingBag className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              Your Cart ({cartLines.reduce((acc, l) => acc + l.quantity, 0)})
            </h2>

            {cartLines.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                Add items from the menu to pre-order for pickup.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {cartLines.map(({ item, quantity, subtotal }) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                          {item.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          ₹{item.price} × {quantity}
                        </p>
                      </div>
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        ₹{subtotal}
                      </span>
                    </div>
                  ))}
                </div>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Pickup Time Slot
                  </span>
                  <select
                    value={effectiveSlot}
                    onChange={(e) => setPickupSlot(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {(menuQuery.data?.pickupSlots ?? []).map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Kitchen Note (optional)
                  </span>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Less spicy, no onions..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </label>

                <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                  Payment method: <strong>Pay at Counter</strong>
                </div>

                <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-900 dark:border-slate-800 dark:text-white">
                  <span>Total</span>
                  <span>₹{cartTotal}</span>
                </div>

                <button
                  type="button"
                  disabled={placeOrderMutation.isPending}
                  onClick={() => placeOrderMutation.mutate()}
                  className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {placeOrderMutation.isPending ? 'Placing Order...' : 'Place Pre-Order'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-4">
          {myOrdersQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading your orders...
            </div>
          ) : (myOrdersQuery.data?.length ?? 0) === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              You have not placed any canteen orders yet.
            </div>
          ) : (
            myOrdersQuery.data!.map((order) => (
              <div
                key={order.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-slate-900 dark:text-white">
                        {order.orderNumber}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ORDER_STATUS_STYLES[order.status]}`}
                      >
                        {order.status}
                      </span>
                    </div>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      Slot: {order.pickupSlot} • Placed {new Date(order.placedAt).toLocaleString()}{' '}
                      • {order.paymentStatus}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-indigo-600 dark:text-indigo-400">
                      ₹{order.totalAmount}
                    </span>
                    {order.status === 'PLACED' && (
                      <button
                        type="button"
                        onClick={() => cancelOrderMutation.mutate(order.id)}
                        className="rounded-xl border border-rose-300 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReorderTarget(order)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Re-order
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {order.items.map((line) => (
                    <span
                      key={line.id}
                      className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      {line.quantity}× {line.itemName} (₹{line.subtotal})
                    </span>
                  ))}
                </div>
                {order.notes && <p className="mt-2 text-xs text-slate-500">Note: {order.notes}</p>}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'queue' && isStaff && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Today&apos;s Live Order Queue
            </h2>
            <select
              value={queueFilter}
              onChange={(e) => setQueueFilter(e.target.value as CanteenOrderStatus | '')}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Statuses</option>
              <option value="PLACED">Placed</option>
              <option value="PREPARING">Preparing</option>
              <option value="READY">Ready</option>
              <option value="COLLECTED">Collected</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>

          {queueQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading order queue...
            </div>
          ) : (queueQuery.data?.length ?? 0) === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No orders in this queue filter for today.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {queueQuery.data!.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-slate-900 dark:text-white">
                        {order.orderNumber}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ORDER_STATUS_STYLES[order.status]}`}
                      >
                        {order.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {order.student?.name ?? 'Student'} • Slot: <strong>{order.pickupSlot}</strong>{' '}
                      • ₹{order.totalAmount} ({order.paymentStatus})
                    </p>
                    <ul className="mt-3 space-y-1 text-sm text-slate-700 dark:text-slate-200">
                      {order.items.map((l) => (
                        <li key={l.id}>
                          {l.quantity}× {l.itemName}
                        </li>
                      ))}
                    </ul>
                    {order.notes && (
                      <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                        Note: {order.notes}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    {order.status === 'PLACED' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            statusMutation.mutate({ id: order.id, status: 'PREPARING' })
                          }
                          className="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                        >
                          Start Preparing
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            statusMutation.mutate({ id: order.id, status: 'CANCELLED' })
                          }
                          className="rounded-xl border border-rose-300 px-3 py-1.5 text-xs font-medium text-rose-700 dark:border-rose-900 dark:text-rose-300"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                    {order.status === 'PREPARING' && (
                      <>
                        <button
                          type="button"
                          onClick={() => statusMutation.mutate({ id: order.id, status: 'READY' })}
                          className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          Mark Ready
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            statusMutation.mutate({ id: order.id, status: 'CANCELLED' })
                          }
                          className="rounded-xl border border-rose-300 px-3 py-1.5 text-xs font-medium text-rose-700 dark:border-rose-900 dark:text-rose-300"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                    {order.status === 'READY' && (
                      <button
                        type="button"
                        onClick={() => statusMutation.mutate({ id: order.id, status: 'COLLECTED' })}
                        className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                      >
                        Mark Collected &amp; Paid
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'manage' && isStaff && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Menu Categories
              </h2>
              <button
                type="button"
                onClick={() => setCategoryModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Category
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(menuQuery.data?.categories ?? []).map((cat) => (
                <div
                  key={cat.id}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <span>{cat.name}</span>
                  <button
                    type="button"
                    onClick={() => deleteCategoryMutation.mutate(cat.id)}
                    className="text-slate-400 hover:text-rose-600"
                    title="Delete empty category"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <DataTable
            columns={[
              {
                key: 'name',
                header: 'Item',
                render: (i) => (
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{i.name}</p>
                    <p className="text-xs text-slate-500">
                      {i.category.name} • {i.isVeg ? 'Veg' : 'Non-Veg'}
                    </p>
                  </div>
                ),
              },
              {
                key: 'price',
                header: 'Price',
                render: (i) => <span className="font-semibold">₹{i.price}</span>,
              },
              {
                key: 'stock',
                header: 'Daily Stock',
                render: (i) =>
                  i.dailyStockLimit !== null ? (
                    <span className="text-xs">
                      {i.remainingStock} / {i.dailyStockLimit} left ({i.orderedToday} ordered)
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">Unlimited</span>
                  ),
              },
              {
                key: 'available',
                header: 'Status',
                render: (i) => (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      i.rawIsAvailable
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    }`}
                  >
                    {i.rawIsAvailable ? 'Available' : 'Disabled'}
                  </span>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (i) => (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(i);
                        setItemModalOpen(true);
                      }}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Edit item"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingItem(i)}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                      title="Delete / Disable"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ),
              },
            ]}
            data={menuQuery.data?.items ?? []}
            rowKey={(i) => i.id}
            emptyMessage="No menu items yet."
            toolbar={
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  Menu Items
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setItemModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Menu Item
                </button>
              </div>
            }
          />
        </div>
      )}

      {tab === 'summary' && isStaff && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Daily Sales Summary
              </h2>
            </div>
            <input
              type="date"
              value={summaryDate}
              onChange={(e) => setSummaryDate(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {summaryQuery.data && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <SummaryCard label="Total Orders" value={String(summaryQuery.data.totalOrders)} />
                <SummaryCard label="Total Revenue" value={`₹${summaryQuery.data.totalRevenue}`} />
                <SummaryCard
                  label="Avg Order Value"
                  value={`₹${summaryQuery.data.averageOrderValue}`}
                />
                <SummaryCard
                  label="Cancelled Orders"
                  value={String(summaryQuery.data.cancelledOrders)}
                />
              </div>

              <DataTable
                columns={[
                  { key: 'name', header: 'Item', render: (r) => r.itemName },
                  { key: 'qty', header: 'Quantity Sold', render: (r) => r.quantitySold },
                  { key: 'rev', header: 'Revenue', render: (r) => `₹${r.revenue}` },
                ]}
                data={summaryQuery.data.topItems}
                rowKey={(r) => r.menuItemId}
                emptyMessage="No sales recorded for this date."
                toolbar={
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    Top Selling Items ({summaryQuery.data.date})
                  </span>
                }
              />
            </>
          )}
        </div>
      )}

      {reorderTarget && menuQuery.data && (
        <ReorderModal
          order={reorderTarget}
          pickupSlots={menuQuery.data.pickupSlots}
          onClose={() => setReorderTarget(null)}
          onOrdered={(newOrder) => {
            setReorderTarget(null);
            setToast({
              type: 'success',
              message: `Re-order ${newOrder.orderNumber} placed for ${newOrder.pickupSlot}!`,
            });
            void queryClient.invalidateQueries({ queryKey: ['canteen'] });
          }}
        />
      )}

      {categoryModalOpen && (
        <CategoryModal
          onClose={() => setCategoryModalOpen(false)}
          onSaved={() => {
            setCategoryModalOpen(false);
            setToast({ type: 'success', message: 'Category created.' });
            void queryClient.invalidateQueries({ queryKey: ['canteen'] });
          }}
        />
      )}

      {itemModalOpen && menuQuery.data && (
        <MenuItemModal
          categories={menuQuery.data.categories}
          initial={editingItem ?? undefined}
          onClose={() => {
            setItemModalOpen(false);
            setEditingItem(null);
          }}
          onSaved={() => {
            setItemModalOpen(false);
            setEditingItem(null);
            setToast({ type: 'success', message: 'Menu item saved.' });
            void queryClient.invalidateQueries({ queryKey: ['canteen'] });
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deletingItem)}
        title="Remove Menu Item"
        description={`Remove "${deletingItem?.name ?? ''}"? Items with past orders will be disabled instead to preserve order history.`}
        confirmLabel="Remove"
        isLoading={deleteItemMutation.isPending}
        onCancel={() => setDeletingItem(null)}
        onConfirm={() => {
          if (deletingItem) deleteItemMutation.mutate(deletingItem.id);
        }}
      />
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{value}</p>
    </div>
  );
}

function ReorderModal({
  order,
  pickupSlots,
  onClose,
  onOrdered,
}: {
  order: CanteenOrder;
  pickupSlots: string[];
  onClose: () => void;
  onOrdered: (newOrder: CanteenOrder) => void;
}) {
  const [pickupSlot, setPickupSlot] = useState(pickupSlots[0] ?? order.pickupSlot);
  const [notes, setNotes] = useState(order.notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      reorderCanteenOrder(order.id, {
        pickupSlot,
        notes: notes.trim() || undefined,
      }),
    onSuccess: onOrdered,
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
      title={`Re-order ${order.orderNumber}`}
      subtitle="Select a pickup slot to repeat this order."
      errorMessage={error}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          {order.items.map((i) => `${i.quantity}× ${i.itemName}`).join(', ')}
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Pickup Slot
          </span>
          <select
            value={pickupSlot}
            onChange={(e) => setPickupSlot(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {pickupSlots.map((slot) => (
              <option key={slot} value={slot}>
                {slot}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Note (optional)
          </span>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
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
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            {mutation.isPending ? 'Placing...' : 'Place Re-order'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}

function CategoryModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState('1');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      createCanteenCategory({
        name,
        description: description.trim() || undefined,
        sortOrder: Number(sortOrder) || 0,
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
    <FormModal open title="Add Menu Category" errorMessage={error} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Category Name
          </span>
          <input
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Description (optional)
          </span>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Display Order
          </span>
          <input
            type="number"
            min={0}
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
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
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
          >
            Create Category
          </button>
        </div>
      </form>
    </FormModal>
  );
}

function MenuItemModal({
  categories,
  initial,
  onClose,
  onSaved,
}: {
  categories: CanteenCategory[];
  initial?: CanteenMenuItem;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? categories[0]?.id ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [price, setPrice] = useState(initial ? String(initial.price) : '50');
  const [dailyStockLimit, setDailyStockLimit] = useState(
    initial?.dailyStockLimit !== null && initial?.dailyStockLimit !== undefined
      ? String(initial.dailyStockLimit)
      : '',
  );
  const [isVeg, setIsVeg] = useState(initial?.isVeg ?? true);
  const [isAvailable, setIsAvailable] = useState(initial?.rawIsAvailable ?? true);
  const [photo, setPhoto] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      initial
        ? updateCanteenMenuItem(initial.id, {
            categoryId,
            name,
            description: description.trim() || null,
            price: Number(price),
            isVeg,
            isAvailable,
            dailyStockLimit: dailyStockLimit === '' ? null : Number(dailyStockLimit),
            photo,
          })
        : createCanteenMenuItem({
            categoryId,
            name,
            description: description.trim() || undefined,
            price: Number(price),
            isVeg,
            isAvailable,
            dailyStockLimit: dailyStockLimit === '' ? null : Number(dailyStockLimit),
            photo,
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
    <FormModal
      open
      title={initial ? 'Edit Menu Item' : 'Add Menu Item'}
      errorMessage={error}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Category
          </span>
          <select
            required
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Item Name
          </span>
          <input
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Price (₹)
            </span>
            <input
              type="number"
              step="0.5"
              min="1"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Daily Stock Limit (blank = unlimited)
            </span>
            <input
              type="number"
              min="0"
              value={dailyStockLimit}
              onChange={(e) => setDailyStockLimit(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Description (optional)
          </span>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <div className="flex flex-wrap gap-6">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={isVeg}
              onChange={(e) => setIsVeg(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Vegetarian
          </label>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={isAvailable}
              onChange={(e) => setIsAvailable(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Available for ordering
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Dish Photo (optional PNG/JPG/WebP)
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
            className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
        </label>

        <div className="flex justify-end gap-2 pt-2">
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
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            {mutation.isPending ? 'Saving...' : 'Save Item'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}
