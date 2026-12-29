import { Link, NavLink } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  Bus,
  CalendarDays,
  CalendarRange,
  Car,
  ClipboardCheck,
  CreditCard,
  Dumbbell,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HeartHandshake,
  HeartPulse,
  Home,
  IdCard,
  MapPin,
  MessageCircle,
  MessageSquare,
  MessageSquareWarning,
  Moon,
  PackageSearch,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Trophy,
  UserCircle,
  Users,
  UtensilsCrossed,
  Video,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const baseNavItems = [
  { to: '/', labelKey: 'overview', icon: Home, end: true },
  { to: '/timetable', labelKey: 'timetable', icon: CalendarDays },
  { to: '/attendance', labelKey: 'attendance', icon: ClipboardCheck },
  { to: '/assignments', labelKey: 'assignments', icon: FileText },
  { to: '/materials', labelKey: 'materials', icon: BookOpen },
  { to: '/coursehub', labelKey: 'courseHub', icon: GraduationCap },
  { to: '/exams', labelKey: 'exams', icon: Award },
  { to: '/fees', labelKey: 'fees', icon: CreditCard },
  { to: '/id-card', labelKey: 'idCard', icon: IdCard },
  { to: '/notes', labelKey: 'notes', icon: BookOpen },
  { to: '/doubts', labelKey: 'doubts', icon: MessageSquare },
  { to: '/forum', labelKey: 'forum', icon: MessageSquare },
  { to: '/studygroups', labelKey: 'studyGroups', icon: Users },
  { to: '/peernotes', labelKey: 'peerNotes', icon: BookOpen },
  { to: '/clubs', labelKey: 'clubs', icon: Users },
  { to: '/events', labelKey: 'events', icon: CalendarRange },
  { to: '/lostfound', labelKey: 'lostFound', icon: PackageSearch },
  { to: '/canteen', labelKey: 'canteen', icon: UtensilsCrossed },
  { to: '/library', labelKey: 'library', icon: BookOpen },
  { to: '/hostel', labelKey: 'hostel', icon: Home },
  { to: '/outpass', labelKey: 'outpass', icon: ClipboardCheck },
  { to: '/hostelcomplaints', labelKey: 'hostelComplaints', icon: MessageSquareWarning },
  { to: '/mess', labelKey: 'mess', icon: UtensilsCrossed },
  { to: '/placements', labelKey: 'placements', icon: Briefcase },
  { to: '/resumes', labelKey: 'resumes', icon: FileSpreadsheet },
  { to: '/interviews', labelKey: 'interviews', icon: Video },
  { to: '/alumni', labelKey: 'alumni', icon: GraduationCap },
  { to: '/marketplace', labelKey: 'marketplace', icon: ShoppingBag },
  { to: '/carpool', labelKey: 'carpool', icon: Car },
  { to: '/feedback', labelKey: 'feedback', icon: MessageSquareWarning },
  { to: '/counselling', labelKey: 'counselling', icon: HeartHandshake },
  { to: '/sports', labelKey: 'sports', icon: Trophy },
  { to: '/tournaments', labelKey: 'tournaments', icon: Award },
  { to: '/gym', labelKey: 'gym', icon: Dumbbell },
  { to: '/health', labelKey: 'health', icon: HeartPulse },
  { to: '/transport', labelKey: 'transport', icon: Bus },
  { to: '/visitors', labelKey: 'visitors', icon: Users },
  { to: '/gate', labelKey: 'gate', icon: ShieldCheck },
  { to: '/map', labelKey: 'map', icon: MapPin },
  { to: '/chat', labelKey: 'chat', icon: MessageCircle },
  { to: '/chatbot', labelKey: 'chatbot', icon: Bot },
  { to: '/notifications', labelKey: 'notifications', icon: Bell },
  { to: '/profile', labelKey: 'profile', icon: UserCircle },
];

export default function Sidebar({ open, onClose, darkMode, onToggleDarkMode }: SidebarProps) {
  const { user } = useAuth();
  const { t } = useTranslation(['nav', 'common']);
  const navItems = [
    ...baseNavItems,
    ...(user?.role === 'ADMIN' || user?.role === 'TEACHER'
      ? [{ to: '/analytics', labelKey: 'analytics', icon: BarChart3 }]
      : []),
    ...(user?.role === 'ADMIN' ? [{ to: '/admin', labelKey: 'admin', icon: ShieldCheck }] : []),
  ];

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-xs lg:hidden"
          onClick={onClose}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900 lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white shadow-sm">
              C
            </div>
            <div>
              <p className="text-base font-semibold leading-tight text-slate-900 dark:text-white">
                {t('common:appName')}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('common:appSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {t(`nav:${item.labelKey}`)}
              </NavLink>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-200 p-4 dark:border-slate-800">
          {user ? (
            <Link
              to="/profile"
              onClick={onClose}
              className="block rounded-xl bg-slate-50 p-3 transition-colors hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800"
            >
              <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                {user.name}
              </p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {user.role} • {user.email}
              </p>
            </Link>
          ) : (
            <Link
              to="/profile"
              onClick={onClose}
              className="block rounded-xl bg-amber-50 p-3 text-xs text-amber-800 transition-colors hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/60"
            >
              {t('common:signInPrompt')}
            </Link>
          )}

          <button
            type="button"
            onClick={onToggleDarkMode}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {darkMode ? t('common:lightMode') : t('common:darkMode')}
          </button>
        </div>
      </aside>
    </>
  );
}
