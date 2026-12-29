import { Link, Navigate, Route, Routes } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  CalendarDays,
  CalendarRange,
  Car,
  ClipboardCheck,
  CreditCard,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HeartHandshake,
  IdCard,
  Library,
  MapPin,
  MessageCircle,
  MessageSquare,
  MessageSquareWarning,
  PackageSearch,
  ShieldCheck,
  ShoppingBag,
  UserCircle,
  Users,
  UtensilsCrossed,
  Video,
} from 'lucide-react';
import { useAuth } from './context/AuthContext';
import DashboardLayout from './components/layout/DashboardLayout';
import TimetablePage from './features/timetable/TimetablePage';
import AttendancePage from './features/attendance/AttendancePage';
import ProfilePage from './features/profile/ProfilePage';
import AdminPage from './features/admin/AdminPage';
import AssignmentsPage from './features/assignments/AssignmentsPage';
import MaterialsPage from './features/materials/MaterialsPage';
import CourseHubPage from './features/coursehub/CourseHubPage';
import AssignmentsDashboardWidget from './features/assignments/components/AssignmentsDashboardWidget';
import NotesPage from './features/notes/NotesPage';
import DoubtsPage from './features/doubts/DoubtsPage';
import ClubsPage from './features/clubs/ClubsPage';
import EventsPage from './features/events/EventsPage';
import EventsDashboardWidget from './features/events/components/EventsDashboardWidget';
import LostFoundPage from './features/lostfound/LostFoundPage';
import CanteenPage from './features/canteen/CanteenPage';
import LibraryPage from './features/library/LibraryPage';
import HostelPage from './features/hostel/HostelPage';
import OutpassPage from './features/outpass/OutpassPage';
import ParentConfirmPage from './features/outpass/ParentConfirmPage';
import HostelComplaintsPage from './features/hostelcomplaints/HostelComplaintsPage';
import MessPage from './features/mess/MessPage';
import PlacementsPage from './features/placements/PlacementsPage';
import ResumesPage from './features/resumes/ResumesPage';
import InterviewsPage from './features/interviews/InterviewsPage';
import AlumniPage from './features/alumni/AlumniPage';
import MarketplacePage from './features/marketplace/MarketplacePage';
import CarpoolPage from './features/carpool/CarpoolPage';
import FeedbackPage from './features/feedback/FeedbackPage';
import CounsellingPage from './features/counselling/CounsellingPage';
import CampusMapPage from './features/campusmap/CampusMapPage';
import ExamsPage from './features/exams/ExamsPage';
import FeesPage from './features/fees/FeesPage';
import IdCardPage from './features/idcard/IdCardPage';
import IdVerifyPage from './features/idcard/IdVerifyPage';
import ChatPage from './features/chat/ChatPage';
import NotificationsPage from './features/notifications/NotificationsPage';
import DashboardHomePage from './features/dashboard/DashboardHomePage';
import ChatbotPage from './features/chatbot/ChatbotPage';
import AnalyticsPage from './features/analytics/AnalyticsPage';
import ForumPage from './features/forum/ForumPage';
import StudyGroupsPage from './features/studygroups/StudyGroupsPage';
import PeerNotesPage from './features/peernotes/PeerNotesPage';
import SportsPage from './features/sports/SportsPage';
import TournamentsPage from './features/tournaments/TournamentsPage';
import GymPage from './features/gym/GymPage';
import HealthPage from './features/health/HealthPage';
import HealthVerifyPage from './features/health/HealthVerifyPage';
import TransportPage from './features/transport/TransportPage';
import VisitorsPage from './features/visitors/VisitorsPage';
import GatePage from './features/gate/GatePage';

function OverviewPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const canViewAnalytics = user?.role === 'ADMIN' || user?.role === 'TEACHER';

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Welcome to Campusly</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Jump straight into your academic workspace modules below.
        </p>
      </div>

      <AssignmentsDashboardWidget />
      <EventsDashboardWidget />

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
          to="/clubs"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <Users className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Campus Clubs
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Join student clubs, follow club announcements, and manage members as a club leader.
          </p>
        </Link>

        <Link
          to="/events"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <CalendarRange className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Events
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            List &amp; calendar views, seat capacity with auto-waitlist, CSV export, and check-ins.
          </p>
        </Link>

        <Link
          to="/lostfound"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <PackageSearch className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Lost &amp; Found
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Post items with up to 3 photos, send private in-app claim requests, and resolve matches.
          </p>
        </Link>

        <Link
          to="/canteen"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <UtensilsCrossed className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Canteen Pre-Order
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Browse the daily menu, reserve pickup slots, track live order status, and re-order.
          </p>
        </Link>

        <Link
          to="/placements"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <Briefcase className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Placements &amp; Internships
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Browse eligible job &amp; internship drives, track applications, save deadlines, and
            view placement stats.
          </p>
        </Link>

        <Link
          to="/resumes"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <FileSpreadsheet className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Resume Builder
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Build ATS-friendly resumes with 3 templates, live score tips, multiple versions, and PDF
            export.
          </p>
        </Link>

        <Link
          to="/interviews"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <Video className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Mock Interviews
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Book HR, Technical, Aptitude, and GD practice sessions with mentors and track feedback.
          </p>
        </Link>

        <Link
          to="/alumni"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <GraduationCap className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Alumni &amp; Mentorship
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Explore verified alumni profiles, request 1-on-1 mentorship, and browse referrals.
          </p>
        </Link>

        <Link
          to="/marketplace"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <ShoppingBag className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Marketplace
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Buy, sell, or give away textbooks, electronics, cycles, and essentials with wishlist and
            seller ratings.
          </p>
        </Link>

        <Link
          to="/carpool"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <Car className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Carpool &amp; Ride Sharing
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Find or post shared rides with live seat requests, women-only filters, and ratings.
          </p>
        </Link>

        <Link
          to="/feedback"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <MessageSquareWarning className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Anonymous Feedback
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Submit confidential complaints with tracking codes and anonymous course evaluations.
          </p>
        </Link>

        <Link
          to="/counselling"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <HeartHandshake className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Counselling &amp; Wellbeing
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Book confidential sessions, track your private mood check-ins, and access helplines.
          </p>
        </Link>

        <Link
          to="/map"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <MapPin className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Campus Map
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Interactive Leaflet map with departments, hostels, canteens, geolocation, and
            directions.
          </p>
        </Link>

        <Link
          to="/exams"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <Award className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Exams &amp; Results
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Clash-free exam schedule, marks entry, SGPA/CGPA, PDF marksheets, and re-evaluation.
          </p>
        </Link>

        <Link
          to="/fees"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <CreditCard className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Fee Payment
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            View dues, pay in test mode, download PDF receipts, and track collections.
          </p>
        </Link>

        <Link
          to="/id-card"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <IdCard className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Digital ID Card
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Offline-ready campus ID with signed QR verification, camera scanner, and PNG/PDF export.
          </p>
        </Link>

        <Link
          to="/library"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <Library className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Library
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Book catalogue search, reservations, waitlists, renewals, and librarian issue tracking.
          </p>
        </Link>

        <Link
          to="/hostel"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <Building2 className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Hostel
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Room allocations, mess menu, complaints, outpass approvals, and visitor logs.
          </p>
        </Link>

        <Link
          to="/chat"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <MessageCircle className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Real-Time Chat
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Direct messages, course chats, group rooms, typing indicators, and file sharing.
          </p>
        </Link>

        <Link
          to="/chatbot"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <Bot className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            AI Assistant
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Bilingual campus FAQ &amp; grounded academic assistant with conversation history.
          </p>
        </Link>

        {canViewAnalytics && (
          <Link
            to="/analytics"
            className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
          >
            <BarChart3 className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
            <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
              Analytics
            </h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Privacy-safe engagement, attendance, fee, placement, and campus insights with CSV
              export.
            </p>
          </Link>
        )}

        <Link
          to="/notifications"
          className="group rounded-2xl border border-slate-200 bg-white p-6 transition-all hover:border-indigo-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
        >
          <Bell className="h-8 w-8 text-indigo-600 dark:text-indigo-400" />
          <h2 className="mt-4 text-lg font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white">
            Notifications
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Alert center, per-module notification preferences, and Web Push subscriptions.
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

        {isAdmin && (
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
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/id-verify" element={<IdVerifyPage />} />
      <Route path="/health/verify" element={<HealthVerifyPage />} />
      <Route path="/outpass/parent-confirm" element={<ParentConfirmPage />} />
      <Route element={<DashboardLayout />}>
        <Route path="/" element={<DashboardHomePage />} />
        <Route path="/overview-directory" element={<OverviewPage />} />
        <Route path="/chatbot" element={<ChatbotPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/timetable" element={<TimetablePage />} />
        <Route path="/attendance" element={<AttendancePage />} />
        <Route path="/assignments" element={<AssignmentsPage />} />
        <Route path="/materials" element={<MaterialsPage />} />
        <Route path="/coursehub" element={<CourseHubPage />} />
        <Route path="/exams" element={<ExamsPage />} />
        <Route path="/fees" element={<FeesPage />} />
        <Route path="/id-card" element={<IdCardPage />} />
        <Route path="/notes" element={<NotesPage />} />
        <Route path="/doubts" element={<DoubtsPage />} />
        <Route path="/forum" element={<ForumPage />} />
        <Route path="/studygroups" element={<StudyGroupsPage />} />
        <Route path="/peernotes" element={<PeerNotesPage />} />
        <Route path="/clubs" element={<ClubsPage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/lostfound" element={<LostFoundPage />} />
        <Route path="/canteen" element={<CanteenPage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/hostel" element={<HostelPage />} />
        <Route path="/outpass" element={<OutpassPage />} />
        <Route path="/hostelcomplaints" element={<HostelComplaintsPage />} />
        <Route path="/mess" element={<MessPage />} />
        <Route path="/placements" element={<PlacementsPage />} />
        <Route path="/resumes" element={<ResumesPage />} />
        <Route path="/interviews" element={<InterviewsPage />} />
        <Route path="/alumni" element={<AlumniPage />} />
        <Route path="/marketplace" element={<MarketplacePage />} />
        <Route path="/carpool" element={<CarpoolPage />} />
        <Route path="/feedback" element={<FeedbackPage />} />
        <Route path="/counselling" element={<CounsellingPage />} />
        <Route path="/sports" element={<SportsPage />} />
        <Route path="/tournaments" element={<TournamentsPage />} />
        <Route path="/gym" element={<GymPage />} />
        <Route path="/health" element={<HealthPage />} />
        <Route path="/transport" element={<TransportPage />} />
        <Route path="/visitors" element={<VisitorsPage />} />
        <Route path="/gate" element={<GatePage />} />
        <Route path="/map" element={<CampusMapPage />} />
        <Route path="/chat" element={<ChatPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
