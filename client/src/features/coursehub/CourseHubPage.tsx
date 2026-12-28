import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Megaphone, MessageSquare, BarChart3, CheckCircle2 } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import {
  acceptAnswer,
  createAnnouncement,
  createAnswer,
  createQuestion,
  getCourseHubOverview,
  getStudentProgress,
  getTeacherAnalytics,
} from './api';

interface CourseOption {
  id: string;
  code: string;
  name: string;
}

export default function CourseHubPage() {
  const { user } = useAuth();
  const isTeacher = user?.role === 'TEACHER' || user?.role === 'ADMIN';
  const qc = useQueryClient();

  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [qTitle, setQTitle] = useState('');
  const [qBody, setQBody] = useState('');
  const [qAnon, setQAnon] = useState(false);
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

  const { data: courses = [] } = useQuery({
    queryKey: ['assignments-meta-courses'],
    queryFn: async () => {
      const res = await api.get<{ data: { courses: CourseOption[] } }>('/assignments/meta');
      return res.data.data.courses;
    },
  });

  const activeCourseId = selectedCourseId || courses[0]?.id || '';

  const { data: overview } = useQuery({
    queryKey: ['coursehub-overview', activeCourseId],
    queryFn: () => getCourseHubOverview(activeCourseId),
    enabled: Boolean(activeCourseId),
  });

  const { data: studentProgress } = useQuery({
    queryKey: ['coursehub-student-progress', activeCourseId],
    queryFn: () => getStudentProgress(activeCourseId),
    enabled: Boolean(activeCourseId) && !isTeacher,
  });

  const { data: teacherAnalytics } = useQuery({
    queryKey: ['coursehub-teacher-analytics', activeCourseId],
    queryFn: () => getTeacherAnalytics(activeCourseId),
    enabled: Boolean(activeCourseId) && isTeacher,
  });

  const annMutation = useMutation({
    mutationFn: () => createAnnouncement(activeCourseId, { title: annTitle, body: annBody }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['coursehub-overview', activeCourseId] });
      setAnnTitle('');
      setAnnBody('');
    },
  });

  const qMutation = useMutation({
    mutationFn: () =>
      createQuestion(activeCourseId, { title: qTitle, body: qBody, isAnonymous: qAnon }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['coursehub-overview', activeCourseId] });
      setQTitle('');
      setQBody('');
      setQAnon(false);
    },
  });

  const ansMutation = useMutation({
    mutationFn: ({ questionId, body }: { questionId: string; body: string }) =>
      createAnswer(questionId, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['coursehub-overview', activeCourseId] }),
  });

  const acceptMutation = useMutation({
    mutationFn: ({ questionId, answerId }: { questionId: string; answerId: string }) =>
      acceptAnswer(questionId, answerId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['coursehub-overview', activeCourseId] }),
  });

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Course Hub</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Announcements, threaded Q&amp;A, and course progress analytics.
          </p>
        </div>
        <select
          value={activeCourseId}
          onChange={(e) => setSelectedCourseId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} - {c.name}
            </option>
          ))}
        </select>
      </div>

      {!isTeacher && studentProgress && (
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500">Completion</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              {studentProgress.completionRate}%
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500">Submitted</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              {studentProgress.submittedCount} / {studentProgress.totalAssignments}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500">Average Grade</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              {studentProgress.averagePercent !== null ? `${studentProgress.averagePercent}%` : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs text-slate-500">Late Submissions</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              {studentProgress.lateCount}
            </div>
          </div>
        </div>
      )}

      {isTeacher && teacherAnalytics && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
            <BarChart3 className="h-4 w-4 text-indigo-500" />
            Course Analytics
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500">
                Grade Distribution
              </h3>
              <div className="grid grid-cols-4 gap-2 text-center">
                {Object.entries(teacherAnalytics.gradeDistribution).map(([bucket, count]) => (
                  <div key={bucket} className="rounded bg-slate-50 p-2 dark:bg-slate-800">
                    <div className="text-lg font-bold text-slate-900 dark:text-white">{count}</div>
                    <div className="text-xs text-slate-500">{bucket}</div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500">
                Students at Risk ({teacherAnalytics.atRiskStudents.length})
              </h3>
              {teacherAnalytics.atRiskStudents.length === 0 ? (
                <p className="text-xs text-slate-500">No students currently flagged at risk.</p>
              ) : (
                <ul className="space-y-1 text-xs">
                  {teacherAnalytics.atRiskStudents.slice(0, 5).map((s) => (
                    <li key={s.studentId} className="flex justify-between">
                      <span>{s.name}</span>
                      <span className="text-rose-600">
                        {s.missedCount} missed, {s.lateCount} late
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
            <Megaphone className="h-4 w-4 text-indigo-500" />
            Announcements
          </div>
          {isTeacher && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                annMutation.mutate();
              }}
              className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <input
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement title"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <textarea
                required
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Write announcement..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                Post Announcement
              </button>
            </form>
          )}
          <div className="space-y-3">
            {(overview?.announcements || []).map((a) => (
              <div
                key={a.id}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="font-semibold text-slate-900 dark:text-white">{a.title}</div>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{a.body}</p>
                <div className="mt-2 text-xs text-slate-400">
                  {a.author.name} · {new Date(a.createdAt).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
            <MessageSquare className="h-4 w-4 text-emerald-500" />
            Course Q&amp;A
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              qMutation.mutate();
            }}
            className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <input
              required
              value={qTitle}
              onChange={(e) => setQTitle(e.target.value)}
              placeholder="Ask a question..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <textarea
              required
              value={qBody}
              onChange={(e) => setQBody(e.target.value)}
              placeholder="Describe your question..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={qAnon}
                  onChange={(e) => setQAnon(e.target.checked)}
                />
                Post anonymously to classmates
              </label>
              <button
                type="submit"
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
              >
                Ask Question
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {(overview?.questions || []).map((q) => (
              <div
                key={q.id}
                className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-white">{q.title}</span>
                  {q.isResolved && (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> Resolved
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300">{q.body}</p>
                <div className="text-xs text-slate-400">Asked by {q.author.name}</div>

                <div className="space-y-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                  {q.answers.map((ans) => (
                    <div
                      key={ans.id}
                      className={`rounded-lg p-2 text-xs ${
                        ans.isAccepted
                          ? 'bg-emerald-50 dark:bg-emerald-950/40'
                          : 'bg-slate-50 dark:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{ans.author.name}</span>
                        {!ans.isAccepted && (
                          <button
                            onClick={() =>
                              acceptMutation.mutate({ questionId: q.id, answerId: ans.id })
                            }
                            className="text-indigo-600 hover:underline"
                          >
                            Mark Accepted
                          </button>
                        )}
                      </div>
                      <p className="mt-1">{ans.body}</p>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input
                      value={answerDrafts[q.id] || ''}
                      onChange={(e) =>
                        setAnswerDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Write an answer..."
                      className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    <button
                      onClick={() => {
                        const body = (answerDrafts[q.id] || '').trim();
                        if (!body) return;
                        ansMutation.mutate({ questionId: q.id, body });
                        setAnswerDrafts((prev) => ({ ...prev, [q.id]: '' }));
                      }}
                      className="rounded bg-slate-800 px-2.5 py-1 text-xs text-white dark:bg-slate-700"
                    >
                      Reply
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
