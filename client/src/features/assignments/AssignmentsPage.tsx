import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import FormModal from '../../components/ui/FormModal';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import {
  createAssignment,
  deleteAssignment,
  downloadAssignmentAttachment,
  downloadSubmissionFile,
  fetchAssignments,
  fetchAssignmentsMeta,
  fetchAssignmentSubmissions,
  gradeAssignmentSubmission,
  submitAssignment,
  updateAssignment,
  type AssignmentItem,
  type AssignmentStatus,
} from './api';
import AssignmentsDashboardWidget from './components/AssignmentsDashboardWidget';

const STATUS_BADGE: Record<AssignmentStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  SUBMITTED: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  LATE: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  GRADED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
};

function toDateTimeLocal(iso: string): string {
  const d = new Date(iso);
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

export default function AssignmentsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isStaff = user?.role === 'TEACHER' || user?.role === 'ADMIN';

  const [courseId, setCourseId] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | AssignmentStatus>('');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<AssignmentItem | null>(null);
  const [deleting, setDeleting] = useState<AssignmentItem | null>(null);
  const [submittingFor, setSubmittingFor] = useState<AssignmentItem | null>(null);
  const [reviewingFor, setReviewingFor] = useState<AssignmentItem | null>(null);

  const metaQuery = useQuery({
    queryKey: ['assignments', 'meta'],
    queryFn: fetchAssignmentsMeta,
    enabled: Boolean(user),
  });

  const assignmentsQuery = useQuery({
    queryKey: ['assignments', 'list', { courseId, statusFilter, search }],
    queryFn: () =>
      fetchAssignments({
        courseId: courseId || undefined,
        status: !isStaff && statusFilter ? statusFilter : undefined,
        search: search.trim() || undefined,
      }),
    enabled: Boolean(user),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteAssignment,
    onSuccess: () => {
      setDeleting(null);
      setToast({ type: 'success', message: 'Assignment deleted.' });
      void queryClient.invalidateQueries({ queryKey: ['assignments'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        Please sign in on the Profile page to view and manage assignments.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <FileText className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Assignments
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {isStaff
              ? 'Create coursework, inspect student submissions, and publish marks with feedback.'
              : 'Track deadlines, submit text or files, and review grades and teacher feedback.'}
          </p>
        </div>

        {isStaff && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setEditorOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            New Assignment
          </button>
        )}
      </div>

      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300'
          }`}
        >
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      <AssignmentsDashboardWidget />

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search assignments..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <select
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          <option value="">All Courses</option>
          {(metaQuery.data?.courses ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.name}
            </option>
          ))}
        </select>

        {!isStaff && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as '' | AssignmentStatus)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="LATE">Late</option>
            <option value="GRADED">Graded</option>
          </select>
        )}
      </div>

      {assignmentsQuery.isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Loading assignments...
        </div>
      ) : assignmentsQuery.isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {extractApiErrorMessage(assignmentsQuery.error)}
        </div>
      ) : (assignmentsQuery.data ?? []).length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          No assignments match your filters yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {(assignmentsQuery.data ?? []).map((item) => {
            const pastDue = new Date(item.dueDate).getTime() < Date.now();
            const canSubmit =
              !isStaff && item.status !== 'GRADED' && (!pastDue || item.allowLateSubmission);

            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded-lg bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {item.course.code}
                      </span>
                      <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                    </div>

                    {item.status && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[item.status]}`}
                      >
                        {item.status}
                      </span>
                    )}
                  </div>

                  <p className="whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">
                    {item.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      Due: {new Date(item.dueDate).toLocaleString()}
                    </span>
                    <span>Max marks: {item.maxMarks}</span>
                    <span>
                      {item.allowLateSubmission ? 'Late submissions allowed' : 'Strict deadline'}
                    </span>
                  </div>

                  {item.attachmentName && (
                    <button
                      type="button"
                      onClick={() =>
                        void downloadAssignmentAttachment(item.id, item.attachmentName!).catch(
                          (err) =>
                            setToast({ type: 'error', message: extractApiErrorMessage(err) }),
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-indigo-600 hover:bg-slate-50 dark:border-slate-700 dark:text-indigo-400 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {item.attachmentName}
                    </button>
                  )}

                  {!isStaff && item.mySubmission && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/50">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          Submitted {new Date(item.mySubmission.submittedAt).toLocaleString()}
                          {item.mySubmission.isLate ? ' (Late)' : ''}
                        </span>
                        {item.mySubmission.status === 'GRADED' && (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {item.mySubmission.marks}/{item.maxMarks}
                          </span>
                        )}
                      </div>
                      {item.mySubmission.textContent && (
                        <p className="mt-1.5 text-slate-600 dark:text-slate-300">
                          {item.mySubmission.textContent}
                        </p>
                      )}
                      {item.mySubmission.fileName && (
                        <button
                          type="button"
                          onClick={() =>
                            void downloadSubmissionFile(
                              item.id,
                              item.mySubmission!.id,
                              item.mySubmission!.fileName!,
                            ).catch((err) =>
                              setToast({ type: 'error', message: extractApiErrorMessage(err) }),
                            )
                          }
                          className="mt-2 inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          <Download className="h-3 w-3" />
                          {item.mySubmission.fileName}
                        </button>
                      )}
                      {item.mySubmission.feedback && (
                        <p className="mt-2 rounded-lg bg-emerald-50 p-2 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                          <strong>Feedback:</strong> {item.mySubmission.feedback}
                        </p>
                      )}
                    </div>
                  )}

                  {isStaff && item.stats && (
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {item.stats.totalSubmissions}/{item.stats.enrolledCount} submitted
                      </span>
                      <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                        {item.stats.ungradedCount} to grade
                      </span>
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                        {item.stats.gradedCount} graded
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  {isStaff ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setReviewingFor(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                      >
                        <Users className="h-3.5 w-3.5" />
                        Submissions
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(item);
                          setEditorOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleting(item)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={!canSubmit}
                      onClick={() => setSubmittingFor(item)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" />
                      {item.status === 'GRADED'
                        ? 'Graded'
                        : item.mySubmission
                          ? 'Resubmit'
                          : 'Submit'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editorOpen && (
        <AssignmentEditorModal
          courses={metaQuery.data?.courses ?? []}
          initial={editing}
          onClose={() => {
            setEditorOpen(false);
            setEditing(null);
          }}
          onSaved={(msg) => {
            setEditorOpen(false);
            setEditing(null);
            setToast({ type: 'success', message: msg });
            void queryClient.invalidateQueries({ queryKey: ['assignments'] });
          }}
        />
      )}

      {submittingFor && (
        <SubmitAssignmentModal
          assignment={submittingFor}
          onClose={() => setSubmittingFor(null)}
          onSubmitted={() => {
            setSubmittingFor(null);
            setToast({ type: 'success', message: 'Submission saved.' });
            void queryClient.invalidateQueries({ queryKey: ['assignments'] });
          }}
        />
      )}

      {reviewingFor && (
        <SubmissionsReviewModal
          assignment={reviewingFor}
          onClose={() => setReviewingFor(null)}
          onGraded={() => {
            setToast({ type: 'success', message: 'Grade saved.' });
            void queryClient.invalidateQueries({ queryKey: ['assignments'] });
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete assignment?"
        description={`This will permanently remove "${deleting?.title ?? ''}" and all student submissions.`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

function AssignmentEditorModal({
  courses,
  initial,
  onClose,
  onSaved,
}: {
  courses: AssignmentItem['course'][];
  initial: AssignmentItem | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [courseId, setCourseId] = useState(initial?.courseId ?? courses[0]?.id ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [dueDate, setDueDate] = useState(
    initial
      ? toDateTimeLocal(initial.dueDate)
      : toDateTimeLocal(new Date(Date.now() + 3 * 86400000).toISOString()),
  );
  const [maxMarks, setMaxMarks] = useState(String(initial?.maxMarks ?? 100));
  const [allowLate, setAllowLate] = useState(initial?.allowLateSubmission ?? false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      if (!initial) form.append('courseId', courseId);
      form.append('title', title);
      form.append('description', description);
      form.append('dueDate', new Date(dueDate).toISOString());
      form.append('maxMarks', maxMarks);
      form.append('allowLateSubmission', String(allowLate));
      if (file) form.append('file', file);
      return initial ? updateAssignment(initial.id, form) : createAssignment(form);
    },
    onSuccess: () => onSaved(initial ? 'Assignment updated.' : 'Assignment created.'),
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    mutation.mutate();
  };

  return (
    <FormModal
      open
      title={initial ? 'Edit Assignment' : 'Create Assignment'}
      errorMessage={error}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {!initial && (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Course
            </span>
            <select
              required
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Title
          </span>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Description
          </span>
          <textarea
            required
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Due date
            </span>
            <input
              required
              type="datetime-local"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Max marks
            </span>
            <input
              required
              type="number"
              min={1}
              max={1000}
              value={maxMarks}
              onChange={(e) => setMaxMarks(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={allowLate}
            onChange={(e) => setAllowLate(e.target.checked)}
            className="rounded border-slate-300 text-indigo-600"
          />
          Allow late submissions after deadline
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Optional attachment (max 10 MB)
          </span>
          <input
            type="file"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {mutation.isPending ? 'Saving...' : initial ? 'Save Changes' : 'Create Assignment'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}

function SubmitAssignmentModal({
  assignment,
  onClose,
  onSubmitted,
}: {
  assignment: AssignmentItem;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [textContent, setTextContent] = useState(assignment.mySubmission?.textContent ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      if (textContent.trim()) form.append('textContent', textContent.trim());
      if (file) form.append('file', file);
      return submitAssignment(assignment.id, form);
    },
    onSuccess: onSubmitted,
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  return (
    <FormModal
      open
      title={assignment.mySubmission ? 'Resubmit Assignment' : 'Submit Assignment'}
      subtitle={`${assignment.course.code} • ${assignment.title}`}
      errorMessage={error}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          mutation.mutate();
        }}
        className="space-y-4"
      >
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Written response (optional if attaching a file)
          </span>
          <textarea
            rows={5}
            value={textContent}
            onChange={(e) => setTextContent(e.target.value)}
            placeholder="Write your answer or notes here..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <Upload className="h-3.5 w-3.5" />
            Attach file (PDF, DOC/DOCX, PPT/PPTX, TXT, ZIP, image; max 10 MB)
          </span>
          <input
            type="file"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
          {assignment.mySubmission?.fileName && !file && (
            <p className="mt-1 text-xs text-slate-500">
              Current file kept if none selected: {assignment.mySubmission.fileName}
            </p>
          )}
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {mutation.isPending ? 'Submitting...' : 'Submit'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}

function SubmissionsReviewModal({
  assignment,
  onClose,
  onGraded,
}: {
  assignment: AssignmentItem;
  onClose: () => void;
  onGraded: () => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [marksDraft, setMarksDraft] = useState<Record<string, string>>({});
  const [feedbackDraft, setFeedbackDraft] = useState<Record<string, string>>({});

  const submissionsQuery = useQuery({
    queryKey: ['assignments', 'submissions', assignment.id],
    queryFn: () => fetchAssignmentSubmissions(assignment.id),
  });

  const gradeMutation = useMutation({
    mutationFn: ({
      submissionId,
      marks,
      feedback,
    }: {
      submissionId: string;
      marks: number;
      feedback: string;
    }) => gradeAssignmentSubmission(assignment.id, submissionId, { marks, feedback }),
    onSuccess: () => {
      setError(null);
      onGraded();
      void queryClient.invalidateQueries({
        queryKey: ['assignments', 'submissions', assignment.id],
      });
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  return (
    <FormModal
      open
      title="Submissions"
      subtitle={`${assignment.course.code} • ${assignment.title} (Max ${assignment.maxMarks} marks)`}
      maxWidthClass="max-w-3xl"
      errorMessage={error}
      onClose={onClose}
    >
      {submissionsQuery.isLoading ? (
        <p className="text-sm text-slate-500">Loading submissions...</p>
      ) : submissionsQuery.isError ? (
        <p className="text-sm text-rose-600">{extractApiErrorMessage(submissionsQuery.error)}</p>
      ) : (
        <div className="space-y-5">
          {(submissionsQuery.data?.submissions ?? []).length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No submissions yet.</p>
          ) : (
            <div className="space-y-3">
              {(submissionsQuery.data?.submissions ?? []).map((sub) => {
                const marksValue =
                  marksDraft[sub.id] ?? (sub.marks !== null ? String(sub.marks) : '');
                const feedbackValue = feedbackDraft[sub.id] ?? sub.feedback ?? '';
                return (
                  <div
                    key={sub.id}
                    className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {sub.student?.name}{' '}
                          <span className="font-normal text-slate-500">
                            ({sub.student?.rollNumber ?? sub.student?.email})
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          Submitted {new Date(sub.submittedAt).toLocaleString()}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[sub.status]}`}
                      >
                        {sub.status}
                      </span>
                    </div>

                    {sub.textContent && (
                      <p className="whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                        {sub.textContent}
                      </p>
                    )}

                    {sub.fileName && (
                      <button
                        type="button"
                        onClick={() =>
                          void downloadSubmissionFile(assignment.id, sub.id, sub.fileName!).catch(
                            (err) => setError(extractApiErrorMessage(err)),
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-indigo-600 hover:bg-slate-50 dark:border-slate-700 dark:text-indigo-400"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download {sub.fileName}
                      </button>
                    )}

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-[120px_1fr_auto]">
                      <input
                        type="number"
                        min={0}
                        max={assignment.maxMarks}
                        placeholder="Marks"
                        value={marksValue}
                        onChange={(e) =>
                          setMarksDraft((prev) => ({ ...prev, [sub.id]: e.target.value }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <input
                        type="text"
                        placeholder="Feedback for student..."
                        value={feedbackValue}
                        onChange={(e) =>
                          setFeedbackDraft((prev) => ({ ...prev, [sub.id]: e.target.value }))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={gradeMutation.isPending || marksValue === ''}
                        onClick={() =>
                          gradeMutation.mutate({
                            submissionId: sub.id,
                            marks: Number(marksValue),
                            feedback: feedbackValue,
                          })
                        }
                        className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Save Grade
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {(submissionsQuery.data?.pendingStudents ?? []).length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/30">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                Not Submitted ({submissionsQuery.data!.pendingStudents.length})
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {submissionsQuery.data!.pendingStudents.map((st) => (
                  <span
                    key={st.id}
                    className="rounded-lg bg-white px-2.5 py-1 text-xs text-slate-700 shadow-xs dark:bg-slate-800 dark:text-slate-200"
                  >
                    {st.name} {st.rollNumber ? `(${st.rollNumber})` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </FormModal>
  );
}
