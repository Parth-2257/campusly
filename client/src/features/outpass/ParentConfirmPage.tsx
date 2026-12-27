import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { extractApiErrorMessage } from '../../lib/api';
import { outpassApi } from './outpass.api';

export default function ParentConfirmPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [code, setCode] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const confirmMut = useMutation({
    mutationFn: (decision: 'CONFIRMED' | 'DECLINED') =>
      outpassApi.parentConfirm({ token, code: code.trim() || undefined, decision }),
    onSuccess: (res) => {
      setError(null);
      setDone(res.parentConfirmStatus);
    },
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
      <div className="w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="text-center">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Parent Leave Confirmation
          </h1>
          <p className="mt-1 text-xs text-slate-500">Campusly Hostel Outpass Verification</p>
        </div>

        {!token ? (
          <div className="rounded-xl bg-amber-50 p-4 text-center text-sm text-amber-800">
            Missing confirmation token in URL.
          </div>
        ) : done ? (
          <div className="flex flex-col items-center gap-2 rounded-xl bg-emerald-50 p-5 text-center text-emerald-800">
            <CheckCircle2 className="h-8 w-8" />
            <p className="font-semibold">Decision Recorded: {done}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {error && (
              <div className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">
                <ShieldAlert className="h-4 w-4 shrink-0" /> {error}
              </div>
            )}
            <input
              placeholder="Confirmation code (optional if using signed link)"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={confirmMut.isPending}
                onClick={() => confirmMut.mutate('CONFIRMED')}
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-medium text-white"
              >
                Approve Leave
              </button>
              <button
                type="button"
                disabled={confirmMut.isPending}
                onClick={() => confirmMut.mutate('DECLINED')}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-medium text-white"
              >
                Decline
              </button>
            </div>
          </div>
        )}

        <div className="text-center">
          <Link to="/" className="text-xs font-medium text-indigo-600 hover:underline">
            Open Campusly App
          </Link>
        </div>
      </div>
    </div>
  );
}
