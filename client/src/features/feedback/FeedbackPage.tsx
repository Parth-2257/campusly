import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Copy,
  EyeOff,
  Lock,
  MessageSquarePlus,
  Search,
  Star,
} from 'lucide-react';
import DataTable, { type DataTableColumn } from '../../components/ui/DataTable';
import FormModal from '../../components/ui/FormModal';
import ProtectedImage from '../../components/ui/ProtectedImage';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
  fetchCourseFeedbackSummary,
  fetchCourseSummaryList,
  fetchEvaluableCourses,
  fetchFeedbackAccess,
  fetchFeedbackList,
  fetchFeedbackReviewers,
  fetchFeedbackStats,
  fetchMyFeedback,
  submitCourseFeedback,
  submitFeedback,
  trackFeedback,
  updateFeedbackItem,
  type EvaluableCourse,
  type FeedbackCategory,
  type FeedbackRecord,
  type FeedbackStatus,
  type TrackedFeedback,
} from './feedback.api';

type TabKey = 'submit' | 'track' | 'courses' | 'review' | 'stats' | 'summaries';

const STATUS_BADGE: Record<FeedbackStatus, string> = {
  SUBMITTED: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  UNDER_REVIEW: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  RESOLVED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  REJECTED: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
};

function labelize(val: string) {
  return val
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function FeedbackPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>('submit');

  // Submit form state
  const [category, setCategory] = useState<FeedbackCategory>('ACADEMICS');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [photo, setPhoto] = useState<File | null>(null);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Track state
  const [trackInput, setTrackInput] = useState('');
  const [tracked, setTracked] = useState<TrackedFeedback | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  // Review queue filters
  const [filterCategory, setFilterCategory] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterSearch, setFilterSearch] = useState('');
  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [page, setPage] = useState(1);

  // Selected feedback for review modal
  const [selectedItem, setSelectedItem] = useState<FeedbackRecord | null>(null);
  const [nextStatus, setNextStatus] = useState<FeedbackStatus>('SUBMITTED');
  const [nextAssignee, setNextAssignee] = useState('');
  const [nextResponse, setNextResponse] = useState('');

  // Course feedback modal
  const [evalCourse, setEvalCourse] = useState<EvaluableCourse | null>(null);
  const [teachingRating, setTeachingRating] = useState(4);
  const [contentRating, setContentRating] = useState(4);
  const [communicationRating, setCommunicationRating] = useState(4);
  const [overallRating, setOverallRating] = useState(4);
  const [courseComment, setCourseComment] = useState('');
  const [selectedSummaryCourseId, setSelectedSummaryCourseId] = useState<string>('');

  const { data: access } = useQuery({
    queryKey: ['feedback-access'],
    queryFn: fetchFeedbackAccess,
    enabled: Boolean(user),
  });

  const { data: myNamed } = useQuery({
    queryKey: ['feedback-mine'],
    queryFn: fetchMyFeedback,
    enabled: Boolean(user) && tab === 'track',
  });

  const { data: reviewList, isLoading: loadingReview } = useQuery({
    queryKey: [
      'feedback-list',
      filterCategory,
      filterStatus,
      filterSearch,
      filterFrom,
      filterTo,
      page,
    ],
    queryFn: () =>
      fetchFeedbackList({
        category: filterCategory || undefined,
        status: filterStatus || undefined,
        search: filterSearch || undefined,
        from: filterFrom || undefined,
        to: filterTo || undefined,
        page,
        limit: 15,
      }),
    enabled: Boolean(access?.canReview) && tab === 'review',
  });

  const { data: reviewers = [] } = useQuery({
    queryKey: ['feedback-reviewers'],
    queryFn: fetchFeedbackReviewers,
    enabled: Boolean(access?.canReview) && tab === 'review',
  });

  const { data: stats } = useQuery({
    queryKey: ['feedback-stats'],
    queryFn: fetchFeedbackStats,
    enabled: Boolean(access?.isAdmin) && tab === 'stats',
  });

  const { data: evaluableData } = useQuery({
    queryKey: ['feedback-evaluable-courses'],
    queryFn: fetchEvaluableCourses,
    enabled: Boolean(user) && tab === 'courses',
  });

  const canViewSummaries = user?.role === 'TEACHER' || user?.role === 'ADMIN';
  const { data: summaryCourses = [] } = useQuery({
    queryKey: ['feedback-summary-courses'],
    queryFn: fetchCourseSummaryList,
    enabled: Boolean(canViewSummaries) && tab === 'summaries',
  });

  const { data: courseSummary } = useQuery({
    queryKey: ['feedback-course-summary', selectedSummaryCourseId],
    queryFn: () => fetchCourseFeedbackSummary(selectedSummaryCourseId),
    enabled: Boolean(selectedSummaryCourseId) && tab === 'summaries',
  });

  const submitMutation = useMutation({
    mutationFn: (fd: FormData) => submitFeedback(fd),
    onSuccess: (res) => {
      setSubmittedCode(res.trackingCode);
      setTitle('');
      setDescription('');
      setPhoto(null);
      setCopiedCode(false);
      void queryClient.invalidateQueries({ queryKey: ['feedback-mine'] });
      void queryClient.invalidateQueries({ queryKey: ['feedback-list'] });
      void queryClient.invalidateQueries({ queryKey: ['feedback-stats'] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: (payload: {
      id: string;
      status: FeedbackStatus;
      assignedToId: string | null;
      officialResponse: string | null;
    }) =>
      updateFeedbackItem(payload.id, {
        status: payload.status,
        assignedToId: payload.assignedToId,
        officialResponse: payload.officialResponse,
      }),
    onSuccess: () => {
      setSelectedItem(null);
      void queryClient.invalidateQueries({ queryKey: ['feedback-list'] });
      void queryClient.invalidateQueries({ queryKey: ['feedback-stats'] });
    },
  });

  const courseEvalMutation = useMutation({
    mutationFn: submitCourseFeedback,
    onSuccess: () => {
      setEvalCourse(null);
      setCourseComment('');
      void queryClient.invalidateQueries({ queryKey: ['feedback-evaluable-courses'] });
    },
  });

  const handleSubmitFeedback = (e: FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('category', category);
    fd.append('title', title);
    fd.append('description', description);
    fd.append('isAnonymous', String(isAnonymous));
    if (photo) fd.append('photo', photo);
    submitMutation.mutate(fd);
  };

  const handleTrack = async (e: FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTracked(null);
    try {
      const result = await trackFeedback(trackInput);
      setTracked(result);
    } catch (err) {
      setTrackError(extractApiErrorMessage(err, 'Could not find that tracking code'));
    }
  };

  const openReviewModal = (item: FeedbackRecord) => {
    setSelectedItem(item);
    setNextStatus(item.status);
    setNextAssignee(item.assignedToId ?? '');
    setNextResponse(item.officialResponse ?? '');
  };

  const reviewColumns: DataTableColumn<FeedbackRecord>[] = [
    {
      key: 'code',
      header: 'Code / Category',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
            {row.trackingCode}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
            {row.category === 'HARASSMENT' && <Lock className="h-3 w-3 text-rose-500" />}
            {labelize(row.category)}
          </p>
        </div>
      ),
    },
    {
      key: 'title',
      header: 'Submission',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">{row.title}</p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {row.isAnonymous ? (
              <span className="inline-flex items-center gap-1">
                <EyeOff className="h-3 w-3" /> Anonymous
              </span>
            ) : (
              (row.submitter?.name ?? 'Named user')
            )}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_BADGE[row.status]}`}
        >
          {labelize(row.status)}
        </span>
      ),
    },
    {
      key: 'assignee',
      header: 'Assigned To',
      render: (row) => row.assignedTo?.name ?? <span className="text-slate-400">Unassigned</span>,
    },
    {
      key: 'actions',
      header: 'Action',
      render: (row) => (
        <button
          type="button"
          onClick={() => openReviewModal(row)}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
        >
          Review
        </button>
      ),
    },
  ];

  const tabs: Array<{ key: TabKey; label: string; show: boolean }> = [
    { key: 'submit', label: 'Submit', show: true },
    { key: 'track', label: 'Track Status', show: true },
    { key: 'courses', label: 'Course Feedback', show: true },
    { key: 'review', label: 'Review Queue', show: Boolean(access?.canReview) },
    { key: 'stats', label: 'Analytics', show: Boolean(access?.isAdmin) },
    { key: 'summaries', label: 'Course Results', show: Boolean(canViewSummaries) },
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Anonymous Feedback &amp; Complaints
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Share concerns safely. Anonymous submissions never store your identity and return a
          private tracking code for status updates.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {tabs
          .filter((t) => t.show)
          .map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                tab === t.key
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {tab === 'submit' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleSubmitFeedback}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:col-span-2"
          >
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                New Feedback or Complaint
              </h2>
            </div>

            {submitMutation.isError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
                {extractApiErrorMessage(submitMutation.error)}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {FEEDBACK_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {labelize(c)}
                      {c === 'HARASSMENT' ? ' (Admin-only)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Optional photo
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Title
              </label>
              <input
                type="text"
                required
                minLength={5}
                maxLength={150}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Brief summary of the issue or suggestion"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Description
              </label>
              <textarea
                required
                minLength={15}
                maxLength={3000}
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what happened, where, and what improvement you suggest..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/70 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  Submit anonymously
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  When enabled, your user ID is never stored in the database, logs, or API
                  responses. Save the tracking code to check replies later.
                </p>
              </div>
            </label>

            <button
              type="submit"
              disabled={submitMutation.isPending}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitMutation.isPending ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </form>

          <div className="space-y-4">
            {submittedCode && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/40">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-5 w-5" />
                  <h3 className="font-semibold">Submission Recorded</h3>
                </div>
                <p className="mt-2 text-xs text-emerald-800 dark:text-emerald-200">
                  Save this random tracking code now. For anonymous reports, we cannot recover it
                  later.
                </p>
                <div className="mt-3 flex items-center justify-between rounded-xl bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 dark:bg-slate-900 dark:text-white">
                  <span>{submittedCode}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(submittedCode);
                      setCopiedCode(true);
                    }}
                    className="rounded-lg p-1 text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
                    title="Copy tracking code"
                  >
                    <Copy className="h-4 w-4" />
                  </button>
                </div>
                {copiedCode && (
                  <p className="mt-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                    Copied to clipboard!
                  </p>
                )}
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                <Lock className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                Privacy Guarantees
              </p>
              <ul className="mt-2 list-disc space-y-1.5 pl-4">
                <li>Harassment reports are visible strictly to system administrators.</li>
                <li>Anonymous submissions store a null submitter ID in PostgreSQL.</li>
                <li>Rate limits protect against spam without linking IDs to reports.</li>
                <li>Tracking codes can be checked anytime — even without logging in.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {tab === 'track' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleTrack(e)}
            className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                required
                value={trackInput}
                onChange={(e) => setTrackInput(e.target.value)}
                placeholder="Enter tracking code (e.g. CMP-ABCD-2345)"
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 font-mono text-sm uppercase dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Check Status
            </button>
          </form>

          {trackError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              {trackError}
            </div>
          )}

          {tracked && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {tracked.trackingCode} • {labelize(tracked.category)}
                  </p>
                  <h3 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                    {tracked.title}
                  </h3>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_BADGE[tracked.status]}`}
                >
                  {labelize(tracked.status)}
                </span>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                {tracked.description}
              </p>
              <div className="mt-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Official Response
                </p>
                <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">
                  {tracked.officialResponse || 'No official response yet. Please check back later.'}
                </p>
              </div>
            </div>
          )}

          {myNamed && myNamed.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                Your Named Submissions
              </h3>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {myNamed.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400">
                        {item.trackingCode}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[item.status]}`}
                      >
                        {labelize(item.status)}
                      </span>
                    </div>
                    <p className="mt-1 font-medium text-slate-900 dark:text-white">{item.title}</p>
                    {item.officialResponse && (
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                        Response: {item.officialResponse}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'courses' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-xs text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200">
            End-of-semester evaluations are completely anonymous. Your student ID is never stored
            with your ratings or comments — teachers see aggregated results only.
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(evaluableData?.courses ?? []).map((course) => (
              <div
                key={course.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {course.code} • {course.department.code}
                  </p>
                  <h3 className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {course.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Faculty: {course.teacher?.name ?? 'TBD'}
                  </p>
                </div>
                <div className="mt-4">
                  {course.alreadySubmitted ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Submitted for{' '}
                      {evaluableData?.semesterLabel}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEvalCourse(course);
                        setTeachingRating(4);
                        setContentRating(4);
                        setCommunicationRating(4);
                        setOverallRating(4);
                        setCourseComment('');
                      }}
                      className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      Submit Anonymous Evaluation
                    </button>
                  )}
                </div>
              </div>
            ))}
            {evaluableData && evaluableData.courses.length === 0 && (
              <p className="col-span-full rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                No enrolled courses available for evaluation yet.
              </p>
            )}
          </div>
        </div>
      )}

      {tab === 'review' && access?.canReview && (
        <DataTable
          columns={reviewColumns}
          data={reviewList?.items ?? []}
          rowKey={(r) => r.id}
          isLoading={loadingReview}
          emptyMessage="No feedback submissions match your filters."
          pagination={
            reviewList
              ? {
                  page: reviewList.pagination.page,
                  totalPages: reviewList.pagination.totalPages,
                  total: reviewList.pagination.total,
                  onPageChange: setPage,
                }
              : undefined
          }
          toolbar={
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <input
                type="text"
                placeholder="Search title or code..."
                value={filterSearch}
                onChange={(e) => {
                  setFilterSearch(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <select
                value={filterCategory}
                onChange={(e) => {
                  setFilterCategory(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All categories</option>
                {FEEDBACK_CATEGORIES.filter(
                  (c) => access.canViewSensitive || c !== 'HARASSMENT',
                ).map((c) => (
                  <option key={c} value={c}>
                    {labelize(c)}
                  </option>
                ))}
              </select>
              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All statuses</option>
                {FEEDBACK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {labelize(s)}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={filterFrom}
                onChange={(e) => {
                  setFilterFrom(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="date"
                value={filterTo}
                onChange={(e) => {
                  setFilterTo(e.target.value);
                  setPage(1);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          }
        />
      )}

      {tab === 'stats' && access?.isAdmin && stats && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Total Reports</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                {stats.total}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Anonymous</p>
              <p className="mt-1 text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                {stats.anonymousCount}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Resolved</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                {stats.resolvedCount}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Avg. Resolution Time</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                {stats.averageResolutionHours !== null ? `${stats.averageResolutionHours}h` : '—'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                <BarChart3 className="h-4 w-4 text-indigo-600" /> By Category
              </h3>
              <div className="mt-4 space-y-2.5">
                {FEEDBACK_CATEGORIES.map((c) => {
                  const count = stats.byCategory[c] ?? 0;
                  const pct = stats.total ? Math.round((count / stats.total) * 100) : 0;
                  return (
                    <div key={c} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-700 dark:text-slate-300">{labelize(c)}</span>
                        <span className="font-medium">{count}</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-2 rounded-full bg-indigo-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                <ClipboardList className="h-4 w-4 text-indigo-600" /> By Status
              </h3>
              <div className="mt-4 space-y-2.5">
                {FEEDBACK_STATUSES.map((s) => {
                  const count = stats.byStatus[s] ?? 0;
                  const pct = stats.total ? Math.round((count / stats.total) * 100) : 0;
                  return (
                    <div key={s} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-700 dark:text-slate-300">{labelize(s)}</span>
                        <span className="font-medium">{count}</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-2 rounded-full bg-emerald-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'summaries' && canViewSummaries && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-2">
            {summaryCourses.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedSummaryCourseId(c.id)}
                className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                  selectedSummaryCourseId === c.id
                    ? 'border-indigo-500 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/40'
                    : 'border-slate-200 bg-white hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  {c.code}
                </p>
                <p className="font-medium text-slate-900 dark:text-white">{c.name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {c._count.courseFeedbacks} anonymous responses
                </p>
              </button>
            ))}
          </div>

          <div className="lg:col-span-2">
            {courseSummary ? (
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {courseSummary.course.code} — {courseSummary.course.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {courseSummary.responseCount} anonymous evaluations
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ['Teaching', courseSummary.averages.teaching],
                    ['Content', courseSummary.averages.content],
                    ['Communication', courseSummary.averages.communication],
                    ['Overall', courseSummary.averages.overall],
                  ].map(([label, val]) => (
                    <div
                      key={String(label)}
                      className="rounded-xl bg-slate-50 p-3 text-center dark:bg-slate-800/60"
                    >
                      <p className="text-xs text-slate-500">{label}</p>
                      <p className="mt-1 flex items-center justify-center gap-1 text-lg font-bold text-slate-900 dark:text-white">
                        <Star className="h-4 w-4 text-amber-500" />
                        {val}
                      </p>
                    </div>
                  ))}
                </div>

                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Anonymized Comments (alphabetically sorted)
                  </h4>
                  {courseSummary.comments.length === 0 ? (
                    <p className="mt-2 text-sm text-slate-500">No comments submitted yet.</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {courseSummary.comments.map((comment, idx) => (
                        <li
                          key={idx}
                          className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-200"
                        >
                          &ldquo;{comment}&rdquo;
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                Select a course on the left to view aggregated anonymous results.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Review Modal */}
      <FormModal
        open={Boolean(selectedItem)}
        title={selectedItem ? `Review ${selectedItem.trackingCode}` : ''}
        subtitle={
          selectedItem
            ? `${labelize(selectedItem.category)} • ${
                selectedItem.isAnonymous
                  ? 'Anonymous Submitter'
                  : (selectedItem.submitter?.name ?? 'Named')
              }`
            : undefined
        }
        errorMessage={updateMutation.isError ? extractApiErrorMessage(updateMutation.error) : null}
        onClose={() => setSelectedItem(null)}
      >
        {selectedItem && (
          <div className="space-y-4">
            <div>
              <h4 className="font-semibold text-slate-900 dark:text-white">{selectedItem.title}</h4>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">
                {selectedItem.description}
              </p>
            </div>
            {selectedItem.hasPhoto && (
              <ProtectedImage
                apiPath={`/feedback/${selectedItem.id}/photo`}
                alt="Feedback attachment"
                className="max-h-56 w-full rounded-xl object-cover"
              />
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Status
                </label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as FeedbackStatus)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {FEEDBACK_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {labelize(s)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Assign Reviewer
                </label>
                <select
                  value={nextAssignee}
                  onChange={(e) => setNextAssignee(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">Unassigned</option>
                  {reviewers
                    .filter((r) => selectedItem.category !== 'HARASSMENT' || r.role === 'ADMIN')
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.role})
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Official Response (visible via tracking code)
              </label>
              <textarea
                rows={4}
                value={nextResponse}
                onChange={(e) => setNextResponse(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updateMutation.isPending}
                onClick={() =>
                  updateMutation.mutate({
                    id: selectedItem.id,
                    status: nextStatus,
                    assignedToId: nextAssignee || null,
                    officialResponse: nextResponse.trim() || null,
                  })
                }
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {updateMutation.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        )}
      </FormModal>

      {/* Course Feedback Modal */}
      <FormModal
        open={Boolean(evalCourse)}
        title={evalCourse ? `Evaluate ${evalCourse.code}` : ''}
        subtitle="Completely anonymous — ratings 1 (low) to 5 (high)"
        errorMessage={
          courseEvalMutation.isError ? extractApiErrorMessage(courseEvalMutation.error) : null
        }
        onClose={() => setEvalCourse(null)}
      >
        {evalCourse && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              courseEvalMutation.mutate({
                courseId: evalCourse.id,
                semesterLabel: evaluableData?.semesterLabel || '2026-ODD',
                teachingRating,
                contentRating,
                communicationRating,
                overallRating,
                comment: courseComment.trim() || undefined,
              });
            }}
            className="space-y-4"
          >
            {[
              { label: 'Teaching Quality', val: teachingRating, setter: setTeachingRating },
              { label: 'Course Content', val: contentRating, setter: setContentRating },
              {
                label: 'Communication & Clarity',
                val: communicationRating,
                setter: setCommunicationRating,
              },
              { label: 'Overall Experience', val: overallRating, setter: setOverallRating },
            ].map(({ label, val, setter }) => (
              <div key={label} className="flex items-center justify-between">
                <span className="text-sm text-slate-700 dark:text-slate-300">{label}</span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setter(n)}
                      className={`h-8 w-8 rounded-lg text-xs font-semibold ${
                        val >= n
                          ? 'bg-amber-400 text-slate-900'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Optional Comment
              </label>
              <textarea
                rows={3}
                value={courseComment}
                onChange={(e) => setCourseComment(e.target.value)}
                placeholder="Constructive feedback for this course..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEvalCourse(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={courseEvalMutation.isPending}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Submit Anonymously
              </button>
            </div>
          </form>
        )}
      </FormModal>
    </div>
  );
}
