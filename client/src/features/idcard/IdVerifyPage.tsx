import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { getHolderInitials, verifyIdCardToken } from './idcard.api';

export default function IdVerifyPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';

  const verifyQuery = useQuery({
    queryKey: ['public-id-verify', token],
    queryFn: () => verifyIdCardToken(token),
    enabled: Boolean(token),
    retry: 0,
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-base font-bold text-white">
            C
          </div>
          <h1 className="mt-3 text-lg font-bold text-slate-900 dark:text-white">
            Campusly ID Verification
          </h1>
          <p className="text-xs text-slate-500">Official Cryptographic Identity Check</p>
        </div>

        {!token ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            No verification token provided in URL.
          </div>
        ) : verifyQuery.isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Verifying ID token...</div>
        ) : verifyQuery.data?.valid && verifyQuery.data.holder ? (
          <div className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-center dark:border-emerald-900 dark:bg-emerald-950/30">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-1 text-xs font-bold text-white">
              <ShieldCheck className="h-4 w-4" /> VALID ID CARD
            </div>
            <div className="flex flex-col items-center">
              {verifyQuery.data.holder.avatarUrl ? (
                <img
                  src={verifyQuery.data.holder.avatarUrl}
                  alt={verifyQuery.data.holder.name}
                  className="h-24 w-24 rounded-2xl border-2 border-emerald-300 object-cover"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-2xl bg-emerald-200 text-2xl font-bold text-emerald-800">
                  {getHolderInitials(verifyQuery.data.holder.name)}
                </div>
              )}
              <h2 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">
                {verifyQuery.data.holder.name}
              </h2>
              <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">
                {verifyQuery.data.holder.role.replace(/_/g, ' ')}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {verifyQuery.data.holder.department
                  ? `${verifyQuery.data.holder.department.code} — ${verifyQuery.data.holder.department.name}`
                  : 'Campus Operations'}
              </p>
              {verifyQuery.data.cardNumber && (
                <p className="mt-2 font-mono text-xs text-slate-500">
                  {verifyQuery.data.cardNumber} • Valid until{' '}
                  {verifyQuery.data.validUntil?.slice(0, 10)}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50/70 p-5 text-center dark:border-rose-900 dark:bg-rose-950/30">
            <div className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-4 py-1 text-xs font-bold text-white">
              <ShieldAlert className="h-4 w-4" /> {verifyQuery.data?.status ?? 'INVALID'}
            </div>
            <p className="text-sm text-rose-800 dark:text-rose-200">
              {verifyQuery.data?.reason ?? 'Unable to verify this ID card token.'}
            </p>
          </div>
        )}

        <div className="mt-6 text-center">
          <Link
            to="/"
            className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Open Campusly App
          </Link>
        </div>
      </div>
    </div>
  );
}
