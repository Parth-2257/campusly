import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  Bell,
  BellOff,
  CheckCircle2,
  EyeOff,
  Flag,
  Lock,
  MessageSquare,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  Unlock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import FormModal from '../../components/ui/FormModal';
import ProtectedImage from '../../components/ui/ProtectedImage';
import {
  acceptForumAnswer,
  createForumQuestion,
  fetchForumMeta,
  fetchForumQuestion,
  fetchForumQuestions,
  fetchModerationQueue,
  fetchReputationSummary,
  fetchSimilarQuestions,
  moderateForumReport,
  postForumAnswer,
  postForumComment,
  reportForumContent,
  suspendForumUser,
  toggleFollowForumQuestion,
  toggleFollowForumTag,
  toggleLockForumQuestion,
  unsuspendForumUser,
  verifyForumAnswer,
  voteForumAnswer,
  voteForumQuestion,
} from './api';

function MarkdownBlock({ content }: { content: string }) {
  const segments = content.split(/(```[\s\S]*?```)/g);
  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
      {segments.map((seg, idx) => {
        if (seg.startsWith('```') && seg.endsWith('```')) {
          const code = seg.slice(3, -3).replace(/^[a-z]+\n/i, '');
          return (
            <pre
              key={idx}
              className="overflow-x-auto rounded-xl bg-slate-900 p-3 text-xs text-slate-100 dark:bg-slate-950"
            >
              <code>{code}</code>
            </pre>
          );
        }
        return (
          <p key={idx} className="whitespace-pre-wrap">
            {seg}
          </p>
        );
      })}
    </div>
  );
}

