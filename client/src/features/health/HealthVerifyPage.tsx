import { useSearchParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { verifyCertificatePublic } from './api';

export default function HealthVerifyPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';

  const { data, isLoading } = useQuery({
    queryKey: ['health', 'verify', token],
    queryFn: () => verifyCertificatePublic(token),
    enabled: Boolean(token),
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 dark:bg-slate-950">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {!token ? (
          <p className="text-sm text-rose-600">Missing verification token.</p>
        ) : isLoading ? (
          <p className="text-sm text-slate-500">Verifying certificate...</p>
        ) : data?.valid ? (
          <div className="space-y-3">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Valid Medical Certificate
            </h1>
            <p className="text-sm font-semibold text-indigo-600">{data.certificateNumber}</p>
            <div className="rounded-xl bg-slate-50 p-4 text-left text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200 space-y-1">
              <p>
                <strong>Student:</strong> {data.studentName}
              </p>
              <p>
                <strong>Issued By:</strong> {data.doctorName}
              </p>
              <p>
                <strong>Valid Period:</strong> {data.validFrom} to {data.validUntil} ({data.restDays}{' '}
                day(s))
              </p>
            </div>
            <p className="text-[11px] text-slate-500">No medical diagnosis is disclosed.</p>
          </div>
        ) : (
          <div className="space-y-2">
            <XCircle className="mx-auto h-12 w-12 text-rose-600" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Invalid Certificate
            </h1>
            <p className="text-xs text-slate-500">Reason: {data?.reason || 'Unknown'}</p>
          </div>
        )}
        <Link
          to="/health"
          className="mt-5 inline-block text-xs font-medium text-indigo-600 hover:underline"
        >
          Back to Campusly Health Centre
        </Link>
      </div>
    </div>
  );
}
