import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowBigDown,
  ArrowBigUp,
  ArrowLeft,
  BadgeCheck,
  Bell,
  CheckCircle2,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Reply,
  Search,
  Trash2,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import FormModal from '../../components/ui/FormModal';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import { createCampuslySocket } from '../../lib/socket';
import {
  addAnswerComment,
  addQuestionComment,
  createDoubtQuestion,
  deleteDoubtQuestion,
  fetchDoubtDetail,
  fetchDoubtImageObjectUrl,
  fetchDoubts,
  fetchDoubtsMeta,
  markBestDoubtAnswer,
  postDoubtAnswer,
  toggleVerifyDoubtAnswer,
  voteDoubtAnswer,
  voteDoubtQuestion,
  type DoubtComment,
  type DoubtFilterOption,
  type DoubtSortOption,
} from './api';

interface AnswerNotificationPayload {
  questionId: string;
  questionTitle: string;
  answeredBy: string;
  preview: string;
}

export default function DoubtsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isStaff = user?.role === 'TEACHER' || user?.role === 'ADMIN';

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [courseId, setCourseId] = useState('');
  const [tag, setTag] = useState('');
  const [filter, setFilter] = useState<DoubtFilterOption>('all');
  const [sort, setSort] = useState<DoubtSortOption>('newest');
  const [askOpen, setAskOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [notification, setNotification] = useState<AnswerNotificationPayload | null>(null);

  useEffect(() => {
    if (!user) return;
    const socket = createCampuslySocket();
    socket.on('doubt:answer:created', (payload: AnswerNotificationPayload) => {
      setNotification(payload);
      void queryClient.invalidateQueries({ queryKey: ['doubts'] });
    });
    return () => {
      socket.disconnect();
    };
  }, [queryClient, user]);

  const metaQuery = useQuery({
    queryKey: ['doubts', 'meta'],
    queryFn: fetchDoubtsMeta,
    enabled: Boolean(user),
  });

  const doubtsQuery = useQuery({
    queryKey: ['doubts', 'list', { search, courseId, tag, filter, sort }],
    queryFn: () =>
      fetchDoubts({
        search: search.trim() || undefined,
        courseId: courseId || undefined,
        tag: tag.trim() || undefined,
        filter,
        sort,
      }),
    enabled: Boolean(user) && !selectedId,
  });

  const voteQuestionMutation = useMutation({
    mutationFn: ({ id, value }: { id: string; value: 1 | -1 }) => voteDoubtQuestion(id, value),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['doubts'] }),
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        Please sign in on the Profile page to ask and answer doubts.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <MessageSquare className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Doubt Forum
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Ask course questions, discuss in threaded comments, upvote helpful answers, and get
            faculty-verified solutions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAskOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Ask Question
        </button>
      </div>

      {notification && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 shrink-0" />
            <span>
              <strong>{notification.answeredBy}</strong> answered your question &ldquo;
              {notification.questionTitle}&rdquo;
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedId(notification.questionId);
                setNotification(null);
              }}
              className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white"
            >
              View
            </button>
            <button
              type="button"
              onClick={() => setNotification(null)}
              className="text-xs underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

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

      {selectedId ? (
        <QuestionDetailView
          questionId={selectedId}
          currentUserId={user.id}
          isStaff={isStaff}
          onBack={() => setSelectedId(null)}
          onNotify={(type, message) => setToast({ type, message })}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 md:grid-cols-2 xl:grid-cols-5">
            <div className="relative xl:col-span-2">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search questions..."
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
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as DoubtFilterOption)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="all">Filter: All</option>
              <option value="unanswered">Unanswered</option>
              <option value="solved">Solved</option>
            </select>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as DoubtSortOption)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="newest">Sort: Newest</option>
              <option value="most_voted">Sort: Most Voted</option>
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

          {doubtsQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading questions...
            </div>
          ) : (doubtsQuery.data?.items ?? []).length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              No questions found. Be the first to ask!
            </div>
          ) : (
            <div className="space-y-3">
              {(doubtsQuery.data?.items ?? []).map((q) => (
                <div
                  key={q.id}
                  className="flex gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-indigo-200 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-800"
                >
                  <div className="flex flex-col items-center gap-0.5 pt-1">
                    <button
                      type="button"
                      onClick={() => voteQuestionMutation.mutate({ id: q.id, value: 1 })}
                      className={`rounded p-0.5 ${
                        q.myVote === 1
                          ? 'text-indigo-600 dark:text-indigo-400'
                          : 'text-slate-400 hover:text-indigo-600'
                      }`}
                      aria-label="Upvote question"
                    >
                      <ArrowBigUp className={`h-5 w-5 ${q.myVote === 1 ? 'fill-current' : ''}`} />
                    </button>
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      {q.voteScore}
                    </span>
                    <button
                      type="button"
                      onClick={() => voteQuestionMutation.mutate({ id: q.id, value: -1 })}
                      className={`rounded p-0.5 ${
                        q.myVote === -1
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-400 hover:text-rose-600'
                      }`}
                      aria-label="Downvote question"
                    >
                      <ArrowBigDown
                        className={`h-5 w-5 ${q.myVote === -1 ? 'fill-current' : ''}`}
                      />
                    </button>
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {q.course.code}
                      </span>
                      {q.status === 'SOLVED' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Solved
                        </span>
                      )}
                      {q.hasImage && (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <ImageIcon className="h-3 w-3" /> Image
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedId(q.id)}
                      className="text-left text-base font-semibold text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-400"
                    >
                      {q.title}
                    </button>
                    <p className="line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                      {q.description}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex flex-wrap gap-1.5">
                        {q.tags.map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setTag(t)}
                            className="rounded bg-slate-100 px-2 py-0.5 text-slate-600 hover:text-indigo-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            #{t}
                          </button>
                        ))}
                      </div>
                      <span>
                        {q.answerCount} {q.answerCount === 1 ? 'answer' : 'answers'} •{' '}
                        {q.author.name} • {new Date(q.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {askOpen && (
        <AskQuestionModal
          courses={metaQuery.data?.courses ?? []}
          onClose={() => setAskOpen(false)}
          onCreated={(id) => {
            setAskOpen(false);
            setSelectedId(id);
            setToast({ type: 'success', message: 'Question posted!' });
            void queryClient.invalidateQueries({ queryKey: ['doubts'] });
          }}
        />
      )}
    </div>
  );
}

function QuestionDetailView({
  questionId,
  currentUserId,
  isStaff,
  onBack,
  onNotify,
}: {
  questionId: string;
  currentUserId: string;
  isStaff: boolean;
  onBack: () => void;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [answerText, setAnswerText] = useState('');
  const [questionComment, setQuestionComment] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ['doubts', 'detail', questionId],
    queryFn: () => fetchDoubtDetail(questionId),
  });

  useEffect(() => {
    if (!detailQuery.data?.hasImage) {
      setImageUrl(null);
      return;
    }
    let revoked = false;
    let url: string | null = null;
    void fetchDoubtImageObjectUrl(questionId)
      .then((res) => {
        if (revoked) {
          URL.revokeObjectURL(res);
          return;
        }
        url = res;
        setImageUrl(res);
      })
      .catch(() => setImageUrl(null));
    return () => {
      revoked = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [detailQuery.data?.hasImage, questionId]);

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['doubts'] });

  const voteQ = useMutation({
    mutationFn: (value: 1 | -1) => voteDoubtQuestion(questionId, value),
    onSuccess: refresh,
    onError: (err) => onNotify('error', extractApiErrorMessage(err)),
  });

  const voteA = useMutation({
    mutationFn: ({ answerId, value }: { answerId: string; value: 1 | -1 }) =>
      voteDoubtAnswer(answerId, value),
    onSuccess: refresh,
    onError: (err) => onNotify('error', extractApiErrorMessage(err)),
  });

  const postAnswer = useMutation({
    mutationFn: () => postDoubtAnswer(questionId, answerText.trim()),
    onSuccess: () => {
      setAnswerText('');
      onNotify('success', 'Answer posted.');
      refresh();
    },
    onError: (err) => onNotify('error', extractApiErrorMessage(err)),
  });

  const bestMutation = useMutation({
    mutationFn: (answerId: string) => markBestDoubtAnswer(questionId, answerId),
    onSuccess: refresh,
    onError: (err) => onNotify('error', extractApiErrorMessage(err)),
  });

  const verifyMutation = useMutation({
    mutationFn: (answerId: string) => toggleVerifyDoubtAnswer(answerId),
    onSuccess: refresh,
    onError: (err) => onNotify('error', extractApiErrorMessage(err)),
  });

  const qCommentMutation = useMutation({
    mutationFn: ({ content, parentId }: { content: string; parentId?: string | null }) =>
      addQuestionComment(questionId, content, parentId),
    onSuccess: () => {
      setQuestionComment('');
      refresh();
    },
    onError: (err) => onNotify('error', extractApiErrorMessage(err)),
  });

  const aCommentMutation = useMutation({
    mutationFn: ({
      answerId,
      content,
      parentId,
    }: {
      answerId: string;
      content: string;
      parentId?: string | null;
    }) => addAnswerComment(answerId, content, parentId),
    onSuccess: refresh,
    onError: (err) => onNotify('error', extractApiErrorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteDoubtQuestion(questionId),
    onSuccess: () => {
      setConfirmDelete(false);
      onNotify('success', 'Question deleted.');
      onBack();
      refresh();
    },
    onError: (err) => onNotify('error', extractApiErrorMessage(err)),
  });

  if (detailQuery.isLoading) {
    return <p className="text-sm text-slate-500">Loading question...</p>;
  }
  if (detailQuery.isError || !detailQuery.data) {
    return (
      <div className="space-y-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm text-indigo-600"
        >
          <ArrowLeft className="h-4 w-4" /> Back to forum
        </button>
        <p className="text-sm text-rose-600">{extractApiErrorMessage(detailQuery.error)}</p>
      </div>
    );
  }

  const q = detailQuery.data;
  const canDelete = q.authorId === currentUserId || isStaff;

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400"
      >
        <ArrowLeft className="h-4 w-4" /> Back to all questions
      </button>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex gap-4">
          <div className="flex flex-col items-center gap-0.5">
            <button
              type="button"
              onClick={() => voteQ.mutate(1)}
              className={
                q.myVote === 1 ? 'text-indigo-600' : 'text-slate-400 hover:text-indigo-600'
              }
            >
              <ArrowBigUp className={`h-6 w-6 ${q.myVote === 1 ? 'fill-current' : ''}`} />
            </button>
            <span className="text-base font-bold text-slate-900 dark:text-white">
              {q.voteScore}
            </span>
            <button
              type="button"
              onClick={() => voteQ.mutate(-1)}
              className={q.myVote === -1 ? 'text-rose-600' : 'text-slate-400 hover:text-rose-600'}
            >
              <ArrowBigDown className={`h-6 w-6 ${q.myVote === -1 ? 'fill-current' : ''}`} />
            </button>
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {q.course.code} — {q.course.name}
                </span>
                {q.status === 'SOLVED' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Solved
                  </span>
                )}
              </div>
              {canDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              )}
            </div>

            <h2 className="text-xl font-bold text-slate-900 dark:text-white">{q.title}</h2>
            <p className="whitespace-pre-line text-sm text-slate-700 dark:text-slate-200">
              {q.description}
            </p>

            {imageUrl && (
              <img
                src={imageUrl}
                alt={q.imageName ?? 'Question attachment'}
                className="max-h-96 rounded-xl border border-slate-200 object-contain dark:border-slate-700"
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <div className="flex flex-wrap gap-1.5">
                {q.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800 dark:text-slate-300"
                  >
                    #{t}
                  </span>
                ))}
              </div>
              <span>
                Asked by <strong>{q.author.name}</strong> ({q.author.role}) •{' '}
                {new Date(q.createdAt).toLocaleString()}
              </span>
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              <CommentThread
                comments={q.comments}
                onReply={(parentId, content) => qCommentMutation.mutate({ parentId, content })}
              />
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (questionComment.trim()) {
                    qCommentMutation.mutate({ content: questionComment.trim() });
                  }
                }}
                className="flex gap-2"
              >
                <input
                  value={questionComment}
                  onChange={(e) => setQuestionComment(e.target.value)}
                  placeholder="Add a comment on this question..."
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <button
                  type="submit"
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Comment
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
          {q.answers.length} {q.answers.length === 1 ? 'Answer' : 'Answers'}
        </h3>

        {q.answers.map((ans) => (
          <AnswerCard
            key={ans.id}
            answer={ans}
            isQuestionOwner={q.isOwner}
            isStaff={isStaff}
            onVote={(value) => voteA.mutate({ answerId: ans.id, value })}
            onMarkBest={() => bestMutation.mutate(ans.id)}
            onVerify={() => verifyMutation.mutate(ans.id)}
            onComment={(content, parentId) =>
              aCommentMutation.mutate({ answerId: ans.id, content, parentId })
            }
          />
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (answerText.trim()) postAnswer.mutate();
        }}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Post Your Answer</h4>
        <textarea
          required
          rows={4}
          value={answerText}
          onChange={(e) => setAnswerText(e.target.value)}
          placeholder="Write a clear, helpful explanation..."
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={postAnswer.isPending}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {postAnswer.isPending ? 'Posting...' : 'Post Answer'}
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete question?"
        description="This will remove the question along with all its answers and comments."
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}

