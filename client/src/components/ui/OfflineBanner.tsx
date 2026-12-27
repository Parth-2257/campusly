import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api';
import { formatLocaleDate } from '../../lib/i18n';
import {
  getLastSynced,
  listQueuedActions,
  removeQueuedAction,
  setLastSyncedNow,
} from '../../lib/offlineQueue';

export default function OfflineBanner() {
  const { t } = useTranslation('offline');
  const [online, setOnline] = useState(() => navigator.onLine);
  const [queuedCount, setQueuedCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);

  const refreshQueueCount = useCallback(async () => {
    const items = await listQueuedActions();
    setQueuedCount(items.length);
  }, []);

  const flushQueue = useCallback(async () => {
    if (!navigator.onLine) return;
    setSyncing(true);
    try {
      const items = await listQueuedActions();
      for (const item of items) {
        try {
          await api.request({ method: item.method, url: item.url, data: item.body });
          await removeQueuedAction(item.id);
        } catch {
          // Stop on first failure so order is preserved
          break;
        }
      }
      setLastSyncedNow();
      await refreshQueueCount();
    } finally {
      setSyncing(false);
    }
  }, [refreshQueueCount]);

  useEffect(() => {
    if (navigator.onLine) {
      setLastSyncedNow();
    }
    void refreshQueueCount();

    const handleOnline = () => {
      setOnline(true);
      void flushQueue();
    };
    const handleOffline = () => setOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const handleSwUpdate = () => setUpdateReady(true);
    window.addEventListener('campusly:sw-update', handleSwUpdate);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('campusly:sw-update', handleSwUpdate);
    };
  }, [flushQueue, refreshQueueCount]);

  const lastSynced = getLastSynced();

  return (
    <>
      {!online && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-100 lg:px-8">
          <div className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span className="font-medium">{t('banner')}</span>
            {lastSynced && (
              <span className="opacity-80">
                {t('lastSynced', {
                  time: formatLocaleDate(lastSynced, { dateStyle: 'short', timeStyle: 'short' }),
                })}
              </span>
            )}
          </div>
          {queuedCount > 0 && (
            <span className="rounded-full bg-amber-200/70 px-2 py-0.5 font-medium dark:bg-amber-900">
              {t('queuedCount', { count: queuedCount })}
            </span>
          )}
        </div>
      )}

      {online && queuedCount > 0 && (
        <div className="flex items-center justify-between border-b border-indigo-200 bg-indigo-50 px-4 py-2 text-xs text-indigo-900 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-100 lg:px-8">
          <span>{t('queuedCount', { count: queuedCount })}</span>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void flushQueue()}
            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {t('syncNow')}
          </button>
        </div>
      )}

      {updateReady && (
        <div className="flex items-center justify-between border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-100 lg:px-8">
          <span className="font-medium">{t('updateAvailable')}</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-emerald-600 px-2.5 py-1 font-medium text-white hover:bg-emerald-700"
          >
            {t('updateNow')}
          </button>
        </div>
      )}
    </>
  );
}
