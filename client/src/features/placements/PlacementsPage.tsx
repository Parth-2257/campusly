import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Bookmark,
  Briefcase,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Search,
  UserCog,
} from 'lucide-react';
import FormModal from '../../components/ui/FormModal';
import ProtectedImage from '../../components/ui/ProtectedImage';
import { useAuth } from '../../context/AuthContext';
import {
  downloadPostingAttachment,
  fetchBookmarkReminders,
  fetchMyApplications,
  fetchPlacementsMeta,
  fetchPostings,
  toggleBookmark,
  type PlacementApplicationStatus,
  type PlacementPosting,
  type PlacementPostingType,
} from './api';
import ApplyModal from './components/ApplyModal';
import OfficerConsoleTab from './components/OfficerConsoleTab';
import ProfileModal from './components/ProfileModal';
import StatsTab from './components/StatsTab';

type TabKey = 'board' | 'saved' | 'applications' | 'stats' | 'manage';

const PIPELINE_STEPS: PlacementApplicationStatus[] = [
  'APPLIED',
  'SHORTLISTED',
  'INTERVIEW_SCHEDULED',
  'SELECTED',
];

const STATUS_BADGES: Record<PlacementApplicationStatus, string> = {
  APPLIED: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  SHORTLISTED: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  INTERVIEW_SCHEDULED: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  SELECTED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  REJECTED: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
};

