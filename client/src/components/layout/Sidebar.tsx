import { Link, NavLink } from 'react-router-dom';
import {
  Award,
  Bell,
  BookOpen,
  Briefcase,
  CalendarDays,
  CalendarRange,
  Car,
  ClipboardCheck,
  CreditCard,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HeartHandshake,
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
  UserCircle,
  Users,
  UtensilsCrossed,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

const baseNavItems = [
  { to: '/', label: 'Overview', icon: Home, end: true },
  { to: '/timetable', label: 'Timetable', icon: CalendarDays },
  { to: '/attendance', label: 'Attendance', icon: ClipboardCheck },
  { to: '/assignments', label: 'Assignments', icon: FileText },
  { to: '/exams', label: 'Exams & Results', icon: Award },
  { to: '/fees', label: 'Fee Payment', icon: CreditCard },
  { to: '/id-card', label: 'Digital ID', icon: IdCard },
  { to: '/notes', label: 'Notes', icon: BookOpen },
  { to: '/doubts', label: 'Doubts', icon: MessageSquare },
  { to: '/clubs', label: 'Clubs', icon: Users },
  { to: '/events', label: 'Events', icon: CalendarRange },
  { to: '/lostfound', label: 'Lost & Found', icon: PackageSearch },
  { to: '/canteen', label: 'Canteen', icon: UtensilsCrossed },
  { to: '/library', label: 'Library', icon: BookOpen },
  { to: '/hostel', label: 'Hostel', icon: Home },
  { to: '/placements', label: 'Placements', icon: Briefcase },
  { to: '/resumes', label: 'Resume Builder', icon: FileSpreadsheet },
  { to: '/interviews', label: 'Mock Interviews', icon: Video },
  { to: '/alumni', label: 'Alumni', icon: GraduationCap },
  { to: '/marketplace', label: 'Marketplace', icon: ShoppingBag },
  { to: '/carpool', label: 'Carpool', icon: Car },
  { to: '/feedback', label: 'Feedback', icon: MessageSquareWarning },
  { to: '/counselling', label: 'Counselling', icon: HeartHandshake },
  { to: '/map', label: 'Campus Map', icon: MapPin },
  { to: '/chat', label: 'Chat', icon: MessageCircle },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/profile', label: 'Profile', icon: UserCircle },
];

export default function Sidebar({ open, onClose, darkMode, onToggleDarkMode }: SidebarProps) {
  const { user } = useAuth();
  const navItems =
    user?.role === 'ADMIN'
      ? [...baseNavItems, { to: '/admin', label: 'Admin', icon: ShieldCheck }]
      : baseNavItems;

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
                Campusly
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Campus Super App</p>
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

        <nav className="flex-1 space-y-1 p-3">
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
                {item.label}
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
              Not signed in yet. Click here to sign in with your Campusly account.
            </Link>
          )}

          <button
            type="button"
            onClick={onToggleDarkMode}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            {darkMode ? 'Light mode' : 'Dark mode'}
          </button>
        </div>
      </aside>
    </>
  );
}
