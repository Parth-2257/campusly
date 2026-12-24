import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  MessageCircle,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import FormModal from '../../../components/ui/FormModal';
import { extractApiErrorMessage } from '../../../lib/api';
import {
  fetchAlumniDashboard,
  respondToMentorshipRequest,
  upsertMyAlumniProfile,
  type AlumniDepartment,
  type MentorshipRequestItem,
} from '../api';

interface AlumniDashboardTabProps {
  departments: AlumniDepartment[];
}

export default function AlumniDashboardTab({ departments }: AlumniDashboardTabProps) {
  const queryClient = useQueryClient();
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Profile form state
  const [graduationYear, setGraduationYear] = useState(2022);
  const [departmentId, setDepartmentId] = useState('');
  const [company, setCompany] = useState('');
  const [jobRole, setJobRole] = useState('');
  const [location, setLocation] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [bio, setBio] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [openToMentoring, setOpenToMentoring] = useState(true);

  // Respond modal state
  const [respondTarget, setRespondTarget] = useState<{
    request: MentorshipRequestItem;
    action: 'ACCEPT' | 'DECLINE';
  } | null>(null);
  const [responseNote, setResponseNote] = useState('');
  const [respondError, setRespondError] = useState<string | null>(null);

  const { data: dashboard, isLoading } = useQuery({
    queryKey: ['alumni', 'dashboard'],
    queryFn: fetchAlumniDashboard,
  });

  useEffect(() => {
    if (dashboard?.myProfile) {
      const p = dashboard.myProfile;
      setGraduationYear(p.graduationYear);
      setDepartmentId(p.department?.id ?? '');
      setCompany(p.company);
      setJobRole(p.jobRole);
      setLocation(p.location);
      setSkillsText(p.skills.join(', '));
      setBio(p.bio ?? '');
      setLinkedinUrl(p.linkedinUrl ?? '');
      setOpenToMentoring(p.openToMentoring);
    }
  }, [dashboard?.myProfile]);

  const profileMutation = useMutation({
    mutationFn: upsertMyAlumniProfile,
    onSuccess: () => {
      setProfileError(null);
      setBannerMessage('Alumni profile saved.');
      void queryClient.invalidateQueries({ queryKey: ['alumni'] });
      void queryClient.invalidateQueries({ queryKey: ['interviews'] });
    },
    onError: (err) => setProfileError(extractApiErrorMessage(err)),
  });

  const respondMutation = useMutation({
    mutationFn: ({
      requestId,
      action,
      note,
    }: {
      requestId: string;
      action: 'ACCEPT' | 'DECLINE';
      note?: string;
    }) => respondToMentorshipRequest(requestId, { action, responseNote: note || null }),
    onSuccess: (updated) => {
      setRespondTarget(null);
      setResponseNote('');
      setRespondError(null);
      setBannerMessage(
        updated.status === 'ACCEPTED'
          ? `Accepted mentorship request from ${updated.student?.name}! Direct chat is ready.`
          : `Declined mentorship request from ${updated.student?.name}.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['alumni'] });
    },
    onError: (err) => setRespondError(extractApiErrorMessage(err)),
  });

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    const skills = skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    profileMutation.mutate({
      graduationYear,
      departmentId: departmentId || null,
      company,
      jobRole,
      location,
      skills,
      bio: bio || null,
      linkedinUrl: linkedinUrl || null,
      openToMentoring,
    });
  };

  if (isLoading || !dashboard) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Loading alumni dashboard...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {bannerMessage && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {bannerMessage}
          </span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-xs font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Incoming Requests</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {dashboard.stats.pendingCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Active Mentees</p>
          <p className="mt-1 text-2xl font-bold text-indigo-600 dark:text-indigo-400">
            {dashboard.stats.activeMenteesCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Verification Status</p>
          <p className="mt-1 flex items-center gap-1.5 text-base font-semibold text-slate-900 dark:text-white">
            {dashboard.myProfile?.isVerified ? (
              <>
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Verified
              </>
            ) : (
              <>
                <Clock className="h-4 w-4 text-amber-500" />
                Pending Admin Verification
              </>
            )}
          </p>
        </div>
      </div>

      {/* Incoming Mentorship Requests */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Incoming Mentorship Requests ({dashboard.incomingRequests.length})
        </h2>
        {dashboard.incomingRequests.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            No pending mentorship requests right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {dashboard.incomingRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                        {req.student?.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {req.student?.department?.code ?? 'Campus'}{' '}
                        {req.student?.year ? `• Year ${req.student.year}` : ''}
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      Pending
                    </span>
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-300">{req.message}</p>

                  {req.topics.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {req.topics.map((t) => (
                        <span
                          key={t}
                          className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setRespondTarget({ request: req, action: 'ACCEPT' });
                      setResponseNote('');
                      setRespondError(null);
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Accept &amp; Start Chat
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRespondTarget({ request: req, action: 'DECLINE' });
                      setResponseNote('');
                      setRespondError(null);
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Active Mentees */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Active Mentees ({dashboard.activeMentees.length})
        </h2>
        {dashboard.activeMentees.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            No active mentees yet. Accepted mentorship requests appear here with direct chat links.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {dashboard.activeMentees.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900 dark:text-white">
                    {m.student?.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {m.student?.department?.code ?? 'Campus'}{' '}
                    {m.topics.length > 0 ? `• ${m.topics.join(', ')}` : ''}
                  </p>
                </div>
                <Link
                  to={m.conversationId ? `/chat?conversationId=${m.conversationId}` : '/chat'}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Open Chat
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Alumni Profile Form */}
      <form
        onSubmit={handleSaveProfile}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              My Alumni Profile
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verified profiles appear in the Alumni Directory and can host Mock Interviews.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={openToMentoring}
              onChange={(e) => setOpenToMentoring(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            Open to Mentoring
          </label>
        </div>

        {profileError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
            {profileError}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Graduation Year
            </span>
            <input
              type="number"
              required
              min={1960}
              max={2040}
              value={graduationYear}
              onChange={(e) => setGraduationYear(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Department
            </span>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Select department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Current Company
            </span>
            <input
              required
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g., Google"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Current Role
            </span>
            <input
              required
              value={jobRole}
              onChange={(e) => setJobRole(e.target.value)}
              placeholder="e.g., Senior Software Engineer"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Location
            </span>
            <input
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Bengaluru"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              LinkedIn Profile URL
            </span>
            <input
              type="url"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              placeholder="https://linkedin.com/in/..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Skills (comma-separated)
          </span>
          <input
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            placeholder="System Design, Go, Kubernetes, React"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Bio
          </span>
          <textarea
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Share your career journey and how you can help students..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={profileMutation.isPending}
            className="rounded-xl bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {profileMutation.isPending ? 'Saving...' : 'Save Alumni Profile'}
          </button>
        </div>
      </form>

      {/* Respond to Mentorship Request Modal */}
      <FormModal
        open={Boolean(respondTarget)}
        title={
          respondTarget?.action === 'ACCEPT'
            ? 'Accept Mentorship Request'
            : 'Decline Mentorship Request'
        }
        subtitle={respondTarget ? `Student: ${respondTarget.request.student?.name}` : undefined}
        errorMessage={respondError}
        onClose={() => setRespondTarget(null)}
      >
        {respondTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              respondMutation.mutate({
                requestId: respondTarget.request.id,
                action: respondTarget.action,
                note: responseNote,
              });
            }}
            className="space-y-4"
          >
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Note to Student (optional)
              </span>
              <textarea
                rows={3}
                value={responseNote}
                onChange={(e) => setResponseNote(e.target.value)}
                placeholder={
                  respondTarget.action === 'ACCEPT'
                    ? 'Happy to mentor you! Feel free to message me in chat.'
                    : 'Currently at capacity this month, please reach out next semester.'
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRespondTarget(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={respondMutation.isPending}
                className={`rounded-xl px-4 py-2 text-sm font-medium text-white disabled:opacity-60 ${
                  respondTarget.action === 'ACCEPT'
                    ? 'bg-indigo-600 hover:bg-indigo-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {respondMutation.isPending
                  ? 'Submitting...'
                  : respondTarget.action === 'ACCEPT'
                    ? 'Accept & Open Chat'
                    : 'Decline Request'}
              </button>
            </div>
          </form>
        )}
      </FormModal>
    </div>
  );
}
