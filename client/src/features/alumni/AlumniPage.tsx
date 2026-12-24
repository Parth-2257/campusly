import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  Building2,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Lightbulb,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import FormModal from '../../components/ui/FormModal';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import {
  cancelMentorshipRequest,
  createAlumniPost,
  deleteAlumniPost,
  fetchAlumniDirectory,
  fetchAlumniMeta,
  fetchAlumniPosts,
  fetchMyMentorshipRequests,
  sendMentorshipRequest,
  type AlumniPostItem,
  type AlumniPostType,
  type AlumniProfileItem,
  type MentorshipRequestStatus,
} from './api';
import AlumniDashboardTab from './components/AlumniDashboardTab';
import AlumniVerifyTab from './components/AlumniVerifyTab';

type TabKey = 'directory' | 'feed' | 'requests' | 'dashboard' | 'verify';

const REQUEST_STATUS_BADGES: Record<MentorshipRequestStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  ACCEPTED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  DECLINED: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  CANCELLED: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
};

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export default function AlumniPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as TabKey | null) ?? 'directory';
  const [tab, setTab] = useState<TabKey>(initialTab);

  // Directory filters
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [openToMentoringOnly, setOpenToMentoringOnly] = useState(false);

  // Feed filters
  const [postTypeFilter, setPostTypeFilter] = useState<AlumniPostType | ''>('');
  const [postSearch, setPostSearch] = useState('');

  // Modals
  const [mentorshipTarget, setMentorshipTarget] = useState<AlumniProfileItem | null>(null);
  const [mentorshipMessage, setMentorshipMessage] = useState('');
  const [mentorshipTopics, setMentorshipTopics] = useState('');
  const [mentorshipError, setMentorshipError] = useState<string | null>(null);

  const [postModalOpen, setPostModalOpen] = useState(false);
  const [postType, setPostType] = useState<AlumniPostType>('REFERRAL');
  const [postTitle, setPostTitle] = useState('');
  const [postContent, setPostContent] = useState('');
  const [postCompany, setPostCompany] = useState('');
  const [postRole, setPostRole] = useState('');
  const [postLocation, setPostLocation] = useState('');
  const [postApplyUrl, setPostApplyUrl] = useState('');
  const [postTags, setPostTags] = useState('');
  const [postError, setPostError] = useState<string | null>(null);

  const [deletePostTarget, setDeletePostTarget] = useState<AlumniPostItem | null>(null);
  const [cancelReqId, setCancelReqId] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  useEffect(() => {
    const paramTab = searchParams.get('tab') as TabKey | null;
    if (paramTab && ['directory', 'feed', 'requests', 'dashboard', 'verify'].includes(paramTab)) {
      setTab(paramTab);
    }
  }, [searchParams]);

  const selectTab = (next: TabKey) => {
    setTab(next);
    setSearchParams(next === 'directory' ? {} : { tab: next });
  };

  const { data: meta } = useQuery({
    queryKey: ['alumni', 'meta'],
    queryFn: fetchAlumniMeta,
  });

  const { data: directoryData, isLoading: directoryLoading } = useQuery({
    queryKey: [
      'alumni',
      'directory',
      search,
      companyFilter,
      deptFilter,
      yearFilter,
      skillFilter,
      locationFilter,
      openToMentoringOnly,
    ],
    queryFn: () =>
      fetchAlumniDirectory({
        search: search || undefined,
        company: companyFilter || undefined,
        departmentId: deptFilter || undefined,
        graduationYear: yearFilter ? Number(yearFilter) : undefined,
        skill: skillFilter || undefined,
        location: locationFilter || undefined,
        openToMentoring: openToMentoringOnly ? 'true' : undefined,
      }),
    enabled: tab === 'directory',
  });

  const { data: postsData, isLoading: postsLoading } = useQuery({
    queryKey: ['alumni', 'posts', postTypeFilter, postSearch],
    queryFn: () =>
      fetchAlumniPosts({
        type: postTypeFilter || undefined,
        search: postSearch || undefined,
      }),
    enabled: tab === 'feed',
  });

  const { data: myRequests = [], isLoading: requestsLoading } = useQuery({
    queryKey: ['alumni', 'mentorship', 'me'],
    queryFn: fetchMyMentorshipRequests,
    enabled: tab === 'requests',
  });

  const requestMutation = useMutation({
    mutationFn: sendMentorshipRequest,
    onSuccess: () => {
      setMentorshipTarget(null);
      setMentorshipMessage('');
      setMentorshipTopics('');
      setMentorshipError(null);
      setBannerMessage('Mentorship request sent!');
      void queryClient.invalidateQueries({ queryKey: ['alumni'] });
    },
    onError: (err) => setMentorshipError(extractApiErrorMessage(err)),
  });

  const createPostMutation = useMutation({
    mutationFn: createAlumniPost,
    onSuccess: () => {
      setPostModalOpen(false);
      setPostTitle('');
      setPostContent('');
      setPostCompany('');
      setPostRole('');
      setPostLocation('');
      setPostApplyUrl('');
      setPostTags('');
      setPostError(null);
      setBannerMessage('Post published to the Alumni Feed.');
      void queryClient.invalidateQueries({ queryKey: ['alumni', 'posts'] });
    },
    onError: (err) => setPostError(extractApiErrorMessage(err)),
  });

  const deletePostMutation = useMutation({
    mutationFn: deleteAlumniPost,
    onSuccess: () => {
      setDeletePostTarget(null);
      setBannerMessage('Post removed.');
      void queryClient.invalidateQueries({ queryKey: ['alumni', 'posts'] });
    },
  });

  const cancelRequestMutation = useMutation({
    mutationFn: cancelMentorshipRequest,
    onSuccess: () => {
      setCancelReqId(null);
      setBannerMessage('Mentorship request cancelled.');
      void queryClient.invalidateQueries({ queryKey: ['alumni'] });
    },
  });

  const isStudent = user?.role === 'STUDENT';
  const isAlumniOrAdmin = user?.role === 'ALUMNI' || user?.role === 'ADMIN';
  const isAdmin = user?.role === 'ADMIN';
  const canPublishPost = isAdmin || Boolean(meta?.isVerifiedAlumni);

  const handleRequestSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!mentorshipTarget) return;
    requestMutation.mutate({
      alumniId: mentorshipTarget.userId,
      message: mentorshipMessage,
      topics: mentorshipTopics
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
  };

  const handleCreatePost = (e: FormEvent) => {
    e.preventDefault();
    createPostMutation.mutate({
      type: postType,
      title: postTitle,
      content: postContent,
      company: postCompany || null,
      jobRole: postRole || null,
      location: postLocation || null,
      applyUrl: postApplyUrl || null,
      tags: postTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Alumni Directory &amp; Mentorship
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Connect with verified Campusly alumni for 1-on-1 mentorship, referrals, career tips, and
            mock interviews.
          </p>
        </div>
        {canPublishPost && (
          <button
            type="button"
            onClick={() => setPostModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Share Referral / Tip
          </button>
        )}
      </div>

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

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        <button
          type="button"
          onClick={() => selectTab('directory')}
          className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'directory'
              ? 'bg-indigo-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Alumni Directory
        </button>

        <button
          type="button"
          onClick={() => selectTab('feed')}
          className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'feed'
              ? 'bg-indigo-600 text-white'
              : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Referrals &amp; Career Tips
        </button>

        {isStudent && (
          <button
            type="button"
            onClick={() => selectTab('requests')}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'requests'
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            My Mentorships
          </button>
        )}

        {isAlumniOrAdmin && (
          <button
            type="button"
            onClick={() => selectTab('dashboard')}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'dashboard'
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Alumni Dashboard
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            onClick={() => selectTab('verify')}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
              tab === 'verify'
                ? 'bg-indigo-600 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            Verify Alumni
          </button>
        )}
      </div>

      {/* Directory Tab */}
      {tab === 'directory' && (
        <div className="space-y-5">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="relative">
                <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search alumni by name, company, role..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <input
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value)}
                placeholder="Filter by company..."
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />

              <input
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                placeholder="Filter by skill (e.g. React, ML)..."
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />

              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">All Departments</option>
                {(meta?.departments ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>

              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">All Graduation Years</option>
                {(meta?.graduationYears ?? []).map((y) => (
                  <option key={y} value={y}>
                    Class of {y}
                  </option>
                ))}
              </select>

              <input
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                placeholder="Filter by location..."
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={openToMentoringOnly}
                  onChange={(e) => setOpenToMentoringOnly(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                Show only alumni open to mentoring
              </label>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {directoryData?.pagination.total ?? 0} verified alumni
              </span>
            </div>
          </div>

          {directoryLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading alumni directory...
            </div>
          ) : (directoryData?.items ?? []).length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No verified alumni matched your filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {(directoryData?.items ?? []).map((alum) => (
                <div
                  key={alum.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-3">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-sm font-bold text-white">
                        {getInitials(alum.user.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                            {alum.user.name}
                          </h3>
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <ShieldCheck className="h-3 w-3" />
                            Verified
                          </span>
                          {alum.openToMentoring && (
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                              Open to Mentoring
                            </span>
                          )}
                        </div>

                        <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                          <span>
                            {alum.jobRole} @ {alum.company}
                          </span>
                        </p>

                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <GraduationCap className="h-3.5 w-3.5" />
                            Class of {alum.graduationYear}
                            {alum.department ? ` • ${alum.department.code}` : ''}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" />
                            {alum.location}
                          </span>
                        </div>
                      </div>
                    </div>

                    {alum.bio && (
                      <p className="line-clamp-2 text-sm text-slate-600 dark:text-slate-300">
                        {alum.bio}
                      </p>
                    )}

                    {alum.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {alum.skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                      {alum.linkedinUrl && (
                        <a
                          href={alum.linkedinUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          LinkedIn
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {(alum.openInterviewSlotsCount ?? 0) > 0 && (
                        <Link
                          to="/interviews"
                          className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 dark:border-indigo-900 dark:text-indigo-300 dark:hover:bg-indigo-950/40"
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          {alum.openInterviewSlotsCount} Interview Slot(s)
                        </Link>
                      )}
                    </div>

                    {isStudent && (
                      <div>
                        {alum.myMentorship?.status === 'ACCEPTED' ? (
                          <Link
                            to={
                              alum.myMentorship.conversationId
                                ? `/chat?conversationId=${alum.myMentorship.conversationId}`
                                : '/chat'
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Message Mentor
                          </Link>
                        ) : alum.myMentorship?.status === 'PENDING' ? (
                          <span className="rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            Request Pending
                          </span>
                        ) : alum.openToMentoring ? (
                          <button
                            type="button"
                            onClick={() => {
                              setMentorshipTarget(alum);
                              setMentorshipMessage('');
                              setMentorshipTopics('');
                              setMentorshipError(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Request Mentorship
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Not accepting requests</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Referrals & Career Tips Feed */}
      {tab === 'feed' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                value={postSearch}
                onChange={(e) => setPostSearch(e.target.value)}
                placeholder="Search referrals, companies, or career tips..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <select
              value={postTypeFilter}
              onChange={(e) => setPostTypeFilter(e.target.value as AlumniPostType | '')}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">All Posts</option>
              <option value="REFERRAL">Job Referrals</option>
              <option value="CAREER_TIP">Career Tips</option>
            </select>
          </div>

          {postsLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading alumni posts...
            </div>
          ) : (postsData?.items ?? []).length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No referrals or career tips published yet.
            </div>
          ) : (
            <div className="space-y-4">
              {(postsData?.items ?? []).map((post) => {
                const canDelete = user?.role === 'ADMIN' || user?.id === post.authorId;
                return (
                  <div
                    key={post.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              post.type === 'REFERRAL'
                                ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                          >
                            {post.type === 'REFERRAL' ? (
                              <Briefcase className="h-3 w-3" />
                            ) : (
                              <Lightbulb className="h-3 w-3" />
                            )}
                            {post.type === 'REFERRAL' ? 'Job Referral' : 'Career Tip'}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {new Date(post.createdAt).toLocaleDateString('en-IN', {
                              dateStyle: 'medium',
                            })}
                          </span>
                        </div>
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                          {post.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Posted by <strong>{post.author?.name ?? 'Alumnus'}</strong>
                          {post.author?.alumniProfile
                            ? ` • ${post.author.alumniProfile.jobRole} @ ${post.author.alumniProfile.company}`
                            : ''}
                        </p>
                      </div>

                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeletePostTarget(post)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          aria-label="Delete post"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    {(post.company || post.jobRole || post.location) && (
                      <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600 dark:text-slate-300">
                        {post.company && (
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                            Company: {post.company}
                          </span>
                        )}
                        {post.jobRole && (
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                            Role: {post.jobRole}
                          </span>
                        )}
                        {post.location && (
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-800">
                            Location: {post.location}
                          </span>
                        )}
                      </div>
                    )}

                    <p className="mt-3 whitespace-pre-line text-sm text-slate-700 dark:text-slate-200">
                      {post.content}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {post.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>

                      {post.applyUrl && (
                        <a
                          href={post.applyUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                        >
                          Apply / Learn More
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Student's My Mentorships */}
      {tab === 'requests' && isStudent && (
        <div className="space-y-4">
          {requestsLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading your mentorship requests...
            </div>
          ) : myRequests.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              You haven&apos;t sent any mentorship requests yet. Browse the Alumni Directory to
              connect with a mentor.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {myRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                          {req.alumni?.name ?? 'Alumnus'}
                        </h3>
                        {req.alumni?.alumniProfile && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {req.alumni.alumniProfile.jobRole} @ {req.alumni.alumniProfile.company}
                          </p>
                        )}
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${REQUEST_STATUS_BADGES[req.status]}`}
                      >
                        {req.status}
                      </span>
                    </div>

                    <p className="text-sm text-slate-600 dark:text-slate-300">{req.message}</p>

                    {req.responseNote && (
                      <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                        Mentor note: {req.responseNote}
                      </p>
                    )}
                  </div>

                  <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    {req.status === 'ACCEPTED' && (
                      <Link
                        to={
                          req.conversationId
                            ? `/chat?conversationId=${req.conversationId}`
                            : '/chat'
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Open Mentorship Chat
                      </Link>
                    )}
                    {req.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => setCancelReqId(req.id)}
                        className="rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/40"
                      >
                        Withdraw Request
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Alumni Dashboard */}
      {tab === 'dashboard' && isAlumniOrAdmin && (
        <AlumniDashboardTab departments={meta?.departments ?? []} />
      )}

      {/* Admin Verification Tab */}
      {tab === 'verify' && isAdmin && <AlumniVerifyTab />}

      {/* Request Mentorship Modal */}
      <FormModal
        open={Boolean(mentorshipTarget)}
        title="Request Mentorship"
        subtitle={
          mentorshipTarget
            ? `${mentorshipTarget.user.name} (${mentorshipTarget.jobRole} @ ${mentorshipTarget.company})`
            : undefined
        }
        errorMessage={mentorshipError}
        onClose={() => setMentorshipTarget(null)}
      >
        <form onSubmit={handleRequestSubmit} className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Topics (comma-separated, optional)
            </span>
            <input
              value={mentorshipTopics}
              onChange={(e) => setMentorshipTopics(e.target.value)}
              placeholder="Resume Review, Backend Career, Referrals"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Introduction &amp; Goals
            </span>
            <textarea
              required
              minLength={10}
              rows={4}
              value={mentorshipMessage}
              onChange={(e) => setMentorshipMessage(e.target.value)}
              placeholder="Introduce yourself and share what guidance you are looking for..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMentorshipTarget(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={requestMutation.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {requestMutation.isPending ? 'Sending...' : 'Send Request'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Create Alumni Post Modal */}
      <FormModal
        open={postModalOpen}
        title="Share Job Referral or Career Tip"
        errorMessage={postError}
        onClose={() => setPostModalOpen(false)}
      >
        <form onSubmit={handleCreatePost} className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Post Type
            </span>
            <select
              value={postType}
              onChange={(e) => setPostType(e.target.value as AlumniPostType)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="REFERRAL">Job Referral</option>
              <option value="CAREER_TIP">Career Tip</option>
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Title
            </span>
            <input
              required
              minLength={4}
              value={postTitle}
              onChange={(e) => setPostTitle(e.target.value)}
              placeholder={
                postType === 'REFERRAL'
                  ? 'e.g., SDE-1 Referral at CloudScale (2026/2027 Batch)'
                  : 'e.g., How to structure your system design interview answers'
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          {postType === 'REFERRAL' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Company
                </span>
                <input
                  value={postCompany}
                  onChange={(e) => setPostCompany(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Role
                </span>
                <input
                  value={postRole}
                  onChange={(e) => setPostRole(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Location
                </span>
                <input
                  value={postLocation}
                  onChange={(e) => setPostLocation(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Job / Referral Link
                </span>
                <input
                  type="url"
                  value={postApplyUrl}
                  onChange={(e) => setPostApplyUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </label>
            </div>
          )}

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Details
            </span>
            <textarea
              required
              minLength={10}
              rows={4}
              value={postContent}
              onChange={(e) => setPostContent(e.target.value)}
              placeholder="Share referral instructions, eligibility, or practical career advice..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Tags (comma-separated)
            </span>
            <input
              value={postTags}
              onChange={(e) => setPostTags(e.target.value)}
              placeholder="backend, referral, system-design"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPostModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createPostMutation.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {createPostMutation.isPending ? 'Publishing...' : 'Publish'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Delete Post Confirm */}
      <ConfirmDialog
        open={Boolean(deletePostTarget)}
        title="Delete Alumni Post?"
        description={`Remove "${deletePostTarget?.title ?? ''}" from the feed?`}
        confirmLabel="Delete"
        isLoading={deletePostMutation.isPending}
        errorMessage={
          deletePostMutation.error ? extractApiErrorMessage(deletePostMutation.error) : null
        }
        onCancel={() => setDeletePostTarget(null)}
        onConfirm={() => {
          if (deletePostTarget) deletePostMutation.mutate(deletePostTarget.id);
        }}
      />

      {/* Cancel Request Confirm */}
      <ConfirmDialog
        open={Boolean(cancelReqId)}
        title="Withdraw Mentorship Request?"
        description="This pending request will be cancelled."
        confirmLabel="Withdraw"
        isLoading={cancelRequestMutation.isPending}
        errorMessage={
          cancelRequestMutation.error ? extractApiErrorMessage(cancelRequestMutation.error) : null
        }
        onCancel={() => setCancelReqId(null)}
        onConfirm={() => {
          if (cancelReqId) cancelRequestMutation.mutate(cancelReqId);
        }}
      />
    </div>
  );
}
