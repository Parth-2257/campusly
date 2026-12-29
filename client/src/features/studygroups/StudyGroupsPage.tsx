import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CheckSquare,
  Download,
  Flag,
  FolderOpen,
  Link as LinkIcon,
  MessageCircle,
  Pin,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  UserPlus,
  Users,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import { createCampuslySocket } from '../../lib/socket';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import FormModal from '../../components/ui/FormModal';
import {
  addStudyGroupGoal,
  addStudyGroupResource,
  createStudyGroup,
  createStudyGroupSession,
  disbandStudyGroup,
  downloadGroupResource,
  downloadSessionIcs,
  fetchStudyGroupDetail,
  fetchStudyGroupSuggestions,
  fetchStudyGroups,
  fetchStudyGroupsMeta,
  joinStudyGroup,
  leaveStudyGroup,
  muteStudyGroupMember,
  removeStudyGroupMember,
  reportStudyGroup,
  requestStudyGroupJoin,
  reviewStudyGroupRequest,
  rsvpStudyGroupSession,
  sendStudyGroupMessage,
  togglePinStudyGroupMessage,
  toggleStudyGroupGoal,
} from './api';

export default function StudyGroupsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const isPlatformAdmin = user?.role === 'ADMIN' || user?.role === 'MODERATOR';

  const [search, setSearch] = useState('');
  const [courseId, setCourseId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [myGroupsOnly, setMyGroupsOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [spaceTab, setSpaceTab] = useState<'chat' | 'sessions' | 'resources' | 'goals' | 'members'>(
    'chat',
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Create group modal
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [topic, setTopic] = useState('');
  const [createCourseId, setCreateCourseId] = useState('');
  const [createDeptId, setCreateDeptId] = useState('');
  const [maxSize, setMaxSize] = useState(12);
  const [privacy, setPrivacy] = useState<'PUBLIC' | 'APPROVAL_REQUIRED' | 'INVITE_ONLY'>('PUBLIC');
  const [meetingPreference, setMeetingPreference] = useState<'ONLINE' | 'ON_CAMPUS' | 'HYBRID'>(
    'HYBRID',
  );

  // Chat / Goal / Resource / Session inputs
  const [chatText, setChatText] = useState('');
  const [goalTitle, setGoalTitle] = useState('');
  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resFile, setResFile] = useState<File | null>(null);
  const [sessTitle, setSessTitle] = useState('');
  const [sessStartsAt, setSessStartsAt] = useState('');
  const [sessLocation, setSessLocation] = useState('');
  const [sessOnline, setSessOnline] = useState(true);
  const [inviteInputs, setInviteInputs] = useState<Record<string, string>>({});
  const [disbandConfirmOpen, setDisbandConfirmOpen] = useState(false);

  const metaQuery = useQuery({ queryKey: ['sg-meta'], queryFn: fetchStudyGroupsMeta });
  const suggestionsQuery = useQuery({
    queryKey: ['sg-suggestions'],
    queryFn: fetchStudyGroupSuggestions,
  });
  const listQuery = useQuery({
    queryKey: ['sg-list', search, courseId, departmentId, openOnly, myGroupsOnly],
    queryFn: () =>
      fetchStudyGroups({
        q: search || undefined,
        courseId: courseId || undefined,
        departmentId: departmentId || undefined,
        openOnly: openOnly || undefined,
        myGroupsOnly: myGroupsOnly || undefined,
      }),
  });

  const detailQuery = useQuery({
    queryKey: ['sg-detail', selectedId],
    queryFn: () => fetchStudyGroupDetail(selectedId!),
    enabled: Boolean(selectedId),
  });

  const refreshAll = () => {
    void qc.invalidateQueries({ queryKey: ['sg-list'] });
    void qc.invalidateQueries({ queryKey: ['sg-suggestions'] });
    if (selectedId) void qc.invalidateQueries({ queryKey: ['sg-detail', selectedId] });
  };

  // Socket.IO room subscription for real-time group chat
  useEffect(() => {
    if (!selectedId || !detailQuery.data?.myRole) return;
    const socket = createCampuslySocket();
    socket.emit('studygroup:join', selectedId);

    const onUpdate = () => {
      void qc.invalidateQueries({ queryKey: ['sg-detail', selectedId] });
    };
    socket.on('studygroup:message', onUpdate);
    socket.on('studygroup:message:pinned', onUpdate);
    socket.on('studygroup:disbanded', () => {
      setSelectedId(null);
      void qc.invalidateQueries({ queryKey: ['sg-list'] });
      void qc.invalidateQueries({ queryKey: ['sg-suggestions'] });
    });

    return () => {
      socket.emit('studygroup:leave', selectedId);
      socket.disconnect();
    };
  }, [selectedId, detailQuery.data?.myRole, qc]);

  const createMutation = useMutation({
    mutationFn: () =>
      createStudyGroup({
        name,
        description,
        topic,
        courseId: createCourseId || undefined,
        departmentId: createDeptId || undefined,
        maxSize,
        privacy,
        meetingPreference,
      }),
    onSuccess: (created) => {
      setCreateOpen(false);
      setName('');
      setDescription('');
      setTopic('');
      setSelectedId(created.id);
      setErrorBanner(null);
      refreshAll();
    },
    onError: (err) => setErrorBanner(extractApiErrorMessage(err)),
  });

  const detail = detailQuery.data;
  const isGroupAdmin = detail?.myRole === 'OWNER' || detail?.myRole === 'ADMIN';

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Study Groups</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Form course study pods, chat in real time, schedule sessions with .ics, and track group
            goals.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="h-4 w-4" />
          Create Group
        </button>
      </div>

      {errorBanner && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {errorBanner}
        </div>
      )}

      {/* Suggestions Strip */}
      {suggestionsQuery.data &&
        (suggestionsQuery.data.groups.length > 0 || suggestionsQuery.data.partners.length > 0) && (
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/20">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              <Sparkles className="h-4 w-4" />
              Suggested for your courses &amp; department
            </div>
            <div className="flex flex-wrap gap-2">
              {suggestionsQuery.data.groups.slice(0, 4).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedId(g.id)}
                  className="rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-indigo-400 dark:border-indigo-800 dark:bg-slate-900 dark:text-slate-200"
                >
                  {g.name} ({g.memberCount}/{g.maxSize})
                </button>
              ))}
              {suggestionsQuery.data.partners.slice(0, 3).map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1 rounded-xl bg-white/80 px-3 py-1.5 text-xs text-slate-600 dark:bg-slate-900/80 dark:text-slate-300"
                >
                  <UserPlus className="h-3.5 w-3.5 text-indigo-500" />
                  Study partner: <strong>{p.name}</strong> ({p.department?.code || 'Peer'})
                </span>
              ))}
            </div>
          </div>
        )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Group Directory */}
        <div className="space-y-4 lg:col-span-5">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search study groups or topics..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All Departments</option>
                {metaQuery.data?.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}
                  </option>
                ))}
              </select>
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All Courses</option>
                {metaQuery.data?.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} - {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={openOnly}
                  onChange={(e) => setOpenOnly(e.target.checked)}
                />
                Open spots only
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={myGroupsOnly}
                  onChange={(e) => setMyGroupsOnly(e.target.checked)}
                />
                My groups
              </label>
            </div>
          </div>

          <div className="space-y-3">
            {listQuery.data?.items.map((g) => (
              <div
                key={g.id}
                onClick={() => setSelectedId(g.id)}
                className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                  selectedId === g.id
                    ? 'border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/30'
                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {g.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {g.topic} • {g.meetingPreference.replace('_', ' ')}
                    </p>
                  </div>
                  <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {g.memberCount}/{g.maxSize}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                    {g.privacy.replace('_', ' ')}
                  </span>
                  {g.course && <span>{g.course.code}</span>}
                  {g.myRole && (
                    <span className="font-semibold text-emerald-600">Joined ({g.myRole})</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Group Space */}
        <div className="lg:col-span-7">
          {!selectedId && (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
              Select a study group to view details, join, or enter the live group space.
            </div>
          )}

          {selectedId && detail && (
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    {detail.name}
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {detail.description}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>Topic: {detail.topic}</span>
                    <span>•</span>
                    <span>
                      {detail.memberCount}/{detail.maxSize} members
                    </span>
                    {detail.inviteCode && (
                      <span className="rounded bg-amber-50 px-2 py-0.5 font-mono text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        Invite Code: {detail.inviteCode}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {!detail.myRole && detail.privacy === 'PUBLIC' && (
                    <button
                      type="button"
                      onClick={() =>
                        void joinStudyGroup(detail.id)
                          .then(refreshAll)
                          .catch((e) => setErrorBanner(extractApiErrorMessage(e)))
                      }
                      className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      Join Group
                    </button>
                  )}
                  {!detail.myRole && detail.privacy === 'APPROVAL_REQUIRED' && (
                    <button
                      type="button"
                      onClick={() =>
                        void requestStudyGroupJoin(detail.id)
                          .then(refreshAll)
                          .catch((e) => setErrorBanner(extractApiErrorMessage(e)))
                      }
                      className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      {detail.myJoinStatus === 'PENDING' ? 'Request Pending' : 'Request to Join'}
                    </button>
                  )}
                  {!detail.myRole && detail.privacy === 'INVITE_ONLY' && (
                    <div className="flex gap-1.5">
                      <input
                        value={inviteInputs[detail.id] || ''}
                        onChange={(e) =>
                          setInviteInputs((prev) => ({ ...prev, [detail.id]: e.target.value }))
                        }
                        placeholder="Invite code"
                        className="w-28 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void joinStudyGroup(detail.id, inviteInputs[detail.id])
                            .then(refreshAll)
                            .catch((e) => setErrorBanner(extractApiErrorMessage(e)))
                        }
                        className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        Join
                      </button>
                    </div>
                  )}
                  {detail.myRole && detail.myRole !== 'OWNER' && (
                    <button
                      type="button"
                      onClick={() => void leaveStudyGroup(detail.id).then(refreshAll)}
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                    >
                      Leave
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void reportStudyGroup(detail.id, 'Inappropriate group content').then(() =>
                        setErrorBanner('Report submitted to moderators.'),
                      )
                    }
                    className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    <Flag className="h-3.5 w-3.5" />
                  </button>
                  {(detail.myRole === 'OWNER' || isPlatformAdmin) && (
                    <button
                      type="button"
                      onClick={() => setDisbandConfirmOpen(true)}
                      className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                    >
                      Disband
                    </button>
                  )}
                </div>
              </div>

              {detail.myRole || isPlatformAdmin ? (
                <>
                  {detail.weeklySummary && (
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs dark:bg-slate-800/60 sm:grid-cols-4">
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {detail.weeklySummary.messagesThisWeek}
                        </p>
                        <p className="text-slate-500">Messages (7d)</p>
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {detail.weeklySummary.sessionsThisWeek}
                        </p>
                        <p className="text-slate-500">Sessions (7d)</p>
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {detail.weeklySummary.goalsCompletedThisWeek}
                        </p>
                        <p className="text-slate-500">Goals Done (7d)</p>
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {detail.weeklySummary.resourcesAddedThisWeek}
                        </p>
                        <p className="text-slate-500">Resources (7d)</p>
                      </div>
                    </div>
                  )}

                  {/* Space Tabs */}
                  <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2 dark:border-slate-800">
                    {(
                      [
                        ['chat', 'Live Chat', MessageCircle],
                        ['sessions', 'Sessions', Calendar],
                        ['resources', 'Resources', FolderOpen],
                        ['goals', 'Goals', CheckSquare],
                        ['members', 'Members', Users],
                      ] as const
                    ).map(([key, label, Icon]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSpaceTab(key)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                          spaceTab === key
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                      </button>
                    ))}
                  </div>

                  {spaceTab === 'chat' && (
                    <div className="space-y-4">
                      {detail.pinnedMessages.length > 0 && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs dark:border-amber-900 dark:bg-amber-950/30">
                          <p className="mb-1 flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300">
                            <Pin className="h-3.5 w-3.5" /> Pinned Messages
                          </p>
                          {detail.pinnedMessages.map((pm) => (
                            <p key={pm.id} className="text-slate-700 dark:text-slate-200">
                              <strong>{pm.sender.name}:</strong> {pm.content}
                            </p>
                          ))}
                        </div>
                      )}

                      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                        {detail.messages.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-start justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/70"
                          >
                            <div>
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {m.sender.name}
                              </span>{' '}
                              <span className="text-slate-400">
                                {new Date(m.createdAt).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              <p className="mt-0.5 text-slate-700 dark:text-slate-200">
                                {m.content}
                              </p>
                            </div>
                            {isGroupAdmin && (
                              <button
                                type="button"
                                onClick={() =>
                                  void togglePinStudyGroupMessage(detail.id, m.id).then(refreshAll)
                                }
                                className={`rounded p-1 ${
                                  m.isPinned
                                    ? 'text-amber-600'
                                    : 'text-slate-400 hover:text-slate-700'
                                }`}
                                title="Pin/Unpin"
                              >
                                <Pin className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!chatText.trim()) return;
                          void sendStudyGroupMessage(detail.id, chatText)
                            .then(() => {
                              setChatText('');
                              refreshAll();
                            })
                            .catch((err) => setErrorBanner(extractApiErrorMessage(err)));
                        }}
                        className="flex gap-2"
                      >
                        <input
                          value={chatText}
                          onChange={(e) => setChatText(e.target.value)}
                          placeholder={
                            detail.myIsMuted
                              ? 'You are muted in this group'
                              : 'Send a message to the group...'
                          }
                          disabled={detail.myIsMuted}
                          className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                        <button
                          type="submit"
                          disabled={detail.myIsMuted}
                          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          Send
                        </button>
                      </form>
                    </div>
                  )}

                  {spaceTab === 'sessions' && (
                    <div className="space-y-4">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void createStudyGroupSession(detail.id, {
                            title: sessTitle,
                            startsAt: sessStartsAt,
                            location: sessLocation,
                            isOnline: sessOnline,
                          }).then(() => {
                            setSessTitle('');
                            setSessStartsAt('');
                            setSessLocation('');
                            refreshAll();
                          });
                        }}
                        className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800 sm:grid-cols-2"
                      >
                        <input
                          required
                          value={sessTitle}
                          onChange={(e) => setSessTitle(e.target.value)}
                          placeholder="Session title (e.g. Midterm Review)"
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                        <input
                          required
                          type="datetime-local"
                          value={sessStartsAt}
                          onChange={(e) => setSessStartsAt(e.target.value)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                        <input
                          required
                          value={sessLocation}
                          onChange={(e) => setSessLocation(e.target.value)}
                          placeholder="Room or Meeting URL"
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={sessOnline}
                              onChange={(e) => setSessOnline(e.target.checked)}
                            />
                            Online
                          </label>
                          <button
                            type="submit"
                            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white"
                          >
                            Schedule
                          </button>
                        </div>
                      </form>

                      <div className="space-y-2">
                        {detail.sessions.map((s) => (
                          <div
                            key={s.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                          >
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {s.title}
                              </p>
                              <p className="text-slate-500">
                                {new Date(s.startsAt).toLocaleString()} • {s.location}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(['GOING', 'MAYBE', 'NOT_GOING'] as const).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() =>
                                    void rsvpStudyGroupSession(detail.id, s.id, st).then(refreshAll)
                                  }
                                  className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                                >
                                  {st.replace('_', ' ')} (
                                  {s.rsvps.filter((r) => r.status === st).length})
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => void downloadSessionIcs(detail.id, s.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-white"
                              >
                                <Download className="h-3 w-3" /> .ics
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {spaceTab === 'resources' && (
                    <div className="space-y-4">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const fd = new FormData();
                          fd.append('title', resTitle);
                          if (resFile) {
                            fd.append('type', 'FILE');
                            fd.append('file', resFile);
                          } else {
                            fd.append('type', 'LINK');
                            fd.append('url', resUrl);
                          }
                          void addStudyGroupResource(detail.id, fd).then(() => {
                            setResTitle('');
                            setResUrl('');
                            setResFile(null);
                            refreshAll();
                          });
                        }}
                        className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800 sm:grid-cols-3"
                      >
                        <input
                          required
                          value={resTitle}
                          onChange={(e) => setResTitle(e.target.value)}
                          placeholder="Resource title"
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                        <input
                          value={resUrl}
                          onChange={(e) => setResUrl(e.target.value)}
                          placeholder="https://... (or upload file)"
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                        <div className="flex items-center gap-2">
                          <input
                            type="file"
                            onChange={(e) => setResFile(e.target.files?.[0] ?? null)}
                            className="w-full text-[11px]"
                          />
                          <button
                            type="submit"
                            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white"
                          >
                            Add
                          </button>
                        </div>
                      </form>

                      <div className="space-y-2">
                        {detail.resources.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                          >
                            <div>
                              <p className="font-semibold text-slate-900 dark:text-white">
                                {r.title}
                              </p>
                              <p className="text-slate-500">Added by {r.addedBy.name}</p>
                            </div>
                            {r.type === 'LINK' && r.url ? (
                              <a
                                href={r.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-indigo-600 underline"
                              >
                                <LinkIcon className="h-3.5 w-3.5" /> Open
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  void downloadGroupResource(detail.id, r.id, r.fileName || r.title)
                                }
                                className="inline-flex items-center gap-1 text-indigo-600 underline"
                              >
                                <Download className="h-3.5 w-3.5" /> Download
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {spaceTab === 'goals' && (
                    <div className="space-y-4">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!goalTitle.trim()) return;
                          void addStudyGroupGoal(detail.id, goalTitle).then(() => {
                            setGoalTitle('');
                            refreshAll();
                          });
                        }}
                        className="flex gap-2"
                      >
                        <input
                          value={goalTitle}
                          onChange={(e) => setGoalTitle(e.target.value)}
                          placeholder="Add a shared study goal..."
                          className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                        <button
                          type="submit"
                          className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white"
                        >
                          Add Goal
                        </button>
                      </form>

                      <div className="space-y-2">
                        {detail.goals.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() =>
                              void toggleStudyGroupGoal(detail.id, g.id).then(refreshAll)
                            }
                            className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-left text-xs dark:border-slate-800"
                          >
                            <span className="flex items-center gap-2">
                              {g.isCompleted ? (
                                <CheckSquare className="h-4 w-4 text-emerald-600" />
                              ) : (
                                <Square className="h-4 w-4 text-slate-400" />
                              )}
                              <span
                                className={
                                  g.isCompleted
                                    ? 'text-slate-400 line-through'
                                    : 'text-slate-900 dark:text-white'
                                }
                              >
                                {g.title}
                              </span>
                            </span>
                            {g.completedBy && (
                              <span className="text-[11px] text-emerald-600">
                                Done by {g.completedBy.name}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {spaceTab === 'members' && (
                    <div className="space-y-4">
                      {isGroupAdmin && detail.joinRequests.length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-xs font-semibold uppercase text-slate-500">
                            Pending Join Requests
                          </h4>
                          {detail.joinRequests.map((req) => (
                            <div
                              key={req.id}
                              className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs dark:border-amber-900 dark:bg-amber-950/20"
                            >
                              <div>
                                <p className="font-semibold text-slate-900 dark:text-white">
                                  {req.user.name}
                                </p>
                                <p className="text-slate-500">{req.message || req.user.email}</p>
                              </div>
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void reviewStudyGroupRequest(detail.id, req.id, 'APPROVE').then(
                                      refreshAll,
                                    )
                                  }
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-white"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void reviewStudyGroupRequest(detail.id, req.id, 'REJECT').then(
                                      refreshAll,
                                    )
                                  }
                                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-white"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="space-y-2">
                        {detail.members.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-800"
                          >
                            <div>
                              <span className="font-semibold text-slate-900 dark:text-white">
                                {m.user.name}
                              </span>{' '}
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] dark:bg-slate-800">
                                {m.role}
                              </span>
                              {m.isMuted && <span className="ml-1.5 text-rose-600">(Muted)</span>}
                            </div>
                            {isGroupAdmin && m.role !== 'OWNER' && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    void muteStudyGroupMember(detail.id, m.userId, !m.isMuted).then(
                                      refreshAll,
                                    )
                                  }
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                                  title={m.isMuted ? 'Unmute' : 'Mute 24h'}
                                >
                                  <VolumeX className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void removeStudyGroupMember(detail.id, m.userId).then(
                                      refreshAll,
                                    )
                                  }
                                  className="rounded-lg border border-rose-200 p-1.5 text-rose-600 dark:border-rose-900"
                                  title="Remove member"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500 dark:bg-slate-800/60 dark:text-slate-300">
                  Join this study group to access real-time chat, shared resources, sessions, and
                  goals.
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create Group Modal */}
      <FormModal open={createOpen} title="Create Study Group" onClose={() => setCreateOpen(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          <input
            required
            minLength={3}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Group name (e.g. OS Midterm Prep Squad)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            required
            minLength={2}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic (e.g. Operating Systems / Deadlocks)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <textarea
            required
            minLength={10}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe goals, schedule, and expectations..."
            className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={createDeptId}
              onChange={(e) => setCreateDeptId(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Optional Department</option>
              {metaQuery.data?.departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code}
                </option>
              ))}
            </select>
            <select
              value={createCourseId}
              onChange={(e) => setCreateCourseId(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Optional Course</option>
              {metaQuery.data?.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              value={privacy}
              onChange={(e) => setPrivacy(e.target.value as typeof privacy)}
              className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="PUBLIC">Public</option>
              <option value="APPROVAL_REQUIRED">Approval Required</option>
              <option value="INVITE_ONLY">Invite Only</option>
            </select>
            <select
              value={meetingPreference}
              onChange={(e) => setMeetingPreference(e.target.value as typeof meetingPreference)}
              className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="HYBRID">Hybrid</option>
              <option value="ONLINE">Online</option>
              <option value="ON_CAMPUS">On Campus</option>
            </select>
            <input
              type="number"
              min={2}
              max={100}
              value={maxSize}
              onChange={(e) => setMaxSize(Number(e.target.value))}
              className="rounded-xl border border-slate-200 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
            >
              Create Group
            </button>
          </div>
        </form>
      </FormModal>

      <ConfirmDialog
        open={disbandConfirmOpen}
        title="Disband Study Group?"
        description="This will close the group for all members. This action cannot be undone."
        confirmLabel="Disband Group"
        onCancel={() => setDisbandConfirmOpen(false)}
        onConfirm={() => {
          if (!selectedId) return;
          void disbandStudyGroup(selectedId).then(() => {
            setDisbandConfirmOpen(false);
            setSelectedId(null);
            refreshAll();
          });
        }}
      />
    </div>
  );
}