export default function ForumPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const isModerator = user?.role === 'ADMIN' || user?.role === 'MODERATOR';
  const canVerify = user?.role === 'TEACHER' || isModerator;

  const [tab, setTab] = useState<'feed' | 'reputation' | 'moderation'>('feed');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'new' | 'top' | 'unanswered' | 'trending'>('new');
  const [courseId, setCourseId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [followedOnly, setFollowedOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Ask modal state
  const [askOpen, setAskOpen] = useState(false);
  const [askTitle, setAskTitle] = useState('');
  const [askBody, setAskBody] = useState('');
  const [askTags, setAskTags] = useState('');
  const [askCourseId, setAskCourseId] = useState('');
  const [askDepartmentId, setAskDepartmentId] = useState('');
  const [askAnonymous, setAskAnonymous] = useState(false);
  const [askImages, setAskImages] = useState<File[]>([]);
  const [askError, setAskError] = useState<string | null>(null);

  // Answer & comment state
  const [answerText, setAnswerText] = useState('');
  const [commentText, setCommentText] = useState('');
  const [answerCommentMap, setAnswerCommentMap] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);

  // Report modal state
  const [reportTarget, setReportTarget] = useState<{
    questionId?: string;
    answerId?: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('Spam or off-topic');
  const [reportDetails, setReportDetails] = useState('');

  // Debounced title for similar questions
  const [debouncedTitle, setDebouncedTitle] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedTitle(askTitle.trim()), 350);
    return () => clearTimeout(timer);
  }, [askTitle]);

  const metaQuery = useQuery({ queryKey: ['forum-meta'], queryFn: fetchForumMeta });
  const listQuery = useQuery({
    queryKey: ['forum-questions', search, sort, courseId, departmentId, selectedTag, followedOnly],
    queryFn: () =>
      fetchForumQuestions({
        q: search || undefined,
        sort,
        courseId: courseId || undefined,
        departmentId: departmentId || undefined,
        tag: selectedTag || undefined,
        followedOnly: followedOnly || undefined,
      }),
  });

  const detailQuery = useQuery({
    queryKey: ['forum-question', selectedId],
    queryFn: () => fetchForumQuestion(selectedId!),
    enabled: Boolean(selectedId),
  });

  const similarQuery = useQuery({
    queryKey: ['forum-similar', debouncedTitle],
    queryFn: () => fetchSimilarQuestions(debouncedTitle),
    enabled: askOpen && debouncedTitle.length >= 4,
  });

  const repQuery = useQuery({
    queryKey: ['forum-reputation'],
    queryFn: fetchReputationSummary,
  });

  const modQuery = useQuery({
    queryKey: ['forum-moderation'],
    queryFn: fetchModerationQueue,
    enabled: isModerator && tab === 'moderation',
  });

  const refreshAll = () => {
    void qc.invalidateQueries({ queryKey: ['forum-questions'] });
    void qc.invalidateQueries({ queryKey: ['forum-meta'] });
    void qc.invalidateQueries({ queryKey: ['forum-reputation'] });
    if (selectedId) void qc.invalidateQueries({ queryKey: ['forum-question', selectedId] });
    if (isModerator) void qc.invalidateQueries({ queryKey: ['forum-moderation'] });
  };

  const askMutation = useMutation({
    mutationFn: createForumQuestion,
    onSuccess: (created) => {
      setAskOpen(false);
      setAskTitle('');
      setAskBody('');
      setAskTags('');
      setAskAnonymous(false);
      setAskImages([]);
      setAskError(null);
      setSelectedId(created.id);
      refreshAll();
    },
    onError: (err) => setAskError(extractApiErrorMessage(err)),
  });

  const answerMutation = useMutation({
    mutationFn: () => postForumAnswer(selectedId!, answerText),
    onSuccess: () => {
      setAnswerText('');
      setActionError(null);
      refreshAll();
    },
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  });

  const voteQMutation = useMutation({
    mutationFn: ({ id, value }: { id: string; value: 1 | -1 }) => voteForumQuestion(id, value),
    onSuccess: () => refreshAll(),
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  });

  const voteAMutation = useMutation({
    mutationFn: ({ answerId, value }: { answerId: string; value: 1 | -1 }) =>
      voteForumAnswer(answerId, value),
    onSuccess: () => refreshAll(),
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  });

  const acceptMutation = useMutation({
    mutationFn: (answerId: string) => acceptForumAnswer(selectedId!, answerId),
    onSuccess: () => refreshAll(),
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  });

  const verifyMutation = useMutation({
    mutationFn: (answerId: string) => verifyForumAnswer(answerId),
    onSuccess: () => refreshAll(),
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  });

  const followQMutation = useMutation({
    mutationFn: (id: string) => toggleFollowForumQuestion(id),
    onSuccess: () => refreshAll(),
  });

  const followTagMutation = useMutation({
    mutationFn: (tag: string) => toggleFollowForumTag(tag),
    onSuccess: () => refreshAll(),
  });

  const reportMutation = useMutation({
    mutationFn: () =>
      reportForumContent({
        ...reportTarget,
        reason: reportReason,
        details: reportDetails || undefined,
      }),
    onSuccess: () => {
      setReportTarget(null);
      setReportDetails('');
      refreshAll();
    },
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  });

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAskError(null);
    const fd = new FormData();
    fd.append('title', askTitle);
    fd.append('body', askBody);
    if (askTags.trim()) fd.append('tags', askTags);
    if (askCourseId) fd.append('courseId', askCourseId);
    if (askDepartmentId) fd.append('departmentId', askDepartmentId);
    fd.append('isAnonymous', String(askAnonymous));
    for (const file of askImages.slice(0, 4)) {
      fd.append('images', file);
    }
    askMutation.mutate(fd);
  };

  const detail = detailQuery.data;
  const followedTags = new Set(metaQuery.data?.followedTags ?? []);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Campus Q&amp;A Forum
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Ask campus-wide questions, share code &amp; explanations, earn reputation, and learn
            together.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {repQuery.data && (
            <div className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300">
              <Trophy className="h-4 w-4" />
              <span>{repQuery.data.points} pts</span>
              <span className="rounded-md bg-white/80 px-1.5 py-0.5 text-[11px] dark:bg-slate-900">
                {repQuery.data.badge.level}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setAskOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Ask Question
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setTab('feed')}
          className={`rounded-lg px-3.5 py-1.5 text-sm font-medium ${
            tab === 'feed'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Questions
        </button>
        <button
          type="button"
          onClick={() => setTab('reputation')}
          className={`rounded-lg px-3.5 py-1.5 text-sm font-medium ${
            tab === 'reputation'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Reputation &amp; Leaderboard
        </button>
        {isModerator && (
          <button
            type="button"
            onClick={() => setTab('moderation')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium ${
              tab === 'moderation'
                ? 'bg-rose-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <ShieldAlert className="h-4 w-4" />
            Moderation Queue
          </button>
        )}
      </div>

      {actionError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {actionError}
        </div>
      )}

      {tab === 'feed' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left column: Filters + Question List */}
          <div className="space-y-4 lg:col-span-5">
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search questions, code, or tags..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Sort forum questions"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as typeof sort)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="new">Newest</option>
                  <option value="top">Top Voted</option>
                  <option value="trending">Trending</option>
                  <option value="unanswered">Unanswered</option>
                </select>
                <select
                  aria-label="Filter by department"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="">All Departments</option>
                  {metaQuery.data?.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} - {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  aria-label="Filter by course"
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="">All Courses</option>
                  {metaQuery.data?.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={followedOnly}
                    onChange={(e) => setFollowedOnly(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Following
                </label>
              </div>

              {metaQuery.data && metaQuery.data.popularTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {selectedTag && (
                    <button
                      type="button"
                      onClick={() => setSelectedTag('')}
                      className="rounded-lg bg-slate-200 px-2 py-1 text-xs font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                    >
                      Clear #{selectedTag}
                    </button>
                  )}
                  {metaQuery.data.popularTags.slice(0, 10).map((t) => (
                    <button
                      key={t.tag}
                      type="button"
                      onClick={() => setSelectedTag(selectedTag === t.tag ? '' : t.tag)}
                      className={`rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                        selectedTag === t.tag
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      #{t.tag}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3">
              {listQuery.isLoading && (
                <p className="text-sm text-slate-500 dark:text-slate-400">Loading questions...</p>
              )}
              {listQuery.data?.items.map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setSelectedId(q.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition-all ${
                    selectedId === q.id
                      ? 'border-indigo-500 bg-indigo-50/40 dark:border-indigo-500 dark:bg-indigo-950/30'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="line-clamp-2 text-sm font-semibold text-slate-900 dark:text-white">
                      {q.title}
                    </h3>
                    {q.acceptedAnswerId && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{q.voteScore} votes</span>
                    <span>•</span>
                    <span>{q.answerCount} answers</span>
                    <span>•</span>
                    <span>
                      {q.isAnonymous ? (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                          <EyeOff className="h-3 w-3" /> Anonymous
                        </span>
                      ) : (
                        q.author?.name
                      )}
                    </span>
                    {q.isLocked && (
                      <span className="inline-flex items-center gap-1 text-rose-600">
                        <Lock className="h-3 w-3" /> Locked
                      </span>
                    )}
                  </div>
                  {q.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {q.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              ))}
              {listQuery.data && listQuery.data.items.length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  No questions match your filters yet.
                </div>
              )}
            </div>
          </div>

          {/* Right column: Question Thread Detail */}
          <div className="lg:col-span-7">
            {!selectedId && (
              <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                Select a question from the list to view answers, vote, and join the discussion.
              </div>
            )}

            {selectedId && detail && (
              <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      {detail.course && (
                        <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          {detail.course.code}
                        </span>
                      )}
                      {detail.department && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                          {detail.department.code}
                        </span>
                      )}
                      <span>
                        Asked by{' '}
                        <strong>
                          {detail.isAnonymous
                            ? detail.author?.name || 'Anonymous Student'
                            : detail.author?.name}
                        </strong>
                      </span>
                      {detail.author?.badge && (
                        <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                          {detail.author.badge.level}
                        </span>
                      )}
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                      {detail.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => followQMutation.mutate(detail.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {detail.isFollowed ? (
                        <>
                          <BellOff className="h-3.5 w-3.5" /> Unfollow
                        </>
                      ) : (
                        <>
                          <Bell className="h-3.5 w-3.5" /> Follow
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportTarget({ questionId: detail.id })}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Flag className="h-3.5 w-3.5" /> Report
                    </button>
                    {isModerator && (
                      <button
                        type="button"
                        onClick={() =>
                          void toggleLockForumQuestion(detail.id, !detail.isLocked).then(refreshAll)
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-300 px-3 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-50 dark:border-amber-800 dark:text-amber-300"
                      >
                        {detail.isLocked ? (
                          <>
                            <Unlock className="h-3.5 w-3.5" /> Unlock
                          </>
                        ) : (
                          <>
                            <Lock className="h-3.5 w-3.5" /> Lock
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <MarkdownBlock content={detail.body} />

                {detail.images.length > 0 && (
                  <div className="grid grid-cols-2 gap-3">
                    {detail.images.map((img) => (
                      <ProtectedImage
                        key={img.id}
                        apiPath={`/forum/${detail.id}/images/${img.id}`}
                        alt={img.fileName}
                        className="max-h-56 w-full rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                      />
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-y border-slate-100 py-3 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => voteQMutation.mutate({ id: detail.id, value: 1 })}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                        detail.myVote === 1
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" /> Upvote
                    </button>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {detail.voteScore}
                    </span>
                    <button
                      type="button"
                      onClick={() => voteQMutation.mutate({ id: detail.id, value: -1 })}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                        detail.myVote === -1
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <ThumbsDown className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {detail.tags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => followTagMutation.mutate(tag)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                          followedTags.has(tag)
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                        title="Click to follow/unfollow tag"
                      >
                        #{tag} {followedTags.has(tag) ? '✓' : '+'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Question Comments */}
                <div className="space-y-2">
                  {detail.comments.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300"
                    >
                      <span className="font-semibold text-slate-800 dark:text-white">
                        {c.author.name}:{' '}
                      </span>
                      {c.body}
                    </div>
                  ))}
                  {!detail.isLocked && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!commentText.trim()) return;
                        void postForumComment({ questionId: detail.id }, commentText).then(() => {
                          setCommentText('');
                          refreshAll();
                        });
                      }}
                      className="flex gap-2"
                    >
                      <input
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder="Add a clarifying comment..."
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-medium text-white dark:bg-slate-700"
                      >
                        Comment
                      </button>
                    </form>
                  )}
                </div>

                {/* Answers */}
                <div className="space-y-4">
                  <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
                    <MessageSquare className="h-4 w-4" />
                    {detail.answers.length} Answers
                  </h3>

                  {detail.answers.map((ans) => (
                    <div
                      key={ans.id}
                      className={`space-y-3 rounded-2xl border p-4 ${
                        ans.isAccepted
                          ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {ans.author.name}
                          </span>
                          {ans.author.badge && (
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {ans.author.badge.level}
                            </span>
                          )}
                          {ans.isAccepted && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Accepted Answer
                            </span>
                          )}
                          {ans.isVerifiedByFaculty && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-100 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                              <ShieldCheck className="h-3.5 w-3.5" /> Verified by Faculty
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {detail.isOwner && (
                            <button
                              type="button"
                              onClick={() => acceptMutation.mutate(ans.id)}
                              className="rounded-lg border border-emerald-300 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300"
                            >
                              {ans.isAccepted ? 'Unaccept' : 'Accept Answer'}
                            </button>
                          )}
                          {canVerify && (
                            <button
                              type="button"
                              onClick={() => verifyMutation.mutate(ans.id)}
                              className="rounded-lg border border-indigo-300 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-300"
                            >
                              {ans.isVerifiedByFaculty ? 'Unverify' : 'Verify (Faculty)'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setReportTarget({ answerId: ans.id })}
                            className="rounded-lg p-1 text-slate-400 hover:text-rose-600"
                            title="Report answer"
                          >
                            <Flag className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <MarkdownBlock content={ans.body} />

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => voteAMutation.mutate({ answerId: ans.id, value: 1 })}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs ${
                            ans.myVote === 1
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <ThumbsUp className="h-3 w-3" /> {ans.voteScore}
                        </button>
                        <button
                          type="button"
                          onClick={() => voteAMutation.mutate({ answerId: ans.id, value: -1 })}
                          className={`rounded-lg px-2 py-1 text-xs ${
                            ans.myVote === -1
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <ThumbsDown className="h-3 w-3" />
                        </button>
                      </div>

                      {/* Answer comments */}
                      <div className="space-y-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                        {ans.comments.map((c) => (
                          <p key={c.id} className="text-xs text-slate-600 dark:text-slate-300">
                            <strong>{c.author.name}:</strong> {c.body}
                          </p>
                        ))}
                        {!detail.isLocked && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const val = answerCommentMap[ans.id] || '';
                              if (!val.trim()) return;
                              void postForumComment({ answerId: ans.id }, val).then(() => {
                                setAnswerCommentMap((prev) => ({ ...prev, [ans.id]: '' }));
                                refreshAll();
                              });
                            }}
                            className="flex gap-2"
                          >
                            <input
                              value={answerCommentMap[ans.id] || ''}
                              onChange={(e) =>
                                setAnswerCommentMap((prev) => ({
                                  ...prev,
                                  [ans.id]: e.target.value,
                                }))
                              }
                              placeholder="Reply to this answer..."
                              className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            />
                            <button
                              type="submit"
                              className="rounded-lg bg-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                            >
                              Reply
                            </button>
                          </form>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* New Answer Form */}
                {!detail.isLocked ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      answerMutation.mutate();
                    }}
                    className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800"
                  >
                    <label className="block text-sm font-semibold text-slate-900 dark:text-white">
                      Your Answer (Markdown &amp; ```code``` supported)
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={answerText}
                      onChange={(e) => setAnswerText(e.target.value)}
                      placeholder="Write a clear, helpful explanation..."
                      className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={answerMutation.isPending}
                      className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {answerMutation.isPending ? 'Posting...' : 'Post Answer'}
                    </button>
                  </form>
                ) : (
                  <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                    This thread has been locked by a moderator.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'reputation' && repQuery.data && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <Award className="h-8 w-8 text-indigo-600" />
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Your Reputation: {repQuery.data.points} pts
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Current Badge: {repQuery.data.badge.level}
                </p>
              </div>
            </div>
            <div className="space-y-2">
              {repQuery.data.recentEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-xs dark:border-slate-800"
                >
                  <span className="text-slate-700 dark:text-slate-200">{ev.reason}</span>
                  <span className="font-semibold text-emerald-600">
                    {ev.points > 0 ? `+${ev.points}` : ev.points}
                  </span>
                </div>
              ))}
              {repQuery.data.recentEvents.length === 0 && (
                <p className="text-xs text-slate-500">
                  Answer questions or share peer notes to earn your first reputation points!
                </p>
              )}
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Campus Contributors Leaderboard
            </h2>
            <div className="space-y-2">
              {repQuery.data.leaderboard.map((u, idx) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm dark:bg-slate-800/70"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 text-xs font-bold text-slate-500">#{idx + 1}</span>
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">{u.name}</p>
                      <p className="text-xs text-slate-500">
                        {u.department?.code || u.role} • {u.badge.level}
                      </p>
                    </div>
                  </div>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">
                    {u.reputationPoints} pts
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'moderation' && isModerator && modQuery.data && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">
              Reported Content ({modQuery.data.reports.length})
            </h2>
            <div className="space-y-3">
              {modQuery.data.reports.map((rep) => {
                const targetAuthor = rep.question?.author ?? rep.answer?.author;
                return (
                  <div
                    key={rep.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <div className="space-y-1">
                      <span className="rounded-md bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                        {rep.status}
                      </span>
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {rep.question?.title || rep.answer?.body.slice(0, 120)}
                      </p>
                      <p className="text-xs text-slate-500">
                        Reason: {rep.reason} • Reported by {rep.reporter.name}
                        {targetAuthor ? ` • Author: ${targetAuthor.name}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void moderateForumReport(rep.id, 'HIDE').then(refreshAll)}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        Hide
                      </button>
                      <button
                        type="button"
                        onClick={() => void moderateForumReport(rep.id, 'RESTORE').then(refreshAll)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => void moderateForumReport(rep.id, 'DISMISS').then(refreshAll)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                      >
                        Dismiss
                      </button>
                      {targetAuthor && (
                        <button
                          type="button"
                          onClick={() =>
                            void suspendForumUser(targetAuthor.id, rep.reason, 24).then(refreshAll)
                          }
                          className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white"
                        >
                          Suspend 24h
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
                Active Suspensions
              </h3>
              <div className="space-y-2">
                {modQuery.data.suspensions.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{s.user.name}</p>
                      <p className="text-slate-500">
                        {s.reason} • Until {new Date(s.expiresAt).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void unsuspendForumUser(s.userId).then(refreshAll)}
                      className="rounded-lg bg-slate-800 px-2.5 py-1 text-white"
                    >
                      Lift
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
                Moderation Audit Log
              </h3>
              <div className="space-y-2">
                {modQuery.data.logs.slice(0, 15).map((l) => (
                  <div
                    key={l.id}
                    className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300"
                  >
                    <strong>{l.actor.name}</strong>: {l.action} ({l.targetType})
                    {l.reason ? ` — ${l.reason}` : ''}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Ask Question Modal */}
      <FormModal
        open={askOpen}
        title="Ask a Campus Question"
        subtitle="Use ```code``` blocks for snippets. Check similar questions before posting."
        maxWidthClass="max-w-2xl"
        errorMessage={askError}
        onClose={() => setAskOpen(false)}
      >
        <form onSubmit={handleAskSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Title
            </label>
            <input
              required
              minLength={8}
              value={askTitle}
              onChange={(e) => setAskTitle(e.target.value)}
              placeholder="e.g. How to implement Dijkstra's algorithm with a min-heap in C++?"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {similarQuery.data && similarQuery.data.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/30">
              <p className="mb-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                Similar questions already exist:
              </p>
              <ul className="space-y-1 text-xs">
                {similarQuery.data.map((sq) => (
                  <li key={sq.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setAskOpen(false);
                        setSelectedId(sq.id);
                      }}
                      className="text-left text-indigo-700 underline dark:text-indigo-300"
                    >
                      {sq.title} ({sq.answerCount} answers)
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Details (Markdown &amp; Code Blocks)
            </label>
            <textarea
              required
              minLength={15}
              rows={5}
              value={askBody}
              onChange={(e) => setAskBody(e.target.value)}
              placeholder="Describe what you tried, error messages, or concepts..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              value={askDepartmentId}
              onChange={(e) => setAskDepartmentId(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Optional Department</option>
              {metaQuery.data?.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} - {d.name}
                </option>
              ))}
            </select>
            <select
              value={askCourseId}
              onChange={(e) => setAskCourseId(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Optional Course</option>
              {metaQuery.data?.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} - {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Tags (comma-separated)
            </label>
            <input
              value={askTags}
              onChange={(e) => setAskTags(e.target.value)}
              placeholder="algorithms, graphs, exam-prep"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Optional Images (up to 4)
            </label>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => setAskImages(Array.from(e.target.files ?? []).slice(0, 4))}
              className="text-xs text-slate-600 dark:text-slate-300"
            />
          </div>

          <label className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
            <input
              type="checkbox"
              checked={askAnonymous}
              onChange={(e) => setAskAnonymous(e.target.checked)}
              className="mt-0.5 rounded border-slate-300"
            />
            <span>
              <strong>Post anonymously:</strong> Your identity is hidden from students and teachers.
              Moderators can still view authorship to enforce campus code-of-conduct rules.
            </span>
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAskOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={askMutation.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {askMutation.isPending ? 'Publishing...' : 'Publish Question'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Report Modal */}
      <FormModal
        open={Boolean(reportTarget)}
        title="Report Content"
        subtitle="Moderators review all reports and log every action."
        onClose={() => setReportTarget(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            reportMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Reason
            </label>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="Spam or off-topic">Spam or off-topic</option>
              <option value="Harassment or abusive language">Harassment or abusive language</option>
              <option value="Academic dishonesty">Academic dishonesty</option>
              <option value="Incorrect or misleading information">
                Incorrect or misleading information
              </option>
            </select>
          </div>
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
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700"
            >
              Submit Report
            </button>
          </div>
        </form>
      </FormModal>
    </div>
  );
}
