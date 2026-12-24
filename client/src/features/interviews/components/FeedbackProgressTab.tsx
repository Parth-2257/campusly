import { useQuery } from '@tanstack/react-query';
import { Award, Star, TrendingUp } from 'lucide-react';
import { fetchMyFeedbackProgress, type InterviewTopic } from '../api';

const TOPIC_LABELS: Record<InterviewTopic, string> = {
  HR: 'HR',
  TECHNICAL: 'Technical',
  APTITUDE: 'Aptitude',
  GROUP_DISCUSSION: 'Group Discussion',
};

export default function FeedbackProgressTab() {
  const { data, isLoading } = useQuery({
    queryKey: ['interviews', 'feedback', 'me'],
    queryFn: fetchMyFeedbackProgress,
  });

  if (isLoading || !data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Loading your feedback history...
      </div>
    );
  }

  const { summary, timeline, items } = data;

  return (
    <div className="space-y-6">
      {/* Summary Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Reviewed Sessions</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {summary.totalSessions}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Avg Overall</p>
          <p className="mt-1 flex items-center gap-1.5 text-2xl font-bold text-indigo-600 dark:text-indigo-400">
            {summary.avgOverall}/5
            {summary.scoreDelta !== null && (
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  summary.scoreDelta >= 0
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                {summary.scoreDelta >= 0 ? `+${summary.scoreDelta}` : summary.scoreDelta}
              </span>
            )}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Communication</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {summary.avgCommunication}/5
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Technical</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {summary.avgTechnical}/5
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Confidence</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {summary.avgConfidence}/5
          </p>
        </div>
      </div>

      {/* Progress Timeline */}
      {timeline.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <TrendingUp className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Score Progress Over Time
          </div>
          <div className="mt-4 space-y-3">
            {timeline.map((point) => (
              <div key={point.id} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Session #{point.index} • {TOPIC_LABELS[point.topic]} (
                    {new Date(point.date).toLocaleDateString('en-IN', { dateStyle: 'medium' })})
                  </span>
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                    Overall {point.overallScore}/5 (Comm {point.communication} • Tech{' '}
                    {point.technical} • Conf {point.confidence})
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-500"
                    style={{ width: `${Math.min(100, (point.overallScore / 5) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Detailed Feedback Cards */}
      {items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
          <Award className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
          <p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">
            No feedback received yet
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Complete a mock interview session and your mentor&apos;s ratings and notes will appear
            here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((fb) => (
            <div
              key={fb.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      {fb.mentor?.name ?? 'Mentor'}
                    </h3>
                    {fb.booking && (
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {TOPIC_LABELS[fb.booking.topic]}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {fb.booking?.slot.startTime
                      ? new Date(fb.booking.slot.startTime).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })
                      : new Date(fb.createdAt).toLocaleDateString('en-IN')}
                  </p>
                </div>

                <div className="flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-1.5 text-sm font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Star className="h-4 w-4 fill-current" />
                  {fb.overallScore} / 5
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/70">
                  <p className="text-slate-500 dark:text-slate-400">Communication</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                    {fb.communication}/5
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/70">
                  <p className="text-slate-500 dark:text-slate-400">Technical</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                    {fb.technical}/5
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/70">
                  <p className="text-slate-500 dark:text-slate-400">Confidence</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                    {fb.confidence}/5
                  </p>
                </div>
              </div>

              <p className="mt-4 text-sm text-slate-700 dark:text-slate-200">{fb.comments}</p>

              {(fb.strengths || fb.improvements) && (
                <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2 dark:border-slate-800">
                  {fb.strengths && (
                    <div>
                      <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Strengths
                      </p>
                      <p className="mt-0.5 text-slate-600 dark:text-slate-300">{fb.strengths}</p>
                    </div>
                  )}
                  {fb.improvements && (
                    <div>
                      <p className="font-semibold text-amber-700 dark:text-amber-400">
                        Areas to Improve
                      </p>
                      <p className="mt-0.5 text-slate-600 dark:text-slate-300">{fb.improvements}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
