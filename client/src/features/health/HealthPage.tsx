import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ambulance,
  BarChart3,
  FileText,
  HeartPulse,
  Megaphone,
  Phone,
  Pill,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import DataTable from '../../components/ui/DataTable';
import FormModal from '../../components/ui/FormModal';
import {
  bookAppointment,
  cancelAppointment,
  createAwareness,
  createMedicine,
  downloadCertificate,
  fetchAwareness,
  fetchCertificateQr,
  fetchDoctors,
  fetchDoctorSlots,
  fetchEmergencyContacts,
  fetchHealthStats,
  fetchMedicines,
  fetchMyAppointments,
  fetchMyCertificates,
  fetchMyHealthProfile,
  fetchPatientProfile,
  fetchVisitRecord,
  issueCertificate,
  saveVisitRecord,
  updateMedicineQty,
  updateMyHealthProfile,
  type DoctorSlot,
  type HealthAppointment,
  type SymptomCategory,
} from './api';

type Tab = 'appointments' | 'profile' | 'certificates' | 'medicines' | 'awareness' | 'stats';

const SYMPTOM_CATEGORIES: SymptomCategory[] = [
  'GENERAL',
  'FEVER_COLD',
  'INJURY',
  'STOMACH',
  'RESPIRATORY',
  'SKIN',
  'DENTAL',
  'EYE',
  'MENTAL_WELLBEING',
  'FOLLOW_UP',
  'OTHER',
];

