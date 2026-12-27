import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  List,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import FormModal from '../../components/ui/FormModal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import {
  createExam,
  createReEvaluation,
  deleteExam,
  downloadSemesterMarksheet,
  enterStudentMark,
  fetchExamRoster,
  fetchExams,
  fetchExamStats,
  fetchManageableCourses,
  fetchMyResults,
  fetchReEvaluations,
  publishExamResults,
  reviewReEvaluation,
  uploadBulkMarksCsv,
  type ExamItem,
  type ExamType,
  type ReEvaluationItem,
} from './exams.api';

function getCountdownLabel(examDateStr: string): { label: string; tone: string } {
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const d = new Date(examDateStr);
  const examUtc = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const diffDays = Math.round((examUtc - todayUtc) / (1000 * 60 * 60 * 24));

  if (diffDays < 0)
    return {
      label: `${Math.abs(diffDays)}d ago`,
      tone: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
    };
  if (diffDays === 0)
    return {
      label: 'Today',
      tone: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    };
  if (diffDays === 1)
    return {
      label: 'Tomorrow',
      tone: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
    };
  if (diffDays <= 7)
    return {
      label: `In ${diffDays} days`,
      tone: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
    };
  return {
    label: `In ${diffDays} days`,
    tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  };
}

export default function ExamsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'TEACHER';
  const isStudent = user?.role === 'STUDENT';

  const [tab, setTab] = useState<'schedule' | 'results' | 'reeval'>('schedule');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ExamItem | null>(null);
  const [marksExamId, setMarksExamId] = useState<string | null>(null);
  const [statsExamId, setStatsExamId] = useState<string | null>(null);
  const [reEvalResultId, setReEvalResultId] = useState<string | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ReEvaluationItem | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Create exam form state
  const [courseId, setCourseId] = useState('');
  const [title, setTitle] = useState('');
  const [examType, setExamType] = useState<ExamType>('MIDTERM');
  const [examDate, setExamDate] = useState(() =>
    new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
  );
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('11:30');
  const [room, setRoom] = useState('LH-101');
  const [maxMarks, setMaxMarks] = useState('100');
  const [passingMarks, setPassingMarks] = useState('40');
  const [syllabusNote, setSyllabusNote] = useState('');

  // Marks entry & CSV state
  const [markDrafts, setMarkDrafts] = useState<
    Record<string, { marks: string; isAbsent: boolean; remarks: string }>
  >({});
  const [csvText, setCsvText] = useState('email,marksObtained,isAbsent,remarks\n');
  const [csvSummary, setCsvSummary] = useState<{
    updatedCount: number;
    errorCount: number;
    errors: Array<{ line: number; message: string }>;
  } | null>(null);

  // Re-eval form state
  const [reEvalReason, setReEvalReason] = useState('');
  const [reviewStatus, setReviewStatus] = useState<'APPROVED' | 'DECLINED'>('APPROVED');
  const [reviewerRemark, setReviewerRemark] = useState('');
  const [revisedMarks, setRevisedMarks] = useState('');

  // Queries
  const examsQuery = useQuery({
    queryKey: ['exams'],
    queryFn: () => fetchExams(),
    enabled: Boolean(user),
  });

  const coursesQuery = useQuery({
    queryKey: ['exams-courses'],
    queryFn: fetchManageableCourses,
    enabled: Boolean(user && isStaff),
  });

  const myResultsQuery = useQuery({
    queryKey: ['exams-my-results'],
    queryFn: () => fetchMyResults(),
    enabled: Boolean(user && (isStudent || user.role === 'ADMIN') && tab === 'results'),
  });

  const reEvalsQuery = useQuery({
    queryKey: ['exams-reevals'],
    queryFn: () => fetchReEvaluations(),
    enabled: Boolean(user && tab === 'reeval'),
  });

  const rosterQuery = useQuery({
    queryKey: ['exams-roster', marksExamId],
    queryFn: () => fetchExamRoster(marksExamId!),
    enabled: Boolean(marksExamId),
  });

  const statsQuery = useQuery({
    queryKey: ['exams-stats', statsExamId],
    queryFn: () => fetchExamStats(statsExamId!),
    enabled: Boolean(statsExamId),
  });

  // Mutations
  const createExamMutation = useMutation({
    mutationFn: createExam,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exams'] });
      setCreateOpen(false);
      setTitle('');
      setSyllabusNote('');
      setFeedbackBanner('Exam scheduled successfully.');
    },
  });

  const deleteExamMutation = useMutation({
    mutationFn: deleteExam,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exams'] });
      setDeleteTarget(null);
      setFeedbackBanner('Exam deleted.');
    },
  });

  const enterMarkMutation = useMutation({
    mutationFn: ({
      examId,
      studentId,
      marksObtained,
      isAbsent,
      remarks,
    }: {
      examId: string;
      studentId: string;
      marksObtained: number;
      isAbsent: boolean;
      remarks?: string;
    }) => enterStudentMark(examId, { studentId, marksObtained, isAbsent, remarks }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exams-roster', marksExamId] });
      queryClient.invalidateQueries({ queryKey: ['exams'] });
      setFeedbackBanner('Student marks saved.');
    },
  });

  const bulkCsvMutation = useMutation({
    mutationFn: ({ examId, text }: { examId: string; text: string }) =>
      uploadBulkMarksCsv(examId, text),
    onSuccess: (summary) => {
      setCsvSummary(summary);
      queryClient.invalidateQueries({ queryKey: ['exams-roster', marksExamId] });
      queryClient.invalidateQueries({ queryKey: ['exams'] });
    },
  });

  const publishMutation = useMutation({
    mutationFn: ({ examId, publish }: { examId: string; publish: boolean }) =>
      publishExamResults(examId, publish),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['exams'] });
      queryClient.invalidateQueries({ queryKey: ['exams-roster', marksExamId] });
      setFeedbackBanner(
        vars.publish ? 'Results published to students.' : 'Results hidden from students.',
      );
    },
  });

  const reEvalCreateMutation = useMutation({
    mutationFn: createReEvaluation,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exams-my-results'] });
      queryClient.invalidateQueries({ queryKey: ['exams-reevals'] });
      setReEvalResultId(null);
      setReEvalReason('');
      setFeedbackBanner('Re-evaluation request submitted.');
    },
  });

  const reEvalReviewMutation = useMutation({
    mutationFn: ({
      id,
      status,
      remark,
      revised,
    }: {
      id: string;
      status: 'APPROVED' | 'DECLINED';
      remark: string;
      revised?: number;
    }) => reviewReEvaluation(id, { status, reviewerRemark: remark, revisedMarks: revised }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exams-reevals'] });
      setReviewTarget(null);
      setReviewerRemark('');
      setRevisedMarks('');
      setFeedbackBanner('Re-evaluation decision recorded.');
    },
  });

  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string | null; day: number | null; exams: ExamItem[] }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ dateStr: null, day: null, exams: [] });
    const allExams = examsQuery.data ?? [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayExams = allExams.filter((ex) => ex.examDate.slice(0, 10) === dateStr);
      cells.push({ dateStr, day: d, exams: dayExams });
    }
    return cells;
  }, [calendarMonth, examsQuery.data]);

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        Please sign in on the Profile page to access Exams &amp; Results.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Exams &amp; Results</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Schedule clash-free exams, view countdowns, enter marks, publish results, and download
            marksheets.
          </p>
        </div>
        {isStaff && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Schedule Exam
          </button>
        )}
      </div>

      {feedbackBanner && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <span>{feedbackBanner}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-xs underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setTab('schedule')}
          className={`rounded-xl px-4 py-2 text-sm font-medium ${
            tab === 'schedule'
              ? 'bg-indigo-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Exam Schedule
        </button>
        {(isStudent || user.role === 'ADMIN') && (
          <button
            type="button"
            onClick={() => setTab('results')}
            className={`rounded-xl px-4 py-2 text-sm font-medium ${
              tab === 'results'
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            My Results &amp; Marksheet
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('reeval')}
          className={`rounded-xl px-4 py-2 text-sm font-medium ${
            tab === 'reeval'
              ? 'bg-indigo-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Re-evaluation Requests
        </button>

        {tab === 'schedule' && (
          <div className="ml-auto flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                viewMode === 'list'
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                viewMode === 'calendar'
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" /> Calendar
            </button>
          </div>
        )}
      </div>

      {/* SCHEDULE TAB */}
      {tab === 'schedule' && viewMode === 'list' && (
        <div className="space-y-3">
          {examsQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading exam schedule...
            </div>
          ) : (examsQuery.data ?? []).length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No exams scheduled yet for your courses.
            </div>
          ) : (
            (examsQuery.data ?? []).map((exam) => {
              const countdown = getCountdownLabel(exam.examDate);
              return (
                <div
                  key={exam.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          {exam.course.code}
                        </span>
                        <span className="rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {exam.type}
                        </span>
                        <span
                          className={`rounded-lg px-2.5 py-0.5 text-xs font-medium ${countdown.tone}`}
                        >
                          {countdown.label}
                        </span>
                        {exam.resultsPublished ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> Results Published
                          </span>
                        ) : (
                          <span className="rounded-lg bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            Results Pending
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                        {exam.title} — {exam.course.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" /> {exam.examDate.slice(0, 10)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" /> {exam.startTime} – {exam.endTime}
                        </span>
                        <span>Room: {exam.room}</span>
                        <span>
                          Max Marks: {exam.maxMarks} (Pass: {exam.passingMarks})
                        </span>
                        <span>Semester {exam.semester}</span>
                      </div>
                      {exam.syllabusNote && (
                        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                          <strong>Syllabus:</strong> {exam.syllabusNote}
                        </p>
                      )}
                    </div>

                    {isStaff && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setMarksExamId(exam.id);
                            setCsvSummary(null);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" /> Marks (
                          {exam._count?.results ?? 0})
                        </button>
                        <button
                          type="button"
                          onClick={() => setStatsExamId(exam.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <BarChart3 className="h-3.5 w-3.5" /> Stats
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            publishMutation.mutate({
                              examId: exam.id,
                              publish: !exam.resultsPublished,
                            })
                          }
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-white ${
                            exam.resultsPublished
                              ? 'bg-amber-600 hover:bg-amber-700'
                              : 'bg-emerald-600 hover:bg-emerald-700'
                          }`}
                        >
                          {exam.resultsPublished ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" /> Unpublish
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" /> Publish
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(exam)}
                          className="rounded-xl p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          aria-label="Delete exam"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* CALENDAR VIEW */}
      {tab === 'schedule' && viewMode === 'calendar' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center justify-between">
            <button
              type="button"
              onClick={() =>
                setCalendarMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))
              }
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium dark:border-slate-700"
            >
              Prev
            </button>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {calendarMonth.toLocaleString('default', { month: 'long', year: 'numeric' })}
            </h2>
            <button
              type="button"
              onClick={() =>
                setCalendarMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))
              }
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium dark:border-slate-700"
            >
              Next
            </button>
          </div>
          <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-500">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-7 gap-2">
            {calendarDays.map((cell, idx) => (
              <div
                key={idx}
                className={`min-h-24 rounded-xl border p-2 text-left text-xs ${
                  cell.day
                    ? 'border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/40'
                    : 'border-transparent'
                }`}
              >
                {cell.day && (
                  <>
                    <div className="font-semibold text-slate-700 dark:text-slate-300">
                      {cell.day}
                    </div>
                    <div className="mt-1 space-y-1">
                      {cell.exams.map((ex) => (
                        <div
                          key={ex.id}
                          className="truncate rounded-md bg-indigo-100 px-1.5 py-0.5 text-[11px] font-medium text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-200"
                          title={`${ex.course.code} ${ex.title} (${ex.startTime}-${ex.endTime}, ${ex.room})`}
                        >
                          {ex.course.code} {ex.startTime}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MY RESULTS TAB */}
      {tab === 'results' && (
        <div className="space-y-6">
          {myResultsQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading published results...
            </div>
          ) : !myResultsQuery.data || myResultsQuery.data.semesters.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No published results available yet. Results appear here once your teacher or admin
              publishes them.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 dark:border-indigo-900 dark:bg-indigo-950/30">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase text-indigo-600 dark:text-indigo-300">
                    <Award className="h-4 w-4" /> Cumulative CGPA
                  </div>
                  <p className="mt-2 text-3xl font-bold text-indigo-700 dark:text-indigo-200">
                    {myResultsQuery.data.cgpa.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Semesters Published
                  </p>
                  <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">
                    {myResultsQuery.data.semesters.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs font-semibold uppercase text-slate-500">
                    Print Current View
                  </p>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="mt-2 inline-flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                  >
                    <Printer className="h-4 w-4" /> Print Marksheet
                  </button>
                </div>
              </div>

              {myResultsQuery.data.semesters.map((sem) => (
                <div
                  key={sem.semester}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4 dark:border-slate-800 dark:bg-slate-800/60">
                    <div className="flex items-center gap-3">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                        Semester {sem.semester}
                      </h2>
                      <span className="rounded-lg bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        SGPA: {sem.sgpa.toFixed(2)}
                      </span>
                      <span
                        className={`rounded-lg px-2.5 py-0.5 text-xs font-semibold ${
                          sem.status === 'PASS'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {sem.status}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void downloadSemesterMarksheet(sem.semester)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      <Download className="h-3.5 w-3.5" /> Download PDF Marksheet
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
                      <thead className="bg-slate-50/70 text-xs uppercase text-slate-500 dark:bg-slate-900">
                        <tr>
                          <th className="px-4 py-3">Course</th>
                          <th className="px-4 py-3">Exam</th>
                          <th className="px-4 py-3">Marks</th>
                          <th className="px-4 py-3">Grade</th>
                          <th className="px-4 py-3">GP</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {sem.results.map((r) => (
                          <tr key={r.id}>
                            <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                              {r.courseCode}
                              <div className="text-xs font-normal text-slate-500">
                                {r.courseName}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                              {r.examTitle} ({r.examType})
                            </td>
                            <td className="px-4 py-3">
                              {r.isAbsent
                                ? 'ABSENT'
                                : `${r.marksObtained} / ${r.maxMarks} (${r.percentage}%)`}
                            </td>
                            <td className="px-4 py-3 font-semibold">{r.grade}</td>
                            <td className="px-4 py-3">{r.gradePoint}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                                  r.isPassed
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                }`}
                              >
                                {r.isPassed ? 'PASS' : 'FAIL'}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              {r.latestReEvaluation ? (
                                <span className="text-xs text-slate-500">
                                  Re-eval: <strong>{r.latestReEvaluation.status}</strong>
                                </span>
                              ) : isStudent ? (
                                <button
                                  type="button"
                                  onClick={() => setReEvalResultId(r.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                                >
                                  <RefreshCw className="h-3 w-3" /> Re-evaluate
                                </button>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {/* RE-EVALUATION TAB */}
      {tab === 'reeval' && (
        <div className="space-y-3">
          {reEvalsQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading re-evaluation requests...
            </div>
          ) : (reEvalsQuery.data ?? []).length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No re-evaluation requests found.
            </div>
          ) : (
            (reEvalsQuery.data ?? []).map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {item.result.exam.course.code}
                      </span>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-xs font-semibold ${
                          item.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-700'
                            : item.status === 'DECLINED'
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <h3 className="font-semibold text-slate-900 dark:text-white">
                      {item.result.exam.title} (Current: {item.result.marksObtained}/
                      {item.result.exam.maxMarks}, Grade {item.result.grade})
                    </h3>
                    {item.student && (
                      <p className="text-xs text-slate-500">
                        Student: {item.student.name} (
                        {item.student.rollNumber || item.student.email})
                      </p>
                    )}
                    <p className="text-sm text-slate-700 dark:text-slate-300">
                      <strong>Reason:</strong> {item.reason}
                    </p>
                    {item.reviewerRemark && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        <strong>Reviewer Remark:</strong> {item.reviewerRemark}
                        {item.revisedMarks !== null && item.revisedMarks !== undefined
                          ? ` (Revised Marks: ${item.revisedMarks})`
                          : ''}
                      </p>
                    )}
                  </div>
                  {isStaff && item.status === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewTarget(item);
                        setReviewStatus('APPROVED');
                        setRevisedMarks(String(item.result.marksObtained));
                        setReviewerRemark('');
                      }}
                      className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      Review Request
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* SCHEDULE EXAM MODAL */}
      <FormModal
        open={createOpen}
        title="Schedule New Exam"
        subtitle="Room and student timetable clashes are automatically prevented."
        errorMessage={
          createExamMutation.error ? extractApiErrorMessage(createExamMutation.error) : null
        }
        onClose={() => setCreateOpen(false)}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            createExamMutation.mutate({
              courseId,
              title,
              type: examType,
              examDate,
              startTime,
              endTime,
              room,
              maxMarks: Number(maxMarks),
              passingMarks: Number(passingMarks),
              syllabusNote: syllabusNote || undefined,
            });
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Course
            </label>
            <select
              required
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">Select course...</option>
              {(coursesQuery.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name} (Sem {c.semester})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Exam Title
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Mid-Semester Examination"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Type
              </label>
              <select
                value={examType}
                onChange={(e) => setExamType(e.target.value as ExamType)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="INTERNAL">Internal</option>
                <option value="MIDTERM">Midterm</option>
                <option value="FINAL">Final</option>
                <option value="PRACTICAL">Practical</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Date
              </label>
              <input
                type="date"
                required
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Start
              </label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                End
              </label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Room
              </label>
              <input
                required
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Max Marks
              </label>
              <input
                type="number"
                required
                min={1}
                value={maxMarks}
                onChange={(e) => setMaxMarks(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Passing Marks
              </label>
              <input
                type="number"
                required
                min={0}
                value={passingMarks}
                onChange={(e) => setPassingMarks(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Syllabus Note
            </label>
            <textarea
              rows={2}
              value={syllabusNote}
              onChange={(e) => setSyllabusNote(e.target.value)}
              placeholder="Units 1–3, chapters covered, allowed calculators..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createExamMutation.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {createExamMutation.isPending ? 'Scheduling...' : 'Schedule Exam'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* MARKS ENTRY & BULK CSV MODAL */}
      <FormModal
        open={Boolean(marksExamId)}
        title={rosterQuery.data ? `Marks Entry — ${rosterQuery.data.exam.title}` : 'Marks Entry'}
        subtitle={
          rosterQuery.data
            ? `${rosterQuery.data.exam.course.code} • Max Marks: ${rosterQuery.data.exam.maxMarks} • Status: ${rosterQuery.data.exam.resultsPublished ? 'Published' : 'Hidden until published'}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
        errorMessage={
          enterMarkMutation.error
            ? extractApiErrorMessage(enterMarkMutation.error)
            : bulkCsvMutation.error
              ? extractApiErrorMessage(bulkCsvMutation.error)
              : null
        }
        onClose={() => setMarksExamId(null)}
      >
        <div className="space-y-6">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Single Entry (Enrolled Roster)
            </h3>
            {rosterQuery.isLoading ? (
              <p className="text-xs text-slate-500">Loading enrolled students...</p>
            ) : (
              <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
                  <thead className="bg-slate-50 dark:bg-slate-800/60">
                    <tr>
                      <th className="px-3 py-2 text-left">Student</th>
                      <th className="px-3 py-2 text-left">Marks</th>
                      <th className="px-3 py-2 text-left">Absent</th>
                      <th className="px-3 py-2 text-left">Grade</th>
                      <th className="px-3 py-2 text-right">Save</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(rosterQuery.data?.roster ?? []).map(({ student, result }) => {
                      const draft = markDrafts[student.id] ?? {
                        marks: result ? String(result.marksObtained) : '',
                        isAbsent: result ? result.isAbsent : false,
                        remarks: result?.remarks ?? '',
                      };
                      return (
                        <tr key={student.id}>
                          <td className="px-3 py-2">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {student.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {student.rollNumber || student.email}
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={0}
                              max={rosterQuery.data?.exam.maxMarks ?? 100}
                              disabled={draft.isAbsent}
                              value={draft.marks}
                              onChange={(e) =>
                                setMarkDrafts((prev) => ({
                                  ...prev,
                                  [student.id]: { ...draft, marks: e.target.value },
                                }))
                              }
                              className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="checkbox"
                              checked={draft.isAbsent}
                              onChange={(e) =>
                                setMarkDrafts((prev) => ({
                                  ...prev,
                                  [student.id]: { ...draft, isAbsent: e.target.checked },
                                }))
                              }
                            />
                          </td>
                          <td className="px-3 py-2 font-semibold">{result ? result.grade : '—'}</td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                enterMarkMutation.mutate({
                                  examId: marksExamId!,
                                  studentId: student.id,
                                  marksObtained: draft.isAbsent ? 0 : Number(draft.marks || 0),
                                  isAbsent: draft.isAbsent,
                                  remarks: draft.remarks || undefined,
                                })
                              }
                              className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                            >
                              Save
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Bulk CSV Upload
            </h3>
            <p className="text-xs text-slate-500">
              Format: <code>email,marksObtained,isAbsent,remarks</code> (also accepts{' '}
              <code>rollNumber</code> or <code>enrollmentNumber</code>).
            </p>
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white p-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="button"
              disabled={bulkCsvMutation.isPending}
              onClick={() => bulkCsvMutation.mutate({ examId: marksExamId!, text: csvText })}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
            >
              {bulkCsvMutation.isPending ? 'Uploading...' : 'Process CSV Marks'}
            </button>
            {csvSummary && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
                <p className="font-semibold">
                  Updated: {csvSummary.updatedCount} • Errors: {csvSummary.errorCount}
                </p>
                {csvSummary.errors.length > 0 && (
                  <ul className="mt-1 list-disc pl-5 text-rose-600">
                    {csvSummary.errors.map((err, i) => (
                      <li key={i}>
                        Line {err.line}: {err.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </FormModal>

      {/* CLASS STATISTICS MODAL */}
      <FormModal
        open={Boolean(statsExamId)}
        title="Class Performance Statistics"
        subtitle={
          statsQuery.data
            ? `${statsQuery.data.exam.course.code} — ${statsQuery.data.exam.title}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
        onClose={() => setStatsExamId(null)}
      >
        {statsQuery.isLoading ? (
          <p className="text-sm text-slate-500">Computing statistics...</p>
        ) : statsQuery.data ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="text-xs text-slate-500">Average</p>
                <p className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                  {statsQuery.data.average}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="text-xs text-slate-500">Highest</p>
                <p className="mt-1 text-xl font-bold text-emerald-600">{statsQuery.data.highest}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="text-xs text-slate-500">Lowest</p>
                <p className="mt-1 text-xl font-bold text-rose-600">{statsQuery.data.lowest}</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <p className="text-xs text-slate-500">Pass %</p>
                <p className="mt-1 text-xl font-bold text-indigo-600">
                  {statsQuery.data.passPercentage}%
                </p>
              </div>
            </div>

            <div>
              <h4 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
                Grade Distribution
              </h4>
              <div className="space-y-2">
                {statsQuery.data.gradeDistribution.map((bar) => {
                  const maxCount = Math.max(
                    1,
                    ...statsQuery.data!.gradeDistribution.map((g) => g.count),
                  );
                  const pct = Math.round((bar.count / maxCount) * 100);
                  return (
                    <div key={bar.grade} className="flex items-center gap-3 text-xs">
                      <span className="w-8 font-semibold text-slate-700 dark:text-slate-300">
                        {bar.grade}
                      </span>
                      <div className="h-5 flex-1 overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-lg bg-indigo-600 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-slate-600 dark:text-slate-400">
                        {bar.count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}
      </FormModal>

      {/* REQUEST RE-EVALUATION MODAL */}
      <FormModal
        open={Boolean(reEvalResultId)}
        title="Request Re-evaluation"
        errorMessage={
          reEvalCreateMutation.error ? extractApiErrorMessage(reEvalCreateMutation.error) : null
        }
        onClose={() => setReEvalResultId(null)}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            reEvalCreateMutation.mutate({ resultId: reEvalResultId!, reason: reEvalReason });
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Reason for Re-evaluation
            </label>
            <textarea
              required
              minLength={10}
              rows={4}
              value={reEvalReason}
              onChange={(e) => setReEvalReason(e.target.value)}
              placeholder="Explain which question(s) or totaling error you want reviewed..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReEvalResultId(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={reEvalCreateMutation.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Submit Request
            </button>
          </div>
        </form>
      </FormModal>

      {/* REVIEW RE-EVALUATION MODAL */}
      <FormModal
        open={Boolean(reviewTarget)}
        title="Review Re-evaluation Request"
        errorMessage={
          reEvalReviewMutation.error ? extractApiErrorMessage(reEvalReviewMutation.error) : null
        }
        onClose={() => setReviewTarget(null)}
      >
        {reviewTarget && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              reEvalReviewMutation.mutate({
                id: reviewTarget.id,
                status: reviewStatus,
                remark: reviewerRemark,
                revised:
                  reviewStatus === 'APPROVED' && revisedMarks !== ''
                    ? Number(revisedMarks)
                    : undefined,
              });
            }}
          >
            <div>
              <label className="mb-1 block text-xs font-medium">Decision</label>
              <select
                value={reviewStatus}
                onChange={(e) => setReviewStatus(e.target.value as 'APPROVED' | 'DECLINED')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="APPROVED">Approve</option>
                <option value="DECLINED">Decline</option>
              </select>
            </div>
            {reviewStatus === 'APPROVED' && (
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Revised Marks (Max {reviewTarget.result.exam.maxMarks})
                </label>
                <input
                  type="number"
                  min={0}
                  max={reviewTarget.result.exam.maxMarks}
                  value={revisedMarks}
                  onChange={(e) => setRevisedMarks(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium">Reviewer Remark</label>
              <textarea
                required
                rows={3}
                value={reviewerRemark}
                onChange={(e) => setReviewerRemark(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reEvalReviewMutation.isPending}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Save Decision
              </button>
            </div>
          </form>
        )}
      </FormModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Exam"
        description={`Are you sure you want to delete "${deleteTarget?.title}"? Any entered marks for this exam will also be removed.`}
        confirmLabel="Delete Exam"
        isLoading={deleteExamMutation.isPending}
        onConfirm={() => deleteTarget && deleteExamMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
