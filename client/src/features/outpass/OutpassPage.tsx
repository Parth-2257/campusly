import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import jsQR from 'jsqr';
import { AlertTriangle, Camera, CheckCircle2, Download, QrCode, ShieldCheck } from 'lucide-react';
import DataTable from '../../components/ui/DataTable';
import FormModal from '../../components/ui/FormModal';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import { outpassApi, type OutpassRecord } from './outpass.api';

export default function OutpassPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isWarden = user?.role === 'WARDEN' || user?.role === 'ADMIN';
  const isGuard = user?.role === 'SECURITY' || isWarden;

  const [tab, setTab] = useState<'requests' | 'warden' | 'scanner'>(
    user?.role === 'SECURITY' ? 'scanner' : isWarden ? 'warden' : 'requests',
  );
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [form, setForm] = useState({
    type: 'DAY_OUTING' as 'DAY_OUTING' | 'LATE_NIGHT' | 'OVERNIGHT',
    destination: '',
    fromDate: '',
    toDate: '',
    reason: '',
    emergencyContact: '',
    parentContact: '',
  });
  const [parentLinkInfo, setParentLinkInfo] = useState<string | null>(null);
  const [qrModal, setQrModal] = useState<{
    qrDataUrl: string;
    token: string;
    destination?: string;
    expiresAt: string;
  } | null>(null);

  // Scanner state
  const [scanToken, setScanToken] = useState('');
  const [scanDirection, setScanDirection] = useState<'EXIT' | 'ENTRY'>('EXIT');
  const [scanNote, setScanNote] = useState('');
  const [verifyResult, setVerifyResult] = useState<Record<string, unknown> | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const listQuery = useQuery({
    queryKey: ['outpass', 'list'],
    queryFn: () => outpassApi.list(),
    enabled: Boolean(user),
  });
  const summaryQuery = useQuery({
    queryKey: ['outpass', 'summary'],
    queryFn: outpassApi.getSummary,
    enabled: Boolean(user) && isWarden && tab === 'warden',
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['outpass'] });

  const createMut = useMutation({
    mutationFn: outpassApi.create,
    onSuccess: (res) => {
      setForm({
        type: 'DAY_OUTING',
        destination: '',
        fromDate: '',
        toDate: '',
        reason: '',
        emergencyContact: '',
        parentContact: '',
      });
      if (res.autoRejected) {
        setToast({
          type: 'error',
          message: 'Auto-rejected: overlaps with an existing active outpass.',
        });
      } else {
        setToast({ type: 'success', message: 'Outpass request submitted.' });
        if (res.parentConfirmLink) {
          setParentLinkInfo(
            `Parent confirmation link: ${window.location.origin}${res.parentConfirmLink} (Code: ${res.outpass?.parentConfirmCode ?? ''})`,
          );
        } else {
          setParentLinkInfo(null);
        }
      }
      invalidate();
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const reviewMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) =>
      outpassApi.review(id, status),
    onSuccess: () => {
      invalidate();
      setToast({ type: 'success', message: 'Outpass reviewed.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const verifyMut = useMutation({
    mutationFn: outpassApi.verify,
    onSuccess: (res) => setVerifyResult(res),
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const scanMut = useMutation({
    mutationFn: outpassApi.scan,
    onSuccess: (res) => {
      invalidate();
      setToast({
        type: res.isLate ? 'error' : 'success',
        message: res.isLate
          ? `${res.direction} logged — LATE by ${res.lateMinutes} min (warden notified)!`
          : `${res.direction} logged successfully for ${res.student.name}.`,
      });
      setVerifyResult(null);
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const tick = () => {
        if (!videoRef.current || !ctx || videoRef.current.readyState < 2) {
          if (stream.active) requestAnimationFrame(tick);
          return;
        }
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(img.data, img.width, img.height);
        if (code?.data) {
          setScanToken(code.data);
          verifyMut.mutate(code.data);
          stream.getTracks().forEach((t) => t.stop());
          setCameraActive(false);
          return;
        }
        if (stream.active) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } catch {
      setToast({
        type: 'error',
        message: 'Camera unavailable. Paste the QR token manually below.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Outpass &amp; Leave</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Request passes, signed QR gate checks, and automatic late-return tracking
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`rounded-xl px-3.5 py-2 text-sm font-medium ${tab === 'requests' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
          >
            {isWarden ? 'All Requests' : 'My Outpasses'}
          </button>
          {isWarden && (
            <button
              type="button"
              onClick={() => setTab('warden')}
              className={`rounded-xl px-3.5 py-2 text-sm font-medium ${tab === 'warden' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
            >
              Out Today &amp; Late Report
            </button>
          )}
          {isGuard && (
            <button
              type="button"
              onClick={() => setTab('scanner')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium ${tab === 'scanner' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}
            >
              <ShieldCheck className="h-4 w-4" /> Gate Scanner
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

      {tab === 'requests' && (
        <div className="space-y-6">
          {!isWarden && user?.role !== 'SECURITY' && (
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                createMut.mutate({
                  ...form,
                  parentContact: form.parentContact || undefined,
                });
              }}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <h2 className="font-semibold text-slate-900 dark:text-white">Request New Outpass</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <select
                  value={form.type}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      type: e.target.value as 'DAY_OUTING' | 'LATE_NIGHT' | 'OVERNIGHT',
                    })
                  }
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="DAY_OUTING">Day Outing</option>
                  <option value="LATE_NIGHT">Late Night</option>
                  <option value="OVERNIGHT">Overnight / Home Leave</option>
                </select>
                <input
                  required
                  placeholder="Destination"
                  value={form.destination}
                  onChange={(e) => setForm({ ...form, destination: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <input
                  required
                  placeholder="Emergency Contact"
                  value={form.emergencyContact}
                  onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <label className="text-xs text-slate-500">
                  Out Time
                  <input
                    required
                    type="datetime-local"
                    value={form.fromDate}
                    onChange={(e) => setForm({ ...form, fromDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </label>
                <label className="text-xs text-slate-500">
                  Expected Return
                  <input
                    required
                    type="datetime-local"
                    value={form.toDate}
                    onChange={(e) => setForm({ ...form, toDate: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </label>
                <input
                  placeholder="Parent Contact (optional, triggers confirmation)"
                  value={form.parentContact}
                  onChange={(e) => setForm({ ...form, parentContact: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <input
                  required
                  placeholder="Reason for leaving"
                  value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2 lg:col-span-3 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={createMut.isPending}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
              >
                Submit Request
              </button>
              {parentLinkInfo && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-xs break-all text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
                  {parentLinkInfo}
                </div>
              )}
            </form>
          )}

          <DataTable
            toolbar={
              isWarden ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void outpassApi.exportCsv()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" /> Export CSV
                  </button>
                </div>
              ) : undefined
            }
            columns={[
              {
                key: 'student',
                header: 'Student / Destination',
                render: (o: OutpassRecord) => (
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">
                      {o.student?.name ?? 'Me'} → {o.destination ?? 'Local'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {o.type.replace(/_/g, ' ')} • {o.reason}
                    </p>
                  </div>
                ),
              },
              {
                key: 'window',
                header: 'Window',
                render: (o: OutpassRecord) => (
                  <div className="text-xs">
                    <p>{new Date(o.fromDate).toLocaleString()}</p>
                    <p className="text-slate-500">to {new Date(o.toDate).toLocaleString()}</p>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (o: OutpassRecord) => (
                  <div className="space-y-1 text-xs">
                    <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold dark:bg-slate-800">
                      {o.status}
                    </span>
                    {o.isLateReturn && (
                      <p className="flex items-center gap-1 font-medium text-rose-600">
                        <AlertTriangle className="h-3 w-3" /> Late ({o.lateMinutes}m)
                      </p>
                    )}
                    {o.parentConfirmStatus !== 'NOT_REQUIRED' && (
                      <p className="text-slate-500">Parent: {o.parentConfirmStatus}</p>
                    )}
                  </div>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (o: OutpassRecord) => (
                  <div className="flex flex-wrap gap-1.5">
                    {o.status === 'APPROVED' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const qr = await outpassApi.getQr(o.id);
                            setQrModal(qr);
                          } catch (err) {
                            setToast({ type: 'error', message: extractApiErrorMessage(err) });
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                      >
                        <QrCode className="h-3.5 w-3.5" /> QR Pass
                      </button>
                    )}
                    {isWarden && o.status === 'PENDING' && (
                      <>
                        <button
                          type="button"
                          onClick={() => reviewMut.mutate({ id: o.id, status: 'APPROVED' })}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs text-white"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewMut.mutate({ id: o.id, status: 'REJECTED' })}
                          className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs text-white"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                ),
              },
            ]}
            data={listQuery.data ?? []}
            rowKey={(o) => o.id}
            isLoading={listQuery.isLoading}
          />
        </div>
      )}

      {tab === 'warden' && isWarden && summaryQuery.data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Currently Out</p>
              <p className="mt-1 text-2xl font-bold text-indigo-600">
                {summaryQuery.data.currentlyOutCount}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Late Returns</p>
              <p className="mt-1 text-2xl font-bold text-rose-600">
                {summaryQuery.data.lateReturnCount}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Pending Approvals</p>
              <p className="mt-1 text-2xl font-bold text-amber-600">
                {summaryQuery.data.pendingCount}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-3 font-semibold text-slate-900 dark:text-white">
                Students Currently Out
              </h2>
              <ul className="space-y-2 text-xs">
                {summaryQuery.data.currentlyOut.map((o: OutpassRecord) => (
                  <li
                    key={o.id}
                    className="flex justify-between rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800/60"
                  >
                    <span className="font-medium text-slate-900 dark:text-white">
                      {o.student?.name} → {o.destination}
                    </span>
                    <span className="text-slate-500">
                      Due {new Date(o.toDate).toLocaleString()}
                    </span>
                  </li>
                ))}
                {!summaryQuery.data.currentlyOut.length && (
                  <p className="text-slate-500">No students are currently checked out.</p>
                )}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="mb-3 font-semibold text-slate-900 dark:text-white">
                Repeat Offender Summary
              </h2>
              <ul className="space-y-2 text-xs">
                {summaryQuery.data.repeatOffenders.map(
                  (r: {
                    student: { id: string; name: string; rollNumber?: string | null };
                    lateCount: number;
                    totalLateMinutes: number;
                  }) => (
                    <li
                      key={r.student.id}
                      className="flex justify-between rounded-lg bg-rose-50/70 p-2.5 dark:bg-rose-950/30"
                    >
                      <span className="font-medium text-rose-900 dark:text-rose-200">
                        {r.student.name} {r.student.rollNumber ? `(${r.student.rollNumber})` : ''}
                      </span>
                      <span className="font-semibold text-rose-700 dark:text-rose-300">
                        {r.lateCount} late • {r.totalLateMinutes} min total
                      </span>
                    </li>
                  ),
                )}
                {!summaryQuery.data.repeatOffenders.length && (
                  <p className="text-slate-500">No late return violations recorded.</p>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}

      {tab === 'scanner' && isGuard && (
        <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-900 dark:text-white">Security Gate Scanner</h2>
            <button
              type="button"
              onClick={() => void startCamera()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-indigo-600"
            >
              <Camera className="h-3.5 w-3.5" /> Start Camera
            </button>
          </div>
          {cameraActive && (
            <video ref={videoRef} className="w-full rounded-xl border border-slate-200" muted />
          )}
          <textarea
            rows={3}
            placeholder="Paste signed outpass QR token here..."
            value={scanToken}
            onChange={(e) => setScanToken(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={scanDirection}
              onChange={(e) => setScanDirection(e.target.value as 'EXIT' | 'ENTRY')}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="EXIT">Log EXIT (Leaving)</option>
              <option value="ENTRY">Log ENTRY (Returning)</option>
            </select>
            <input
              placeholder="Gate note (optional)"
              value={scanNote}
              onChange={(e) => setScanNote(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!scanToken || verifyMut.isPending}
              onClick={() => verifyMut.mutate(scanToken)}
              className="flex-1 rounded-xl border border-slate-300 py-2 text-sm font-medium dark:border-slate-700"
            >
              Verify Token
            </button>
            <button
              type="button"
              disabled={!scanToken || scanMut.isPending}
              onClick={() =>
                scanMut.mutate({
                  token: scanToken,
                  direction: scanDirection,
                  note: scanNote || undefined,
                })
              }
              className="flex-1 rounded-xl bg-emerald-600 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              Confirm {scanDirection}
            </button>
          </div>
          {verifyResult && (
            <div
              className={`rounded-xl border p-3 text-xs ${
                verifyResult.valid
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                  : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
              }`}
            >
              {verifyResult.valid ? (
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4" /> Valid QR pass verified. Ready to log{' '}
                  {scanDirection}.
                </div>
              ) : (
                <p>Invalid QR pass: {String(verifyResult.reason ?? 'UNKNOWN')}</p>
              )}
            </div>
          )}
        </div>
      )}

      <FormModal
        open={Boolean(qrModal)}
        title="Signed Outpass QR Pass"
        onClose={() => setQrModal(null)}
      >
        {qrModal && (
          <div className="flex flex-col items-center space-y-3 text-center">
            <img
              src={qrModal.qrDataUrl}
              alt="Outpass QR Pass"
              className="h-56 w-56 rounded-xl border p-2"
            />
            <p className="text-xs text-slate-500">
              Show this pass at the hostel gate. Valid until{' '}
              {new Date(qrModal.expiresAt).toLocaleString()}.
            </p>
            <textarea
              readOnly
              rows={2}
              value={qrModal.token}
              className="w-full rounded-lg border bg-slate-50 p-2 font-mono text-[10px] dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        )}
      </FormModal>
    </div>
  );
}
