import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  BookOpen,
  Download,
  Flag,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import FormModal from '../../components/ui/FormModal';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import {
  deleteNote,
  downloadNoteFile,
  fetchNoteReports,
  fetchNotes,
  fetchNotesMeta,
  rateNote,
  reportNote,
  resolveNoteReport,
  toggleNoteBookmark,
  updateNote,
  uploadNote,
  type NoteItem,
  type NoteSortOption,
} from './api';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function NotesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isStaff = user?.role === 'TEACHER' || user?.role === 'ADMIN';

  const [tab, setTab] = useState<'browse' | 'bookmarks' | 'reports'>('browse');
  const [search, setSearch] = useState('');
  const [courseId, setCourseId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [semester, setSemester] = useState('');
  const [tag, setTag] = useState('');
  const [sort, setSort] = useState<NoteSortOption>('newest');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [deletingNote, setDeletingNote] = useState<NoteItem | null>(null);
  const [reportingNote, setReportingNote] = useState<NoteItem | null>(null);

  const metaQuery = useQuery({
    queryKey: ['notes', 'meta'],
    queryFn: fetchNotesMeta,
    enabled: Boolean(user),
  });

  const notesQuery = useQuery({
    queryKey: [
      'notes',
      'list',
      { search, courseId, departmentId, semester, tag, sort, bookmarked: tab === 'bookmarks' },
    ],
    queryFn: () =>
      fetchNotes({
        search: search.trim() || undefined,
        courseId: courseId || undefined,
        departmentId: departmentId || undefined,
        semester: semester ? Number(semester) : undefined,
        tag: tag.trim() || undefined,
        bookmarked: tab === 'bookmarks' ? true : undefined,
        sort,
      }),
    enabled: Boolean(user) && tab !== 'reports',
  });

  const reportsQuery = useQuery({
    queryKey: ['notes', 'reports'],
    queryFn: fetchNoteReports,
    enabled: Boolean(user) && isStaff && tab === 'reports',
  });

  const rateMutation = useMutation({
    mutationFn: ({ id, rating }: { id: string; rating: number }) => rateNote(id, rating),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['notes', 'list'] }),
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const bookmarkMutation = useMutation({
    mutationFn: toggleNoteBookmark,
    onSuccess: (res) => {
      setToast({
        type: 'success',
        message: res.bookmarked ? 'Saved to bookmarks.' : 'Removed from bookmarks.',
      });
      void queryClient.invalidateQueries({ queryKey: ['notes', 'list'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteNote,
    onSuccess: () => {
      setDeletingNote(null);
      setToast({ type: 'success', message: 'Note deleted.' });
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const resolveReportMutation = useMutation({
    mutationFn: ({ reportId, status }: { reportId: string; status: 'REVIEWED' | 'DISMISSED' }) =>
      resolveNoteReport(reportId, status),
    onSuccess: () => {
      setToast({ type: 'success', message: 'Report status updated.' });
      void queryClient.invalidateQueries({ queryKey: ['notes', 'reports'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        Please sign in on the Profile page to browse and share notes.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <BookOpen className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Notes Sharing
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Upload, search, rate, and bookmark study notes in PDF, DOCX, PPT, or image formats.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Upload Note
        </button>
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

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800">
        {(
          [
            { key: 'browse', label: 'All Notes' },
            { key: 'bookmarks', label: 'Bookmarks' },
            ...(isStaff ? [{ key: 'reports', label: 'Reported Notes' }] : []),
          ] as Array<{ key: 'browse' | 'bookmarks' | 'reports'; label: string }>
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === item.key
                ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'reports' && isStaff ? (
        <div className="space-y-3">
          {reportsQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading reports...</p>
          ) : (reportsQuery.data ?? []).length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No reported notes right now.
            </div>
          ) : (
            (reportsQuery.data ?? []).map((rep) => (
              <div
                key={rep.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                      {rep.status}
                    </span>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {rep.note.title}
                    </p>
                  </div>
                  <p className="text-xs text-slate-500">
                    {rep.note.course.code} • Uploaded by {rep.note.author.name} • Reported by{' '}
                    {rep.reporter.name}
                  </p>
                  <p className="text-sm text-slate-700 dark:text-slate-300">{rep.reason}</p>
                </div>
                <div className="flex items-center gap-2">
                  {rep.status === 'OPEN' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          resolveReportMutation.mutate({ reportId: rep.id, status: 'DISMISSED' })
                        }
                        className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          resolveReportMutation.mutate({ reportId: rep.id, status: 'REVIEWED' })
                        }
                        className="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700"
                      >
                        Mark Reviewed
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(rep.noteId)}
                    className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                  >
                    Delete Note
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2 xl:grid-cols-6">
            <div className="relative xl:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, subject, course..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <select
              aria-label="Filter by department"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Departments</option>
              {(metaQuery.data?.departments ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by course"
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
            <select
              aria-label="Filter by semester"
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Semesters</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={s}>
                  Semester {s}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort notes"
              value={sort}
              onChange={(e) => setSort(e.target.value as NoteSortOption)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="newest">Sort: Newest</option>
              <option value="most_downloaded">Sort: Most Downloaded</option>
              <option value="top_rated">Sort: Top Rated</option>
            </select>
          </div>

          {(metaQuery.data?.tags ?? []).length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Tags:</span>
              {tag && (
                <button
                  type="button"
                  onClick={() => setTag('')}
                  className="rounded-full bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white"
                >
                  #{tag} ×
                </button>
              )}
              {(metaQuery.data?.tags ?? [])
                .filter((t) => t !== tag)
                .slice(0, 10)
                .map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTag(t)}
                    className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    #{t}
                  </button>
                ))}
            </div>
          )}

          {notesQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading notes...
            </div>
          ) : (notesQuery.data?.items ?? []).length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              {tab === 'bookmarks'
                ? 'You have not bookmarked any notes yet.'
                : 'No notes match your filters.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {(notesQuery.data?.items ?? []).map((note) => (
                <div
                  key={note.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded-lg bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          {note.course.code} • Sem {note.semester}
                        </span>
                        <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-white">
                          {note.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {note.subject} • by {note.author.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => bookmarkMutation.mutate(note.id)}
                        className={`rounded-lg p-1.5 transition-colors ${
                          note.isBookmarked
                            ? 'bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400'
                            : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                        aria-label="Toggle bookmark"
                      >
                        <Bookmark
                          className={`h-4 w-4 ${note.isBookmarked ? 'fill-current' : ''}`}
                        />
                      </button>
                    </div>

                    {note.description && (
                      <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                        {note.description}
                      </p>
                    )}

                    {note.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {note.tags.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setTag(t)}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 hover:text-indigo-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            #{t}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {note.fileName} ({formatBytes(note.fileSize)})
                      </span>
                      <span>{note.downloadCount} downloads</span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => rateMutation.mutate({ id: note.id, rating: star })}
                            className="p-0.5 text-amber-500 hover:scale-110"
                            aria-label={`Rate ${star} stars`}
                          >
                            <Star
                              className={`h-4 w-4 ${
                                (note.myRating ?? Math.round(note.averageRating)) >= star
                                  ? 'fill-current'
                                  : 'text-slate-300 dark:text-slate-600'
                              }`}
                            />
                          </button>
                        ))}
                        <span className="ml-1.5 text-xs text-slate-500">
                          {note.averageRating.toFixed(1)} ({note.ratingCount})
                        </span>
                      </div>

                      {note.openReportCount > 0 && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                          {note.openReportCount} report{note.openReportCount > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        void downloadNoteFile(note.id, note.fileName)
                          .then(() =>
                            queryClient.invalidateQueries({ queryKey: ['notes', 'list'] }),
                          )
                          .catch((err) =>
                            setToast({ type: 'error', message: extractApiErrorMessage(err) }),
                          );
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setReportingNote(note)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-800"
                        title="Report inappropriate note"
                      >
                        <Flag className="h-4 w-4" />
                      </button>
                      {note.canEdit && (
                        <button
                          type="button"
                          onClick={() => setEditingNote(note)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-slate-800"
                          title="Edit note"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      {note.canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeletingNote(note)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          title="Delete note"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {uploadOpen && (
        <NoteUploadModal
          courses={metaQuery.data?.courses ?? []}
          onClose={() => setUploadOpen(false)}
          onUploaded={() => {
            setUploadOpen(false);
            setToast({ type: 'success', message: 'Note uploaded successfully.' });
            void queryClient.invalidateQueries({ queryKey: ['notes'] });
          }}
        />
      )}

      {editingNote && (
        <NoteEditModal
          note={editingNote}
          courses={metaQuery.data?.courses ?? []}
          onClose={() => setEditingNote(null)}
          onSaved={() => {
            setEditingNote(null);
            setToast({ type: 'success', message: 'Note updated.' });
            void queryClient.invalidateQueries({ queryKey: ['notes'] });
          }}
        />
      )}

      {reportingNote && (
        <NoteReportModal
          note={reportingNote}
          onClose={() => setReportingNote(null)}
          onReported={() => {
            setReportingNote(null);
            setToast({ type: 'success', message: 'Report submitted for moderation.' });
            void queryClient.invalidateQueries({ queryKey: ['notes'] });
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deletingNote)}
        title="Delete note?"
        description={`Remove "${deletingNote?.title ?? ''}" permanently from Campusly?`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deletingNote && deleteMutation.mutate(deletingNote.id)}
        onCancel={() => setDeletingNote(null)}
      />
    </div>
  );
}

function NoteUploadModal({
  courses,
  onClose,
  onUploaded,
}: {
  courses: Array<{ id: string; code: string; name: string; semester: number }>;
  onClose: () => void;
  onUploaded: () => void;
}) {
  const [title, setTitle] = useState('');
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const [subject, setSubject] = useState('');
  const [semester, setSemester] = useState(String(courses[0]?.semester ?? 5));
  const [tags, setTags] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Please choose a file to upload.');
      const form = new FormData();
      form.append('title', title);
      form.append('courseId', courseId);
      form.append('subject', subject);
      form.append('semester', semester);
      form.append('tags', tags);
      if (description.trim()) form.append('description', description.trim());
      form.append('file', file);
      return uploadNote(form);
    },
    onSuccess: onUploaded,
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    mutation.mutate();
  };

  return (
    <FormModal open title="Upload Note" errorMessage={error} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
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

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Course
            </span>
            <select
              required
              value={courseId}
              onChange={(e) => {
                const nextId = e.target.value;
                setCourseId(nextId);
                const course = courses.find((c) => c.id === nextId);
                if (course) setSemester(String(course.semester));
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Semester
            </span>
            <input
              required
              type="number"
              min={1}
              max={12}
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Subject / Topic
          </span>
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g., Process Synchronization"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Tags (comma-separated)
          </span>
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="exam, unit-2, slides"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Description (optional)
          </span>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <Upload className="h-3.5 w-3.5" />
            File (PDF, DOC/DOCX, PPT/PPTX, PNG/JPG/WebP/GIF; max 15 MB)
          </span>
          <input
            required
            type="file"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.gif"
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
            {mutation.isPending ? 'Uploading...' : 'Upload Note'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}

function NoteEditModal({
  note,
  courses,
  onClose,
  onSaved,
}: {
  note: NoteItem;
  courses: Array<{ id: string; code: string; name: string }>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(note.title);
  const [courseId, setCourseId] = useState(note.courseId);
  const [subject, setSubject] = useState(note.subject);
  const [semester, setSemester] = useState(String(note.semester));
  const [tags, setTags] = useState(note.tags.join(', '));
  const [description, setDescription] = useState(note.description ?? '');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      updateNote(note.id, {
        title,
        courseId,
        subject,
        semester: Number(semester),
        tags: tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        description,
      }),
    onSuccess: onSaved,
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  return (
    <FormModal open title="Edit Note" errorMessage={error} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="space-y-4"
      >
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        <select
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
        <div className="grid grid-cols-2 gap-3">
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            required
            type="number"
            min={1}
            max={12}
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <input
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="Tags (comma-separated)"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        <div className="flex justify-end gap-2">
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
            Save
          </button>
        </div>
      </form>
    </FormModal>
  );
}

function NoteReportModal({
  note,
  onClose,
  onReported,
}: {
  note: NoteItem;
  onClose: () => void;
  onReported: () => void;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => reportNote(note.id, reason.trim()),
    onSuccess: onReported,
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  return (
    <FormModal
      open
      title="Report Note"
      subtitle={note.title}
      errorMessage={error}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
        className="space-y-4"
      >
        <textarea
          required
          minLength={5}
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Explain why this note should be reviewed by faculty/admins..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        <div className="flex justify-end gap-2">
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
            className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
          >
            Submit Report
          </button>
        </div>
      </form>
    </FormModal>
  );
}
