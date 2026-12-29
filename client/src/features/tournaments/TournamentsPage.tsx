import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { Award, Medal, Plus, Trophy, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { extractApiErrorMessage } from '../../lib/api';
import DataTable from '../../components/ui/DataTable';
import FormModal from '../../components/ui/FormModal';
import type { SportFacilityType } from '../sports/api';
import {
  createTournament,
  fetchLeaderboard,
  fetchMySportsProfile,
  fetchTournamentDetail,
  fetchTournaments,
  generateFixtures,
  registerTeam,
  reviewTeam,
  updateMatchScore,
  type TournamentMatch,
} from './api';

type Tab = 'tournaments' | 'profile' | 'leaderboard';

const SPORT_TYPES: SportFacilityType[] = [
  'BADMINTON',
  'BASKETBALL',
  'CRICKET',
  'FOOTBALL',
  'TABLE_TENNIS',
  'SWIMMING',
  'INDOOR_GAMES',
  'OTHER',
];

export default function TournamentsPage() {
  const { user, token } = useAuth();
  const qc = useQueryClient();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'SPORTS_STAFF';

  const [tab, setTab] = useState<Tab>('tournaments');
  const [selectedId, setSelectedId] = useState<string>('');
  const [leaderboardSport, setLeaderboardSport] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [scoreTarget, setScoreTarget] = useState<TournamentMatch | null>(null);

  const [tForm, setTForm] = useState({
    name: '',
    sportType: 'BADMINTON' as SportFacilityType,
    format: 'KNOCKOUT' as 'KNOCKOUT' | 'ROUND_ROBIN',
    venue: '',
    rules: '',
    prizes: '',
    startDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
    registrationDeadline: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    teamSizeMin: 1,
    teamSizeMax: 2,
    maxTeams: 16,
  });

  const [teamName, setTeamName] = useState('');
  const [scoreForm, setScoreForm] = useState({
    homeScore: 0,
    awayScore: 0,
    status: 'COMPLETED' as 'LIVE' | 'COMPLETED' | 'WALKOVER',
  });

  // Live score updates over Socket.IO
  useEffect(() => {
    if (!token) return;
    const socketUrl = import.meta.env.VITE_SOCKET_URL || undefined;
    const socket = io(socketUrl, { auth: { token } });
    const onUpdate = () => {
      void qc.invalidateQueries({ queryKey: ['tournaments'] });
    };
    socket.on('tournament:score', onUpdate);
    socket.on('tournament:fixtures', onUpdate);
    return () => {
      socket.disconnect();
    };
  }, [token, qc]);

  const listQuery = useQuery({ queryKey: ['tournaments', 'list'], queryFn: fetchTournaments });

  useEffect(() => {
    if (listQuery.data?.length && !selectedId) {
      setSelectedId(listQuery.data[0].id);
    }
  }, [listQuery.data, selectedId]);

  const detailQuery = useQuery({
    queryKey: ['tournaments', 'detail', selectedId],
    queryFn: () => fetchTournamentDetail(selectedId),
    enabled: Boolean(selectedId && tab === 'tournaments'),
  });

  const profileQuery = useQuery({
    queryKey: ['tournaments', 'profile'],
    queryFn: fetchMySportsProfile,
    enabled: tab === 'profile',
  });

  const leaderboardQuery = useQuery({
    queryKey: ['tournaments', 'leaderboard', leaderboardSport],
    queryFn: () => fetchLeaderboard(leaderboardSport || undefined),
    enabled: tab === 'leaderboard',
  });

  const createMut = useMutation({
    mutationFn: () =>
      createTournament({
        ...tForm,
        startDate: new Date(`${tForm.startDate}T09:00:00.000Z`).toISOString(),
        endDate: new Date(`${tForm.endDate}T18:00:00.000Z`).toISOString(),
        registrationDeadline: new Date(`${tForm.registrationDeadline}T23:59:00.000Z`).toISOString(),
      }),
    onSuccess: (created) => {
      setMsg('Tournament created.');
      setCreateOpen(false);
      setSelectedId(created.id);
      void qc.invalidateQueries({ queryKey: ['tournaments'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const registerMut = useMutation({
    mutationFn: () => registerTeam(selectedId, { name: teamName }),
    onSuccess: () => {
      setMsg('Team registered for review.');
      setTeamOpen(false);
      setTeamName('');
      void qc.invalidateQueries({ queryKey: ['tournaments'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const reviewMut = useMutation({
    mutationFn: ({ teamId, status }: { teamId: string; status: 'APPROVED' | 'REJECTED' }) =>
      reviewTeam(selectedId, teamId, status),
    onSuccess: () => {
      setMsg('Team registration updated.');
      void qc.invalidateQueries({ queryKey: ['tournaments'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const fixturesMut = useMutation({
    mutationFn: () => generateFixtures(selectedId),
    onSuccess: () => {
      setMsg('Fixtures generated and teams notified!');
      void qc.invalidateQueries({ queryKey: ['tournaments'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const scoreMut = useMutation({
    mutationFn: () => updateMatchScore(scoreTarget!.id, scoreForm),
    onSuccess: () => {
      setMsg('Match score updated live.');
      setScoreTarget(null);
      void qc.invalidateQueries({ queryKey: ['tournaments'] });
    },
    onError: (e) => setMsg(extractApiErrorMessage(e)),
  });

  const detail = detailQuery.data;
  const rounds = detail
    ? Array.from(new Set(detail.matches.map((m) => m.round))).sort((a, b) => a - b)
    : [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Tournaments &amp; Teams
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Register teams, follow live brackets &amp; points tables, and climb the leaderboard.
          </p>
        </div>
        {isStaff && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" /> New Tournament
          </button>
        )}
      </div>

      {msg && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-200">
          {msg}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {(
          [
            { id: 'tournaments', label: 'Tournaments', icon: Trophy },
            { id: 'profile', label: 'My Sports Profile', icon: Users },
            { id: 'leaderboard', label: 'Leaderboard', icon: Medal },
          ] as Array<{ id: Tab; label: string; icon: typeof Trophy }>
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${
                tab === t.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'tournaments' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-2.5">
            {listQuery.data?.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                className={`w-full rounded-2xl border p-4 text-left ${
                  selectedId === t.id
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                    : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                }`}
              >
                <p className="font-semibold text-slate-900 dark:text-white">{t.name}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {t.sportType.replace(/_/g, ' ')} • {t.format.replace(/_/g, ' ')}
                </p>
                <span className="mt-2 inline-block rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium dark:bg-slate-800">
                  {t.status.replace(/_/g, ' ')} • {t._count?.teams ?? 0} teams
                </span>
              </button>
            ))}
          </div>

          <div className="space-y-5 lg:col-span-2">
            {detail && (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                        {detail.name}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        Venue: {detail.venue || 'Campus Grounds'} • Team size: {detail.teamSizeMin}–
                        {detail.teamSizeMax}
                      </p>
                      {detail.prizes && (
                        <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
                          Prizes: {detail.prizes}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {detail.status === 'REGISTRATION_OPEN' && (
                        <button
                          type="button"
                          onClick={() => setTeamOpen(true)}
                          className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700"
                        >
                          Register Team
                        </button>
                      )}
                      {isStaff && (
                        <button
                          type="button"
                          onClick={() => fixturesMut.mutate()}
                          className="rounded-xl border border-indigo-300 px-3.5 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-50 dark:border-indigo-700 dark:text-indigo-300"
                        >
                          Generate Fixtures
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Teams */}
                <DataTable
                  data={detail.teams}
                  rowKey={(tm) => tm.id}
                  emptyMessage="No teams registered yet."
                  columns={[
                    { key: 'name', header: 'Team', render: (tm) => tm.name },
                    { key: 'cap', header: 'Captain', render: (tm) => tm.captain.name },
                    { key: 'st', header: 'Status', render: (tm) => tm.registrationStatus },
                    ...(isStaff
                      ? [
                          {
                            key: 'act',
                            header: 'Review',
                            render: (tm: (typeof detail.teams)[number]) =>
                              tm.registrationStatus === 'PENDING' ? (
                                <div className="flex gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      reviewMut.mutate({ teamId: tm.id, status: 'APPROVED' })
                                    }
                                    className="rounded-lg bg-emerald-600 px-2 py-1 text-xs text-white"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      reviewMut.mutate({ teamId: tm.id, status: 'REJECTED' })
                                    }
                                    className="rounded-lg bg-rose-600 px-2 py-1 text-xs text-white"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : null,
                          },
                        ]
                      : []),
                  ]}
                />

                {/* Round Robin Points Table */}
                {detail.format === 'ROUND_ROBIN' && detail.pointsTable.length > 0 && (
                  <DataTable
                    data={detail.pointsTable}
                    rowKey={(r) => r.teamId}
                    columns={[
                      { key: 'team', header: 'Team', render: (r) => r.teamName },
                      { key: 'p', header: 'P', render: (r) => r.played },
                      { key: 'w', header: 'W', render: (r) => r.won },
                      { key: 'd', header: 'D', render: (r) => r.drawn },
                      { key: 'l', header: 'L', render: (r) => r.lost },
                      {
                        key: 'pts',
                        header: 'Pts',
                        render: (r) => <strong className="text-indigo-600">{r.points}</strong>,
                      },
                    ]}
                  />
                )}

                {/* Fixtures / Bracket */}
                {rounds.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Matches &amp; Bracket
                    </h3>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {rounds.map((round) => (
                        <div
                          key={round}
                          className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                        >
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                            Round {round}
                          </p>
                          {detail.matches
                            .filter((m) => m.round === round)
                            .map((m) => (
                              <div
                                key={m.id}
                                className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-slate-800/50"
                              >
                                <div className="flex items-center justify-between">
                                  <span>{m.homeTeam?.name ?? 'TBD'}</span>
                                  <strong>{m.homeScore ?? '-'}</strong>
                                </div>
                                <div className="mt-1 flex items-center justify-between">
                                  <span>{m.awayTeam?.name ?? 'TBD / BYE'}</span>
                                  <strong>{m.awayScore ?? '-'}</strong>
                                </div>
                                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                                  <span>{m.status}</span>
                                  {isStaff && m.homeTeamId && m.awayTeamId && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setScoreTarget(m);
                                        setScoreForm({
                                          homeScore: m.homeScore ?? 0,
                                          awayScore: m.awayScore ?? 0,
                                          status: 'COMPLETED',
                                        });
                                      }}
                                      className="font-medium text-indigo-600 hover:underline"
                                    >
                                      Update Score
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'profile' && profileQuery.data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Total Points</p>
              <p className="mt-1 text-2xl font-bold text-indigo-600">
                {profileQuery.data.totalPoints}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Tournaments Played</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
                {profileQuery.data.tournamentsPlayed}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Achievements</p>
              <p className="mt-1 text-2xl font-bold text-amber-600">
                {profileQuery.data.achievements.length}
              </p>
            </div>
          </div>

          <DataTable
            data={profileQuery.data.achievements}
            rowKey={(a) => a.id}
            emptyMessage="No sports achievements yet."
            columns={[
              {
                key: 'title',
                header: 'Achievement',
                render: (a) => (
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Award className="h-4 w-4 text-amber-500" /> {a.title}
                  </span>
                ),
              },
              { key: 'sport', header: 'Sport', render: (a) => a.sportType.replace(/_/g, ' ') },
              { key: 'pts', header: 'Points', render: (a) => a.points },
            ]}
          />
        </div>
      )}

      {tab === 'leaderboard' && (
        <div className="space-y-4">
          <select
            value={leaderboardSport}
            onChange={(e) => setLeaderboardSport(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="">All Sports</option>
            {SPORT_TYPES.map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <DataTable
            data={leaderboardQuery.data ?? []}
            rowKey={(r) => r.userId}
            emptyMessage="No leaderboard points recorded yet."
            columns={[
              { key: 'rank', header: '#', render: (r) => <strong>{r.rank}</strong> },
              { key: 'name', header: 'Student', render: (r) => r.name },
              { key: 'dept', header: 'Dept', render: (r) => r.departmentCode || '-' },
              { key: 'ach', header: 'Awards', render: (r) => r.achievementsCount },
              {
                key: 'pts',
                header: 'Points',
                render: (r) => <strong className="text-indigo-600">{r.totalPoints}</strong>,
              },
            ]}
          />
        </div>
      )}

      <FormModal open={createOpen} title="Create Tournament" onClose={() => setCreateOpen(false)}>
        <div className="space-y-3">
          <input
            placeholder="Tournament Name"
            value={tForm.name}
            onChange={(e) => setTForm({ ...tForm, name: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={tForm.sportType}
              onChange={(e) =>
                setTForm({ ...tForm, sportType: e.target.value as SportFacilityType })
              }
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {SPORT_TYPES.map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            <select
              value={tForm.format}
              onChange={(e) =>
                setTForm({ ...tForm, format: e.target.value as 'KNOCKOUT' | 'ROUND_ROBIN' })
              }
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="KNOCKOUT">Knockout</option>
              <option value="ROUND_ROBIN">Round Robin</option>
            </select>
          </div>
          <input
            placeholder="Venue"
            value={tForm.venue}
            onChange={(e) => setTForm({ ...tForm, venue: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            placeholder="Prizes"
            value={tForm.prizes}
            onChange={(e) => setTForm({ ...tForm, prizes: e.target.value })}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="date"
              value={tForm.registrationDeadline}
              onChange={(e) => setTForm({ ...tForm, registrationDeadline: e.target.value })}
              className="rounded-xl border border-slate-300 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="date"
              value={tForm.startDate}
              onChange={(e) => setTForm({ ...tForm, startDate: e.target.value })}
              className="rounded-xl border border-slate-300 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="date"
              value={tForm.endDate}
              onChange={(e) => setTForm({ ...tForm, endDate: e.target.value })}
              className="rounded-xl border border-slate-300 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={() => createMut.mutate()}
            className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white"
          >
            Create
          </button>
        </div>
      </FormModal>

      <FormModal open={teamOpen} title="Register Team" onClose={() => setTeamOpen(false)}>
        <div className="space-y-3">
          <input
            placeholder="Team Name"
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="button"
            onClick={() => registerMut.mutate()}
            className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white"
          >
            Submit Registration
          </button>
        </div>
      </FormModal>

      <FormModal
        open={Boolean(scoreTarget)}
        title="Update Match Score"
        subtitle={
          scoreTarget
            ? `${scoreTarget.homeTeam?.name ?? 'TBD'} vs ${scoreTarget.awayTeam?.name ?? 'TBD'}`
            : ''
        }
        onClose={() => setScoreTarget(null)}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-500">Home Score</label>
              <input
                type="number"
                min={0}
                value={scoreForm.homeScore}
                onChange={(e) => setScoreForm({ ...scoreForm, homeScore: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Away Score</label>
              <input
                type="number"
                min={0}
                value={scoreForm.awayScore}
                onChange={(e) => setScoreForm({ ...scoreForm, awayScore: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>
          <select
            value={scoreForm.status}
            onChange={(e) =>
              setScoreForm({
                ...scoreForm,
                status: e.target.value as 'LIVE' | 'COMPLETED' | 'WALKOVER',
              })
            }
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="LIVE">Live</option>
            <option value="COMPLETED">Completed</option>
            <option value="WALKOVER">Walkover</option>
          </select>
          <button
            type="button"
            onClick={() => scoreMut.mutate()}
            className="w-full rounded-xl bg-indigo-600 py-2 text-sm font-medium text-white"
          >
            Save Score
          </button>
        </div>
      </FormModal>
    </div>
  );
}
