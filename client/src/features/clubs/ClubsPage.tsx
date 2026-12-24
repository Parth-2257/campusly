import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  Crown,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import DataTable, { type DataTableColumn } from '../../components/ui/DataTable';
import FormModal from '../../components/ui/FormModal';
import ProtectedImage from '../../components/ui/ProtectedImage';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import {
  createClub,
  createClubAnnouncement,
  deleteClubAnnouncement,
  fetchClubDetail,
  fetchClubs,
  fetchClubsMeta,
  joinClub,
  leaveClub,
  removeClubMember,
  updateClub,
  updateClubMemberRole,
  upsertClubMember,
  type ClubDetail,
  type ClubListItem,
  type ClubMemberItem,
  type ClubMemberRole,
} from './api';

export default function ClubsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canCreateClub = user?.role === 'ADMIN' || user?.role === 'TEACHER';

  const [selectedClubId, setSelectedClubId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [joinedOnly, setJoinedOnly] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const metaQuery = useQuery({
    queryKey: ['clubs', 'meta'],
    queryFn: fetchClubsMeta,
    enabled: Boolean(user),
  });

  const clubsQuery = useQuery({
    queryKey: ['clubs', 'list', { search, category, joinedOnly }],
    queryFn: () =>
      fetchClubs({
        search: search.trim() || undefined,
        category: category || undefined,
        joinedOnly,
      }),
    enabled: Boolean(user) && !selectedClubId,
  });

  const joinMutation = useMutation({
    mutationFn: joinClub,
    onSuccess: () => {
      setToast({ type: 'success', message: 'Joined club!' });
      void queryClient.invalidateQueries({ queryKey: ['clubs'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const leaveMutation = useMutation({
    mutationFn: leaveClub,
    onSuccess: () => {
      setToast({ type: 'success', message: 'Left club.' });
      void queryClient.invalidateQueries({ queryKey: ['clubs'] });
    },
    onError: (err) => setToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  if (!user) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        Please sign in on the Profile page to explore and join campus clubs.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900 dark:text-white">
            <Users className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Campus Clubs
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Discover student communities, join clubs, follow announcements, and collaborate with
            club leaders.
          </p>
        </div>

        {canCreateClub && !selectedClubId && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Create Club
          </button>
        )}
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
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-xs font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {selectedClubId ? (
        <ClubDetailView
          clubId={selectedClubId}
          users={metaQuery.data?.users ?? []}
          onBack={() => setSelectedClubId(null)}
          onToast={setToast}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search clubs by name or topic..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Categories</option>
              {(metaQuery.data?.categories ?? []).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setJoinedOnly((v) => !v)}
              className={`rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors ${
                joinedOnly
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              My Clubs
            </button>
          </div>

          {clubsQuery.isLoading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading clubs...
            </div>
          ) : (clubsQuery.data?.items.length ?? 0) === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No clubs match your filters yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {clubsQuery.data!.items.map((club) => (
                <ClubCard
                  key={club.id}
                  club={club}
                  onOpen={() => setSelectedClubId(club.id)}
                  onJoin={() => joinMutation.mutate(club.id)}
                  onLeave={() => leaveMutation.mutate(club.id)}
                  busy={joinMutation.isPending || leaveMutation.isPending}
                />
              ))}
            </div>
          )}
        </>
      )}

      {createOpen && (
        <ClubFormModal
          onClose={() => setCreateOpen(false)}
          onSaved={() => {
            setCreateOpen(false);
            setToast({ type: 'success', message: 'Club created successfully.' });
            void queryClient.invalidateQueries({ queryKey: ['clubs'] });
          }}
        />
      )}
    </div>
  );
}

function ClubCard({
  club,
  onOpen,
  onJoin,
  onLeave,
  busy,
}: {
  club: ClubListItem;
  onOpen: () => void;
  onJoin: () => void;
  onLeave: () => void;
  busy: boolean;
}) {
  return (
    <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700">
      <div>
        <div className="flex items-start gap-3.5">
          {club.hasLogo && club.logoUrl ? (
            <ProtectedImage
              apiPath={club.logoUrl}
              alt={club.name}
              className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-slate-200 dark:ring-slate-700"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-base font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              {club.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {club.category}
            </span>
            <h2
              onClick={onOpen}
              className="mt-1 cursor-pointer truncate text-base font-semibold text-slate-900 hover:text-indigo-600 dark:text-white"
            >
              {club.name}
            </h2>
          </div>
        </div>

        <p className="mt-3 line-clamp-3 text-sm text-slate-600 dark:text-slate-300">
          {club.description}
        </p>
      </div>

      <div className="mt-5 space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{club.memberCount} members</span>
          <span>{club.announcementCount} posts</span>
          <span>{club.eventCount} events</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpen}
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            View Club
          </button>
          {club.myMembership ? (
            <button
              type="button"
              disabled={busy}
              onClick={onLeave}
              className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <UserMinus className="h-3.5 w-3.5" />
              {club.myMembership.role === 'LEADER' ? 'Leader • Leave' : 'Leave'}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={onJoin}
              className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Join
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ClubDetailView({
  clubId,
  users,
  onBack,
  onToast,
}: {
  clubId: string;
  users: ClubDetail['members'][number]['user'] extends never
    ? never
    : Array<{ id: string; name: string; email: string; role: string }>;
  onBack: () => void;
  onToast: (t: { type: 'success' | 'error'; message: string }) => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [editOpen, setEditOpen] = useState(false);
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<ClubMemberItem | null>(null);
  const [deleteAnnId, setDeleteAnnId] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ['clubs', 'detail', clubId],
    queryFn: () => fetchClubDetail(clubId),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['clubs'] });
  };

  const joinMutation = useMutation({
    mutationFn: () => joinClub(clubId),
    onSuccess: () => {
      onToast({ type: 'success', message: 'Joined club!' });
      invalidate();
    },
    onError: (err) => onToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const leaveMutation = useMutation({
    mutationFn: () => leaveClub(clubId),
    onSuccess: () => {
      onToast({ type: 'success', message: 'Left club.' });
      invalidate();
    },
    onError: (err) => onToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: ClubMemberRole }) =>
      updateClubMemberRole(clubId, userId, role),
    onSuccess: () => {
      onToast({ type: 'success', message: 'Member role updated.' });
      invalidate();
    },
    onError: (err) => onToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) => removeClubMember(clubId, userId),
    onSuccess: () => {
      setRemoveTarget(null);
      onToast({ type: 'success', message: 'Member removed.' });
      invalidate();
    },
    onError: (err) => onToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  const deleteAnnMutation = useMutation({
    mutationFn: (annId: string) => deleteClubAnnouncement(clubId, annId),
    onSuccess: () => {
      setDeleteAnnId(null);
      onToast({ type: 'success', message: 'Announcement deleted.' });
      invalidate();
    },
    onError: (err) => onToast({ type: 'error', message: extractApiErrorMessage(err) }),
  });

  if (detailQuery.isLoading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
        Loading club details...
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 dark:text-indigo-400"
        >
          <ArrowLeft className="h-4 w-4" /> Back to clubs
        </button>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          Failed to load club details.
        </div>
      </div>
    );
  }

  const club = detailQuery.data;

  const memberColumns: DataTableColumn<ClubMemberItem>[] = [
    {
      key: 'member',
      header: 'Member',
      render: (m) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-white">{m.user.name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {m.user.role}
            {m.user.department ? ` • ${m.user.department.code}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'clubRole',
      header: 'Club Role',
      render: (m) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            m.role === 'LEADER'
              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          {m.role === 'LEADER' && <Crown className="h-3 w-3" />}
          {m.role}
        </span>
      ),
    },
    {
      key: 'joined',
      header: 'Joined',
      render: (m) => (
        <span className="text-xs text-slate-500">{new Date(m.joinedAt).toLocaleDateString()}</span>
      ),
    },
    ...(club.canManage
      ? [
          {
            key: 'actions',
            header: 'Actions',
            render: (m: ClubMemberItem) => (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    roleMutation.mutate({
                      userId: m.userId,
                      role: m.role === 'LEADER' ? 'MEMBER' : 'LEADER',
                    })
                  }
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {m.role === 'LEADER' ? 'Demote' : 'Make Leader'}
                </button>
                <button
                  type="button"
                  onClick={() => setRemoveTarget(m)}
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  title="Remove member"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to all clubs
      </button>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            {club.hasLogo && club.logoUrl ? (
              <ProtectedImage
                apiPath={club.logoUrl}
                alt={club.name}
                className="h-16 w-16 shrink-0 rounded-2xl object-cover ring-1 ring-slate-200 dark:ring-slate-700"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-xl font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                {club.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <span className="inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                {club.category}
              </span>
              <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{club.name}</h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">
                {club.description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {club.canManage && (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Club
              </button>
            )}
            {club.myMembership ? (
              <button
                type="button"
                onClick={() => leaveMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <UserMinus className="h-3.5 w-3.5" />
                Leave Club
              </button>
            ) : (
              <button
                type="button"
                onClick={() => joinMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Join Club
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
              <Megaphone className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Club Announcements
            </h3>
            {club.canManage && (
              <button
                type="button"
                onClick={() => setAnnounceOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Post
              </button>
            )}
          </div>

          <div className="mt-4 space-y-3">
            {club.announcements.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No announcements posted yet.
              </p>
            ) : (
              club.announcements.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {a.title}
                    </h4>
                    {(club.canManage || a.authorId === user?.id) && (
                      <button
                        type="button"
                        onClick={() => setDeleteAnnId(a.id)}
                        className="rounded p-1 text-slate-400 hover:text-rose-600"
                        title="Delete announcement"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">
                    {a.content}
                  </p>
                  <p className="mt-2 text-[11px] text-slate-400">
                    Posted by {a.author.name} • {new Date(a.createdAt).toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <Calendar className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Upcoming Club Events
          </h3>

          <div className="mt-4 space-y-3">
            {club.upcomingEvents.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No upcoming events scheduled for this club.
              </p>
            ) : (
              club.upcomingEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{ev.title}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {new Date(ev.startTime).toLocaleString()} • {ev.venue}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <DataTable
        columns={memberColumns}
        data={club.members}
        rowKey={(m) => m.id}
        emptyMessage="No members yet."
        toolbar={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Club Members ({club.members.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Leaders can post announcements, manage members, and publish club events.
              </p>
            </div>
            {club.canManage && (
              <button
                type="button"
                onClick={() => setAddMemberOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add / Promote Member
              </button>
            )}
          </div>
        }
      />

      {editOpen && (
        <ClubFormModal
          initial={club}
          onClose={() => setEditOpen(false)}
          onSaved={() => {
            setEditOpen(false);
            onToast({ type: 'success', message: 'Club updated.' });
            invalidate();
          }}
        />
      )}

      {announceOpen && (
        <AnnouncementModal
          clubId={clubId}
          onClose={() => setAnnounceOpen(false)}
          onSaved={() => {
            setAnnounceOpen(false);
            onToast({ type: 'success', message: 'Announcement posted.' });
            invalidate();
          }}
        />
      )}

      {addMemberOpen && (
        <AddMemberModal
          clubId={clubId}
          users={users}
          onClose={() => setAddMemberOpen(false)}
          onSaved={() => {
            setAddMemberOpen(false);
            onToast({ type: 'success', message: 'Club member updated.' });
            invalidate();
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove Club Member"
        description={`Remove ${removeTarget?.user.name ?? ''} from ${club.name}?`}
        confirmLabel="Remove"
        isLoading={removeMutation.isPending}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (removeTarget) removeMutation.mutate(removeTarget.userId);
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteAnnId)}
        title="Delete Announcement"
        description="Are you sure you want to delete this club announcement?"
        confirmLabel="Delete"
        isLoading={deleteAnnMutation.isPending}
        onCancel={() => setDeleteAnnId(null)}
        onConfirm={() => {
          if (deleteAnnId) deleteAnnMutation.mutate(deleteAnnId);
        }}
      />
    </div>
  );
}

function ClubFormModal({
  initial,
  onClose,
  onSaved,
}: {
  initial?: ClubDetail;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState(initial?.category ?? 'Technical');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [logo, setLogo] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      initial
        ? updateClub(initial.id, { name, category, description, logo })
        : createClub({ name, category, description, logo }),
    onSuccess: onSaved,
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    mutation.mutate();
  };

  return (
    <FormModal
      open
      title={initial ? 'Edit Club' : 'Create Club'}
      errorMessage={error}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Club Name
          </span>
          <input
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Category
          </span>
          <input
            required
            minLength={2}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Technical, Arts & Culture, Sports..."
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Description
          </span>
          <textarea
            required
            minLength={10}
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Club Logo (optional PNG/JPG/WebP, max 5 MB)
          </span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => setLogo(e.target.files?.[0] ?? null)}
            className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {mutation.isPending ? 'Saving...' : initial ? 'Save Changes' : 'Create Club'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}

function AnnouncementModal({
  clubId,
  onClose,
  onSaved,
}: {
  clubId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => createClubAnnouncement(clubId, { title, content }),
    onSuccess: onSaved,
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    mutation.mutate();
  };

  return (
    <FormModal open title="Post Club Announcement" errorMessage={error} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Title
          </span>
          <input
            required
            minLength={3}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Announcement Details
          </span>
          <textarea
            required
            minLength={5}
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {mutation.isPending ? 'Posting...' : 'Post Announcement'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}

function AddMemberModal({
  clubId,
  users,
  onClose,
  onSaved,
}: {
  clubId: string;
  users: Array<{ id: string; name: string; email: string; role: string }>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [userId, setUserId] = useState(users[0]?.id ?? '');
  const [role, setRole] = useState<ClubMemberRole>('MEMBER');
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => upsertClubMember(clubId, { userId, role }),
    onSuccess: onSaved,
    onError: (err) => setError(extractApiErrorMessage(err)),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    mutation.mutate();
  };

  return (
    <FormModal open title="Add or Promote Club Member" errorMessage={error} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Campus Member
          </span>
          <select
            required
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.email}) — {u.role}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
            Club Role
          </span>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as ClubMemberRole)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="MEMBER">MEMBER</option>
            <option value="LEADER">LEADER</option>
          </select>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mutation.isPending}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {mutation.isPending ? 'Saving...' : 'Save Member'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}
