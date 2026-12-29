import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Sidebar from './Sidebar';
import NotificationCenter from '../../features/notifications/NotificationCenter';
import LanguageSwitcher from '../ui/LanguageSwitcher';
import OfflineBanner from '../ui/OfflineBanner';
import FloatingChatWidget from '../../features/chatbot/components/FloatingChatWidget';
import CampusAlertBanner from '../../features/gate/CampusAlertBanner';

const THEME_KEY = 'campusly_theme';

export default function DashboardLayout() {
  const { t } = useTranslation('common');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => localStorage.getItem(THEME_KEY) === 'dark');

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem(THEME_KEY, 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem(THEME_KEY, 'light');
    }
  }, [darkMode]);

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/90 lg:px-8">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {t('workspaceTitle')}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitcher />
            <NotificationCenter />
          </div>
        </header>

        <OfflineBanner />
        <CampusAlertBanner />

        <main className="flex-1 p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
      <FloatingChatWidget />
    </div>
  );
}