export default function HealthPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const isDoctor = user?.role === 'DOCTOR';
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState<Tab>(isAdmin ? 'stats' : 'appointments');
  const [msg, setMsg] = useState<string | null>(null);

  // Booking state
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [selectedSlot, setSelectedSlot] = useState<DoctorSlot | null>(null);
  const [symptomCategory, setSymptomCategory] = useState<SymptomCategory>('GENERAL');
  const [reason, setReason] = useState('');
  const [shareConsent, setShareConsent] = useState(false);

  // Visit record modal
  const [recordAppt, setRecordAppt] = useState<HealthAppointment | null>(null);
  const [recForm, setRecForm] = useState({ diagnosis: '', prescription: '', advice: '' });

  // Patient profile modal (doctor with consent)
  const [patientProfileText, setPatientProfileText] = useState<string | null>(null);

  // QR modal
  const [certQr, setCertQr] = useState<{ num: string; url: string; verifyUrl: string } | null>(
    null,
  );

  // Certificate issue modal (doctor)
  const [certAppt, setCertAppt] = useState<HealthAppointment | null>(null);
  const [certForm, setCertForm] = useState({
    validFrom: new Date().toISOString().slice(0, 10),
    validUntil: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    remarks: 'Advised medical rest for recovery.',
  });

  // Health profile form
  const [profileForm, setProfileForm] = useState({
    bloodGroup: '',
    allergies: '',
    chronicConditions: '',
    medications: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    emergencyContactRelation: '',
  });

  // Medicine form
  const [medForm, setMedForm] = useState({
    name: '',
    category: 'General',
    unit: 'tablets',
    quantity: 50,
    lowStockThreshold: 15,
  });

  // Awareness form
  const [awForm, setAwForm] = useState({
    type: 'TIP' as 'TIP' | 'VACCINATION_DRIVE' | 'HEALTH_CAMP' | 'ALERT',
    title: '',
    content: '',
    location: '',
  });

  const emergencyQuery = useQuery({
    queryKey: ['health', 'emergency'],
    queryFn: fetchEmergencyContacts,
  });

  const doctorsQuery = useQuery({
    queryKey: ['health', 'doctors'],
    queryFn: fetchDoctors,
    enabled: !isAdmin && !isDoctor,
  });

  useEffect(() => {
    if (doctorsQuery.data?.length && !doctorId) {
      setDoctorId(doctorsQuery.data[0].id);
    }
  }, [doctorsQuery.data, doctorId]);

  const slotsQuery = useQuery({
    queryKey: ['health', 'slots', doctorId, date],
    queryFn: () => fetchDoctorSlots(doctorId, date),
    enabled: Boolean(doctorId && date && !isAdmin && !isDoctor && tab === 'appointments'),
  });

  const apptQuery = useQuery({
    queryKey: ['health', 'appointments'],
    queryFn: fetchMyAppointments,
    enabled: !isAdmin && tab === 'appointments',
  });

  const profileQuery = useQuery({
    queryKey: ['health', 'profile'],
    queryFn: fetchMyHealthProfile,
    enabled: !isAdmin && tab === 'profile',
  });

  useEffect(() => {
    if (profileQuery.data) {
      setProfileForm({
        bloodGroup: profileQuery.data.bloodGroup ?? '',
        allergies: profileQuery.data.allergies ?? '',
        chronicConditions: profileQuery.data.chronicConditions ?? '',
        medications: profileQuery.data.medications ?? '',
        emergencyContactName: profileQuery.data.emergencyContactName ?? '',
        emergencyContactPhone: profileQuery.data.emergencyContactPhone ?? '',
        emergencyContactRelation: profileQuery.data.emergencyContactRelation ?? '',
      });
    }
  }, [profileQuery.data]);

  const certsQuery = useQuery({
    queryKey: ['health', 'certs'],
    queryFn: fetchMyCertificates,
    enabled: !isAdmin && tab === 'certificates',
  });

  const medsQuery = useQuery({
    queryKey: ['health', 'medicines'],
    queryFn: fetchMedicines,
    enabled: (isDoctor || isAdmin) && tab === 'medicines',
  });

  const awarenessQuery = useQuery({
    queryKey: ['health', 'awareness'],
    queryFn: fetchAwareness,
    enabled: tab === 'awareness',
  });

  const statsQuery = useQuery({
    queryKey: ['health', 'stats'],
    queryFn: fetchHealthStats,
    enabled: isAdmin && tab === 'stats',
  });

  const bookMut = useMutation({
    mutationFn: () =>
      bookAppointment({
        doctorId,
        startTime: selectedSlot!.startTime,
        endTime: selectedSlot!.endTime,
        symptomCategory,
        reason,
        shareHealthProfile: shareConsent,
      }),
    onSuccess: () => {
      setMsg('Appointment booked confidentially.');
      setSelectedSlot(null);
      setReason('');
      setShareConsent(false);
      void qc.invalidateQueries({ queryKey: ['health'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const cancelMut = useMutation({
    mutationFn: cancelAppointment,
    onSuccess: () => {
      setMsg('Appointment cancelled.');
      void qc.invalidateQueries({ queryKey: ['health', 'appointments'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const saveRecordMut = useMutation({
    mutationFn: () => saveVisitRecord(recordAppt!.id, recForm),
    onSuccess: () => {
      setMsg('Visit record saved securely (audit logged).');
      setRecordAppt(null);
      void qc.invalidateQueries({ queryKey: ['health', 'appointments'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const saveProfileMut = useMutation({
    mutationFn: () => updateMyHealthProfile(profileForm),
    onSuccess: () => setMsg('Private health profile saved.'),
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const issueCertMut = useMutation({
    mutationFn: () =>
      issueCertificate({
        studentId: certAppt!.studentId,
        appointmentId: certAppt!.id,
        ...certForm,
      }),
    onSuccess: () => {
      setMsg('Medical leave certificate issued.');
      setCertAppt(null);
      void qc.invalidateQueries({ queryKey: ['health', 'certs'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const addMedMut = useMutation({
    mutationFn: () => createMedicine(medForm),
    onSuccess: () => {
      setMsg('Medicine added.');
      setMedForm({ ...medForm, name: '' });
      void qc.invalidateQueries({ queryKey: ['health', 'medicines'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const addAwMut = useMutation({
    mutationFn: () => createAwareness(awForm),
    onSuccess: () => {
      setMsg('Health announcement posted and students notified.');
      setAwForm({ ...awForm, title: '', content: '' });
      void qc.invalidateQueries({ queryKey: ['health', 'awareness'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const openRecord = async (appt: HealthAppointment) => {
    setRecordAppt(appt);
    try {
      const existing = await fetchVisitRecord(appt.id);
      setRecForm({
        diagnosis: existing?.diagnosis ?? '',
        prescription: existing?.prescription ?? '',
        advice: existing?.advice ?? '',
      });
    } catch (e) {
      setMsg(extractApiErrorMessage(e));
    }
  };

  const openPatientProfile = async (appt: HealthAppointment) => {
    try {
      const prof = await fetchPatientProfile(appt.id);
      setPatientProfileText(
        prof
          ? `Blood Group: ${prof.bloodGroup || 'N/A'}\nAllergies: ${prof.allergies || 'None'}\nChronic Conditions: ${prof.chronicConditions || 'None'}\nEmergency Contact: ${prof.emergencyContactName || '-'} (${prof.emergencyContactPhone || '-'})`
          : 'Student has not filled out their health profile yet.',
      );
    } catch (e) {
      setMsg(extractApiErrorMessage(e));
    }
  };

  const em = emergencyQuery.data;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Emergency Contacts Card */}
      {em && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900 dark:bg-rose-950/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-600 text-white">
                <Ambulance className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-rose-900 dark:text-rose-100">
                  Emergency &amp; Ambulance Contacts
                </h2>
                <p className="text-xs text-rose-700 dark:text-rose-300">
                  {em.location} • {em.hours}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-rose-700 shadow-xs dark:bg-rose-900/50 dark:text-rose-100">
                <Phone className="h-3.5 w-3.5" /> Ambulance: {em.ambulance}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-rose-700 shadow-xs dark:bg-rose-900/50 dark:text-rose-100">
                <Phone className="h-3.5 w-3.5" /> Health Desk: {em.campusHealthDesk}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-rose-700 shadow-xs dark:bg-rose-900/50 dark:text-rose-100">
                <ShieldCheck className="h-3.5 w-3.5" /> Security: {em.security}
              </span>
            </div>
          </div>
        </div>
      )}

      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Campus Health Centre</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Confidential doctor appointments, verified medical certificates, and health awareness.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {!isAdmin && (
          <>
            <button
              type="button"
              onClick={() => setTab('appointments')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${tab === 'appointments' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300'}`}
            >
              <Stethoscope className="h-4 w-4" /> Appointments
            </button>
            <button
              type="button"
              onClick={() => setTab('profile')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${tab === 'profile' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300'}`}
            >
              <HeartPulse className="h-4 w-4" /> My Health Profile
            </button>
            <button
              type="button"
              onClick={() => setTab('certificates')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${tab === 'certificates' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300'}`}
            >
              <FileText className="h-4 w-4" /> Certificates
            </button>
          </>
        )}
        {(isDoctor || isAdmin) && (
          <button
            type="button"
            onClick={() => setTab('medicines')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${tab === 'medicines' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300'}`}
          >
            <Pill className="h-4 w-4" /> Medicine Stock
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('awareness')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${tab === 'awareness' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300'}`}
        >
          <Megaphone className="h-4 w-4" /> Health Awareness
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setTab('stats')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${tab === 'stats' ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300'}`}
          >
            <BarChart3 className="h-4 w-4" /> Aggregated Stats
          </button>
        )}
      </div>

      {/* APPOINTMENTS */}
      {tab === 'appointments' && !isAdmin && (
        <div className="space-y-6">
          {!isDoctor && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="font-semibold text-slate-900 dark:text-white">Book Appointment</h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <select
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {doctorsQuery.data?.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.designation || 'Physician'})
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {slotsQuery.data?.map((s) => (
                  <button
                    key={s.startTime}
                    type="button"
                    disabled={!s.isAvailable}
                    onClick={() => setSelectedSlot(s)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium ${
                      selectedSlot?.startTime === s.startTime
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : s.isAvailable
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
                          : 'border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-slate-800'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
                {slotsQuery.data?.length === 0 && (
                  <p className="text-xs text-slate-500">No slots published for this day.</p>
                )}
              </div>
            </div>
          )}

          <DataTable
            data={apptQuery.data ?? []}
            rowKey={(a) => a.id}
            emptyMessage="No appointments found."
            columns={[
              {
                key: 'who',
                header: isDoctor ? 'Patient' : 'Doctor',
                render: (a) => (isDoctor ? a.student?.name : a.doctor?.name),
              },
              {
                key: 'when',
                header: 'Time',
                render: (a) => a.startTime.slice(0, 16).replace('T', ' '),
              },
              {
                key: 'cat',
                header: 'Category',
                render: (a) => a.symptomCategory.replace(/_/g, ' '),
              },
              { key: 'status', header: 'Status', render: (a) => a.status },
              {
                key: 'act',
                header: 'Actions',
                render: (a) => (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void openRecord(a)}
                      className="rounded-lg border border-indigo-200 px-2.5 py-1 text-xs text-indigo-700 dark:border-indigo-800 dark:text-indigo-300"
                    >
                      {isDoctor ? 'Visit Record' : 'View Record'}
                    </button>
                    {isDoctor && a.shareHealthProfile && (
                      <button
                        type="button"
                        onClick={() => void openPatientProfile(a)}
                        className="rounded-lg border border-emerald-200 px-2.5 py-1 text-xs text-emerald-700"
                      >
                        Patient Profile
                      </button>
                    )}
                    {isDoctor && (
                      <button
                        type="button"
                        onClick={() => setCertAppt(a)}
                        className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs text-white"
                      >
                        Issue Cert
                      </button>
                    )}
                    {a.status === 'BOOKED' && (
                      <button
                        type="button"
                        onClick={() => cancelMut.mutate(a.id)}
                        className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs text-rose-700"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* HEALTH PROFILE */}
      {tab === 'profile' && !isAdmin && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveProfileMut.mutate();
          }}
          className="max-w-2xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <p className="text-xs text-slate-500">
            Strictly private. Visible to a doctor only when you explicitly consent during booking.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              placeholder="Blood Group (e.g. O+)"
              value={profileForm.bloodGroup}
              onChange={(e) => setProfileForm({ ...profileForm, bloodGroup: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              placeholder="Allergies"
              value={profileForm.allergies}
              onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <textarea
            placeholder="Chronic Conditions"
            value={profileForm.chronicConditions}
            onChange={(e) => setProfileForm({ ...profileForm, chronicConditions: e.target.value })}
            rows={2}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <textarea
            placeholder="Current Medications"
            value={profileForm.medications}
            onChange={(e) => setProfileForm({ ...profileForm, medications: e.target.value })}
            rows={2}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              placeholder="Emergency Contact Name"
              value={profileForm.emergencyContactName}
              onChange={(e) =>
                setProfileForm({ ...profileForm, emergencyContactName: e.target.value })
              }
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              placeholder="Emergency Phone"
              value={profileForm.emergencyContactPhone}
              onChange={(e) =>
                setProfileForm({ ...profileForm, emergencyContactPhone: e.target.value })
              }
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              placeholder="Relation"
              value={profileForm.emergencyContactRelation}
              onChange={(e) =>
                setProfileForm({ ...profileForm, emergencyContactRelation: e.target.value })
              }
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Save Health Profile
          </button>
        </form>
      )}

      {/* CERTIFICATES */}
      {tab === 'certificates' && !isAdmin && (
        <DataTable
          data={certsQuery.data ?? []}
          rowKey={(c) => c.id}
          emptyMessage="No medical leave certificates issued yet."
          columns={[
            {
              key: 'num',
              header: 'Certificate #',
              render: (c) => <strong>{c.certificateNumber}</strong>,
            },
            {
              key: 'valid',
              header: 'Validity',
              render: (c) =>
                `${c.validFrom.slice(0, 10)} → ${c.validUntil.slice(0, 10)} (${c.restDays}d)`,
            },
            {
              key: 'act',
              header: 'Actions',
              render: (c) => (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void downloadCertificate(c.id, c.certificateNumber)}
                    className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs text-white"
                  >
                    Download PDF
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const qr = await fetchCertificateQr(c.id);
                      setCertQr({
                        num: qr.certificateNumber,
                        url: qr.qrDataUrl,
                        verifyUrl: qr.verifyUrl,
                      });
                    }}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs"
                  >
                    QR Code
                  </button>
                </div>
              ),
            },
          ]}
        />
      )}

      {/* MEDICINES */}
      {tab === 'medicines' && (isDoctor || isAdmin) && (
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addMedMut.mutate();
            }}
            className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <input
              required
              placeholder="Medicine name"
              value={medForm.name}
              onChange={(e) => setMedForm({ ...medForm, name: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm sm:col-span-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              placeholder="Category"
              value={medForm.category}
              onChange={(e) => setMedForm({ ...medForm, category: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="number"
              min={0}
              value={medForm.quantity}
              onChange={(e) => setMedForm({ ...medForm, quantity: Number(e.target.value) })}
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="number"
              min={0}
              value={medForm.lowStockThreshold}
              onChange={(e) =>
                setMedForm({ ...medForm, lowStockThreshold: Number(e.target.value) })
              }
              className="rounded-xl border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white"
            >
              Add
            </button>
          </form>

          <DataTable
            data={medsQuery.data ?? []}
            rowKey={(m) => m.id}
            columns={[
              { key: 'name', header: 'Medicine', render: (m) => m.name },
              { key: 'cat', header: 'Category', render: (m) => m.category },
              {
                key: 'qty',
                header: 'Stock',
                render: (m) => (
                  <span className="inline-flex items-center gap-1.5">
                    {m.quantity} {m.unit}
                    {m.isLowStock && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                        <AlertTriangle className="h-3 w-3" /> Low
                      </span>
                    )}
                  </span>
                ),
              },
              {
                key: 'adj',
                header: 'Update',
                render: (m) => (
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={async () => {
                        await updateMedicineQty(m.id, Math.max(0, m.quantity - 10));
                        void qc.invalidateQueries({ queryKey: ['health', 'medicines'] });
                      }}
                      className="rounded border px-2 py-0.5 text-xs"
                    >
                      -10
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await updateMedicineQty(m.id, m.quantity + 10);
                        void qc.invalidateQueries({ queryKey: ['health', 'medicines'] });
                      }}
                      className="rounded border px-2 py-0.5 text-xs"
                    >
                      +10
                    </button>
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* AWARENESS */}
      {tab === 'awareness' && (
        <div className="space-y-5">
          {(isAdmin || isDoctor) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addAwMut.mutate();
              }}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  value={awForm.type}
                  onChange={(e) =>
                    setAwForm({ ...awForm, type: e.target.value as typeof awForm.type })
                  }
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="TIP">Health Tip</option>
                  <option value="VACCINATION_DRIVE">Vaccination Drive</option>
                  <option value="HEALTH_CAMP">Health Camp</option>
                  <option value="ALERT">Health Alert</option>
                </select>
                <input
                  required
                  placeholder="Title"
                  value={awForm.title}
                  onChange={(e) => setAwForm({ ...awForm, title: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm sm:col-span-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <textarea
                required
                placeholder="Announcement details..."
                value={awForm.content}
                onChange={(e) => setAwForm({ ...awForm, content: e.target.value })}
                rows={2}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
              >
                Post &amp; Notify Students
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {awarenessQuery.data?.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <span className="rounded-lg bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {p.type.replace(/_/g, ' ')}
                </span>
                <h4 className="mt-2 font-semibold text-slate-900 dark:text-white">{p.title}</h4>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{p.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ADMIN AGGREGATED STATS ONLY */}
      {tab === 'stats' && isAdmin && statsQuery.data && (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
            Privacy Notice: Administrators see only aggregated statistics. Individual visit records,
            diagnoses, and student health profiles are strictly inaccessible.
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Active Doctors</p>
              <p className="mt-1 text-2xl font-bold">{statsQuery.data.totalDoctors}</p>
            </div>
            <div className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Certificates Issued</p>
              <p className="mt-1 text-2xl font-bold">{statsQuery.data.totalCertificates}</p>
            </div>
            <div className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Low Stock Alerts</p>
              <p className="mt-1 text-2xl font-bold text-rose-600">
                {statsQuery.data.lowStockCount}
              </p>
            </div>
            <div className="rounded-2xl border bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Audit Events Logged</p>
              <p className="mt-1 text-2xl font-bold text-indigo-600">
                {statsQuery.data.auditLogCount}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Book Appointment Modal */}
      <FormModal
        open={Boolean(selectedSlot)}
        title="Confirm Appointment"
        subtitle={selectedSlot ? `${date} • ${selectedSlot.label}` : ''}
        onClose={() => setSelectedSlot(null)}
      >
        <div className="space-y-3">
          <select
            value={symptomCategory}
            onChange={(e) => setSymptomCategory(e.target.value as SymptomCategory)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {SYMPTOM_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <textarea
            placeholder="Brief reason for visit..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <label className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
            <input
              type="checkbox"
              checked={shareConsent}
              onChange={(e) => setShareConsent(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I consent to share my Student Health Profile (blood group, allergies, chronic
              conditions, emergency contact) with the treating doctor for this appointment.
            </span>
          </label>
          <button
            type="button"
            disabled={reason.trim().length < 3 || bookMut.isPending}
            onClick={() => bookMut.mutate()}
            className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Book Appointment
          </button>
        </div>
      </FormModal>

      {/* Visit Record Modal */}
      <FormModal
        open={Boolean(recordAppt)}
        title="Confidential Visit Record"
        subtitle="Access is logged in the medical audit trail."
        onClose={() => setRecordAppt(null)}
      >
        <div className="space-y-3">
          <textarea
            readOnly={!isDoctor}
            placeholder="Diagnosis notes"
            value={recForm.diagnosis}
            onChange={(e) => setRecForm({ ...recForm, diagnosis: e.target.value })}
            rows={2}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <textarea
            readOnly={!isDoctor}
            placeholder="Prescription"
            value={recForm.prescription}
            onChange={(e) => setRecForm({ ...recForm, prescription: e.target.value })}
            rows={3}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <textarea
            readOnly={!isDoctor}
            placeholder="Follow-up advice"
            value={recForm.advice}
            onChange={(e) => setRecForm({ ...recForm, advice: e.target.value })}
            rows={2}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          {isDoctor && (
            <button
              type="button"
              onClick={() => saveRecordMut.mutate()}
              className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white"
            >
              Save Record
            </button>
          )}
        </div>
      </FormModal>

      {/* Issue Certificate Modal */}
      <FormModal
        open={Boolean(certAppt)}
        title="Issue Medical Leave Certificate"
        subtitle={certAppt?.student?.name}
        onClose={() => setCertAppt(null)}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={certForm.validFrom}
              onChange={(e) => setCertForm({ ...certForm, validFrom: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="date"
              value={certForm.validUntil}
              onChange={(e) => setCertForm({ ...certForm, validUntil: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <input
            placeholder="Remarks (no diagnosis disclosed)"
            value={certForm.remarks}
            onChange={(e) => setCertForm({ ...certForm, remarks: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="button"
            onClick={() => issueCertMut.mutate()}
            className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white"
          >
            Issue Certificate
          </button>
        </div>
      </FormModal>

      {/* Patient Profile Viewer */}
      <FormModal
        open={Boolean(patientProfileText)}
        title="Patient Health Profile (Consent Granted)"
        onClose={() => setPatientProfileText(null)}
      >
        <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {patientProfileText}
        </pre>
      </FormModal>

      {/* Certificate QR Modal */}
      <FormModal
        open={Boolean(certQr)}
        title="Certificate Verification QR"
        subtitle={certQr?.num}
        onClose={() => setCertQr(null)}
      >
        {certQr && (
          <div className="flex flex-col items-center space-y-3 text-center">
            <img src={certQr.url} alt="Certificate QR" className="h-52 w-52 rounded-xl border" />
            <a
              href={certQr.verifyUrl}
              className="text-xs text-indigo-600 underline break-all"
              target="_blank"
              rel="noreferrer"
            >
              Open verification page
            </a>
          </div>
        )}
      </FormModal>
    </div>
  );
}
