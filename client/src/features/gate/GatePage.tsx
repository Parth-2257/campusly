import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertOctagon,
  Car,
  MapPin,
  ParkingSquare,
  QrCode,
  Search,
  Shield,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import DataTable from '../../components/ui/DataTable';
import FormModal from '../../components/ui/FormModal';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import { gateApi, type GateLogRecord, type VehicleRegistration } from './api';

type TabKey = 'vehicles' | 'parking' | 'logs' | 'inside' | 'alerts';

export default function GatePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isSecurity = user?.role === 'SECURITY' || user?.role === 'ADMIN';
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState<TabKey>(isSecurity ? 'logs' : 'vehicles');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Vehicle registration form
  const [vehicleType, setVehicleType] = useState<VehicleRegistration['vehicleType']>('CAR');
  const [numberPlate, setNumberPlate] = useState('');
  const [makeModel, setMakeModel] = useState('');
  const [color, setColor] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);

  // Security plate lookup & logging
  const [lookupPlate, setLookupPlate] = useState('');
  const [lookupRes, setLookupRes] = useState<{
    registered: boolean;
    numberPlate: string;
    vehicle: VehicleRegistration | null;
  } | null>(null);
  const [gateDir, setGateDir] = useState<'ENTRY' | 'EXIT'>('ENTRY');
  const [selectedLotId, setSelectedLotId] = useState('');

  // Log filters
  const [logTypeFilter, setLogTypeFilter] = useState('');
  const [logSearch, setLogSearch] = useState('');

  // QR modal
  const [qrModal, setQrModal] = useState<{
    numberPlate: string;
    stickerNumber: string;
    qrDataUrl: string;
  } | null>(null);

  // Emergency alert form + confirmation
  const [alertSeverity, setAlertSeverity] = useState<'LOCKDOWN' | 'EVACUATION' | 'EMERGENCY_NOTICE'>(
    'LOCKDOWN',
  );
  const [alertTitle, setAlertTitle] = useState('');
  const [alertMessage, setAlertMessage] = useState('');
  const [alertReason, setAlertReason] = useState('');
  const [confirmAlertOpen, setConfirmAlertOpen] = useState(false);

  const vehiclesQuery = useQuery({
    queryKey: ['gate', 'vehicles'],
    queryFn: gateApi.listVehicles,
    enabled: Boolean(user),
  });

  const parkingQuery = useQuery({
    queryKey: ['gate', 'parking'],
    queryFn: gateApi.listParkingLots,
    enabled: Boolean(user),
  });

  const logsQuery = useQuery({
    queryKey: ['gate', 'logs', logTypeFilter, logSearch],
    queryFn: () =>
      gateApi.listLogs({
        entityType: logTypeFilter || undefined,
        search: logSearch.trim() || undefined,
      }),
    enabled: Boolean(user) && isSecurity && tab === 'logs',
  });

  const summaryQuery = useQuery({
    queryKey: ['gate', 'summary'],
    queryFn: gateApi.getSummary,
    enabled: Boolean(user) && isSecurity && (tab === 'logs' || tab === 'inside'),
  });

  const insideQuery = useQuery({
    queryKey: ['gate', 'inside'],
    queryFn: gateApi.getInsideCampus,
    enabled: Boolean(user) && isSecurity && tab === 'inside',
  });

  const alertsQuery = useQuery({
    queryKey: ['gate', 'alerts', 'active'],
    queryFn: gateApi.getActiveAlerts,
    enabled: Boolean(user) && isAdmin && tab === 'alerts',
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['gate'] });

  const registerMut = useMutation({
    mutationFn: gateApi.registerVehicle,
    onSuccess: () => {
      setNumberPlate('');
      setMakeModel('');
      setColor('');
      setDocFile(null);
      invalidate();
      setToast({ type: 'success', message: 'Vehicle registration submitted.' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const triggerAlertMut = useMutation({
    mutationFn: gateApi.triggerAlert,
    onSuccess: () => {
      setConfirmAlertOpen(false);
      setAlertTitle('');
      setAlertMessage('');
      setAlertReason('');
      invalidate();
      setToast({ type: 'success', message: 'Campus emergency alert broadcast!' });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const handleRegisterVehicle = (e: FormEvent) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('vehicleType', vehicleType);
    fd.append('numberPlate', numberPlate);
    if (makeModel) fd.append('makeModel', makeModel);
    if (color) fd.append('color', color);
    if (docFile) fd.append('document', docFile);
    registerMut.mutate(fd);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <Shield className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Gate & Vehicle Management
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Vehicle stickers, live parking occupancy, unified gate logs, and campus alerts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ...(isSecurity ? [['logs', 'Gate Logs & Lookup']] : []),
              ...(isSecurity ? [['inside', 'Inside Campus']] : []),
              ['vehicles', 'Vehicles & Stickers'],
              ['parking', 'Parking Lots'],
              ...(isAdmin ? [['alerts', 'Emergency Alerts']] : []),
            ] as Array<[TabKey, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-xl px-3.5 py-2 text-sm font-medium ${
                tab === key
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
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

      {tab === 'vehicles' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleRegisterVehicle}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <Car className="h-4 w-4 text-indigo-600" /> Register Vehicle
            </h2>
            <select
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value as typeof vehicleType)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="CAR">Car</option>
              <option value="MOTORCYCLE">Motorcycle</option>
              <option value="SCOOTER">Scooter</option>
              <option value="BICYCLE">Bicycle</option>
              <option value="EV">Electric Vehicle</option>
              <option value="OTHER">Other</option>
            </select>
            <input
              required
              value={numberPlate}
              onChange={(e) => setNumberPlate(e.target.value)}
              placeholder="Number Plate (e.g. DL01AB1234)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              value={makeModel}
              onChange={(e) => setMakeModel(e.target.value)}
              placeholder="Make & Model (optional)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="Color (optional)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div>
              <label className="block text-xs text-slate-500">RC / Registration Photo (opt)</label>
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                className="mt-1 w-full text-xs text-slate-500"
              />
            </div>
            <button
              type="submit"
              disabled={registerMut.isPending}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-medium text-white"
            >
              Submit Registration
            </button>
          </form>

          <div className="lg:col-span-2">
            <DataTable<VehicleRegistration>
              data={vehiclesQuery.data ?? []}
              isLoading={vehiclesQuery.isLoading}
              rowKey={(v) => v.id}
              columns={[
                {
                  key: 'plate',
                  header: 'Vehicle',
                  render: (v) => (
                    <div>
                      <p className="font-semibold">{v.numberPlate}</p>
                      <p className="text-xs text-slate-500">
                        {v.vehicleType} {v.makeModel ? `• ${v.makeModel}` : ''} • {v.owner.name}
                      </p>
                    </div>
                  ),
                },
                {
                  key: 'sticker',
                  header: 'Sticker / Status',
                  render: (v) => (
                    <div>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium dark:bg-slate-800">
                        {v.status}
                      </span>
                      {v.stickerNumber && (
                        <p className="mt-1 text-xs font-mono text-indigo-600">{v.stickerNumber}</p>
                      )}
                    </div>
                  ),
                },
                {
                  key: 'actions',
                  header: 'Actions',
                  render: (v) => (
                    <div className="flex flex-wrap gap-1.5">
                      {v.status === 'APPROVED' && (
                        <button
                          type="button"
                          onClick={async () => {
                            const qr = await gateApi.getVehicleQr(v.id);
                            setQrModal(qr);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                        >
                          <QrCode className="h-3.5 w-3.5" /> Sticker QR
                        </button>
                      )}
                      {isSecurity && v.status === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              await gateApi.reviewVehicle(v.id, 'APPROVE');
                              invalidate();
                            }}
                            className="rounded-lg bg-emerald-600 px-2 py-1 text-xs text-white"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await gateApi.reviewVehicle(v.id, 'REJECT');
                              invalidate();
                            }}
                            className="rounded-lg bg-rose-600 px-2 py-1 text-xs text-white"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </div>
      )}

      {tab === 'parking' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Live Parking Lot Occupancy
            </h2>
            <Link
              to="/map"
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <MapPin className="h-3.5 w-3.5" /> View on Campus Map →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(parkingQuery.data ?? []).map((lot) => {
              const pct = lot.capacity > 0 ? Math.round((lot.occupied / lot.capacity) * 100) : 0;
              return (
                <div
                  key={lot.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      {lot.code}
                    </span>
                    <ParkingSquare className="h-5 w-5 text-slate-400" />
                  </div>
                  <h3 className="mt-2 font-semibold text-slate-900 dark:text-white">{lot.name}</h3>
                  <p className="text-xs text-slate-500">{lot.locationDesc}</p>
                  <div className="mt-4">
                    <div className="flex justify-between text-xs">
                      <span>Occupied: {lot.occupied}</span>
                      <span className="font-semibold text-emerald-600">
                        Available: {lot.available} / {lot.capacity}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-full bg-indigo-600" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'logs' && isSecurity && (
        <div className="space-y-6">
          {summaryQuery.data && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs text-slate-500">Entries Today</p>
                <p className="mt-1 text-2xl font-bold text-emerald-600">
                  {summaryQuery.data.entriesToday}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs text-slate-500">Exits Today</p>
                <p className="mt-1 text-2xl font-bold text-indigo-600">
                  {summaryQuery.data.exitsToday}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs text-slate-500">Visitors Inside</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                  {summaryQuery.data.visitorsInsideCount}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <p className="text-xs text-slate-500">Unregistered Vehicles</p>
                <p className="mt-1 text-2xl font-bold text-amber-600">
                  {summaryQuery.data.unregisteredVehiclesToday}
                </p>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Vehicle Plate Lookup & Gate Entry/Exit
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                value={lookupPlate}
                onChange={(e) => setLookupPlate(e.target.value)}
                placeholder="Number Plate (e.g. DL01AB1234)"
                className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!lookupPlate.trim()) return;
                  const res = await gateApi.lookupVehicle(lookupPlate.trim());
                  setLookupRes(res);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700"
              >
                <Search className="h-4 w-4" /> Lookup
              </button>
              <select
                value={gateDir}
                onChange={(e) => setGateDir(e.target.value as 'ENTRY' | 'EXIT')}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="ENTRY">ENTRY</option>
                <option value="EXIT">EXIT</option>
              </select>
              <select
                value={selectedLotId}
                onChange={(e) => setSelectedLotId(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">No Lot</option>
                {(parkingQuery.data ?? []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={async () => {
                  if (!lookupPlate.trim()) return;
                  await gateApi.logVehicleGate({
                    numberPlate: lookupPlate.trim(),
                    direction: gateDir,
                    parkingLotId: selectedLotId || undefined,
                  });
                  invalidate();
                  setToast({ type: 'success', message: `Vehicle ${gateDir} logged.` });
                }}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
              >
                Log Vehicle
              </button>
            </div>
            {lookupRes && (
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                {lookupRes.registered && lookupRes.vehicle
                  ? `Registered (${lookupRes.vehicle.status}): ${lookupRes.vehicle.owner.name} • Sticker ${lookupRes.vehicle.stickerNumber ?? 'Pending'}`
                  : `Unregistered plate (${lookupRes.numberPlate}) — will be logged as Visitor Vehicle.`}
              </p>
            )}
          </div>

          <DataTable<GateLogRecord>
            data={logsQuery.data ?? []}
            isLoading={logsQuery.isLoading}
            rowKey={(l) => l.id}
            toolbar={
              <div className="flex flex-wrap gap-2">
                <input
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Search subject or plate/code..."
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <select
                  value={logTypeFilter}
                  onChange={(e) => setLogTypeFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">All Types</option>
                  <option value="VEHICLE">Vehicle</option>
                  <option value="VISITOR">Visitor</option>
                  <option value="OUTPASS">Outpass</option>
                  <option value="PERSON">Person</option>
                </select>
              </div>
            }
            columns={[
              {
                key: 'time',
                header: 'Time',
                render: (l) => new Date(l.loggedAt).toLocaleString(),
              },
              { key: 'type', header: 'Type', render: (l) => l.entityType },
              {
                key: 'dir',
                header: 'Dir',
                render: (l) => (
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-medium ${
                      l.direction === 'ENTRY'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {l.direction}
                  </span>
                ),
              },
              { key: 'subject', header: 'Subject', render: (l) => l.subjectName },
              { key: 'gate', header: 'Gate', render: (l) => l.gateName },
            ]}
          />
        </div>
      )}

      {tab === 'inside' && isSecurity && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Visitors Currently Inside ({insideQuery.data?.visitorsInsideCount ?? 0})
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              {(insideQuery.data?.visitorsInside ?? []).map((v) => (
                <li
                  key={v.id}
                  className="flex justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800"
                >
                  <span>
                    {v.visitorName} ({v.shortCode})
                  </span>
                  <span className="text-xs text-slate-500">
                    In: {new Date(v.entryTime).toLocaleTimeString()}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Vehicles Currently Inside ({insideQuery.data?.vehiclesInsideCount ?? 0})
            </h2>
            <ul className="mt-3 space-y-2 text-sm">
              {(insideQuery.data?.vehiclesInside ?? []).map((v) => (
                <li
                  key={v.id}
                  className="flex justify-between rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800"
                >
                  <span>{v.subjectName}</span>
                  <span className="text-xs text-slate-500">
                    In: {new Date(v.loggedAt).toLocaleTimeString()}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {tab === 'alerts' && isAdmin && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-rose-200 bg-white p-5 dark:border-rose-900/60 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-base font-semibold text-rose-600">
              <AlertOctagon className="h-5 w-5" /> Trigger Campus Emergency Alert
            </h2>
            <select
              value={alertSeverity}
              onChange={(e) => setAlertSeverity(e.target.value as typeof alertSeverity)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="LOCKDOWN">LOCKDOWN</option>
              <option value="EVACUATION">EVACUATION</option>
              <option value="EMERGENCY_NOTICE">EMERGENCY NOTICE</option>
            </select>
            <input
              value={alertTitle}
              onChange={(e) => setAlertTitle(e.target.value)}
              placeholder="Alert Title"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <textarea
              rows={2}
              value={alertMessage}
              onChange={(e) => setAlertMessage(e.target.value)}
              placeholder="Instructions for students and staff..."
              className="w-full rounded-xl border border-slate-200 p-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              value={alertReason}
              onChange={(e) => setAlertReason(e.target.value)}
              placeholder="Audit Reason (required)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="button"
              disabled={!alertTitle.trim() || !alertMessage.trim() || alertReason.trim().length < 5}
              onClick={() => setConfirmAlertOpen(true)}
              className="w-full rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              Trigger Alert...
            </button>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Active Alerts
            </h2>
            {(alertsQuery.data ?? []).map((a) => (
              <div
                key={a.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3 dark:border-rose-900 dark:bg-rose-950/40"
              >
                <div>
                  <p className="font-semibold text-rose-800 dark:text-rose-200">
                    [{a.severity}] {a.title}
                  </p>
                  <p className="text-xs text-rose-700 dark:text-rose-300">{a.message}</p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await gateApi.resolveAlert(a.id);
                    invalidate();
                  }}
                  className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs text-white"
                >
                  Resolve
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmAlertOpen}
        title={`Confirm ${alertSeverity} Alert`}
        description={`This will broadcast a high-priority notification and banner to ALL campus users. Audit reason: "${alertReason}"`}
        confirmLabel="Broadcast Emergency Alert"
        isLoading={triggerAlertMut.isPending}
        onCancel={() => setConfirmAlertOpen(false)}
        onConfirm={() =>
          triggerAlertMut.mutate({
            severity: alertSeverity,
            title: alertTitle.trim(),
            message: alertMessage.trim(),
            reason: alertReason.trim(),
            confirm: true,
          })
        }
      />

      <FormModal
        open={Boolean(qrModal)}
        title="Vehicle Parking Sticker QR"
        subtitle={qrModal ? `${qrModal.numberPlate} • ${qrModal.stickerNumber}` : undefined}
        onClose={() => setQrModal(null)}
      >
        {qrModal && (
          <div className="flex flex-col items-center space-y-3 text-center">
            <img src={qrModal.qrDataUrl} alt="Vehicle QR" className="h-52 w-52 rounded-xl" />
            <p className="font-mono text-sm font-bold text-indigo-600">{qrModal.stickerNumber}</p>
          </div>
        )}
      </FormModal>
    </div>
  );
}