export default function PlacementsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canManage = user?.role === 'PLACEMENT_OFFICER' || user?.role === 'ADMIN';
  const isStudent = user?.role === 'STUDENT';

  const [tab, setTab] = useState<TabKey>('board');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<PlacementPostingType | ''>('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [deadlineFilter, setDeadlineFilter] = useState('');
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'deadline' | 'newest' | 'package'>('deadline');

  const [profileOpen, setProfileOpen] = useState(false);
  const [applyTarget, setApplyTarget] = useState<PlacementPosting | null>(null);
  const [detailTarget, setDetailTarget] = useState<PlacementPosting | null>(null);

  const { data: meta } = useQuery({
    queryKey: ['placements', 'meta'],
    queryFn: fetchPlacementsMeta,
  });

  const { data: postingsData, isLoading: boardLoading } = useQuery({
    queryKey: [
      'placements',
      'postings',
      tab,
      search,
      typeFilter,
      companyFilter,
      deptFilter,
      locationFilter,
      deadlineFilter,
      eligibleOnly,
      sortBy,
    ],
    queryFn: () =>
      fetchPostings({
        search: search || undefined,
        type: typeFilter || undefined,
        companyId: companyFilter || undefined,
        department: deptFilter || undefined,
        location: locationFilter || undefined,
        deadlineBefore: deadlineFilter || undefined,
        eligibleOnly: tab === 'board' ? eligibleOnly : undefined,
        bookmarkedOnly: tab === 'saved' ? true : undefined,
        sortBy,
      }),
    enabled: tab === 'board' || tab === 'saved',
  });

  const { data: reminders = [] } = useQuery({
    queryKey: ['placements', 'reminders'],
    queryFn: fetchBookmarkReminders,
    enabled: tab === 'board' || tab === 'saved',
  });

  const { data: myApplications = [], isLoading: appsLoading } = useQuery({
    queryKey: ['placements', 'applications', 'me'],
    queryFn: fetchMyApplications,
    enabled: tab === 'applications',
  });

  const bookmarkMutation = useMutation({
    mutationFn: ({ id, isBookmarked }: { id: string; isBookmarked: boolean }) =>
      toggleBookmark(id, isBookmarked),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['placements'] });
    },
  });

  const postings = postingsData?.items ?? [];

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'board', label: 'Opportunities' },
    { key: 'saved', label: 'Saved' },
    { key: 'applications', label: 'My Applications' },
    { key: 'stats', label: 'Statistics' },
    ...(canManage ? [{ key: 'manage' as TabKey, label: 'Officer Console' }] : []),
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-white">
            <Briefcase className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Placements &amp; Internships
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Discover eligible campus drives, save deadlines, apply with your resume, and track
            offers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <UserCog className="h-4 w-4" />
          Placement Profile
        </button>
      </div>

      {isStudent && postingsData?.profileIncomplete && (tab === 'board' || tab === 'saved') && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            Set your CGPA and graduation year so we can verify your eligibility accurately.
          </span>
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Update Profile
          </button>
        </div>
      )}

      {reminders.length > 0 && (tab === 'board' || tab === 'saved') && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
          <p className="font-semibold">Closing Soon (Saved Postings)</p>
          <div className="mt-1 flex flex-wrap gap-3">
            {reminders.map((r) => (
              <span key={r.postingId} className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                <strong>{r.companyName}</strong> — {r.title} ({r.hoursLeft}h left)
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.key
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {(tab === 'board' || tab === 'saved') && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="search"
                placeholder="Search role, company, or location..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as PlacementPostingType | '')}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Types</option>
              <option value="JOB">Full-time Jobs</option>
              <option value="INTERNSHIP">Internships</option>
            </select>
            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Companies</option>
              {(meta?.companies ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Departments</option>
              {(meta?.departments ?? []).map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Location filter"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="date"
              value={deadlineFilter}
              onChange={(e) => setDeadlineFilter(e.target.value)}
              title="Deadline before"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="flex items-center justify-between gap-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'deadline' | 'newest' | 'package')}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="deadline">Soonest Deadline</option>
                <option value="package">Highest Package</option>
                <option value="newest">Newest</option>
              </select>
              {tab === 'board' && (
                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={eligibleOnly}
                    onChange={(e) => setEligibleOnly(e.target.checked)}
                  />
                  Eligible
                </label>
              )}
            </div>
          </div>

          {boardLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading opportunities...
            </div>
          ) : postings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
              {tab === 'saved'
                ? 'No saved postings yet. Bookmark roles from the Opportunities tab.'
                : 'No postings match your current filters.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {postings.map((p) => (
                <article
                  key={p.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition-shadow hover:shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {p.company.logoUrl ? (
                          <ProtectedImage
                            apiPath={p.company.logoUrl}
                            alt={p.company.name}
                            className="h-11 w-11 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-sm font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                            {p.company.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <h3 className="font-semibold text-slate-900 dark:text-white">
                            {p.title}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {p.company.name} • {p.compensationLabel}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          bookmarkMutation.mutate({ id: p.id, isBookmarked: p.isBookmarked })
                        }
                        className={`rounded-lg p-1.5 transition-colors ${
                          p.isBookmarked
                            ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                        aria-label={p.isBookmarked ? 'Remove bookmark' : 'Bookmark posting'}
                      >
                        <Bookmark className={`h-4 w-4 ${p.isBookmarked ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {p.type}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        <MapPin className="h-3 w-3" />
                        {p.location}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${
                          p.isExpired
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <Clock className="h-3 w-3" />
                        {p.isExpired
                          ? 'Closed'
                          : `Due ${new Date(p.deadline).toLocaleDateString()}`}
                      </span>
                    </div>

                    {p.requiredSkills.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {p.requiredSkills.slice(0, 5).map((s) => (
                          <span
                            key={s}
                            className="rounded-md border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-300"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    )}

                    {isStudent && !p.eligibility.eligible && (
                      <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                        <span className="font-semibold">Not eligible:</span>{' '}
                        {p.eligibility.reasons.join(' • ')}
                      </div>
                    )}
                    {isStudent && p.eligibility.eligible && (
                      <p className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Eligible to apply
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setDetailTarget(p)}
                      className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      View Details
                    </button>

                    {p.myApplication ? (
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_BADGES[p.myApplication.status]}`}
                      >
                        {p.myApplication.status.replace(/_/g, ' ')}
                      </span>
                    ) : isStudent ? (
                      <button
                        type="button"
                        disabled={!p.eligibility.eligible || p.isExpired || p.status !== 'OPEN'}
                        onClick={() => setApplyTarget(p)}
                        className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
                      >
                        {p.isExpired ? 'Deadline Passed' : 'Apply Now'}
                      </button>
                    ) : (
                      <span className="text-xs text-slate-500">
                        {p.applicationsCount} applicant(s)
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'applications' && (
        <div className="space-y-4">
          {appsLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading your applications...
            </div>
          ) : myApplications.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
              You haven&apos;t applied to any postings yet.
            </div>
          ) : (
            myApplications.map((app) => {
              const currentIdx = PIPELINE_STEPS.indexOf(app.status);
              const rejected = app.status === 'REJECTED';
              return (
                <div
                  key={app.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-slate-900 dark:text-white">
                        {app.posting.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {app.posting.company.name} • {app.posting.compensationLabel} • Applied{' '}
                        {new Date(app.appliedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_BADGES[app.status]}`}
                    >
                      {app.status.replace(/_/g, ' ')}
                    </span>
                  </div>

                  {!rejected && (
                    <div className="mt-4 grid grid-cols-4 gap-2">
                      {PIPELINE_STEPS.map((step, idx) => (
                        <div key={step} className="space-y-1">
                          <div
                            className={`h-1.5 rounded-full ${
                              idx <= currentIdx
                                ? 'bg-indigo-600 dark:bg-indigo-500'
                                : 'bg-slate-200 dark:bg-slate-800'
                            }`}
                          />
                          <p className="text-[10px] font-medium uppercase text-slate-500 dark:text-slate-400">
                            {step.replace(/_/g, ' ')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {(app.interviewAt || app.interviewNotes || app.offeredPackageLpa) && (
                    <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                      {app.interviewAt && (
                        <p>
                          <strong>Interview:</strong> {new Date(app.interviewAt).toLocaleString()}
                        </p>
                      )}
                      {app.interviewNotes && <p className="mt-1">{app.interviewNotes}</p>}
                      {app.offeredPackageLpa && (
                        <p className="mt-1 font-semibold text-emerald-700 dark:text-emerald-400">
                          Offered Package: {app.offeredPackageLpa} LPA
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'stats' && <StatsTab />}
      {tab === 'manage' && canManage && <OfficerConsoleTab departments={meta?.departments ?? []} />}

      {/* Posting Details Modal */}
      <FormModal
        open={Boolean(detailTarget)}
        title={detailTarget?.title ?? ''}
        subtitle={
          detailTarget
            ? `${detailTarget.company.name} • ${detailTarget.location} • ${detailTarget.compensationLabel}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
        onClose={() => setDetailTarget(null)}
      >
        {detailTarget && (
          <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                Depts:{' '}
                {detailTarget.eligibleDepartments.length > 0
                  ? detailTarget.eligibleDepartments.join(', ')
                  : 'All'}
              </span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                Min CGPA: {detailTarget.minCgpa ?? 'None'}
              </span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                Grad Years:{' '}
                {detailTarget.graduationYears.length > 0
                  ? detailTarget.graduationYears.join(', ')
                  : 'Any'}
              </span>
            </div>
            <p className="whitespace-pre-line leading-relaxed">{detailTarget.description}</p>
            {detailTarget.hasAttachment && (
              <button
                type="button"
                onClick={() =>
                  void downloadPostingAttachment(
                    detailTarget.id,
                    detailTarget.attachmentName || 'jd.pdf',
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300"
              >
                <Download className="h-4 w-4" />
                Download {detailTarget.attachmentName || 'Attachment'}
              </button>
            )}
          </div>
        )}
      </FormModal>

      <ProfileModal
        open={profileOpen}
        profile={meta?.profile}
        onClose={() => setProfileOpen(false)}
      />
      <ApplyModal posting={applyTarget} onClose={() => setApplyTarget(null)} />
    </div>
  );
}
