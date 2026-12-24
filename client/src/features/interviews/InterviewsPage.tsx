import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Search,
  Sparkles,
  UserCheck,
  Video,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import FormModal from '../../components/ui/FormModal';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import {
  bookInterviewSlot,
  cancelInterviewBooking,
  fetchInterviewSlots,
  fetchInterviewsMeta,
  fetchMentors,
  fetchMyBookings,
  rescheduleInterviewBooking,
  type InterviewBooking,
  type InterviewBookingStatus,
  type InterviewSlot,
  type InterviewTopic,
  type MentorCard,
} from './api';
import FeedbackProgressTab from './components/FeedbackProgressTab';
import MentorDashboardTab from './components/MentorDashboardTab';

type TabKey = 'mentors' | 'bookings' | 'progress' | 'mentor';

const TOPIC_LABELS: Record<InterviewTopic, string> = {
  HR: 'HR',
  TECHNICAL: 'Technical',
  APTITUDE: 'Aptitude',
  GROUP_DISCUSSION: 'Group Discussion',
};

const BOOKING_STATUS_BADGES: Record<InterviewBookingStatus, string> = {
  BOOKED: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  COMPLETED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  CANCELLED: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  NO_SHOW: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
};

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export default function InterviewsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as TabKey | null) ?? 'mentors';
  const [tab, setTab] = useState<TabKey>(initialTab);

  // Filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState<InterviewTopic | ''>('');
  const [deptFilter, setDeptFilter] = useState('');

  // Modals
  const [bookTarget, setBookTarget] = useState<{
    mentor: MentorCard;
    slot: MentorCard['upcomingOpenSlots'][number];
  } | null>(null);
  const [bookTopic, setBookTopic] = useState<InterviewTopic>('TECHNICAL');
  const [bookNotes, setBookNotes] = useState('');
  const [bookError, setBookError] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<InterviewBooking | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const [rescheduleTarget, setRescheduleTarget] = useState<InterviewBooking | null>(null);
  const [rescheduleSlotId, setRescheduleSlotId] = useState('');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  useEffect(() => {
    const paramTab = searchParams.get('tab') as TabKey | null;
    if (paramTab && ['mentors', 'bookings', 'progress', 'mentor'].includes(paramTab)) {
      setTab(paramTab);
    }
  }, [searchParams]);

  const selectTab = (next: TabKey) => {
    setTab(next);
    setSearchParams(next === 'mentors' ? {} : { tab: next });
  };

  const { data: meta } = useQuery({
    queryKey: ['interviews', 'meta'],
    queryFn: fetchInterviewsMeta,
  });

  const { data: mentorsData, isLoading: mentorsLoading } = useQuery({
    queryKey: ['interviews', 'mentors', search, roleFilter, topicFilter, deptFilter],
    queryFn: () =>
      fetchMentors({
        search: search || undefined,
        role: roleFilter || undefined,
        topic: topicFilter || undefined,
        departmentId: deptFilter || undefined,
      }),
    enabled: tab === 'mentors',
  });

  const { data: myBookings = [], isLoading: bookingsLoading } = useQuery({
    queryKey: ['interviews', 'bookings', 'me'],
    queryFn: fetchMyBookings,
    enabled: tab === 'bookings',
  });

  const { data: openSlotsForReschedule } = useQuery({
    queryKey: ['interviews', 'slots', 'open-for-reschedule'],
    queryFn: () => fetchInterviewSlots({ status: 'OPEN', onlyUpcoming: true, limit: 50 }),
    enabled: Boolean(rescheduleTarget),
  });

  const bookMutation = useMutation({
    mutationFn: bookInterviewSlot,
    onSuccess: () => {
      setBookTarget(null);
      setBookNotes('');
      setBookError(null);
      setBannerMessage('Mock interview slot booked! Check My Bookings for details.');
      void queryClient.invalidateQueries({ queryKey: ['interviews'] });
    },
    onError: (err) => setBookError(extractApiErrorMessage(err)),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      cancelInterviewBooking(id, reason),
    onSuccess: () => {
      setCancelTarget(null);
      setCancelReason('');
      setBannerMessage('Interview booking cancelled.');
      void queryClient.invalidateQueries({ queryKey: ['interviews'] });
    },
  });

  const rescheduleMutation = useMutation({
    mutationFn: ({ id, newSlotId }: { id: string; newSlotId: string }) =>
      rescheduleInterviewBooking(id, { newSlotId }),
    onSuccess: () => {
      setRescheduleTarget(null);
      setRescheduleSlotId('');
      setRescheduleError(null);
      setBannerMessage('Interview booking rescheduled.');
      void queryClient.invalidateQueries({ queryKey: ['interviews'] });
    },
    onError: (err) => setRescheduleError(extractApiErrorMessage(err)),
  });

  const openBookModal = (mentor: MentorCard, slot: MentorCard['upcomingOpenSlots'][number]) => {
    setBookTarget({ mentor, slot });
    setBookTopic(slot.topics[0] ?? 'TECHNICAL');
    setBookNotes('');
    setBookError(null);
  };

  const handleBookSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!bookTarget) return;
    bookMutation.mutate({
      slotId: bookTarget.slot.id,
      topic: bookTopic,
      studentNotes: bookNotes || null,
    });
  };

  const isStudent = user?.role === 'STUDENT';
  const canSendReminders = user?.role === 'PLACEMENT_OFFICER' || user?.role === 'ADMIN';
  const availableRescheduleSlots: InterviewSlot[] = (openSlotsForReschedule?.items ?? []).filter(
    (s) => s.id !== rescheduleTarget?.slotId,
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Mock Interviews &amp; Mentor Booking
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Practice HR, Technical, Aptitude, and Group Discussion interviews with teachers,
            placement officers, and verified alumni.
          </p>
        </div>

        {meta && (
          <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            Cancel / reschedule cut-off: <strong>{meta.cutoffHours}h</strong> before start
          </div>
        )}
      </div>

      {user?.role === 'ALUMNI' && meta && !meta.isVerifiedAlumni && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Alumni verification required to host mock interviews</p>
            <p className="mt-0.5 text-xs">
              Complete your profile in the Alumni module and wait for admin verification to publish
              mentor availability slots.
            </p>
          </div>
        </div>
      )}

      {bannerMessage && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {bannerMessage}
          </span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-xs font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        <button
          type="button"
          onClick={() => selectTab('mentors')}
          className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'mentors'
              ? 'bg-indigo-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Browse Mentors &amp; Slots
        </button>

        {isStudent && (
          <>
            <button
              type="button"
              onClick={() => selectTab('bookings')}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                tab === 'bookings'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              My Bookings
            </button>
            <button
              type="button"
              onClick={() => selectTab('progress')}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                tab === 'progress'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              Feedback &amp; Progress
            </button>
          </>
        )}

        {meta?.canMentor && (
          <button
            type="button"
            onClick={() => selectTab('mentor')}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'mentor'
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Mentor Dashboard
          </button>
        )}
      </div>

      {/* Browse Mentors & Open Slots */}
      {tab === 'mentors' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search mentor, company, role..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">All Mentor Types</option>
              <option value="ALUMNI">Verified Alumni</option>
              <option value="TEACHER">Faculty / Teachers</option>
              <option value="PLACEMENT_OFFICER">Placement Officers</option>
              <option value="ADMIN">Admins</option>
            </select>

            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value as InterviewTopic | '')}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">All Interview Topics</option>
              {(meta?.topics ?? ['TECHNICAL', 'HR', 'APTITUDE', 'GROUP_DISCUSSION']).map((t) => (
                <option key={t} value={t}>
                  {TOPIC_LABELS[t]}
                </option>
              ))}
            </select>

            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">All Departments</option>
              {(meta?.departments ?? []).map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.code} — {dept.name}
                </option>
              ))}
            </select>
          </div>

          {mentorsLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading mentors...
            </div>
          ) : (mentorsData?.items ?? []).length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No mentors matched your current filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {(mentorsData?.items ?? []).map((mentor) => (
                <div
                  key={mentor.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-3">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-sm font-bold text-white">
                        {getInitials(mentor.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                            {mentor.name}
                          </h3>
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                            {mentor.role === 'ALUMNI' && <UserCheck className="h-3 w-3" />}
                            {mentor.role.replace('_', ' ')}
                          </span>
                        </div>

                        {mentor.alumniProfile ? (
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                            <Briefcase className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>
                              {mentor.alumniProfile.jobRole} @ {mentor.alumniProfile.company} (Class
                              of {mentor.alumniProfile.graduationYear})
                            </span>
                          </p>
                        ) : (
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {mentor.designation || 'Campus Mentor'}
                            {mentor.department ? ` • ${mentor.department.code}` : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    {mentor.bio && (
                      <p className="line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                        {mentor.bio}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                        {mentor.completedSessionsCount} completed sessions
                      </span>
                      {mentor.availableTopics.map((topic) => (
                        <span
                          key={topic}
                          className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {TOPIC_LABELS[topic]}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Open slots */}
                  <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Open Slots ({mentor.upcomingOpenSlots.length})
                    </p>
                    {mentor.upcomingOpenSlots.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No open slots posted yet. Check back soon.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {mentor.upcomingOpenSlots.map((slot) => (
                          <div
                            key={slot.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                                {new Date(slot.startTime).toLocaleString('en-IN', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })}{' '}
                                –{' '}
                                {new Date(slot.endTime).toLocaleTimeString('en-IN', {
                                  timeStyle: 'short',
                                })}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {slot.title ? `${slot.title} • ` : ''}
                                {slot.topics.map((t) => TOPIC_LABELS[t]).join(', ')}
                              </p>
                            </div>
                            {isStudent && (
                              <button
                                type="button"
                                onClick={() => openBookModal(mentor, slot)}
                                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                              >
                                Book Slot
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* My Bookings (Student) */}
      {tab === 'bookings' && isStudent && (
        <div className="space-y-4">
          {bookingsLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading your mock interview bookings...
            </div>
          ) : myBookings.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              You haven&apos;t booked any mock interviews yet. Browse mentors to book your first
              session!
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {myBookings.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                          {b.mentor?.name ?? 'Mentor'}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {b.mentor?.alumniProfile
                            ? `${b.mentor.alumniProfile.jobRole} @ ${b.mentor.alumniProfile.company}`
                            : b.mentor?.designation || b.mentor?.role}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${BOOKING_STATUS_BADGES[b.status]}`}
                      >
                        {b.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium dark:bg-slate-800">
                        {TOPIC_LABELS[b.topic]}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3.5 w-3.5 text-indigo-500" />
                        {new Date(b.slot.startTime).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>

                    {b.status === 'BOOKED' && (
                      <div className="flex items-center gap-2 text-xs">
                        <Video className="h-3.5 w-3.5 text-emerald-600" />
                        {b.meetingLink ? (
                          <a
                            href={b.meetingLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            Join Meeting Link
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            Mentor will attach Google Meet / Zoom link before session.
                          </span>
                        )}
                      </div>
                    )}

                    {b.cancelReason && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">
                        Cancel reason: {b.cancelReason}
                      </p>
                    )}

                    {b.feedback && (
                      <div className="rounded-xl bg-emerald-50/70 p-3 text-xs text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                        <p className="font-semibold">
                          Feedback Score: {b.feedback.overallScore}/5
                        </p>
                        <p className="mt-1 line-clamp-2">{b.feedback.comments}</p>
                      </div>
                    )}
                  </div>

                  {b.status === 'BOOKED' && (
                    <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleTarget(b);
                          setRescheduleSlotId('');
                          setRescheduleError(null);
                        }}
                        className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancelTarget(b)}
                        className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        Cancel Booking
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Feedback & Progress */}
      {tab === 'progress' && isStudent && <FeedbackProgressTab />}

      {/* Mentor Dashboard */}
      {tab === 'mentor' && meta?.canMentor && (
        <MentorDashboardTab
          canSendReminders={canSendReminders}
          cutoffHours={meta.cutoffHours}
          onCancelBooking={(b) => setCancelTarget(b)}
        />
      )}

      {/* Book Slot Modal */}
      <FormModal
        open={Boolean(bookTarget)}
        title="Confirm Mock Interview Booking"
        subtitle={
          bookTarget
            ? `${bookTarget.mentor.name} • ${new Date(bookTarget.slot.startTime).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`
            : undefined
        }
        errorMessage={bookError}
        onClose={() => setBookTarget(null)}
      >
        {bookTarget && (
          <form onSubmit={handleBookSubmit} className="space-y-4">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Interview Topic
              </span>
              <select
                value={bookTopic}
                onChange={(e) => setBookTopic(e.target.value as InterviewTopic)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                {bookTarget.slot.topics.map((t) => (
                  <option key={t} value={t}>
                    {TOPIC_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Focus Areas / Notes for Mentor (optional)
              </span>
              <textarea
                rows={3}
                value={bookNotes}
                onChange={(e) => setBookNotes(e.target.value)}
                placeholder="Target role, areas you want evaluated, or resume link..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBookTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={bookMutation.isPending}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {bookMutation.isPending ? 'Booking...' : 'Confirm Booking'}
              </button>
            </div>
          </form>
        )}
      </FormModal>

      {/* Reschedule Modal */}
      <FormModal
        open={Boolean(rescheduleTarget)}
        title="Reschedule Mock Interview"
        subtitle={`Changes are allowed up to ${meta?.cutoffHours ?? 2}h before the current session start time.`}
        errorMessage={rescheduleError}
        onClose={() => setRescheduleTarget(null)}
      >
        {rescheduleTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!rescheduleSlotId) {
                setRescheduleError('Please select a new slot.');
                return;
              }
              rescheduleMutation.mutate({
                id: rescheduleTarget.id,
                newSlotId: rescheduleSlotId,
              });
            }}
            className="space-y-4"
          >
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Choose New Open Slot
              </span>
              <select
                required
                value={rescheduleSlotId}
                onChange={(e) => setRescheduleSlotId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Select an available slot...</option>
                {availableRescheduleSlots
                  .filter((s) => s.topics.includes(rescheduleTarget.topic))
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.mentor?.name ?? 'Mentor'} —{' '}
                      {new Date(s.startTime).toLocaleString('en-IN', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </option>
                  ))}
              </select>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Keep Current Slot
              </button>
              <button
                type="submit"
                disabled={rescheduleMutation.isPending}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {rescheduleMutation.isPending ? 'Rescheduling...' : 'Confirm Reschedule'}
              </button>
            </div>
          </form>
        )}
      </FormModal>

      {/* Cancel Confirm */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Mock Interview?"
        description={`This will cancel the scheduled session (${cancelTarget ? TOPIC_LABELS[cancelTarget.topic] : ''}) and release the slot if it hasn't started yet.`}
        confirmLabel="Cancel Booking"
        isLoading={cancelMutation.isPending}
        errorMessage={cancelMutation.error ? extractApiErrorMessage(cancelMutation.error) : null}
        onCancel={() => {
          setCancelTarget(null);
          setCancelReason('');
        }}
        onConfirm={() => {
          if (cancelTarget) {
            cancelMutation.mutate({
              id: cancelTarget.id,
              reason: cancelReason || undefined,
            });
          }
        }}
      />
    </div>
  );
}
