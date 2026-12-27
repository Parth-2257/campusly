import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import jsQR from 'jsqr';
import {
  Ban,
  Calendar,
  Camera,
  CheckCircle2,
  Copy,
  Download,
  Image as ImageIcon,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import FormModal from '../../components/ui/FormModal';
import {
  downloadMyIdCardPdf,
  fetchAdminIdCards,
  fetchMyIdCard,
  regenerateIdCard,
  revokeIdCard,
  updateIdCardValidity,
  verifyIdCardToken,
  type AdminIdCardRecord,
  type DigitalIdCardResponse,
  type PublicVerifyResponse,
} from './idcard.api';

const SCANNER_ROLES = new Set(['ADMIN', 'TEACHER', 'WARDEN', 'LIBRARIAN', 'CANTEEN_STAFF']);

async function downloadCardAsPng(card: DigitalIdCardResponse) {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, 900, 540);
  grad.addColorStop(0, '#312e81');
  grad.addColorStop(1, '#4f46e5');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 900, 540);

  // Inner white card panel
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(28, 108, 844, 404, 24);
  ctx.fill();

  // Header
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.fillText('CAMPUSLY UNIVERSITY', 36, 56);
  ctx.fillStyle = '#c7d2fe';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText(`OFFICIAL DIGITAL IDENTITY CARD • ${card.cardNumber}`, 36, 84);

  // Status pill
  ctx.fillStyle = card.status === 'ACTIVE' ? '#10b981' : '#e11d48';
  ctx.beginPath();
  ctx.roundRect(720, 34, 148, 38, 19);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(card.status, 756, 59);

  // Holder info
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(card.holder.name, 64, 174);

  ctx.fillStyle = '#4f46e5';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(card.holder.role.replace(/_/g, ' '), 64, 206);

  ctx.fillStyle = '#475569';
  ctx.font = '18px system-ui, sans-serif';
  const rows = [
    `Department: ${card.holder.department ? `${card.holder.department.code} — ${card.holder.department.name}` : 'Campus Operations'}`,
    `${card.holder.identifierLabel}: ${card.holder.identifierValue}`,
    ...(card.holder.year
      ? [
          `Year / Sem: Year ${card.holder.year}${card.holder.semester ? ` • Sem ${card.holder.semester}` : ''}`,
        ]
      : []),
    ...(card.holder.bloodGroup ? [`Blood Group: ${card.holder.bloodGroup}`] : []),
    `Valid: ${card.validFrom.slice(0, 10)} to ${card.validUntil.slice(0, 10)}`,
  ];
  rows.forEach((line, i) => {
    ctx.fillText(line, 64, 254 + i * 38);
  });

  // Draw QR code
  const qrImg = new Image();
  await new Promise<void>((resolve) => {
    qrImg.onload = () => resolve();
    qrImg.onerror = () => resolve();
    qrImg.src = card.qrDataUrl;
  });
  ctx.drawImage(qrImg, 624, 152, 210, 210);
  ctx.fillStyle = '#64748b';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Scan to verify identity', 662, 386);

  const link = document.createElement('a');
  link.download = `campusly-id-${card.cardNumber}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export default function IdCardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';
  const canScan = Boolean(user && SCANNER_ROLES.has(user.role));

  const [tab, setTab] = useState<'my' | 'scanner' | 'admin'>('my');
  const [banner, setBanner] = useState<string | null>(null);

  // Scanner state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualToken, setManualToken] = useState('');
  const [scanResult, setScanResult] = useState<PublicVerifyResponse | null>(null);

  // Admin state
  const [search, setSearch] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<AdminIdCardRecord | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [validityTarget, setValidityTarget] = useState<AdminIdCardRecord | null>(null);
  const [validUntil, setValidUntil] = useState('');

  const myCardQuery = useQuery({
    queryKey: ['idcard-me', user?.id],
    queryFn: () => fetchMyIdCard(user?.id),
    enabled: Boolean(user),
    retry: 0,
  });

  const adminCardsQuery = useQuery({
    queryKey: ['idcard-admin', search],
    queryFn: () => fetchAdminIdCards(search ? { search } : undefined),
    enabled: Boolean(user && isAdmin && tab === 'admin'),
  });

  const verifyMutation = useMutation({
    mutationFn: verifyIdCardToken,
    onSuccess: (result) => setScanResult(result),
  });

  const revokeMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => revokeIdCard(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['idcard-admin'] });
      queryClient.invalidateQueries({ queryKey: ['idcard-me'] });
      setRevokeTarget(null);
      setRevokeReason('');
      setBanner('Digital ID card revoked.');
    },
  });

  const regenMutation = useMutation({
    mutationFn: (userId: string) => regenerateIdCard(userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['idcard-admin'] });
      queryClient.invalidateQueries({ queryKey: ['idcard-me'] });
      setBanner('New Digital ID card generated (previous QR tokens invalidated).');
    },
  });

  const validityMutation = useMutation({
    mutationFn: ({ id, until }: { id: string; until: string }) =>
      updateIdCardValidity(id, { validUntil: until }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['idcard-admin'] });
      queryClient.invalidateQueries({ queryKey: ['idcard-me'] });
      setValidityTarget(null);
      setBanner('Card validity updated.');
    },
  });

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const verifyMutateRef = useRef(verifyMutation.mutate);
  verifyMutateRef.current = verifyMutation.mutate;

  useEffect(() => {
    if (!cameraActive) return;
    let rafId = 0;

    const tick = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height);
          if (code?.data) {
            stopCamera();
            verifyMutateRef.current(code.data);
            return;
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [cameraActive]);

  const startCamera = async () => {
    setCameraError(null);
    setScanResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setCameraError('Could not access camera. Check browser permissions or paste a token below.');
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        Please sign in on the Profile page to view your Digital ID Card.
      </div>
    );
  }

  const card = myCardQuery.data?.card;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Digital ID Card</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Cryptographically signed campus ID card with offline PWA caching, QR verification, and
          scanner.
        </p>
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
        <button
          type="button"
          onClick={() => {
            stopCamera();
            setTab('my');
          }}
          className={`rounded-xl px-4 py-2 text-sm font-medium ${
            tab === 'my'
              ? 'bg-indigo-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
          }`}
        >
          My ID Card
        </button>
        {canScan && (
          <button
            type="button"
            onClick={() => setTab('scanner')}
            className={`rounded-xl px-4 py-2 text-sm font-medium ${
              tab === 'scanner'
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            QR Scanner &amp; Verify
          </button>
        )}
        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              stopCamera();
              setTab('admin');
            }}
            className={`rounded-xl px-4 py-2 text-sm font-medium ${
              tab === 'admin'
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            Admin Card Management
          </button>
        )}
      </div>

      {/* MY ID CARD */}
      {tab === 'my' && (
        <div className="space-y-5">
          {myCardQuery.data?.fromOfflineCache && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <WifiOff className="h-4 w-4 shrink-0" />
              Viewing offline cached ID card (last synced{' '}
              {myCardQuery.data.cachedAt?.slice(0, 16).replace('T', ' ')}).
            </div>
          )}

          {myCardQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading your Digital ID Card...
            </div>
          ) : card ? (
            <div className="mx-auto max-w-2xl">
              <div className="overflow-hidden rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-900 via-indigo-700 to-violet-700 p-6 text-white shadow-xl dark:border-indigo-800">
                <div className="flex items-center justify-between gap-3 border-b border-white/20 pb-4">
                  <div>
                    <p className="text-xs font-semibold tracking-widest text-indigo-200 uppercase">
                      Campusly University
                    </p>
                    <p className="text-lg font-bold">Official Digital Identity Card</p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      card.status === 'ACTIVE'
                        ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-300/40'
                        : 'bg-rose-500/30 text-rose-100 ring-1 ring-rose-300/40'
                    }`}
                  >
                    {card.status}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-[1fr_auto]">
                  <div className="space-y-4">
                    <div className="flex items-center gap-4">
                      {card.holder.avatarUrl ? (
                        <img
                          src={card.holder.avatarUrl}
                          alt={card.holder.name}
                          className="h-20 w-20 rounded-2xl border-2 border-white/40 object-cover"
                        />
                      ) : (
                        <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-white/30 bg-white/15 text-2xl font-bold">
                          {card.holder.name
                            .split(' ')
                            .map((p) => p[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()}
                        </div>
                      )}
                      <div>
                        <h2 className="text-xl font-bold leading-tight">{card.holder.name}</h2>
                        <span className="mt-1 inline-block rounded-lg bg-white/15 px-2.5 py-0.5 text-xs font-semibold tracking-wide">
                          {card.holder.role.replace(/_/g, ' ')}
                        </span>
                        {card.holder.designation && (
                          <p className="mt-1 text-xs text-indigo-100">{card.holder.designation}</p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 rounded-2xl bg-white/10 p-4 text-xs backdrop-blur-xs">
                      <div>
                        <p className="text-indigo-200">Card Number</p>
                        <p className="mt-0.5 font-mono font-semibold">{card.cardNumber}</p>
                      </div>
                      <div>
                        <p className="text-indigo-200">{card.holder.identifierLabel}</p>
                        <p className="mt-0.5 font-semibold">{card.holder.identifierValue}</p>
                      </div>
                      <div>
                        <p className="text-indigo-200">Department</p>
                        <p className="mt-0.5 font-semibold">
                          {card.holder.department ? card.holder.department.code : 'General'}
                        </p>
                      </div>
                      {card.holder.year && (
                        <div>
                          <p className="text-indigo-200">Year / Semester</p>
                          <p className="mt-0.5 font-semibold">
                            Year {card.holder.year}
                            {card.holder.semester ? ` (Sem ${card.holder.semester})` : ''}
                          </p>
                        </div>
                      )}
                      {card.holder.bloodGroup && (
                        <div>
                          <p className="text-indigo-200">Blood Group</p>
                          <p className="mt-0.5 font-semibold">{card.holder.bloodGroup}</p>
                        </div>
                      )}
                      <div>
                        <p className="text-indigo-200">Valid Until</p>
                        <p className="mt-0.5 font-semibold">{card.validUntil.slice(0, 10)}</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center rounded-2xl bg-white p-4 text-slate-900">
                    <img src={card.qrDataUrl} alt="Signed ID QR Code" className="h-40 w-40" />
                    <p className="mt-2 text-[11px] font-medium text-slate-500">
                      Signed Verification QR
                    </p>
                  </div>
                </div>

                {card.status === 'REVOKED' && card.revocationReason && (
                  <div className="mt-4 rounded-xl bg-rose-950/60 px-4 py-2.5 text-xs text-rose-100">
                    Revoked: {card.revocationReason}
                  </div>
                )}
              </div>

              {/* Action buttons */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void downloadCardAsPng(card)}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <ImageIcon className="h-4 w-4" /> Download PNG Image
                </button>
                <button
                  type="button"
                  onClick={() => void downloadMyIdCardPdf(card.cardNumber)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Download className="h-4 w-4" /> Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(card.verifyUrl);
                    setBanner('Public verification link copied to clipboard.');
                  }}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Copy className="h-4 w-4" /> Copy Verify Link
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* QR SCANNER TAB */}
      {tab === 'scanner' && canScan && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Camera QR Scanner
              </h2>
              {cameraActive ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                >
                  Stop Camera
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  <Camera className="h-4 w-4" /> Start Camera
                </button>
              )}
            </div>

            {cameraError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                {cameraError}
              </div>
            )}

            <div className="relative overflow-hidden rounded-2xl bg-slate-950">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`h-64 w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
              />
              <canvas ref={canvasRef} className="hidden" />
              {!cameraActive && (
                <div className="flex h-64 flex-col items-center justify-center text-slate-400">
                  <QrCode className="h-12 w-12 opacity-60" />
                  <p className="mt-2 text-xs">
                    Click &quot;Start Camera&quot; to scan a Campusly ID QR code
                  </p>
                </div>
              )}
            </div>

            <form
              className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800"
              onSubmit={(e) => {
                e.preventDefault();
                if (manualToken.trim()) verifyMutation.mutate(manualToken.trim());
              }}
            >
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Or paste QR verification link / token
              </label>
              <div className="flex gap-2">
                <input
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder="Paste verification URL or token..."
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <button
                  type="submit"
                  disabled={verifyMutation.isPending}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-medium text-white dark:bg-indigo-600"
                >
                  Verify
                </button>
              </div>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Verification Result
            </h2>
            {!scanResult ? (
              <div className="mt-8 text-center text-sm text-slate-500">
                Scan an ID card QR code or paste a token to verify authenticity.
              </div>
            ) : scanResult.valid && scanResult.holder ? (
              <div className="mt-4 space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-900 dark:bg-emerald-950/30">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-6 w-6" />
                  <span className="text-lg font-bold">VALID CAMPUS ID</span>
                </div>
                <div className="flex items-center gap-4">
                  {scanResult.holder.avatarUrl ? (
                    <img
                      src={scanResult.holder.avatarUrl}
                      alt={scanResult.holder.name}
                      className="h-16 w-16 rounded-2xl object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-200 text-lg font-bold text-emerald-800">
                      {scanResult.holder.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <p className="text-base font-bold text-slate-900 dark:text-white">
                      {scanResult.holder.name}
                    </p>
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {scanResult.holder.role.replace(/_/g, ' ')} •{' '}
                      {scanResult.holder.department?.name ?? 'Campus Operations'}
                    </p>
                    {scanResult.cardNumber && (
                      <p className="mt-1 font-mono text-xs text-slate-500">
                        {scanResult.cardNumber} • Valid until {scanResult.validUntil?.slice(0, 10)}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-2 rounded-2xl border border-rose-200 bg-rose-50/70 p-5 dark:border-rose-900 dark:bg-rose-950/30">
                <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300">
                  <ShieldAlert className="h-6 w-6" />
                  <span className="text-lg font-bold">{scanResult.status}</span>
                </div>
                <p className="text-sm text-rose-800 dark:text-rose-200">{scanResult.reason}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ADMIN MANAGEMENT TAB */}
      {tab === 'admin' && isAdmin && (
        <div className="space-y-4">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, or card number..."
            className="w-full max-w-md rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-800">
                <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-3">Card No</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Role / Dept</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Valid Until</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(adminCardsQuery.data ?? []).map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-mono font-medium">{c.cardNumber}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {c.user.name}
                        </div>
                        <div className="text-slate-500">{c.user.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        {c.user.role} {c.user.department ? `• ${c.user.department.code}` : ''}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${
                            c.status === 'ACTIVE'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {c.status === 'ACTIVE' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          )}
                          {c.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">{c.validUntil.slice(0, 10)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setValidityTarget(c);
                              setValidUntil(c.validUntil.slice(0, 10));
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-xs dark:border-slate-700"
                          >
                            <Calendar className="h-3 w-3" /> Validity
                          </button>
                          <button
                            type="button"
                            onClick={() => regenMutation.mutate(c.userId)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                          >
                            <RefreshCw className="h-3 w-3" /> Regenerate
                          </button>
                          {c.status === 'ACTIVE' && (
                            <button
                              type="button"
                              onClick={() => setRevokeTarget(c)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700"
                            >
                              <Ban className="h-3 w-3" /> Revoke
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* REVOKE MODAL */}
      <FormModal
        open={Boolean(revokeTarget)}
        title="Revoke Digital ID Card"
        subtitle={
          revokeTarget ? `${revokeTarget.cardNumber} — ${revokeTarget.user.name}` : undefined
        }
        errorMessage={revokeMutation.error ? extractApiErrorMessage(revokeMutation.error) : null}
        onClose={() => setRevokeTarget(null)}
      >
        {revokeTarget && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              revokeMutation.mutate({ id: revokeTarget.id, reason: revokeReason });
            }}
          >
            <div>
              <label className="mb-1 block text-xs font-medium">Reason for Revocation</label>
              <textarea
                required
                minLength={3}
                rows={3}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="Lost device / graduated / administrative hold..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={revokeMutation.isPending}
                className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700"
              >
                Revoke Card
              </button>
            </div>
          </form>
        )}
      </FormModal>

      {/* UPDATE VALIDITY MODAL */}
      <FormModal
        open={Boolean(validityTarget)}
        title="Update Card Validity"
        subtitle={
          validityTarget ? `${validityTarget.cardNumber} — ${validityTarget.user.name}` : undefined
        }
        errorMessage={
          validityMutation.error ? extractApiErrorMessage(validityMutation.error) : null
        }
        onClose={() => setValidityTarget(null)}
      >
        {validityTarget && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              validityMutation.mutate({ id: validityTarget.id, until: validUntil });
            }}
          >
            <div>
              <label className="mb-1 block text-xs font-medium">Valid Until Date</label>
              <input
                type="date"
                required
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setValidityTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={validityMutation.isPending}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                Save Validity
              </button>
            </div>
          </form>
        )}
      </FormModal>
    </div>
  );
}
