import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Search, ShieldCheck, ShieldOff } from 'lucide-react';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import DataTable, { type DataTableColumn } from '../../../components/ui/DataTable';
import { extractApiErrorMessage } from '../../../lib/api';
import { fetchAdminAlumniProfiles, verifyAlumniProfile, type AlumniProfileItem } from '../api';

export default function AlumniVerifyTab() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [verifiedFilter, setVerifiedFilter] = useState<'' | 'false' | 'true'>('false');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<{
    profile: AlumniProfileItem;
    nextVerified: boolean;
  } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['alumni', 'admin', 'profiles', search, verifiedFilter, page],
    queryFn: () =>
      fetchAdminAlumniProfiles({
        search: search || undefined,
        verified: verifiedFilter || undefined,
        page,
      }),
  });

  const verifyMutation = useMutation({
    mutationFn: ({ id, isVerified }: { id: string; isVerified: boolean }) =>
      verifyAlumniProfile(id, isVerified),
    onSuccess: () => {
      setTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['alumni'] });
      void queryClient.invalidateQueries({ queryKey: ['interviews'] });
    },
  });

  const columns: DataTableColumn<AlumniProfileItem>[] = [
    {
      key: 'name',
      header: 'Alumnus',
      render: (p) => (
        <div>
          <p className="font-semibold text-slate-900 dark:text-white">{p.user.name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{p.user.email}</p>
        </div>
      ),
    },
    {
      key: 'company',
      header: 'Company & Role',
      render: (p) => (
        <div>
          <p className="font-medium text-slate-800 dark:text-slate-200">{p.company}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{p.jobRole}</p>
        </div>
      ),
    },
    {
      key: 'batch',
      header: 'Batch / Dept',
      render: (p) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {p.graduationYear} {p.department ? `• ${p.department.code}` : ''}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) =>
        p.isVerified ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Verified
          </span>
        ) : (
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Pending
          </span>
        ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (p) =>
        p.isVerified ? (
          <button
            type="button"
            onClick={() => setTarget({ profile: p, nextVerified: false })}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
          >
            <ShieldOff className="h-3.5 w-3.5" />
            Revoke
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setTarget({ profile: p, nextVerified: true })}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Verify
          </button>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <DataTable
        columns={columns}
        data={data?.items ?? []}
        rowKey={(p) => p.id}
        isLoading={isLoading}
        emptyMessage="No alumni profiles found for the selected filter."
        pagination={
          data?.pagination
            ? {
                page: data.pagination.page,
                totalPages: data.pagination.totalPages,
                total: data.pagination.total,
                onPageChange: setPage,
              }
            : undefined
        }
        toolbar={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search by name, email, or company..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <select
              value={verifiedFilter}
              onChange={(e) => {
                setVerifiedFilter(e.target.value as '' | 'false' | 'true');
                setPage(1);
              }}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="false">Pending Verification</option>
              <option value="true">Verified Only</option>
              <option value="">All Alumni Profiles</option>
            </select>
          </div>
        }
      />

      <ConfirmDialog
        open={Boolean(target)}
        title={target?.nextVerified ? 'Verify Alumni Account?' : 'Revoke Alumni Verification?'}
        description={
          target?.nextVerified
            ? `${target.profile.user.name} (${target.profile.company}) will appear in the Alumni Directory and can host mock interviews.`
            : `${target?.profile.user.name} will be hidden from the Alumni Directory.`
        }
        confirmLabel={target?.nextVerified ? 'Verify Alumnus' : 'Revoke Verification'}
        variant={target?.nextVerified ? 'primary' : 'danger'}
        isLoading={verifyMutation.isPending}
        errorMessage={verifyMutation.error ? extractApiErrorMessage(verifyMutation.error) : null}
        onCancel={() => setTarget(null)}
        onConfirm={() => {
          if (target) {
            verifyMutation.mutate({ id: target.profile.id, isVerified: target.nextVerified });
          }
        }}
      />
    </div>
  );
}