function AnswerCard({
  answer,
  isQuestionOwner,
  isStaff,
  onVote,
  onMarkBest,
  onVerify,
  onComment,
}: {
  answer: {
    id: string;
    content: string;
    voteScore: number;
    myVote: number;
    isVerified: boolean;
    isBestAnswer: boolean;
    createdAt: string;
    author: { name: string; role: string };
    verifiedBy: { name: string } | null;
    comments: DoubtComment[];
  };
  isQuestionOwner: boolean;
  isStaff: boolean;
  onVote: (value: 1 | -1) => void;
  onMarkBest: () => void;
  onVerify: () => void;
  onComment: (content: string, parentId?: string | null) => void;
}) {
  const [comment, setComment] = useState('');

  return (
    <div
      className={`rounded-2xl border p-5 shadow-xs ${
        answer.isBestAnswer
          ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20'
          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
      }`}
    >
      <div className="flex gap-4">
        <div className="flex flex-col items-center gap-0.5">
          <button
            type="button"
            onClick={() => onVote(1)}
            className={
              answer.myVote === 1 ? 'text-indigo-600' : 'text-slate-400 hover:text-indigo-600'
            }
          >
            <ArrowBigUp className={`h-5 w-5 ${answer.myVote === 1 ? 'fill-current' : ''}`} />
          </button>
          <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {answer.voteScore}
          </span>
          <button
            type="button"
            onClick={() => onVote(-1)}
            className={
              answer.myVote === -1 ? 'text-rose-600' : 'text-slate-400 hover:text-rose-600'
            }
          >
            <ArrowBigDown className={`h-5 w-5 ${answer.myVote === -1 ? 'fill-current' : ''}`} />
          </button>
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {answer.isBestAnswer && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" /> Best Answer
              </span>
            )}
            {answer.isVerified && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800 dark:bg-sky-950/70 dark:text-sky-300">
                <BadgeCheck className="h-3.5 w-3.5" /> Teacher Verified
                {answer.verifiedBy ? ` (${answer.verifiedBy.name})` : ''}
              </span>
            )}
          </div>

          <p className="whitespace-pre-line text-sm text-slate-800 dark:text-slate-200">
            {answer.content}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              <strong>{answer.author.name}</strong> ({answer.author.role}) •{' '}
              {new Date(answer.createdAt).toLocaleString()}
            </span>
            <div className="flex flex-wrap gap-2">
              {isQuestionOwner && (
                <button
                  type="button"
                  onClick={onMarkBest}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {answer.isBestAnswer ? 'Unmark Best' : 'Mark Best'}
                </button>
              )}
              {isStaff && (
                <button
                  type="button"
                  onClick={onVerify}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-300 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-50 dark:border-sky-800 dark:text-sky-300"
                >
                  <BadgeCheck className="h-3.5 w-3.5" />
                  {answer.isVerified ? 'Unverify' : 'Verify Answer'}
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <CommentThread
              comments={answer.comments}
              onReply={(parentId, content) => onComment(content, parentId)}
            />
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (comment.trim()) {
                  onComment(comment.trim(), null);
                  setComment('');
                }
              }}
              className="flex gap-2"
            >
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Reply or add comment..."
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Comment
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

