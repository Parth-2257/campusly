import { Link, Navigate, Route, Routes } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  FileText,
  MessageSquare,
  ShieldCheck,
  UserCircle,
} from 'lucide-react';
import DashboardLayout from './components/layout/DashboardLayout';
import TimetablePage from './features/timetable/TimetablePage';
import AttendancePage from './features/attendance/AttendancePage';
import ProfilePage from './features/profile/ProfilePage';
import AdminPage from './features/admin/AdminPage';
import AssignmentsPage from './features/assignments/AssignmentsPage';
import AssignmentsDashboardWidget from './features/assignments/components/AssignmentsDashboardWidget';
import NotesPage from './features/notes/NotesPage';
import DoubtsPage from './features/doubts/DoubtsPage';

function OverviewPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Welcome to Campusly</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Jump straight into your academic workspace modules below.
        </p>
      </div>

      <AssignmentsDashboardWidget />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link
          to="/timetable"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <CalendarDays className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Timetable
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Weekly schedule grid, Today&apos;s current/next class, filters, and conflict-free admin
            management.
          </p>
        </Link>

        <Link
          to="/attendance"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <ClipboardCheck className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Attendance
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Live QR/code sessions, Socket.IO roster updates, student &lt;75% warnings, and CSV
            reports.
          </p>
        </Link>

        <Link
          to="/assignments"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <FileText className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Assignments
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Deadlines, file/text submissions, late policy enforcement, grading, and feedback.
          </p>
        </Link>

        <Link
          to="/notes"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <BookOpen className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Notes Sharing
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Upload PDF/DOCX/PPT/image notes, filter by course or tag, rate, and bookmark.
          </p>
        </Link>

        <Link
          to="/doubts"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <MessageSquare className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Doubt Forum
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Course Q&amp;A with voting, threaded comments, teacher verification, and live alerts.
          </p>
        </Link>

        <Link
          to="/profile"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <UserCircle className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Profile &amp; Directory
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Edit your profile, role-specific academic details, security settings, and campus
            directory.
          </p>
        </Link>

        <Link
          to="/admin"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <ShieldCheck className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Admin Panel
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            User management, bulk CSV import, departments, courses, enrollments, and audit logs.
          </p>
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<DashboardLayout />}>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/timetable" element={<TimetablePage />} />
        <Route path="/attendance" element={<AttendancePage />} />
        <Route path="/assignments" element={<AssignmentsPage />} />
        <Route path="/notes" element={<NotesPage />} />
        <Route path="/doubts" element={<DoubtsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
