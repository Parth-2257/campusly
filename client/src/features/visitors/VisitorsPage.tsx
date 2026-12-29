import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  Download,
  Printer,
  QrCode,
  ShieldAlert,
  UserCheck,
  Users,
} from 'lucide-react';
import DataTable from '../../components/ui/DataTable';
import FormModal from '../../components/ui/FormModal';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import { visitorsApi, type VisitorPassRecord } from './api';

type TabKey = 'visits' | 'gate' | 'blacklist';

export default function VisitorsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isSecurity = user?.role === 'SECURITY' || user?.role === 'ADMIN';
  const isWarden = user?.role === 'WARDEN' || user?.role === 'ADMIN';
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState<TabKey>(user?.role === 'SECURITY' ? 'gate' : 'visits');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Pre-reg / Walk-in form
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [purpose, setPurpose] = useState('');
  const [windowStart, setWindowStart] = useState('');
  const [windowEnd, setWindowEnd] = useState('');
  const [peopleCount, setPeopleCount] = useState(1);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [isHostelVisit, setIsHostelVisit] = useState(false);
  const [walkInHostEmail, setWalkInHostEmail] = useState('');

  // Gate verify
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    reason?: string;
    blacklisted?: { reason: string } | null;
    isExpired?: boolean;
    isOverstay?: boolean;
    pass: VisitorPassRecord | null;
  } | null>(null);

  // Blacklist form
  const [blName, setBlName] = useState('');
  const [blPhone, setBlPhone] = useState('');
  const [blReason, setBlReason] = useState('');

  // Badge modal
  const [badgeModal, setBadgeModal] = useState<{
    shortCode: string;
    qrDataUrl: string;
    visitorName: string;
    purpose: string;
    windowStart: string;
    windowEnd: string;
    host: { name: string; email: string };
  } | null>(null);

  const listQuery = useQuery({
    queryKey: ['visitors', 'list', statusFilter, search],
    queryFn: () =>
      visitorsApi.list({
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      }),
    enabled: Boolean(user),
  });

  const blacklistQuery = useQuery({
    queryKey: ['visitors', 'blacklist'],
    queryFn: visitorsApi.listBlacklist,
    enabled: Boolean(user) && (isSecurity || isAdmin) && tab === 'blacklist',
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['visitors'] });

  const createMut = useMutation({
    mutationFn: visitorsApi.createPreRegistered,
    onSuccess: (res) => {
      setVisitorName('');
      setVisitorPhone('');
      setPurpose('');
      setVehicleNumber('');
      invalidate();
      setToast({
        type: 'success',
        message: `Visitor registered! Share code: ${res.shortCode}`,
      });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const walkInMut = useMutation({
    mutationFn: visitorsApi.createWalkIn,
    onSuccess: (res) => {
      setVisitorName('');
      setVisitorPhone('');
      setPurpose('');
      setWalkInHostEmail('');
      invalidate();
      setToast({
        type: 'success',
        message: `Walk-in logged (${res.shortCode}). Host notified for approval.`,
      });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const verifyMut = useMutation({
    mutationFn: visitorsApi.verify,
    onSuccess: (res) => setVerifyResult(res),
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const handlePreRegSubmit = (e: FormEvent) => {
    e.preventDefault();
    const startIso = windowStart ? new Date(windowStart).toISOString() : new Date().toISOString();
    const endIso = windowEnd
      ? new Date(windowEnd).toISOString()
      : new Date(Date.now() + 4 * 3600_000).toISOString();
    createMut.mutate({
      visitorName,
      visitorPhone,
      purpose,
      visitDate: startIso,
      windowStart: startIso,
      windowEnd: endIso,
      peopleCount,
      vehicleNumber: vehicleNumber || undefined,
      isHostelVisit,
    });
  };

  const handleWalkInSubmit = (e: FormEvent) => {
    e.preventDefault();
    const nowIso = new Date().toISOString();
    const endIso = new Date(Date.now() + 4 * 3600_000).toISOString();
    walkInMut.mutate({
      visitorName,
      visitorPhone,
      purpose,
      visitDate: nowIso,
      windowStart: nowIso,
      windowEnd: endIso,
      peopleCount,
      vehicleNumber: vehicleNumber || undefined,
      isHostelVisit,
      hostEmail: walkInHostEmail,
    });
  };

  const handleExportCsv = async () => {
    const blob = await visitorsApi.exportCsv();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'visitors-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <Users className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Visitor Management
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Pre-register guests, approve walk-ins, verify gate QR badges, and manage blacklists.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('visits')}
            className={`rounded-xl px-3.5 py-2 text-sm font-medium ${
              tab === 'visits'
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            Visits & Approvals
          </button>
          {(isSecurity || isWarden) && (
            <button
              type="button"
              onClick={() => setTab('gate')}
              className={`rounded-xl px-3.5 py-2 text-sm font-medium ${
                tab === 'gate'
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              Gate Desk
            </button>
          )}
          {(isSecurity || isAdmin) && (
            <button
              type="button"
              onClick={() => setTab('blacklist')}
              className={`rounded-xl px-3.5 py-2 text-sm font-medium ${
                tab === 'blacklist'
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              Blacklist
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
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

      {tab === 'visits' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handlePreRegSubmit}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Pre-register Visitor
            </h2>
            <input
              required
              value={visitorName}
              onChange={(e) => setVisitorName(e.target.value)}
              placeholder="Visitor Full Name"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              required
              value={visitorPhone}
              onChange={(e) => setVisitorPhone(e.target.value)}
              placeholder="Phone (hidden from other roles)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              required
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Purpose of visit"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="datetime-local"
                value={windowStart}
                onChange={(e) => setWindowStart(e.target.value)}
                className="rounded-xl border border-slate-200 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="datetime-local"
                value={windowEnd}
                onChange={(e) => setWindowEnd(e.target.value)}
                className="rounded-xl border border-slate-200 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1}
                max={20}
                value={peopleCount}
                onChange={(e) => setPeopleCount(Number(e.target.value))}
                placeholder="People"
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                value={vehicleNumber}
                onChange={(e) => setVehicleNumber(e.target.value)}
                placeholder="Vehicle # (opt)"
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={isHostelVisit}
                onChange={(e) => setIsHostelVisit(e.target.checked)}
              />
              Hostel visit (requires Warden approval)
            </label>
            <button
              type="submit"
              disabled={createMut.isPending}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Generate Visitor Pass
            </button>
          </form>

          <div className="space-y-3 lg:col-span-2">
            <DataTable<VisitorPassRecord>
              data={listQuery.data ?? []}
              isLoading={listQuery.isLoading}
              rowKey={(v) => v.id}
              toolbar={
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name or code..."
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="">All Statuses</option>
                    <option value="PENDING_HOST">Pending Host</option>
                    <option value="PENDING_WARDEN">Pending Warden</option>
                    <option value="APPROVED">Approved</option>
                    <option value="CHECKED_IN">Checked In</option>
                    <option value="CHECKED_OUT">Checked Out</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="ml-auto inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                </div>
              }
              columns={[
                {
                  key: 'visitor',
                  header: 'Visitor',
                  render: (v) => (
                    <div>
                      <p className="font-medium">
                        {v.visitorName}{' '}
                        <span className="text-xs text-indigo-600">({v.shortCode})</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {v.purpose} • {v.peopleCount} pax • Phone: {v.visitorPhone}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  header: 'Status',
                  render: (v) => (
                    <div className="space-y-1">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium dark:bg-slate-800">
                        {v.status}
                      </span>
                      {(v.isOverstay || v.overstayFlagged) && (
                        <span className="block text-[11px] font-semibold text-rose-600">
                          OVERSTAY
                        </span>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'actions',
                  header: 'Actions',
                  render: (v) => (
                    <div className="flex flex-wrap gap-1.5">
                      {v.status === 'PENDING_HOST' && (v.hostId === user?.id || isAdmin) && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              await visitorsApi.hostReview(v.id, 'APPROVE');
                              invalidate();
                            }}
                            className="rounded-lg bg-emerald-600 px-2 py-1 text-xs text-white"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await visitorsApi.hostReview(v.id, 'REJECT');
                              invalidate();
                            }}
                            className="rounded-lg bg-rose-600 px-2 py-1 text-xs text-white"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {v.status === 'PENDING_WARDEN' && isWarden && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              await visitorsApi.wardenReview(v.id, 'APPROVE');
                              invalidate();
                            }}
                            className="rounded-lg bg-emerald-600 px-2 py-1 text-xs text-white"
                          >
                            Warden Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await visitorsApi.wardenReview(v.id, 'REJECT');
                              invalidate();
                            }}
                            className="rounded-lg bg-rose-600 px-2 py-1 text-xs text-white"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {(v.status === 'APPROVED' || v.status === 'CHECKED_IN') && (
                        <button
                          type="button"
                          onClick={async () => {
                            const qr = await visitorsApi.getQr(v.id);
                            setBadgeModal(qr);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                        >
                          <QrCode className="h-3.5 w-3.5" /> Badge
                        </button>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      {tab === 'gate' && (isSecurity || isWarden) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <UserCheck className="h-5 w-5 text-indigo-600" /> Verify & Check-In/Out
            </h2>
            <div className="flex gap-2">
              <input
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                placeholder="Enter short code (VP-XXXXXX) or QR token"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                onClick={() => verifyMut.mutate(verifyCode)}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
              >
                Verify
              </button>
            </div>

            {verifyResult && (
              <div className="space-y-3 rounded-xl border border-slate-200 p-4 text-sm dark:border-slate-700">
                {verifyResult.blacklisted && (
                  <div className="flex items-center gap-2 rounded-lg bg-rose-100 p-2.5 text-rose-800">
                    <ShieldAlert className="h-4 w-4" /> BLACKLISTED:{' '}
                    {verifyResult.blacklisted.reason}
                  </div>
                )}
                {verifyResult.isExpired && (
                  <div className="flex items-center gap-2 rounded-lg bg-amber-100 p-2.5 text-amber-800">
                    <AlertTriangle className="h-4 w-4" /> Pass has expired
                  </div>
                )}
                {verifyResult.pass ? (
                  <>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {verifyResult.pass.visitorName} ({verifyResult.pass.shortCode})
                    </p>
                    <p className="text-xs text-slate-500">
                      Host: {verifyResult.pass.host.name} • Purpose: {verifyResult.pass.purpose}
                    </p>
                    <p className="text-xs text-slate-500">
                      Phone: {verifyResult.pass.visitorPhone} • Status: {verifyResult.pass.status}
                    </p>
                    <div className="flex gap-2">
                      {verifyResult.pass.status === 'APPROVED' && verifyResult.valid && (
                        <button
                          type="button"
                          onClick={async () => {
                            await visitorsApi.checkIn(verifyResult.pass!.id);
                            invalidate();
                            setVerifyResult(null);
                            setToast({ type: 'success', message: 'Visitor checked in.' });
                          }}
                          className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
                        >
                          Check In
                        </button>
                      )}
                      {verifyResult.pass.status === 'CHECKED_IN' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await visitorsApi.checkOut(verifyResult.pass!.id);
                            invalidate();
                            setVerifyResult(null);
                            setToast({ type: 'success', message: 'Visitor checked out.' });
                          }}
                          className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white"
                        >
                          Check Out
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-rose-600">Invalid or unknown pass ({verifyResult.reason}).</p>
                )}
              </div>
            )}
          </div>

          {isSecurity && (
            <form
              onSubmit={handleWalkInSubmit}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Register Walk-In Visitor
              </h2>
              <input
                required
                type="email"
                value={walkInHostEmail}
                onChange={(e) => setWalkInHostEmail(e.target.value)}
                placeholder="Host Email (e.g. aarav.patel@campusly.local)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                required
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                placeholder="Visitor Name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                required
                value={visitorPhone}
                onChange={(e) => setVisitorPhone(e.target.value)}
                placeholder="Visitor Phone"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Purpose"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={walkInMut.isPending}
                className="w-full rounded-xl bg-amber-600 py-2.5 text-sm font-medium text-white"
              >
                Log Walk-In & Notify Host
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'blacklist' && (isSecurity || isAdmin) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {isAdmin && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await visitorsApi.addBlacklist({
                  visitorName: blName,
                  phone: blPhone,
                  reason: blReason,
                });
                setBlName('');
                setBlPhone('');
                setBlReason('');
                invalidate();
                setToast({ type: 'success', message: 'Visitor blacklisted.' });
              }}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <h2 className="flex items-center gap-2 text-base font-semibold text-rose-600">
                <Ban className="h-4 w-4" /> Add to Blacklist
              </h2>
              <input
                required
                value={blName}
                onChange={(e) => setBlName(e.target.value)}
                placeholder="Full Name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                required
                value={blPhone}
                onChange={(e) => setBlPhone(e.target.value)}
                placeholder="Phone Number"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <textarea
                required
                rows={2}
                value={blReason}
                onChange={(e) => setBlReason(e.target.value)}
                placeholder="Reason for blacklisting"
                className="w-full rounded-xl border border-slate-200 p-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-rose-600 py-2 text-sm font-medium text-white"
              >
                Blacklist Visitor
              </button>
            </form>
          )}
          <div className={isAdmin ? 'lg:col-span-2' : 'lg:col-span-3'}>
            <DataTable
              data={blacklistQuery.data ?? []}
              isLoading={blacklistQuery.isLoading}
              rowKey={(b) => b.id}
              columns={[
                { key: 'name', header: 'Name', render: (b) => b.visitorName },
                { key: 'phone', header: 'Phone', render: (b) => b.phone },
                { key: 'reason', header: 'Reason', render: (b) => b.reason },
                ...(isAdmin
                  ? [
                      {
                        key: 'act',
                        header: 'Action',
                        render: (b: { id: string }) => (
                          <button
                            type="button"
                            onClick={async () => {
                              await visitorsApi.removeBlacklist(b.id);
                              invalidate();
                            }}
                            className="text-xs text-rose-600 hover:underline"
                          >
                            Remove
                          </button>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </div>
      )}

      <FormModal
        open={Boolean(badgeModal)}
        title="Visitor Gate Badge"
        subtitle={badgeModal ? `Code: ${badgeModal.shortCode}` : undefined}
        onClose={() => setBadgeModal(null)}
      >
        {badgeModal && (
          <div className="flex flex-col items-center space-y-3 text-center">
            <img src={badgeModal.qrDataUrl} alt="Visitor QR" className="h-52 w-52 rounded-xl" />
            <p className="text-lg font-bold text-slate-900 dark:text-white">
              {badgeModal.visitorName}
            </p>
            <p className="text-xs text-slate-500">
              Host: {badgeModal.host.name} • Purpose: {badgeModal.purpose}
            </p>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium dark:border-slate-700"
            >
              <Printer className="h-4 w-4" /> Print Badge
            </button>
          </div>
        )}
      </FormModal>
    </div>
  );
}
