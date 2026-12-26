import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Calendar,
  HeartHandshake,
  Lock,
  PhoneCall,
  Plus,
  Trash2,
  Video,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import FormModal from '../../components/ui/FormModal';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import {
  bookCounsellingSlot,
  cancelCounsellingBooking,
  createAvailability,
  createResource,
  deleteAvailability,
  deleteResource,
  fetchCounsellingStats,
  fetchCounsellorDashboard,
  fetchCounsellors,
  fetchMyAvailability,
  fetchMyStudentBookings,
  fetchResources,
  fetchSlots,
  fetchWellbeingHistory,
  saveSessionNote,
  saveWellbeingCheckIn,
  updateBookingDetails,
  type AvailableSlot,
  type CounsellingMode,
  type CounsellorSession,
  type CounsellingTopic,
  type DayOfWeek,
  type WellbeingCheckIn,
} from './counselling.api';

type TabKey =
  'book' | 'sessions' | 'wellbeing' | 'resources' | 'dashboard' | 'availability' | 'stats';

const TOPICS: CounsellingTopic[] = ['STRESS', 'ACADEMICS', 'CAREER', 'PERSONAL', 'OTHER'];
const DAYS: DayOfWeek[] = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
  'SUNDAY',
];

const MOOD_EMOJIS: Record<number, string> = {
  1: 'Very Low',
  2: 'Low',
  3: 'Neutral',
  4: 'Good',
  5: 'Great',
};

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function WellbeingChart({ items }: { items: WellbeingCheckIn[] }) {
  if (items.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-slate-500">
        No mood check-ins recorded yet. Log your first weekly check-in to start your private graph.
      </p>
    );
  }

  const width = 560;
  const height = 180;
  const padX = 36;
  const padY = 20;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const points = items.map((item, idx) => {
    const x = items.length === 1 ? width / 2 : padX + (idx / (items.length - 1)) * usableW;
    const y = padY + ((5 - item.moodScore) / 4) * usableH;
    return { x, y, item };
  });

  const polyline = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-48 w-full min-w-[360px]">
        {[1, 2, 3, 4, 5].map((score) => {
          const y = padY + ((5 - score) / 4) * usableH;
          return (
            <g key={score}>
              <line
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-700"
                strokeDasharray="4 4"
              />
              <text x={padX - 10} y={y + 4} textAnchor="end" className="fill-slate-400 text-[10px]">
                {score}
              </text>
            </g>
          );
        })}
        {points.length > 1 && (
          <polyline
            fill="none"
            points={polyline}
            className="stroke-indigo-600 dark:stroke-indigo-400"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        )}
        {points.map((p) => (
          <g key={p.item.id}>
            <circle cx={p.x} cy={p.y} r="5" className="fill-indigo-600 dark:fill-indigo-400" />
            <text x={p.x} y={height - 4} textAnchor="middle" className="fill-slate-400 text-[9px]">
              {new Date(p.item.weekStart).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              })}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export default function CounsellingPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isStudent = user?.role === 'STUDENT';
  const isCounsellor = user?.role === 'COUNSELLOR';
  const isAdmin = user?.role === 'ADMIN';

  const defaultTab: TabKey = isCounsellor ? 'dashboard' : isAdmin ? 'stats' : 'book';
  const [tab, setTab] = useState<TabKey>(defaultTab);

  // Booking modal
  const [selectedCounsellor, setSelectedCounsellor] = useState('');
  const [bookingSlot, setBookingSlot] = useState<AvailableSlot | null>(null);
  const [topic, setTopic] = useState<CounsellingTopic>('STRESS');
  const [mode, setMode] = useState<CounsellingMode>('IN_PERSON');
  const [studentNote, setStudentNote] = useState('');
  const [cancelId, setCancelId] = useState<string | null>(null);

  // Counsellor note modal
  const [noteSession, setNoteSession] = useState<CounsellorSession | null>(null);
  const [noteText, setNoteText] = useState('');
  const [followUp, setFollowUp] = useState(false);

  // Availability form
  const [avDay, setAvDay] = useState<DayOfWeek>('MONDAY');
  const [avStart, setAvStart] = useState('10:00');
  const [avEnd, setAvEnd] = useState('13:00');
  const [avDur, setAvDur] = useState(45);
  const [avMode, setAvMode] = useState<CounsellingMode>('IN_PERSON');
  const [avRoom, setAvRoom] = useState('Wellness Room 204');
  const [avLink, setAvLink] = useState('');

  // Resource modal
  const [resModal, setResModal] = useState(false);
  const [resTitle, setResTitle] = useState('');
  const [resSummary, setResSummary] = useState('');
  const [resContent, setResContent] = useState('');
  const [resCategory, setResCategory] = useState('stress');
  const [resType, setResType] = useState<'ARTICLE' | 'HELPLINE'>('ARTICLE');
  const [resPhone, setResPhone] = useState('');
  const [resUrgent, setResUrgent] = useState(false);

  // Wellbeing form
  const [moodScore, setMoodScore] = useState(4);
  const [energyScore, setEnergyScore] = useState(3);
  const [reflection, setReflection] = useState('');

  const { data: resourcesData } = useQuery({
    queryKey: ['counselling-resources'],
    queryFn: fetchResources,
    enabled: Boolean(user),
  });

  const { data: counsellors = [] } = useQuery({
    queryKey: ['counsellors'],
    queryFn: fetchCounsellors,
    enabled: Boolean(user) && tab === 'book',
  });

  const { data: slots = [] } = useQuery({
    queryKey: ['counselling-slots', selectedCounsellor],
    queryFn: () => fetchSlots(selectedCounsellor || undefined, 14),
    enabled: Boolean(user) && tab === 'book',
  });

  const { data: myBookings } = useQuery({
    queryKey: ['counselling-mine'],
    queryFn: fetchMyStudentBookings,
    enabled: isStudent && tab === 'sessions',
  });

  const { data: dashboard } = useQuery({
    queryKey: ['counselling-dashboard'],
    queryFn: fetchCounsellorDashboard,
    enabled: isCounsellor && tab === 'dashboard',
  });

  const { data: myAvailability = [] } = useQuery({
    queryKey: ['counselling-availability'],
    queryFn: fetchMyAvailability,
    enabled: isCounsellor && tab === 'availability',
  });

  const { data: wellbeing = [] } = useQuery({
    queryKey: ['counselling-wellbeing'],
    queryFn: fetchWellbeingHistory,
    enabled: isStudent && tab === 'wellbeing',
  });

  const { data: stats } = useQuery({
    queryKey: ['counselling-stats'],
    queryFn: fetchCounsellingStats,
    enabled: (isAdmin || isCounsellor) && tab === 'stats',
  });

  const bookMutation = useMutation({
    mutationFn: bookCounsellingSlot,
    onSuccess: () => {
      setBookingSlot(null);
      setStudentNote('');
      void queryClient.invalidateQueries({ queryKey: ['counselling-slots'] });
      void queryClient.invalidateQueries({ queryKey: ['counselling-mine'] });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: cancelCounsellingBooking,
    onSuccess: () => {
      setCancelId(null);
      void queryClient.invalidateQueries({ queryKey: ['counselling-mine'] });
      void queryClient.invalidateQueries({ queryKey: ['counselling-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['counselling-slots'] });
    },
  });

  const noteMutation = useMutation({
    mutationFn: ({
      id,
      content,
      followUpRecommended,
    }: {
      id: string;
      content: string;
      followUpRecommended: boolean;
    }) => saveSessionNote(id, { content, followUpRecommended }),
    onSuccess: () => {
      setNoteSession(null);
      void queryClient.invalidateQueries({ queryKey: ['counselling-dashboard'] });
    },
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => updateBookingDetails(id, { status: 'COMPLETED' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['counselling-dashboard'] }),
  });

  const avMutation = useMutation({
    mutationFn: createAvailability,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['counselling-availability'] }),
  });

  const delAvMutation = useMutation({
    mutationFn: deleteAvailability,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['counselling-availability'] }),
  });

  const resMutation = useMutation({
    mutationFn: createResource,
    onSuccess: () => {
      setResModal(false);
      setResTitle('');
      setResSummary('');
      setResContent('');
      setResPhone('');
      setResUrgent(false);
      void queryClient.invalidateQueries({ queryKey: ['counselling-resources'] });
    },
  });

  const delResMutation = useMutation({
    mutationFn: deleteResource,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['counselling-resources'] }),
  });

  const wellbeingMutation = useMutation({
    mutationFn: saveWellbeingCheckIn,
    onSuccess: () => {
      setReflection('');
      void queryClient.invalidateQueries({ queryKey: ['counselling-wellbeing'] });
    },
  });

  const tabs: Array<{ key: TabKey; label: string; show: boolean }> = [
    { key: 'book', label: 'Book Session', show: isStudent },
    { key: 'sessions', label: 'My Sessions', show: isStudent },
    { key: 'wellbeing', label: 'Wellbeing Check-In', show: isStudent },
    { key: 'dashboard', label: 'Counsellor Dashboard', show: isCounsellor },
    { key: 'availability', label: 'Availability', show: isCounsellor },
    { key: 'resources', label: 'Resources & Helplines', show: true },
    { key: 'stats', label: 'Aggregated Stats', show: isAdmin || isCounsellor },
  ];

  const handleAddAvailability = (e: FormEvent) => {
    e.preventDefault();
    avMutation.mutate({
      dayOfWeek: avDay,
      startTime: avStart,
      endTime: avEnd,
      slotDurationMinutes: avDur,
      defaultMode: avMode,
      defaultRoom: avRoom.trim() || undefined,
      defaultMeetingLink: avLink.trim() || undefined,
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <HeartHandshake className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Counselling &amp; Wellbeing
          </h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
            <Lock className="h-3.5 w-3.5" />
            Session notes and student details are strictly confidential to the assigned counsellor.
          </p>
        </div>
      </div>

      {/* Urgent Help Banner */}
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900/70 dark:bg-rose-950/40">
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
          <div className="flex-1">
            <h2 className="text-sm font-semibold text-rose-900 dark:text-rose-200">
              Need urgent help?
            </h2>
            <p className="mt-0.5 text-xs text-rose-800 dark:text-rose-300">
              If you or someone you know is in immediate distress, please reach out right away.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(resourcesData?.urgentHelplines ?? []).map((h) => (
                <a
                  key={h.label}
                  href={`tel:${h.phone.replace(/\s+/g, '')}`}
                  className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs shadow-xs hover:bg-rose-100/60 dark:bg-slate-900 dark:hover:bg-slate-800"
                >
                  <PhoneCall className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{h.phone}</p>
                    <p className="text-slate-500 dark:text-slate-400">{h.label}</p>
                  </div>
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {tabs
          .filter((t) => t.show)
          .map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
                tab === t.key
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {tab === 'book' && isStudent && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedCounsellor}
              onChange={(e) => setSelectedCounsellor(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Counsellors</option>
              {counsellors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} {c.designation ? `— ${c.designation}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {slots.slice(0, 24).map((slot) => (
              <div
                key={`${slot.counsellorId}-${slot.startTime}`}
                className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  {slot.counsellorName}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-white">
                  <Calendar className="h-4 w-4 text-slate-400" />
                  {fmtDateTime(slot.startTime)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {slot.durationMinutes} min •{' '}
                  {slot.defaultMode === 'ONLINE' ? 'Online' : 'In Person'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setBookingSlot(slot);
                    setMode(slot.defaultMode);
                  }}
                  className="mt-3 w-full rounded-xl bg-indigo-600 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                >
                  Book Slot
                </button>
              </div>
            ))}
            {slots.length === 0 && (
              <p className="col-span-full rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                No open slots available right now. Check back soon.
              </p>
            )}
          </div>
        </div>
      )}

      {tab === 'sessions' && isStudent && (
        <div className="space-y-6">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Upcoming Sessions
            </h3>
            {(myBookings?.upcoming ?? []).length === 0 ? (
              <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                No upcoming counselling sessions.
              </p>
            ) : (
              myBookings?.upcoming.map((b) => (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {b.counsellor.name} • {b.topic}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {fmtDateTime(b.startTime)} ({b.mode === 'ONLINE' ? 'Online' : 'In Person'})
                    </p>
                    {b.mode === 'IN_PERSON' && b.room && (
                      <p className="text-xs text-slate-500">Room: {b.room}</p>
                    )}
                    {b.mode === 'ONLINE' && b.meetingLink && (
                      <a
                        href={b.meetingLink}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        <Video className="h-3.5 w-3.5" /> Join Meeting Link
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setCancelId(b.id)}
                    className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400"
                  >
                    Cancel Session
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              Past Sessions
            </h3>
            {(myBookings?.past ?? []).map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">
                    {b.counsellor.name} • {b.topic}
                  </p>
                  <p className="text-xs text-slate-500">{fmtDateTime(b.startTime)}</p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs dark:bg-slate-800">
                  {b.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'wellbeing' && isStudent && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              wellbeingMutation.mutate({
                moodScore,
                energyScore,
                reflection: reflection.trim() || undefined,
              });
            }}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="font-semibold text-slate-900 dark:text-white">Weekly Mood Check-In</h3>
            <p className="text-xs text-slate-500">
              Optional and strictly private — visible only to you.
            </p>
            <div>
              <label className="mb-1 block text-xs font-medium">Mood (1–5)</label>
              <div className="grid grid-cols-5 gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMoodScore(n)}
                    className={`rounded-xl py-2 text-xs font-semibold ${
                      moodScore === n
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-indigo-600 dark:text-indigo-400">
                {MOOD_EMOJIS[moodScore]}
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Energy (1–5)</label>
              <input
                type="range"
                min={1}
                max={5}
                value={energyScore}
                onChange={(e) => setEnergyScore(Number(e.target.value))}
                className="w-full"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Private Reflection (optional)
              </label>
              <textarea
                rows={3}
                value={reflection}
                onChange={(e) => setReflection(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={wellbeingMutation.isPending}
              className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Save This Week&apos;s Check-In
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
            <h3 className="mb-3 font-semibold text-slate-900 dark:text-white">
              Your Private Mood History
            </h3>
            <WellbeingChart items={wellbeing} />
          </div>
        </div>
      )}

      {tab === 'dashboard' && isCounsellor && dashboard && (
        <div className="space-y-6">
          {[
            ["Today's Sessions", dashboard.today],
            ['Upcoming Sessions', dashboard.upcoming],
            ['Past Sessions', dashboard.past],
          ].map(([label, list]) => (
            <div key={String(label)} className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                {String(label)} ({(list as CounsellorSession[]).length})
              </h3>
              {(list as CounsellorSession[]).length === 0 ? (
                <p className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
                  None scheduled.
                </p>
              ) : (
                (list as CounsellorSession[]).map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {s.student.name} ({s.student.rollNumber || s.student.email})
                      </p>
                      <p className="text-xs text-slate-500">
                        {fmtDateTime(s.startTime)} • {s.topic} • {s.mode} • {s.status}
                      </p>
                      {s.studentNote && (
                        <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Student note: {s.studentNote}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setNoteSession(s);
                          setNoteText(s.sessionNote?.content ?? '');
                          setFollowUp(s.sessionNote?.followUpRecommended ?? false);
                        }}
                        className="rounded-xl border border-indigo-200 px-3 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-50 dark:border-indigo-900 dark:text-indigo-400"
                      >
                        Private Note
                      </button>
                      {s.status === 'BOOKED' && (
                        <button
                          type="button"
                          onClick={() => completeMutation.mutate(s.id)}
                          className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          Mark Completed
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'availability' && isCounsellor && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleAddAvailability}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 className="font-semibold text-slate-900 dark:text-white">Add Weekly Slot Block</h3>
            <select
              value={avDay}
              onChange={(e) => setAvDay(e.target.value as DayOfWeek)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                value={avStart}
                onChange={(e) => setAvStart(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="time"
                value={avEnd}
                onChange={(e) => setAvEnd(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={15}
                max={120}
                value={avDur}
                onChange={(e) => setAvDur(Number(e.target.value))}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <select
                value={avMode}
                onChange={(e) => setAvMode(e.target.value as CounsellingMode)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="IN_PERSON">In Person</option>
                <option value="ONLINE">Online</option>
              </select>
            </div>
            <input
              type="text"
              placeholder="Default room (optional)"
              value={avRoom}
              onChange={(e) => setAvRoom(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="url"
              placeholder="Default meeting link (optional)"
              value={avLink}
              onChange={(e) => setAvLink(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="submit"
              disabled={avMutation.isPending}
              className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Add Block
            </button>
          </form>

          <div className="space-y-3 lg:col-span-2">
            {myAvailability.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {a.dayOfWeek} • {a.startTime}–{a.endTime}
                  </p>
                  <p className="text-xs text-slate-500">
                    {a.slotDurationMinutes} min slots • {a.defaultMode} •{' '}
                    {a.defaultRoom || a.defaultMeetingLink || 'TBD'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => delAvMutation.mutate(a.id)}
                  className="rounded-lg p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'resources' && (
        <div className="space-y-4">
          {(isCounsellor || isAdmin) && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setResModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" /> Publish Resource
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(resourcesData?.resources ?? []).map((r) => (
              <div
                key={r.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold uppercase text-indigo-600 dark:text-indigo-400">
                      {r.resourceType} • {r.category}
                    </span>
                    <h3 className="mt-1 font-semibold text-slate-900 dark:text-white">{r.title}</h3>
                  </div>
                  {(isCounsellor || isAdmin) && (
                    <button
                      type="button"
                      onClick={() => delResMutation.mutate(r.id)}
                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{r.summary}</p>
                <p className="mt-2 whitespace-pre-wrap text-xs text-slate-500 dark:text-slate-400">
                  {r.content}
                </p>
                {r.phone && (
                  <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                    <PhoneCall className="h-3.5 w-3.5" /> {r.phone}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'stats' && (isAdmin || isCounsellor) && stats && (
        <div className="space-y-4">
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-xs text-indigo-900 dark:border-indigo-900/60 dark:bg-indigo-950/30 dark:text-indigo-200">
            Privacy notice: Only aggregated counts are exposed here. Admins never see student
            identities, session topics per student, or private counselling notes.
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Total Bookings</p>
              <p className="mt-1 text-2xl font-bold">{stats.totalBookings}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Completed</p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">{stats.byStatus.COMPLETED}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Active Counsellors</p>
              <p className="mt-1 text-2xl font-bold text-indigo-600">{stats.activeCounsellors}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Published Resources</p>
              <p className="mt-1 text-2xl font-bold">{stats.totalResources}</p>
            </div>
          </div>
        </div>
      )}

      {/* Book Slot Modal */}
      <FormModal
        open={Boolean(bookingSlot)}
        title="Confirm Counselling Session"
        subtitle={
          bookingSlot ? `${bookingSlot.counsellorName} • ${fmtDateTime(bookingSlot.startTime)}` : ''
        }
        errorMessage={bookMutation.isError ? extractApiErrorMessage(bookMutation.error) : null}
        onClose={() => setBookingSlot(null)}
      >
        {bookingSlot && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              bookMutation.mutate({
                counsellorId: bookingSlot.counsellorId,
                startTime: bookingSlot.startTime,
                endTime: bookingSlot.endTime,
                topic,
                mode,
                studentNote: studentNote.trim() || undefined,
              });
            }}
            className="space-y-4"
          >
            <div>
              <label className="mb-1 block text-xs font-medium">Topic Category</label>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value as CounsellingTopic)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {TOPICS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Session Mode</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as CounsellingMode)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="IN_PERSON">In Person</option>
                <option value="ONLINE">Online</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Optional Note (only visible to your counsellor)
              </label>
              <textarea
                rows={3}
                maxLength={500}
                value={studentNote}
                onChange={(e) => setStudentNote(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={bookMutation.isPending}
              className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              {bookMutation.isPending ? 'Booking...' : 'Confirm Booking'}
            </button>
          </form>
        )}
      </FormModal>

      {/* Private Session Note Modal */}
      <FormModal
        open={Boolean(noteSession)}
        title="Private Session Note"
        subtitle="Visible strictly to you as the assigned counsellor. Never logged or emailed."
        errorMessage={noteMutation.isError ? extractApiErrorMessage(noteMutation.error) : null}
        onClose={() => setNoteSession(null)}
      >
        {noteSession && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              noteMutation.mutate({
                id: noteSession.id,
                content: noteText,
                followUpRecommended: followUp,
              });
            }}
            className="space-y-4"
          >
            <textarea
              required
              rows={6}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={followUp}
                onChange={(e) => setFollowUp(e.target.checked)}
              />
              Follow-up session recommended
            </label>
            <button
              type="submit"
              disabled={noteMutation.isPending}
              className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Save Private Note
            </button>
          </form>
        )}
      </FormModal>

      {/* Publish Resource Modal */}
      <FormModal
        open={resModal}
        title="Publish Counselling Resource"
        errorMessage={resMutation.isError ? extractApiErrorMessage(resMutation.error) : null}
        onClose={() => setResModal(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            resMutation.mutate({
              title: resTitle,
              summary: resSummary,
              content: resContent,
              category: resCategory,
              resourceType: resType,
              phone: resPhone.trim() || undefined,
              isUrgent: resUrgent,
            });
          }}
          className="space-y-3"
        >
          <input
            required
            placeholder="Title"
            value={resTitle}
            onChange={(e) => setResTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            required
            placeholder="Short summary"
            value={resSummary}
            onChange={(e) => setResSummary(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <textarea
            required
            rows={4}
            placeholder="Full article content or helpline details"
            value={resContent}
            onChange={(e) => setResContent(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={resType}
              onChange={(e) => setResType(e.target.value as 'ARTICLE' | 'HELPLINE')}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="ARTICLE">Article</option>
              <option value="HELPLINE">Helpline</option>
            </select>
            <input
              required
              placeholder="Category"
              value={resCategory}
              onChange={(e) => setResCategory(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <input
            placeholder="Phone number (for helplines)"
            value={resPhone}
            onChange={(e) => setResPhone(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={resUrgent}
              onChange={(e) => setResUrgent(e.target.checked)}
            />
            Pin as urgent resource
          </label>
          <button
            type="submit"
            disabled={resMutation.isPending}
            className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            Publish
          </button>
        </form>
      </FormModal>

      <ConfirmDialog
        open={Boolean(cancelId)}
        title="Cancel Counselling Session?"
        description="Cancellations are allowed up to the configured cut-off time before the session."
        confirmLabel="Cancel Session"
        isLoading={cancelMutation.isPending}
        errorMessage={cancelMutation.isError ? extractApiErrorMessage(cancelMutation.error) : null}
        onCancel={() => setCancelId(null)}
        onConfirm={() => {
          if (cancelId) cancelMutation.mutate(cancelId);
        }}
      />
    </div>
  );
}
