import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  Flag,
  Plus,
  Search,
  Star,
  Trash2,
  Trophy,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import FormModal from '../../components/ui/FormModal';
import {
  createPeerNote,
  deletePeerNote,
  downloadPeerNoteFile,
  fetchPeerNotePreviewBlobUrl,
  fetchPeerNotes,
  fetchPeerNotesLeaderboard,
  fetchPeerNotesMeta,
  ratePeerNote,
  reportPeerNote,
  togglePeerNoteBookmark,
  verifyPeerNote,
  type PeerNoteItem,
} from './api';

export default function PeerNotesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const canModerate =
    user?.role === 'TEACHER' || user?.role === 'ADMIN' || user?.role === 'MODERATOR';

  const [tab, setTab] = useState<'browse' | 'leaderboard'>('browse');
  const [search, setSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [semester, setSemester] = useState('');
  const [sort, setSort] = useState<'recent' | 'rating' | 'downloads'>('recent');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [unitOrTopic, setUnitOrTopic] = useState('');
  const [description, setDescription] = useState('');
  const [upCourseId, setUpCourseId] = useState('');
  const [upDeptId, setUpDeptId] = useState('');
  const [upSemester, setUpSemester] = useState('');
  const [upTags, setUpTags] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Preview modal
  const [previewNote, setPreviewNote] = useState<PeerNoteItem | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Rating / Report modals
  const [rateTarget, setRateTarget] = useState<PeerNoteItem | null>(null);
  const [ratingValue, setRatingValue] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reportTarget, setReportTarget] = useState<PeerNoteItem | null>(null);
  const [reportReason, setReportReason] = useState<
    'COPYRIGHT' | 'WRONG_CONTENT' | 'SPAM' | 'OTHER'
  >('COPYRIGHT');
  const [reportDetails, setReportDetails] = useState('');
  const [banner, setBanner] = useState<string | null>(null);

  const metaQuery = useQuery({ queryKey: ['pn-meta'], queryFn: fetchPeerNotesMeta });
  const notesQuery = useQuery({
    queryKey: ['pn-list', search, departmentId, courseId, semester, sort, bookmarkedOnly],
    queryFn: () =>
      fetchPeerNotes({
        q: search || undefined,
        departmentId: departmentId || undefined,
        courseId: courseId || undefined,
        semester: semester ? Number(semester) : undefined,
        sort,
        bookmarkedOnly: bookmarkedOnly || undefined,
      }),
  });
  const lbQuery = useQuery({
    queryKey: ['pn-leaderboard'],
    queryFn: fetchPeerNotesLeaderboard,
    enabled: tab === 'leaderboard',
  });

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    if (!previewNote?.fileUrl) {
      setPreviewUrl(null);
      return;
    }
    void fetchPeerNotePreviewBlobUrl(previewNote.id).then((url) => {
      if (!active) {
        URL.revokeObjectURL(url);
        return;
      }
      objectUrl = url;
      setPreviewUrl(url);
    });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [previewNote]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['pn-list'] });
    void qc.invalidateQueries({ queryKey: ['pn-leaderboard'] });
  };

  const uploadMutation = useMutation({
    mutationFn: createPeerNote,
    onSuccess: () => {
      setUploadOpen(false);
      setTitle('');
      setUnitOrTopic('');
      setDescription('');
      setUpTags('');
      setExternalUrl('');
      setFile(null);
      setAcceptedTerms(false);
      setUploadError(null);
      refresh();
    },
    onError: (err) => setUploadError(extractApiErrorMessage(err)),
  });

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    const fd = new FormData();
    fd.append('title', title);
    fd.append('unitOrTopic', unitOrTopic);
    if (description) fd.append('description', description);
    if (upCourseId) fd.append('courseId', upCourseId);
    if (upDeptId) fd.append('departmentId', upDeptId);
    if (upSemester) fd.append('semester', upSemester);
    if (upTags) fd.append('tags', upTags);
    if (externalUrl) fd.append('externalUrl', externalUrl);
    fd.append('acceptedTerms', String(acceptedTerms));
    if (file) fd.append('file', file);
    uploadMutation.mutate(fd);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Peer Notes Sharing</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Share lecture notes, preview PDFs in browser, rate helpful resources, and climb the
            contributor leaderboard.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Upload Notes
        </button>
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setTab('browse')}
          className={`rounded-lg px-3.5 py-1.5 text-sm font-medium ${
            tab === 'browse'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Browse Notes
        </button>
        <button
          type="button"
          onClick={() => setTab('leaderboard')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium ${
            tab === 'leaderboard'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <Trophy className="h-4 w-4" /> Contributor Leaderboard
        </button>
      </div>

      {banner && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          {banner}
        </div>
      )}

      {tab === 'browse' && (
        <>
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, unit, or tag..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Departments</option>
              {metaQuery.data?.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code}
                </option>
              ))}
            </select>
            <select
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Courses</option>
              {metaQuery.data?.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} - {c.name}
                </option>
              ))}
            </select>
            <select
              value={semester}
              onChange={(e) => setSemester(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Semesters</option>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                <option key={s} value={s}>
                  Semester {s}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-2">
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                className="flex-1 rounded-xl border border-slate-200 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="recent">Recent</option>
                <option value="rating">Top Rated</option>
                <option value="downloads">Most Downloaded</option>
              </select>
              <button
                type="button"
                onClick={() => setBookmarkedOnly((v) => !v)}
                className={`rounded-xl border p-2 ${
                  bookmarkedOnly
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-600 dark:bg-indigo-950'
                    : 'border-slate-200 text-slate-500 dark:border-slate-700'
                }`}
                title="Saved bookmarks only"
              >
                <Bookmark className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {notesQuery.data?.items.map((note) => (
              <div
                key={note.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        {note.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {note.unitOrTopic}
                        {note.course ? ` • ${note.course.code}` : ''}
                        {note.semester ? ` • Sem ${note.semester}` : ''}
                      </p>
                    </div>
                    {note.isVerified && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                      </span>
                    )}
                  </div>

                  {note.description && (
                    <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                      {note.description}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-1">
                    {note.tags.map((t) => (
                      <span
                        key={t}
                        className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>
                      By <strong>{note.author.name}</strong> ({note.author.badge.level})
                    </span>
                    <span className="inline-flex items-center gap-1 text-amber-600">
                      <Star className="h-3.5 w-3.5 fill-amber-500" />
                      {note.averageRating.toFixed(1)} ({note.ratingCount}) • {note.downloadCount} dl
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {note.fileUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPreviewNote(note)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Eye className="h-3.5 w-3.5" /> Preview
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void downloadPeerNoteFile(note.id, note.fileName || note.title).then(
                              refresh,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                        >
                          <Download className="h-3.5 w-3.5" /> Download
                        </button>
                      </>
                    )}
                    {note.externalUrl && (
                      <a
                        href={note.externalUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Open Link
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setRateTarget(note)}
                      className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                    >
                      Rate
                    </button>
                    <button
                      type="button"
                      onClick={() => void togglePeerNoteBookmark(note.id).then(refresh)}
                      className={`rounded-lg border p-1.5 ${
                        note.isBookmarked
                          ? 'border-indigo-500 text-indigo-600'
                          : 'border-slate-200 text-slate-400 dark:border-slate-700'
                      }`}
                      title="Bookmark"
                    >
                      <Bookmark className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportTarget(note)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:text-rose-600 dark:border-slate-700"
                      title="Report"
                    >
                      <Flag className="h-3.5 w-3.5" />
                    </button>
                    {canModerate && (
                      <button
                        type="button"
                        onClick={() => void verifyPeerNote(note.id).then(refresh)}
                        className="rounded-lg border border-emerald-300 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:border-emerald-800 dark:text-emerald-300"
                      >
                        {note.isVerified ? 'Unverify' : 'Verify'}
                      </button>
                    )}
                    {(canModerate || note.author.id === user?.id) && (
                      <button
                        type="button"
                        onClick={() => void deletePeerNote(note.id).then(refresh)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 dark:border-rose-900"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'leaderboard' && lbQuery.data && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">
              Top Note Uploaders
            </h2>
            <div className="space-y-2">
              {lbQuery.data.topUploaders.map((u, idx) => (
                <div
                  key={u.userId}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-800/70"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      #{idx + 1} {u.name}
                    </p>
                    <p className="text-slate-500">
                      {u.notesCount} notes • {u.totalDownloads} downloads • {u.badge.level}
                    </p>
                  </div>
                  <span className="font-bold text-indigo-600">{u.reputationPoints} pts</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">
              Most Helpful Contributors
            </h2>
            <div className="space-y-2">
              {lbQuery.data.mostHelpful.map((u, idx) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-800/70"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      #{idx + 1} {u.name}
                    </p>
                    <p className="text-slate-500">
                      {u.department?.code || u.role} • {u.badge.level}
                    </p>
                  </div>
                  <span className="font-bold text-emerald-600">{u.reputationPoints} pts</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      <FormModal
        open={uploadOpen}
        title="Upload Peer Notes"
        subtitle={`Max file size: ${metaQuery.data?.maxFileSizeMb ?? 15} MB. Duplicate files are automatically detected.`}
        errorMessage={uploadError}
        onClose={() => setUploadOpen(false)}
      >
        <form onSubmit={handleUpload} className="space-y-3">
          <input
            required
            minLength={3}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note title (e.g. Unit 3: Normalization & B-Trees)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            required
            minLength={2}
            value={unitOrTopic}
            onChange={(e) => setUnitOrTopic(e.target.value)}
            placeholder="Unit or Topic"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description..."
            className="w-full rounded-xl border border-slate-200 p-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="grid grid-cols-3 gap-2">
            <select
              value={upDeptId}
              onChange={(e) => setUpDeptId(e.target.value)}
              className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Dept (opt)</option>
              {metaQuery.data?.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code}
                </option>
              ))}
            </select>
            <select
              value={upCourseId}
              onChange={(e) => setUpCourseId(e.target.value)}
              className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Course (opt)</option>
              {metaQuery.data?.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={12}
              value={upSemester}
              onChange={(e) => setUpSemester(e.target.value)}
              placeholder="Sem"
              className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <input
            value={upTags}
            onChange={(e) => setUpTags(e.target.value)}
            placeholder="Tags (comma-separated, e.g. dbms, midterm)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            type="url"
            value={externalUrl}
            onChange={(e) => setExternalUrl(e.target.value)}
            placeholder="External material link (optional if uploading a file)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            type="file"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.gif"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="text-xs text-slate-600 dark:text-slate-300"
          />
          <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            <input
              type="checkbox"
              required
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I confirm these notes are my own work or properly attributed study material, and do
              not violate copyright or campus academic integrity policies.
            </span>
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploadMutation.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
            >
              {uploadMutation.isPending ? 'Uploading...' : 'Upload'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Browser Preview Modal */}
      <FormModal
        open={Boolean(previewNote)}
        title={previewNote?.title || 'Preview'}
        maxWidthClass="max-w-4xl"
        onClose={() => setPreviewNote(null)}
      >
        {!previewUrl ? (
          <p className="text-sm text-slate-500">Loading preview...</p>
        ) : previewNote?.fileMimeType?.startsWith('image/') ? (
          <img
            src={previewUrl}
            alt={previewNote.title}
            className="max-h-[70vh] w-full object-contain"
          />
        ) : (
          <iframe
            src={previewUrl}
            title={previewNote?.title}
            className="h-[70vh] w-full rounded-xl border border-slate-200 dark:border-slate-700"
          />
        )}
      </FormModal>

      {/* Rate Modal */}
      <FormModal
        open={Boolean(rateTarget)}
        title={`Rate: ${rateTarget?.title || ''}`}
        onClose={() => setRateTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!rateTarget) return;
            void ratePeerNote(rateTarget.id, ratingValue, reviewText || undefined)
              .then(() => {
                setRateTarget(null);
                setReviewText('');
                refresh();
              })
              .catch((err) => setBanner(extractApiErrorMessage(err)));
          }}
          className="space-y-3"
        >
          <select
            value={ratingValue}
            onChange={(e) => setRatingValue(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {[5, 4, 3, 2, 1].map((v) => (
              <option key={v} value={v}>
                {v} Stars
              </option>
            ))}
          </select>
          <textarea
            rows={3}
            value={reviewText}
            onChange={(e) => setReviewText(e.target.value)}
            placeholder="Optional short review..."
            className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRateTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
            >
              Submit Rating
            </button>
          </div>
        </form>
      </FormModal>

      {/* Report Modal */}
      <FormModal
        open={Boolean(reportTarget)}
        title="Report Peer Note"
        onClose={() => setReportTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!reportTarget) return;
            void reportPeerNote(reportTarget.id, reportReason, reportDetails || undefined).then(
              () => {
                setReportTarget(null);
                setReportDetails('');
                setBanner('Note reported to faculty/moderators.');
              },
            );
          }}
          className="space-y-3"
        >
          <select
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value as typeof reportReason)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="COPYRIGHT">Copyright Infringement</option>
            <option value="WRONG_CONTENT">Wrong / Misleading Content</option>
            <option value="SPAM">Spam</option>
            <option value="OTHER">Other</option>
          </select>
          <textarea
            rows={3}
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            placeholder="Optional details..."
            className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReportTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-medium text-white"
            >
              Submit Report
            </button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}