function CommentThread({
  comments,
  depth = 0,
  onReply,
}: {
  comments: DoubtComment[];
  depth?: number;
  onReply: (parentId: string, content: string) => void;
}) {
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  if (comments.length === 0) return null;

  return (
    <div
      className={
        depth > 0
          ? 'ml-5 space-y-2 border-l-2 border-slate-200 pl-3 dark:border-slate-700'
          : 'space-y-2'
      }
    >
      {comments.map((c) => (
        <div key={c.id} className="space-y-1.5">
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60">
            <p className="text-slate-800 dark:text-slate-200">{c.content}</p>
            <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-500">
              <span>
                {c.author.name} ({c.author.role})
              </span>
              {depth < 3 && (
                <button
                  type="button"
                  onClick={() => setReplyTo(replyTo === c.id ? null : c.id)}
                  className="inline-flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <Reply className="h-3 w-3" /> Reply
                </button>
              )}
            </div>
          </div>

          {replyTo === c.id && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (replyText.trim()) {
                  onReply(c.id, replyText.trim());
                  setReplyText('');
                  setReplyTo(null);
                }
              }}
              className="ml-5 flex gap-2"
            >
              <input
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white"
              >
                Reply
              </button>
            </form>
          )}

          {c.replies.length > 0 && (
            <CommentThread comments={c.replies} depth={depth + 1} onReply={onReply} />
          )}
        </div>
      ))}
    </div>
  );
}

function AskQuestionModal({
  courses,
  onClose,
  onCreated,
}: {
  courses: Array<{ id: string; code: string; name: string }>;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const [tags, setTags] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      const form = new FormData();
      form.append('title', title);
      form.append('description', description);
      form.append('courseId', courseId);
      form.append('tags', tags);
      if (image) form.append('image', image);
      return createDoubtQuestion(form);
    },
    onSuccess: (q) => onCreated(q.id),
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    mutation.mutate();
  };

  return (
    <FormModal open title="Ask a Question" errorMessage={error} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Title
          </span>
          <input
            required
            minLength={5}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Summarize your doubt clearly..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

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

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Description
          </span>
          <textarea
            required
            minLength={10}
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Share what you tried and where you are stuck..."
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
            placeholder="deadlock, scheduling, lab"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Optional image (PNG, JPG, WebP, GIF; max 5 MB)
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => setImage(e.target.files?.[0] ?? null)}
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
            {mutation.isPending ? 'Posting...' : 'Post Question'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}
