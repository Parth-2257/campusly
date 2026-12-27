import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  CreditCard,
  Download,
  FileDown,
  Plus,
  Receipt,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import FormModal from '../../components/ui/FormModal';
import {
  assignFeeStructure,
  createFeeStructure,
  downloadFeeReceipt,
  exportDefaultersCsv,
  fetchAdminFeeDashboard,
  fetchFeeStructures,
  fetchMyFees,
  formatPaise,
  initiatePayment,
  manualMarkFeePaid,
  sendFeeDueReminders,
  verifyPayment,
  type FeeCategory,
  type InitiatedPaymentOrder,
  type StudentFeeItem,
} from './fees.api';

export default function FeesPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState<'my' | 'dashboard' | 'structures'>(() =>
    user?.role === 'ADMIN' ? 'dashboard' : 'my',
  );
  const [banner, setBanner] = useState<string | null>(null);

  // Checkout modal state
  const [checkoutFee, setCheckoutFee] = useState<StudentFeeItem | null>(null);
  const [activeOrder, setActiveOrder] = useState<InitiatedPaymentOrder | null>(null);

  // Admin modals
  const [createStructOpen, setCreateStructOpen] = useState(false);
  const [structName, setStructName] = useState('');
  const [structCategory, setStructCategory] = useState<FeeCategory>('TUITION');
  const [structDeptId, setStructDeptId] = useState('');
  const [structSemester, setStructSemester] = useState('');
  const [structAmountInr, setStructAmountInr] = useState('45000');
  const [structDueDate, setStructDueDate] = useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  );
  const [structLatePerDay, setStructLatePerDay] = useState('50');
  const [structLateCap, setStructLateCap] = useState('1500');
  const [structYear, setStructYear] = useState('2026-27');

  const [manualTarget, setManualTarget] = useState<{
    studentFeeId: string;
    studentName: string;
    feeName: string;
    balancePaise: number;
  } | null>(null);
  const [manualMethod, setManualMethod] = useState<'CASH' | 'CHEQUE'>('CASH');
  const [manualRef, setManualRef] = useState('');
  const [manualReason, setManualReason] = useState('');

  // Queries
  const myFeesQuery = useQuery({
    queryKey: ['fees-my'],
    queryFn: fetchMyFees,
    enabled: Boolean(user && tab === 'my'),
  });

  const adminDashQuery = useQuery({
    queryKey: ['fees-admin-dashboard'],
    queryFn: fetchAdminFeeDashboard,
    enabled: Boolean(user && isAdmin),
  });

  const structuresQuery = useQuery({
    queryKey: ['fees-structures'],
    queryFn: fetchFeeStructures,
    enabled: Boolean(user && isAdmin && tab === 'structures'),
  });

  // Mutations
  const initiateMutation = useMutation({
    mutationFn: initiatePayment,
    onSuccess: (order) => {
      setActiveOrder(order);
    },
  });

  const verifyMutation = useMutation({
    mutationFn: verifyPayment,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['fees-my'] });
      queryClient.invalidateQueries({ queryKey: ['fees-admin-dashboard'] });
      setCheckoutFee(null);
      setActiveOrder(null);
      setBanner(
        `Payment confirmed! Receipt ${res.payment.receiptNumber ?? ''} is ready to download.`,
      );
    },
  });

  const createStructMutation = useMutation({
    mutationFn: createFeeStructure,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fees-structures'] });
      setCreateStructOpen(false);
      setStructName('');
      setBanner('Fee structure created.');
    },
  });

  const assignMutation = useMutation({
    mutationFn: ({ id }: { id: string }) => assignFeeStructure(id, { assignAllMatching: true }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['fees-structures'] });
      queryClient.invalidateQueries({ queryKey: ['fees-admin-dashboard'] });
      setBanner(
        `Assigned fee to ${res.assignedCount} new student(s) (${res.totalMatching} matching).`,
      );
    },
  });

  const manualPayMutation = useMutation({
    mutationFn: manualMarkFeePaid,
    onSuccess: (payment) => {
      queryClient.invalidateQueries({ queryKey: ['fees-admin-dashboard'] });
      setManualTarget(null);
      setManualRef('');
      setManualReason('');
      setBanner(`Manual payment recorded (${payment.receiptNumber}) and logged in audit trail.`);
    },
  });

  const remindersMutation = useMutation({
    mutationFn: sendFeeDueReminders,
    onSuccess: () => setBanner('Fee due reminders dispatched to students.'),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        Please sign in on the Profile page to access Fee Payment.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Fee Payment</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Track dues, pay securely in test mode, download PDF receipts, and manage collections.
          </p>
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={remindersMutation.isPending}
              onClick={() => remindersMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Bell className="h-3.5 w-3.5" /> Send Reminders
            </button>
            <button
              type="button"
              onClick={() => setCreateStructOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" /> New Fee Structure
            </button>
          </div>
        )}
      </div>

      {banner && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {!isAdmin && (
          <button
            type="button"
            onClick={() => setTab('my')}
            className={`rounded-xl px-4 py-2 text-sm font-medium ${
              tab === 'my'
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            My Fees &amp; Receipts
          </button>
        )}
        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => setTab('dashboard')}
              className={`rounded-xl px-4 py-2 text-sm font-medium ${
                tab === 'dashboard'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              Collections Dashboard
            </button>
            <button
              type="button"
              onClick={() => setTab('structures')}
              className={`rounded-xl px-4 py-2 text-sm font-medium ${
                tab === 'structures'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              Fee Structures
            </button>
            <button
              type="button"
              onClick={() => setTab('my')}
              className={`rounded-xl px-4 py-2 text-sm font-medium ${
                tab === 'my'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              My Fees
            </button>
          </>
        )}
      </div>

      {/* STUDENT MY FEES TAB */}
      {tab === 'my' && (
        <div className="space-y-6">
          {myFeesQuery.data && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs font-medium uppercase text-slate-500">Pending Dues</p>
                <p className="mt-2 text-2xl font-bold text-rose-600">
                  {formatPaise(myFeesQuery.data.summary.totalDuePaise)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs font-medium uppercase text-slate-500">Total Paid</p>
                <p className="mt-2 text-2xl font-bold text-emerald-600">
                  {formatPaise(myFeesQuery.data.summary.totalPaidPaise)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs font-medium uppercase text-slate-500">Late Fines</p>
                <p className="mt-2 text-2xl font-bold text-amber-600">
                  {formatPaise(myFeesQuery.data.summary.totalLateFinePaise)}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs font-medium uppercase text-slate-500">Overdue Items</p>
                <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                  {myFeesQuery.data.summary.overdueCount}
                </p>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {myFeesQuery.isLoading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                Loading your fee records...
              </div>
            ) : (myFeesQuery.data?.items ?? []).length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                No fees assigned to your account.
              </div>
            ) : (
              (myFeesQuery.data?.items ?? []).map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                          {item.feeStructure.category}
                        </span>
                        <span className="text-xs text-slate-500">
                          {item.feeStructure.academicYear}
                        </span>
                        {item.effectiveStatus === 'PAID' ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> PAID
                          </span>
                        ) : item.isOverdue ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            <AlertTriangle className="h-3 w-3" /> OVERDUE
                          </span>
                        ) : (
                          <span className="rounded-lg bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            {item.effectiveStatus}
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        {item.feeStructure.name}
                      </h3>
                      <div className="flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
                        <span>Base: {formatPaise(item.amountPaise)}</span>
                        {item.computedLateFinePaise > 0 && (
                          <span className="text-rose-600">
                            Late Fine: {formatPaise(item.computedLateFinePaise)}
                          </span>
                        )}
                        <span>Paid: {formatPaise(item.paidPaise)}</span>
                        <span>Due Date: {item.dueDate.slice(0, 10)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {item.balancePaise > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setCheckoutFee(item);
                            setActiveOrder(null);
                            initiateMutation.mutate({
                              studentFeeId: item.id,
                              idempotencyKey: `pay_${item.id}_${Date.now()}`,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                        >
                          <CreditCard className="h-4 w-4" /> Pay {formatPaise(item.balancePaise)}{' '}
                          (Test Mode)
                        </button>
                      )}
                      {item.payments.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => void downloadFeeReceipt(p.id, p.receiptNumber)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Receipt className="h-3.5 w-3.5" /> Receipt {p.receiptNumber}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ADMIN COLLECTIONS DASHBOARD */}
      {tab === 'dashboard' && isAdmin && adminDashQuery.data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase text-slate-500">
                <Wallet className="h-4 w-4 text-emerald-600" /> Total Collected
              </div>
              <p className="mt-2 text-2xl font-bold text-emerald-600">
                {formatPaise(adminDashQuery.data.summary.totalCollectedPaise)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-semibold uppercase text-slate-500">Total Pending</p>
              <p className="mt-2 text-2xl font-bold text-rose-600">
                {formatPaise(adminDashQuery.data.summary.totalPendingPaise)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-semibold uppercase text-slate-500">Overdue Invoices</p>
              <p className="mt-2 text-2xl font-bold text-amber-600">
                {adminDashQuery.data.summary.overdueCount}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-semibold uppercase text-slate-500">Active Defaulters</p>
              <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
                {adminDashQuery.data.summary.defaultersCount}
              </p>
            </div>
          </div>

          {/* Pending by department */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Pending Dues by Department
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
              {adminDashQuery.data.pendingByDepartment.map((dept) => (
                <div
                  key={dept.code}
                  className="rounded-xl border border-slate-200 p-3 dark:border-slate-800"
                >
                  <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {dept.code}
                  </p>
                  <p className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                    {formatPaise(dept.pendingPaise)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {dept.studentCount} pending invoice(s)
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Defaulters table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Pending &amp; Defaulters List
              </h2>
              <button
                type="button"
                onClick={() => void exportDefaultersCsv()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
              >
                <FileDown className="h-3.5 w-3.5" /> Export CSV
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-800">
                <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Dept</th>
                    <th className="px-4 py-3">Fee</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3">Balance</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {adminDashQuery.data.defaulters.map((d) => (
                    <tr key={d.studentFeeId}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {d.studentName}
                        </div>
                        <div className="text-slate-500">{d.rollNumber || d.studentEmail}</div>
                      </td>
                      <td className="px-4 py-3">{d.departmentCode}</td>
                      <td className="px-4 py-3">{d.feeName}</td>
                      <td className="px-4 py-3">
                        <span className={d.isOverdue ? 'font-semibold text-rose-600' : ''}>
                          {d.dueDate.slice(0, 10)} {d.isOverdue ? '(Overdue)' : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold">{formatPaise(d.balancePaise)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setManualTarget({
                              studentFeeId: d.studentFeeId,
                              studentName: d.studentName,
                              feeName: d.feeName,
                              balancePaise: d.balancePaise,
                            })
                          }
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          Mark Paid
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Payments */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Recent Payments
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-800">
                <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-3">Receipt</th>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Fee</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3 text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {adminDashQuery.data.recentPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono font-medium">{p.receiptNumber}</td>
                      <td className="px-4 py-3">{p.student?.name ?? '—'}</td>
                      <td className="px-4 py-3">{p.studentFee?.feeStructure.name ?? '—'}</td>
                      <td className="px-4 py-3">{p.method}</td>
                      <td className="px-4 py-3 font-semibold text-emerald-600">
                        {formatPaise(p.amountPaise)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void downloadFeeReceipt(p.id, p.receiptNumber)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700"
                        >
                          <Download className="h-3 w-3" /> PDF
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ADMIN FEE STRUCTURES TAB */}
      {tab === 'structures' && isAdmin && (
        <div className="space-y-3">
          {(structuresQuery.data ?? []).map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {s.category}
                  </span>
                  <span className="text-xs text-slate-500">
                    {s.department ? s.department.code : 'All Depts'} •{' '}
                    {s.semester ? `Sem ${s.semester}` : 'All Semesters'} • {s.academicYear}
                  </span>
                </div>
                <h3 className="mt-1 font-semibold text-slate-900 dark:text-white">{s.name}</h3>
                <p className="text-xs text-slate-500">
                  Amount: <strong>{formatPaise(s.amountPaise)}</strong> • Due:{' '}
                  {s.dueDate.slice(0, 10)} • Assigned to {s._count.studentFees} student(s)
                </p>
              </div>
              <button
                type="button"
                disabled={assignMutation.isPending}
                onClick={() => assignMutation.mutate({ id: s.id })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Users className="h-3.5 w-3.5" /> Assign to Matching Students
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TEST MODE CHECKOUT MODAL */}
      <FormModal
        open={Boolean(checkoutFee)}
        title="Test Mode Fee Checkout"
        subtitle="TEST MODE ONLY — Server verifies payment signature before confirming."
        errorMessage={
          initiateMutation.error
            ? extractApiErrorMessage(initiateMutation.error)
            : verifyMutation.error
              ? extractApiErrorMessage(verifyMutation.error)
              : null
        }
        onClose={() => {
          setCheckoutFee(null);
          setActiveOrder(null);
        }}
      >
        {initiateMutation.isPending ? (
          <p className="text-sm text-slate-500">Creating test payment order on server...</p>
        ) : activeOrder && checkoutFee ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-sm dark:border-indigo-900 dark:bg-indigo-950/40">
              <p className="font-semibold text-slate-900 dark:text-white">
                {checkoutFee.feeStructure.name}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                Order ID: <code>{activeOrder.orderId}</code>
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                Provider: <strong className="uppercase">{activeOrder.provider} (TEST MODE)</strong>
              </p>
              <p className="mt-2 text-xl font-bold text-indigo-700 dark:text-indigo-300">
                {formatPaise(activeOrder.amountPaise)}
              </p>
            </div>

            {activeOrder.provider === 'mock' && activeOrder.mockTestPayload ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-500">
                  Razorpay test keys are not configured in `.env`, so Campusly is using the
                  separated Mock Test Payment Provider with HMAC-SHA256 server signature
                  verification.
                </p>
                <button
                  type="button"
                  disabled={verifyMutation.isPending}
                  onClick={() =>
                    verifyMutation.mutate({
                      orderId: activeOrder.orderId,
                      paymentId: activeOrder.mockTestPayload!.paymentId,
                      signature: activeOrder.mockTestPayload!.signature,
                    })
                  }
                  className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {verifyMutation.isPending ? 'Verifying Signature...' : 'Complete Test Payment'}
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Razorpay Test Order created with key <code>{activeOrder.keyId}</code>. Complete
                checkout via Razorpay Test UI and submit the verified signature to{' '}
                <code>POST /api/v1/fees/payments/verify</code>.
              </p>
            )}
          </div>
        ) : null}
      </FormModal>

      {/* CREATE FEE STRUCTURE MODAL */}
      <FormModal
        open={createStructOpen}
        title="Create Fee Structure"
        errorMessage={
          createStructMutation.error ? extractApiErrorMessage(createStructMutation.error) : null
        }
        onClose={() => setCreateStructOpen(false)}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            createStructMutation.mutate({
              name: structName,
              category: structCategory,
              departmentId: structDeptId || null,
              semester: structSemester ? Number(structSemester) : null,
              amountPaise: Math.round(Number(structAmountInr) * 100),
              dueDate: structDueDate,
              lateFinePerDayPaise: Math.round(Number(structLatePerDay || 0) * 100),
              lateFineCapPaise: Math.round(Number(structLateCap || 0) * 100),
              academicYear: structYear,
            });
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-medium">Fee Name</label>
            <input
              required
              value={structName}
              onChange={(e) => setStructName(e.target.value)}
              placeholder="Semester 5 Tuition Fee"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Category</label>
              <select
                value={structCategory}
                onChange={(e) => setStructCategory(e.target.value as FeeCategory)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {['TUITION', 'HOSTEL', 'LIBRARY', 'EXAM', 'LAB', 'TRANSPORT', 'OTHER'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Academic Year</label>
              <input
                required
                value={structYear}
                onChange={(e) => setStructYear(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Department (optional)</label>
              <select
                value={structDeptId}
                onChange={(e) => setStructDeptId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="">All Departments</option>
                {(adminDashQuery.data?.departments ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Semester (optional)</label>
              <input
                type="number"
                min={1}
                max={12}
                value={structSemester}
                onChange={(e) => setStructSemester(e.target.value)}
                placeholder="All"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Amount (INR)</label>
              <input
                type="number"
                required
                min={1}
                step="0.01"
                value={structAmountInr}
                onChange={(e) => setStructAmountInr(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Due Date</label>
              <input
                type="date"
                required
                value={structDueDate}
                onChange={(e) => setStructDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Late Fine / Day (INR)</label>
              <input
                type="number"
                min={0}
                value={structLatePerDay}
                onChange={(e) => setStructLatePerDay(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Late Fine Cap (INR)</label>
              <input
                type="number"
                min={0}
                value={structLateCap}
                onChange={(e) => setStructLateCap(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateStructOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createStructMutation.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Create Structure
            </button>
          </div>
        </form>
      </FormModal>

      {/* MANUAL MARK PAID MODAL */}
      <FormModal
        open={Boolean(manualTarget)}
        title="Manual Mark as Paid"
        subtitle={
          manualTarget
            ? `${manualTarget.studentName} — ${manualTarget.feeName} (${formatPaise(manualTarget.balancePaise)})`
            : undefined
        }
        errorMessage={
          manualPayMutation.error ? extractApiErrorMessage(manualPayMutation.error) : null
        }
        onClose={() => setManualTarget(null)}
      >
        {manualTarget && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              manualPayMutation.mutate({
                studentFeeId: manualTarget.studentFeeId,
                method: manualMethod,
                manualReference: manualRef || undefined,
                manualReason,
              });
            }}
          >
            <div>
              <label className="mb-1 block text-xs font-medium">Payment Mode</label>
              <select
                value={manualMethod}
                onChange={(e) => setManualMethod(e.target.value as 'CASH' | 'CHEQUE')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="CASH">Cash</option>
                <option value="CHEQUE">Cheque</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Reference / Cheque No. (optional)
              </label>
              <input
                value={manualRef}
                onChange={(e) => setManualRef(e.target.value)}
                placeholder="CHQ-984512 or Cash Counter Voucher #42"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Reason (recorded in Admin Audit Log)
              </label>
              <textarea
                required
                minLength={3}
                rows={3}
                value={manualReason}
                onChange={(e) => setManualReason(e.target.value)}
                placeholder="Paid at accounts counter #2"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={manualPayMutation.isPending}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
              >
                Confirm Manual Payment
              </button>
            </div>
          </form>
        )}
      </FormModal>
    </div>
  );
}
