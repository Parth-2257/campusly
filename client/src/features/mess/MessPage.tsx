import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Star, Utensils } from 'lucide-react';
import ProtectedImage from '../../components/ui/ProtectedImage';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import { hostelApi } from '../hostel/hostel.api';
import { messApi } from './mess.api';

const DAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
] as const;

const MEALS = ['BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER'] as const;

export default function MessPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isWarden = user?.role === 'WARDEN' || user?.role === 'ADMIN';

  const tomorrowIso = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const todayIso = new Date().toISOString().slice(0, 10);

  const [tab, setTab] = useState<'menu' | 'skip' | 'feedback' | 'manage'>('menu');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [skipForm, setSkipForm] = useState({
    mealDate: tomorrowIso,
    mealType: 'LUNCH',
    reason: '',
  });
  const [rateForm, setRateForm] = useState({
    mealDate: todayIso,
    mealType: 'LUNCH',
    rating: 4,
    comment: '',
  });
  const [issueForm, setIssueForm] = useState({
    mealDate: todayIso,
    mealType: 'LUNCH',
    description: '',
  });
  const [issuePhoto, setIssuePhoto] = useState<File | null>(null);
  const [menuForm, setMenuForm] = useState({
    hostelId: '',
    dayOfWeek: 'MONDAY',
    breakfast: '',
    lunch: '',
    snacks: '',
    dinner: '',
  });

  const hostelsQuery = useQuery({
    queryKey: ['hostel', 'list'],
    queryFn: hostelApi.listHostels,
    enabled: Boolean(user) && isWarden,
  });
  const menuQuery = useQuery({
    queryKey: ['mess', 'menu'],
    queryFn: () => messApi.getMenu(),
    enabled: Boolean(user),
  });
  const mySkipsQuery = useQuery({
    queryKey: ['mess', 'skips'],
    queryFn: messApi.getMySkips,
    enabled: Boolean(user) && !isWarden && tab === 'skip',
  });
  const countsQuery = useQuery({
    queryKey: ['mess', 'counts', tomorrowIso],
    queryFn: () => messApi.getExpectedCounts({ date: tomorrowIso }),
    enabled: Boolean(user) && isWarden && tab === 'manage',
  });
  const feedbackQuery = useQuery({
    queryKey: ['mess', 'feedback'],
    queryFn: () => messApi.getFeedback(),
    enabled: Boolean(user) && isWarden && tab === 'feedback',
  });
  const issuesQuery = useQuery({
    queryKey: ['mess', 'issues'],
    queryFn: () => messApi.listIssues(),
    enabled: Boolean(user) && tab === 'feedback',
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['mess'] });

  const skipMut = useMutation({
    mutationFn: messApi.skipMeal,
    onSuccess: () => {
      invalidate();
      setToast({ type: 'success', message: 'Meal skip saved for rebate calculation.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const cancelSkipMut = useMutation({
    mutationFn: messApi.cancelSkip,
    onSuccess: () => {
      invalidate();
      setToast({ type: 'success', message: 'Meal skip cancelled.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const rateMut = useMutation({
    mutationFn: messApi.rateMeal,
    onSuccess: () => {
      setRateForm({ ...rateForm, comment: '' });
      invalidate();
      setToast({ type: 'success', message: 'Thank you for rating the meal!' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const issueMut = useMutation({
    mutationFn: messApi.reportIssue,
    onSuccess: () => {
      setIssueForm({ ...issueForm, description: '' });
      setIssuePhoto(null);
      invalidate();
      setToast({ type: 'success', message: 'Food quality issue reported.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const upsertMenuMut = useMutation({
    mutationFn: messApi.upsertMenu,
    onSuccess: () => {
      invalidate();
      setToast({ type: 'success', message: 'Mess menu updated.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Hostel Mess</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Weekly mess menu (separate from Canteen), meal skips, ratings, and food quality reports
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('menu')}
            className={`rounded-xl px-3.5 py-2 text-sm font-medium ${tab === 'menu' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
          >
            Weekly Menu
          </button>
          {!isWarden && (
            <button
              type="button"
              onClick={() => setTab('skip')}
              className={`rounded-xl px-3.5 py-2 text-sm font-medium ${tab === 'skip' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
            >
              Skip Meal (Rebate)
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('feedback')}
            className={`rounded-xl px-3.5 py-2 text-sm font-medium ${tab === 'feedback' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
          >
            Ratings &amp; Issues
          </button>
          {isWarden && (
            <button
              type="button"
              onClick={() => setTab('manage')}
              className={`rounded-xl px-3.5 py-2 text-sm font-medium ${tab === 'manage' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
            >
              Manage &amp; Counts
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-sm ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
          }`}
        >
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {tab === 'menu' && (
        <div className="space-y-4">
          {menuQuery.data?.today && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-5 dark:border-indigo-900 dark:bg-indigo-950/30">
              <p className="flex items-center gap-2 text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                <Utensils className="h-4 w-4" /> Today ({menuQuery.data.todayDay})
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-500">Breakfast</p>
                  <p className="mt-0.5 text-slate-900 dark:text-white">
                    {menuQuery.data.today.breakfast}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-500">Lunch</p>
                  <p className="mt-0.5 text-slate-900 dark:text-white">
                    {menuQuery.data.today.lunch}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-500">Snacks</p>
                  <p className="mt-0.5 text-slate-900 dark:text-white">
                    {menuQuery.data.today.snacks}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-500">Dinner</p>
                  <p className="mt-0.5 text-slate-900 dark:text-white">
                    {menuQuery.data.today.dinner}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {menuQuery.data?.week?.map(
              (m: {
                id: string;
                dayOfWeek: string;
                breakfast: string;
                lunch: string;
                snacks: string;
                dinner: string;
              }) => (
                <div
                  key={m.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {m.dayOfWeek}
                  </h3>
                  <dl className="mt-2 space-y-1.5 text-slate-600 dark:text-slate-300">
                    <div>
                      <dt className="font-medium text-slate-500">Breakfast</dt>
                      <dd>{m.breakfast}</dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-500">Lunch</dt>
                      <dd>{m.lunch}</dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-500">Snacks</dt>
                      <dd>{m.snacks}</dd>
                    </div>
                    <div>
                      <dt className="font-medium text-slate-500">Dinner</dt>
                      <dd>{m.dinner}</dd>
                    </div>
                  </dl>
                </div>
              ),
            )}
          </div>
          {!menuQuery.data?.week?.length && (
            <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-slate-500">
              No weekly mess menu published yet.
            </p>
          )}
        </div>
      )}

      {tab === 'skip' && !isWarden && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              skipMut.mutate(skipForm);
            }}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="font-semibold text-slate-900 dark:text-white">
              Skip Meal in Advance (Rebate Counting)
            </h2>
            <p className="text-xs text-slate-500">
              Meals must be skipped before the cut-off time (default 2 hours prior).
            </p>
            <input
              required
              type="date"
              value={skipForm.mealDate}
              onChange={(e) => setSkipForm({ ...skipForm, mealDate: e.target.value })}
              className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <select
              value={skipForm.mealType}
              onChange={(e) => setSkipForm({ ...skipForm, mealType: e.target.value })}
              className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {MEALS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <input
              placeholder="Reason (optional)"
              value={skipForm.reason}
              onChange={(e) => setSkipForm({ ...skipForm, reason: e.target.value })}
              className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm text-white">
              Mark Meal as Skipped
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              My Skipped Meals ({mySkipsQuery.data?.rebateEligibleMeals ?? 0} rebate-eligible)
            </p>
            <ul className="mt-3 space-y-2 text-xs">
              {mySkipsQuery.data?.skips?.map(
                (s: { id: string; mealDate: string; mealType: string; reason?: string | null }) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60"
                  >
                    <span>
                      {s.mealDate.slice(0, 10)} • <strong>{s.mealType}</strong>
                      {s.reason ? ` (${s.reason})` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => cancelSkipMut.mutate(s.id)}
                      className="text-rose-600 hover:underline"
                    >
                      Cancel
                    </button>
                  </li>
                ),
              )}
            </ul>
          </div>
        </div>
      )}

      {tab === 'feedback' && (
        <div className="grid gap-6 lg:grid-cols-2">
          {!isWarden ? (
            <>
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  rateMut.mutate(rateForm);
                }}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <h2 className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                  <Star className="h-4 w-4 text-amber-500" /> Rate a Meal (1–5)
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="date"
                    value={rateForm.mealDate}
                    onChange={(e) => setRateForm({ ...rateForm, mealDate: e.target.value })}
                    className="rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                  <select
                    value={rateForm.mealType}
                    onChange={(e) => setRateForm({ ...rateForm, mealType: e.target.value })}
                    className="rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    {MEALS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <select
                  value={rateForm.rating}
                  onChange={(e) => setRateForm({ ...rateForm, rating: Number(e.target.value) })}
                  className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} Star{n > 1 ? 's' : ''}
                    </option>
                  ))}
                </select>
                <textarea
                  placeholder="Optional comment"
                  value={rateForm.comment}
                  onChange={(e) => setRateForm({ ...rateForm, comment: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm text-white"
                >
                  Submit Rating
                </button>
              </form>

              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault();
                  const fd = new FormData();
                  fd.append('mealDate', issueForm.mealDate);
                  fd.append('mealType', issueForm.mealType);
                  fd.append('description', issueForm.description);
                  if (issuePhoto) fd.append('photo', issuePhoto);
                  issueMut.mutate(fd);
                }}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <h2 className="flex items-center gap-1.5 font-semibold text-rose-600">
                  <AlertTriangle className="h-4 w-4" /> Report Food Quality Issue
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="date"
                    value={issueForm.mealDate}
                    onChange={(e) => setIssueForm({ ...issueForm, mealDate: e.target.value })}
                    className="rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                  <select
                    value={issueForm.mealType}
                    onChange={(e) => setIssueForm({ ...issueForm, mealType: e.target.value })}
                    className="rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    {MEALS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  required
                  placeholder="Describe the food quality issue..."
                  value={issueForm.description}
                  onChange={(e) => setIssueForm({ ...issueForm, description: e.target.value })}
                  className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setIssuePhoto(e.target.files?.[0] ?? null)}
                  className="text-xs"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-rose-600 px-4 py-2 text-sm text-white"
                >
                  Report Issue
                </button>
              </form>
            </>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-3 font-semibold text-slate-900 dark:text-white">
                Aggregated Meal Ratings
              </h2>
              <ul className="space-y-2 text-xs">
                {feedbackQuery.data?.byMealAndDay?.map(
                  (r: { mealDate: string; mealType: string; avgRating: number; count: number }) => (
                    <li
                      key={`${r.mealDate}-${r.mealType}`}
                      className="flex justify-between rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/60"
                    >
                      <span>
                        {r.mealDate} • <strong>{r.mealType}</strong>
                      </span>
                      <span className="font-semibold text-amber-600">
                        {r.avgRating} / 5 ({r.count} ratings)
                      </span>
                    </li>
                  ),
                )}
              </ul>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
            <h2 className="mb-3 font-semibold text-slate-900 dark:text-white">
              Food Quality Issues
            </h2>
            <div className="space-y-2">
              {issuesQuery.data?.map(
                (i: {
                  id: string;
                  mealDate: string;
                  mealType: string;
                  description: string;
                  status: string;
                  photoKey?: string | null;
                }) => (
                  <div
                    key={i.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="flex items-center gap-3">
                      {i.photoKey && (
                        <ProtectedImage
                          apiPath={`/mess/issues/${i.id}/photo`}
                          alt="Food issue"
                          className="h-14 w-14 rounded-lg object-cover"
                        />
                      )}
                      <div>
                        <p className="font-medium text-slate-900 dark:text-white">
                          {i.mealDate.slice(0, 10)} • {i.mealType} ({i.status})
                        </p>
                        <p className="text-slate-600 dark:text-slate-400">{i.description}</p>
                      </div>
                    </div>
                  </div>
                ),
              )}
              {!issuesQuery.data?.length && (
                <p className="text-xs text-slate-500">No food quality issues reported.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'manage' && isWarden && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              upsertMenuMut.mutate(menuForm);
            }}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="font-semibold text-slate-900 dark:text-white">Publish Weekly Menu</h2>
            <select
              required
              value={menuForm.hostelId}
              onChange={(e) => setMenuForm({ ...menuForm, hostelId: e.target.value })}
              className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Select hostel</option>
              {hostelsQuery.data?.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            <select
              value={menuForm.dayOfWeek}
              onChange={(e) => setMenuForm({ ...menuForm, dayOfWeek: e.target.value })}
              className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            {(['breakfast', 'lunch', 'snacks', 'dinner'] as const).map((field) => (
              <input
                key={field}
                required
                placeholder={field.charAt(0).toUpperCase() + field.slice(1)}
                value={menuForm[field]}
                onChange={(e) => setMenuForm({ ...menuForm, [field]: e.target.value })}
                className="w-full rounded-xl border px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            ))}
            <button type="submit" className="rounded-xl bg-indigo-600 px-4 py-2 text-sm text-white">
              Save Menu Day
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="font-semibold text-slate-900 dark:text-white">
              Expected Meal Counts ({tomorrowIso})
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Total active residents: {countsQuery.data?.totalResidents ?? 0}
            </p>
            <div className="mt-4 space-y-2.5">
              {countsQuery.data?.meals?.map(
                (m: { mealType: string; expectedCount: number; skipped: number }) => (
                  <div
                    key={m.mealType}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-slate-800/60"
                  >
                    <span className="font-medium text-slate-900 dark:text-white">{m.mealType}</span>
                    <span className="text-xs text-slate-500">
                      <strong className="text-emerald-600">{m.expectedCount}</strong> expected •{' '}
                      {m.skipped} skipped
                    </span>
                  </div>
                ),
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
