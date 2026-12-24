import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Bell,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Plus,
  Star,
  Trash2,
  Video,
} from 'lucide-react';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import DataTable, { type DataTableColumn } from '../../../components/ui/DataTable';
import FormModal from '../../../components/ui/FormModal';
import { extractApiErrorMessage } from '../../../lib/api';
import {
  createInterviewSlot,
  deleteInterviewSlot,
  fetchMentorDashboard,
  sendInterviewReminders,
  submitInterviewFeedback,
  updateInterviewBooking,
  type InterviewBooking,
  type InterviewSlot,
  type InterviewTopic,
} from '../api';

const TOPIC_LABELS: Record<InterviewTopic, string> = {
  HR: 'HR',
  TECHNICAL: 'Technical',
  APTITUDE: 'Aptitude',
  GROUP_DISCUSSION: 'Group Discussion',
};

const ALL_TOPICS: InterviewTopic[] = ['TECHNICAL', 'HR', 'APTITUDE', 'GROUP_DISCUSSION'];

interface MentorDashboardTabProps {
  canSendReminders: boolean;
  cutoffHours: number;
  onCancelBooking: (booking: InterviewBooking) => void;
}

export default function MentorDashboardTab({
  canSendReminders,
  cutoffHours,
  onCancelBooking,
}: MentorDashboardTabProps) {
  const queryClient = useQueryClient();
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [sessionModalTarget, setSessionModalTarget] = useState<InterviewBooking | null>(null);
  const [feedbackTarget, setFeedbackTarget] = useState<InterviewBooking | null>(null);
  const [deleteSlotTarget, setDeleteSlotTarget] = useState<InterviewSlot | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  // Create Slot form state
  const [slotStartLocal, setSlotStartLocal] = useState('');
  const [slotDurationMin, setSlotDurationMin] = useState(45);
  const [slotTopics, setSlotTopics] = useState<InterviewTopic[]>(['TECHNICAL']);
  const [slotTitle, setSlotTitle] = useState('');
  const [slotNotes, setSlotNotes] = useState('');
  const [slotLink, setSlotLink] = useState('');
  const [slotError, setSlotError] = useState<string | null>(null);

  // Update Session form state
  const [editLink, setEditLink] = useState('');
  const [editStatus, setEditStatus] = useState<'BOOKED' | 'COMPLETED' | 'NO_SHOW'>('BOOKED');
  const [sessionError, setSessionError] = useState<string | null>(null);

  // Feedback form state
  const [commScore, setCommScore] = useState(4);
  const [techScore, setTechScore] = useState(4);
  const [confScore, setConfScore] = useState(4);
  const [strengths, setStrengths] = useState('');
  const [improvements, setImprovements] = useState('');
  const [comments, setComments] = useState('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const { data: dashboard, isLoading } = useQuery({
    queryKey: ['interviews', 'mentor-dashboard'],
    queryFn: fetchMentorDashboard,
  });

  const createSlotMutation = useMutation({
    mutationFn: createInterviewSlot,
    onSuccess: () => {
      setSlotModalOpen(false);
      setSlotStartLocal('');
      setSlotTitle('');
      setSlotNotes('');
      setSlotLink('');
      setSlotError(null);
      setBannerMessage('Availability slot published.');
      void queryClient.invalidateQueries({ queryKey: ['interviews'] });
    },
    onError: (err) => setSlotError(extractApiErrorMessage(err)),
  });

  const deleteSlotMutation = useMutation({
    mutationFn: deleteInterviewSlot,
    onSuccess: () => {
      setDeleteSlotTarget(null);
      setBannerMessage('Open slot cancelled.');
      void queryClient.invalidateQueries({ queryKey: ['interviews'] });
    },
  });

  const updateSessionMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { meetingLink?: string | null; status?: 'BOOKED' | 'COMPLETED' | 'NO_SHOW' };
    }) => updateInterviewBooking(id, payload),
    onSuccess: () => {
      setSessionModalTarget(null);
      setSessionError(null);
      setBannerMessage('Session details updated.');
      void queryClient.invalidateQueries({ queryKey: ['interviews'] });
    },
    onError: (err) => setSessionError(extractApiErrorMessage(err)),
  });

  const feedbackMutation = useMutation({
    mutationFn: ({
      bookingId,
      payload,
    }: {
      bookingId: string;
      payload: {
        communication: number;
        technical: number;
        confidence: number;
        strengths?: string | null;
        improvements?: string | null;
        comments: string;
      };
    }) => submitInterviewFeedback(bookingId, payload),
    onSuccess: () => {
      setFeedbackTarget(null);
      setStrengths('');
      setImprovements('');
      setComments('');
      setFeedbackError(null);
      setBannerMessage('Feedback submitted and shared with the student.');
      void queryClient.invalidateQueries({ queryKey: ['interviews'] });
    },
    onError: (err) => setFeedbackError(extractApiErrorMessage(err)),
  });

  const remindersMutation = useMutation({
    mutationFn: sendInterviewReminders,
    onSuccess: (res) => {
      setBannerMessage(`Dispatched reminders for ${res.remindedCount} upcoming session(s).`);
    },
  });

  const toggleTopic = (topic: InterviewTopic) => {
    setSlotTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic],
    );
  };

  const handleCreateSlot = (e: FormEvent) => {
    e.preventDefault();
    setSlotError(null);
    if (!slotStartLocal) {
      setSlotError('Please select a start date and time.');
      return;
    }
    if (slotTopics.length === 0) {
      setSlotError('Select at least one interview topic.');
      return;
    }
    const start = new Date(slotStartLocal);
    const end = new Date(start.getTime() + slotDurationMin * 60 * 1000);
    createSlotMutation.mutate({
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      topics: slotTopics,
      title: slotTitle || null,
      notes: slotNotes || null,
      meetingLink: slotLink || null,
    });
  };

  const openSessionModal = (booking: InterviewBooking) => {
    setSessionModalTarget(booking);
    setEditLink(booking.meetingLink ?? '');
    setEditStatus(
      booking.status === 'COMPLETED' || booking.status === 'NO_SHOW' ? booking.status : 'BOOKED',
    );
    setSessionError(null);
  };

  const openFeedbackModal = (booking: InterviewBooking) => {
    setFeedbackTarget(booking);
    setCommScore(booking.feedback?.communication ?? 4);
    setTechScore(booking.feedback?.technical ?? 4);
    setConfScore(booking.feedback?.confidence ?? 4);
    setStrengths(booking.feedback?.strengths ?? '');
    setImprovements(booking.feedback?.improvements ?? '');
    setComments(booking.feedback?.comments ?? '');
    setFeedbackError(null);
  };

  const pastColumns: DataTableColumn<InterviewBooking>[] = [
    {
      key: 'student',
      header: 'Student',
      render: (b) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">{b.student?.name ?? '—'}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {b.student?.department?.code ?? 'N/A'}{' '}
            {b.student?.rollNumber ? `• ${b.student.rollNumber}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'topic',
      header: 'Topic',
      render: (b) => (
        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
          {TOPIC_LABELS[b.topic]}
        </span>
      ),
    },
    {
      key: 'when',
      header: 'Date & Time',
      render: (b) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {new Date(b.slot.startTime).toLocaleString('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (b) => (
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {b.status}
        </span>
      ),
    },
    {
      key: 'feedback',
      header: 'Feedback',
      render: (b) =>
        b.feedback ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <Star className="h-3.5 w-3.5 fill-current" />
            {b.feedback.overallScore}/5
          </span>
        ) : b.status === 'CANCELLED' ? (
          <span className="text-xs text-slate-400">Cancelled</span>
        ) : (
          <button
            type="button"
            onClick={() => openFeedbackModal(b)}
            className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300"
          >
            Add Feedback
          </button>
        ),
    },
  ];

  if (isLoading || !dashboard) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Loading mentor dashboard...
      </div>
    );
  }

  return (
    <div className="space-y-6">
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

      {/* Action bar & stats */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Mentor Console</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Publish availability slots, manage meeting links, and submit candidate feedback. Cut-off
            for changes is {cutoffHours}h before start time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canSendReminders && (
            <button
              type="button"
              disabled={remindersMutation.isPending}
              onClick={() => remindersMutation.mutate()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Bell className="h-4 w-4" />
              {remindersMutation.isPending ? 'Sending...' : 'Send Due Reminders'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setSlotModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            New Availability Slot
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Open Slots', value: dashboard.stats.openSlotsCount },
          { label: 'Upcoming Sessions', value: dashboard.stats.upcomingCount },
          { label: 'Completed', value: dashboard.stats.completedCount },
          { label: 'Feedback Pending', value: dashboard.stats.feedbackPendingCount },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Feedback Pending Queue */}
      {dashboard.feedbackPending.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 dark:border-amber-900/60 dark:bg-amber-950/20">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
            <AlertCircle className="h-4 w-4" />
            Feedback Pending ({dashboard.feedbackPending.length})
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {dashboard.feedbackPending.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3.5 dark:border-amber-900/40 dark:bg-slate-900"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                    {b.student?.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {TOPIC_LABELS[b.topic]} •{' '}
                    {new Date(b.slot.startTime).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openFeedbackModal(b)}
                  className="shrink-0 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                >
                  Submit Feedback
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Upcoming Sessions */}
      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          Upcoming Sessions ({dashboard.upcomingSessions.length})
        </h3>
        {dashboard.upcomingSessions.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            No upcoming mock interviews booked yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {dashboard.upcomingSessions.map((b) => (
              <div
                key={b.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {b.student?.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {b.student?.department?.code ?? 'Campus'}{' '}
                        {b.student?.rollNumber ? `• ${b.student.rollNumber}` : ''}
                      </p>
                    </div>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                      {TOPIC_LABELS[b.topic]}
                    </span>
                  </div>

                  <p className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <CalendarClock className="h-3.5 w-3.5 text-indigo-500" />
                    {new Date(b.slot.startTime).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}{' '}
                    –{' '}
                    {new Date(b.slot.endTime).toLocaleTimeString('en-IN', {
                      timeStyle: 'short',
                    })}
                  </p>

                  {b.studentNotes && (
                    <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                      Student note: {b.studentNotes}
                    </p>
                  )}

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
                      <span className="text-amber-600 dark:text-amber-400">
                        Meeting link not added yet
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => openSessionModal(b)}
                    className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Link / Status
                  </button>
                  <button
                    type="button"
                    onClick={() => openFeedbackModal(b)}
                    className="rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                  >
                    Grade & Complete
                  </button>
                  <button
                    type="button"
                    onClick={() => onCancelBooking(b)}
                    className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Open Slots */}
      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          My Open Availability Slots ({dashboard.openSlots.length})
        </h3>
        {dashboard.openSlots.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            No open future slots. Click &ldquo;New Availability Slot&rdquo; to publish one.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {dashboard.openSlots.map((slot) => (
              <div
                key={slot.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {slot.title || 'Mock Interview Slot'}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {new Date(slot.startTime).toLocaleString('en-IN', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}{' '}
                    –{' '}
                    {new Date(slot.endTime).toLocaleTimeString('en-IN', {
                      timeStyle: 'short',
                    })}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {slot.topics.map((t) => (
                      <span
                        key={t}
                        className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {TOPIC_LABELS[t]}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setDeleteSlotTarget(slot)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove Slot
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Past Sessions Table */}
      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">Past Sessions</h3>
        <DataTable
          columns={pastColumns}
          data={dashboard.pastSessions}
          rowKey={(b) => b.id}
          emptyMessage="No past sessions yet."
        />
      </div>

      {/* Create Slot Modal */}
      <FormModal
        open={slotModalOpen}
        title="Publish Availability Slot"
        subtitle="Students will be able to book this slot for any of your selected topics."
        errorMessage={slotError}
        onClose={() => setSlotModalOpen(false)}
      >
        <form onSubmit={handleCreateSlot} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Start Date &amp; Time
              </span>
              <input
                type="datetime-local"
                required
                value={slotStartLocal}
                onChange={(e) => setSlotStartLocal(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Duration
              </span>
              <select
                value={slotDurationMin}
                onChange={(e) => setSlotDurationMin(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>60 minutes</option>
                <option value={90}>90 minutes</option>
              </select>
            </label>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Topics Covered
            </span>
            <div className="flex flex-wrap gap-2">
              {ALL_TOPICS.map((topic) => {
                const active = slotTopics.includes(topic);
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => toggleTopic(topic)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    {TOPIC_LABELS[topic]}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Session Title (optional)
            </span>
            <input
              value={slotTitle}
              onChange={(e) => setSlotTitle(e.target.value)}
              placeholder="e.g., DSA & System Design Mock"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Google Meet / Zoom Link (optional, can add later)
            </span>
            <input
              type="url"
              value={slotLink}
              onChange={(e) => setSlotLink(e.target.value)}
              placeholder="https://meet.google.com/abc-defg-hij"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Preparation Notes (optional)
            </span>
            <textarea
              rows={2}
              value={slotNotes}
              onChange={(e) => setSlotNotes(e.target.value)}
              placeholder="Bring your latest resume and a quiet room."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSlotModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createSlotMutation.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {createSlotMutation.isPending ? 'Publishing...' : 'Publish Slot'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Update Meeting Link & Status Modal */}
      <FormModal
        open={Boolean(sessionModalTarget)}
        title="Update Session Details"
        subtitle={
          sessionModalTarget
            ? `${sessionModalTarget.student?.name} • ${TOPIC_LABELS[sessionModalTarget.topic]}`
            : undefined
        }
        errorMessage={sessionError}
        onClose={() => setSessionModalTarget(null)}
      >
        {sessionModalTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateSessionMutation.mutate({
                id: sessionModalTarget.id,
                payload: { meetingLink: editLink || null, status: editStatus },
              });
            }}
            className="space-y-4"
          >
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Meeting Link (Google Meet / Zoom)
              </span>
              <input
                type="url"
                value={editLink}
                onChange={(e) => setEditLink(e.target.value)}
                placeholder="https://meet.google.com/..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Session Status
              </span>
              <select
                value={editStatus}
                onChange={(e) =>
                  setEditStatus(e.target.value as 'BOOKED' | 'COMPLETED' | 'NO_SHOW')
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="BOOKED">Booked</option>
                <option value="COMPLETED">Completed</option>
                <option value="NO_SHOW">No-Show</option>
              </select>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSessionModalTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={updateSessionMutation.isPending}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                {updateSessionMutation.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </FormModal>

      {/* Submit Feedback Modal */}
      <FormModal
        open={Boolean(feedbackTarget)}
        title="Submit Interview Feedback"
        subtitle={
          feedbackTarget
            ? `${feedbackTarget.student?.name} • ${TOPIC_LABELS[feedbackTarget.topic]}`
            : undefined
        }
        errorMessage={feedbackError}
        onClose={() => setFeedbackTarget(null)}
      >
        {feedbackTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              feedbackMutation.mutate({
                bookingId: feedbackTarget.id,
                payload: {
                  communication: commScore,
                  technical: techScore,
                  confidence: confScore,
                  strengths: strengths || null,
                  improvements: improvements || null,
                  comments,
                },
              });
            }}
            className="space-y-4"
          >
            {[
              { label: 'Communication (1–5)', value: commScore, setter: setCommScore },
              { label: 'Technical Skills (1–5)', value: techScore, setter: setTechScore },
              { label: 'Confidence (1–5)', value: confScore, setter: setConfScore },
            ].map((metric) => (
              <div key={metric.label} className="flex items-center justify-between gap-4">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {metric.label}
                </span>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => metric.setter(n)}
                      className={`h-8 w-8 rounded-lg text-xs font-semibold transition-colors ${
                        metric.value >= n
                          ? 'bg-indigo-600 text-white'
                          : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            ))}

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Strengths (optional)
              </span>
              <input
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
                placeholder="Structured problem breakdown, clear edge-case thinking"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Areas to Improve (optional)
              </span>
              <input
                value={improvements}
                onChange={(e) => setImprovements(e.target.value)}
                placeholder="Time complexity analysis, pacing during behavioral answers"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Detailed Comments
              </span>
              <textarea
                required
                minLength={5}
                rows={3}
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                placeholder="Share actionable guidance for the student's next interview..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFeedbackTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={feedbackMutation.isPending}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {feedbackMutation.isPending ? 'Submitting...' : 'Submit Feedback'}
              </button>
            </div>
          </form>
        )}
      </FormModal>

      {/* Delete Slot Confirm */}
      <ConfirmDialog
        open={Boolean(deleteSlotTarget)}
        title="Remove Availability Slot?"
        description="This open slot will no longer be visible to students for booking."
        confirmLabel="Remove Slot"
        isLoading={deleteSlotMutation.isPending}
        errorMessage={
          deleteSlotMutation.error ? extractApiErrorMessage(deleteSlotMutation.error) : null
        }
        onCancel={() => setDeleteSlotTarget(null)}
        onConfirm={() => {
          if (deleteSlotTarget) deleteSlotMutation.mutate(deleteSlotTarget.id);
        }}
      />
    </div>
  );
}
