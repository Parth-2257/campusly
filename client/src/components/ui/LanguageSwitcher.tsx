import { useQueryClient } from '@tanstack/react-query';
import { Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import {
  DASHBOARD_PREFS_PREFIX,
  savePreferences,
  type UserPreferences,
  writeDashboardCache,
} from '../../features/dashboard/api';
import { LANGUAGE_STORAGE_KEY } from '../../lib/i18n';

export default function LanguageSwitcher() {
  const { i18n, t } = useTranslation('common');
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const currentLang = i18n.language?.startsWith('hi') ? 'hi' : 'en';

  const handleToggle = async (next: 'en' | 'hi') => {
    if (next === currentLang) return;
    localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    void queryClient.cancelQueries({ queryKey: ['dashboard', 'preferences'] });
    queryClient.setQueryData<UserPreferences | undefined>(['dashboard', 'preferences'], (prev) => {
      const updated = prev ? { ...prev, preferredLanguage: next } : prev;
      if (updated && user?.id) {
        writeDashboardCache(DASHBOARD_PREFS_PREFIX, user.id, updated);
      }
      return updated;
    });
    await i18n.changeLanguage(next);
    if (user) {
      try {
        const saved = await savePreferences({ preferredLanguage: next });
        writeDashboardCache(DASHBOARD_PREFS_PREFIX, user.id, saved);
        queryClient.setQueryData(['dashboard', 'preferences'], saved);
      } catch {
        // Non-blocking sync when offline
      }
    }
  };

  return (
    <div
      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800"
      role="group"
      aria-label={t('language')}
    >
      <Globe className="ml-1.5 h-3.5 w-3.5 text-slate-400" />
      <button
        type="button"
        onClick={() => void handleToggle('en')}
        className={`rounded-lg px-2 py-1 font-medium transition-colors ${
          currentLang === 'en'
            ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-900 dark:text-indigo-300'
            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => void handleToggle('hi')}
        className={`rounded-lg px-2 py-1 font-medium transition-colors ${
          currentLang === 'hi'
            ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-900 dark:text-indigo-300'
            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
        }`}
      >
        हिन्दी
      </button>
    </div>
  );
}
