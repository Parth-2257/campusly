import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, Check, CheckCheck, ExternalLink, Settings, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  ALL_NOTIFICATION_TYPES,
  deleteNotification,
  fetchNotificationPreferences,
  fetchNotifications,
  fetchVapidPublicKey,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeWebPush,
  unsubscribeWebPush,
  updateNotificationPreferences,
} from './api';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function NotificationsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pushMessage, setPushMessage] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', 'page', page, unreadOnly],
    queryFn: () => fetchNotifications({ page, limit: 20, unreadOnly }),
    enabled: Boolean(user),
  });

  const { data: prefs } = useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: fetchNotificationPreferences,
    enabled: Boolean(user),
  });

  const { data: vapid } = useQuery({
    queryKey: ['notifications', 'vapid'],
    queryFn: fetchVapidPublicKey,
    enabled: Boolean(user),
  });

  const markReadMutation = useMutation({
    mutationFn: markNotificationRead,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteNotification,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const prefsMutation = useMutation({
    mutationFn: updateNotificationPreferences,
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ['notifications', 'preferences'] }),
  });

  async function handleToggleWebPush() {
    setPushMessage(null);
    if (!prefs) return;
    const nextEnabled = !prefs.pushEnabled;

    if (!nextEnabled) {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready.catch(() => null);
        const sub = await reg?.pushManager.getSubscription();
        if (sub) {
          await unsubscribeWebPush(sub.endpoint);
          await sub.unsubscribe();
        }
      }
      prefsMutation.mutate({ pushEnabled: false });
      setPushMessage('Web Push notifications disabled.');
      return;
    }

    if (!vapid?.enabled || !vapid.publicKey) {
      prefsMutation.mutate({ pushEnabled: true });
      setPushMessage(
        'Push preference saved. Server VAPID keys are not configured yet, so browser push delivery is inactive.',
      );
      return;
    }

    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      setPushMessage('Your browser does not support Web Push notifications.');
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      setPushMessage('Browser notification permission was denied.');
      return;
    }

    const registration = await navigator.serviceWorker.ready;
    const existing = await registration.pushManager.getSubscription();
    const subscription =
      existing ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapid.publicKey),
      }));

    await subscribeWebPush(subscription);
    prefsMutation.mutate({ pushEnabled: true });
    setPushMessage('Web Push notifications enabled on this device.');
  }

  function toggleType(typeKey: string) {
    if (!prefs) return;
    const disabled = new Set(prefs.disabledTypes);
    if (disabled.has(typeKey)) {
      disabled.delete(typeKey);
    } else {
      disabled.add(typeKey);
    }
    prefsMutation.mutate({ disabledTypes: Array.from(disabled) });
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Please sign in from the Profile page to view your notifications.
        </p>
      </div>
    );
  }

  const items = data?.items ?? [];
  const totalPages = data?.pagination.totalPages ?? 1;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Notifications</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Real-time alerts, unread updates, and notification preferences.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => {
                setUnreadOnly(false);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                !unreadOnly
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => {
                setUnreadOnly(true);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                unreadOnly
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Unread ({data?.unreadCount ?? 0})
            </button>
          </div>

          <button
            type="button"
            onClick={() => markAllMutation.mutate()}
            disabled={markAllMutation.isPending || (data?.unreadCount ?? 0) === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <CheckCheck className="h-4 w-4" />
            Mark all read
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Notifications Feed */}
        <div className="space-y-3 lg:col-span-2">
          {isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading notifications...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
              <Bell className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
                No notifications to show
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className={`flex items-start gap-4 rounded-2xl border p-4 transition-colors ${
                  item.read
                    ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                    : 'border-indigo-200 bg-indigo-50/40 dark:border-indigo-900/60 dark:bg-indigo-950/20'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {item.type}
                    </span>
                    <span className="text-xs text-slate-400">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                    {!item.read && (
                      <span className="h-2 w-2 rounded-full bg-indigo-600" aria-label="Unread" />
                    )}
                  </div>
                  <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{item.body}</p>
                  {item.link && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!item.read) markReadMutation.mutate(item.id);
                        navigate(item.link!);
                      }}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Open <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {!item.read && (
                    <button
                      type="button"
                      onClick={() => markReadMutation.mutate(item.id)}
                      className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                      title="Mark as read"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(item.id)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    title="Delete notification"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium disabled:opacity-50 dark:border-slate-800 dark:text-slate-200"
              >
                Previous
              </button>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium disabled:opacity-50 dark:border-slate-800 dark:text-slate-200"
              >
                Next
              </button>
            </div>
          )}
        </div>

        {/* Preferences Card */}
        <div className="h-fit rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
            <Settings className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Preferences</h2>
          </div>

          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Web Push Alerts
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Receive browser push notifications when offline
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleWebPush()}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  prefs?.pushEnabled
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                }`}
              >
                {prefs?.pushEnabled ? (
                  <>
                    <Bell className="h-3.5 w-3.5" /> On
                  </>
                ) : (
                  <>
                    <BellOff className="h-3.5 w-3.5" /> Off
                  </>
                )}
              </button>
            </div>

            {pushMessage && (
              <p className="rounded-xl bg-indigo-50 p-2.5 text-xs text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                {pushMessage}
              </p>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Notification Types
              </p>
              {ALL_NOTIFICATION_TYPES.map((t) => {
                const enabled = !(prefs?.disabledTypes ?? []).includes(t.key);
                return (
                  <label
                    key={t.key}
                    className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <span className="text-sm text-slate-700 dark:text-slate-200">{t.label}</span>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleType(t.key)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
