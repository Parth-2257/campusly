import { api, type ApiResponse } from '../../lib/api';
import type { SportFacilityType } from '../sports/api';

export interface TournamentSummary {
  id: string;
  name: string;
  sportType: SportFacilityType;
  format: 'KNOCKOUT' | 'ROUND_ROBIN';
  status: 'DRAFT' | 'REGISTRATION_OPEN' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  description: string | null;
  rules: string | null;
  prizes: string | null;
  venue: string | null;
  startDate: string;
  endDate: string;
  registrationDeadline: string;
  teamSizeMin: number;
  teamSizeMax: number;
  maxTeams: number;
  _count?: { teams: number; matches: number };
}

export interface TournamentTeam {
  id: string;
  name: string;
  registrationStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
  seed: number | null;
  captain: { id: string; name: string; email: string };
  members: Array<{ user: { id: string; name: string; email: string } }>;
}

export interface TournamentMatch {
  id: string;
  round: number;
  matchNumber: number;
  bracketPosition: string | null;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeScore: number | null;
  awayScore: number | null;
  status: 'SCHEDULED' | 'LIVE' | 'COMPLETED' | 'WALKOVER';
  scheduledAt: string | null;
  homeTeam: { id: string; name: string } | null;
  awayTeam: { id: string; name: string } | null;
  winnerTeam: { id: string; name: string } | null;
}

export interface PointsRow {
  teamId: string;
  teamName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scored: number;
  conceded: number;
  points: number;
}

export interface TournamentDetail extends TournamentSummary {
  teams: TournamentTeam[];
  matches: TournamentMatch[];
  pointsTable: PointsRow[];
}

export interface SportsProfileData {
  user: { id: string; name: string; email: string; rollNumber: string | null };
  totalPoints: number;
  tournamentsPlayed: number;
  teams: Array<{
    teamId: string;
    teamName: string;
    registrationStatus: string;
    isCaptain: boolean;
    tournament: { id: string; name: string; sportType: string; status: string };
  }>;
  achievements: Array<{
    id: string;
    title: string;
    sportType: string;
    points: number;
    awardedAt: string;
    tournament: { id: string; name: string } | null;
  }>;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  rollNumber: string | null;
  departmentCode: string | null;
  totalPoints: number;
  achievementsCount: number;
}

export async function fetchTournaments() {
  const { data } = await api.get<ApiResponse<TournamentSummary[]>>('/tournaments');
  return data.data;
}

export async function fetchTournamentDetail(id: string) {
  const { data } = await api.get<ApiResponse<TournamentDetail>>(`/tournaments/${id}`);
  return data.data;
}

export async function createTournament(payload: {
  name: string;
  sportType: SportFacilityType;
  format: 'KNOCKOUT' | 'ROUND_ROBIN';
  venue?: string;
  rules?: string;
  prizes?: string;
  startDate: string;
  endDate: string;
  registrationDeadline: string;
  teamSizeMin: number;
  teamSizeMax: number;
  maxTeams: number;
}) {
  const { data } = await api.post<ApiResponse<TournamentSummary>>('/tournaments', payload);
  return data.data;
}

export async function registerTeam(
  tournamentId: string,
  payload: { name: string; memberIds?: string[] },
) {
  const { data } = await api.post<ApiResponse<TournamentTeam>>(
    `/tournaments/${tournamentId}/teams`,
    payload,
  );
  return data.data;
}

export async function reviewTeam(
  tournamentId: string,
  teamId: string,
  status: 'APPROVED' | 'REJECTED',
) {
  const { data } = await api.patch<ApiResponse<TournamentTeam>>(
    `/tournaments/${tournamentId}/teams/${teamId}/review`,
    { status },
  );
  return data.data;
}

export async function generateFixtures(tournamentId: string) {
  const { data } = await api.post<ApiResponse<TournamentMatch[]>>(
    `/tournaments/${tournamentId}/fixtures/generate`,
  );
  return data.data;
}

export async function updateMatchScore(
  matchId: string,
  payload: { homeScore: number; awayScore: number; status: 'LIVE' | 'COMPLETED' | 'WALKOVER' },
) {
  const { data } = await api.patch<ApiResponse<TournamentMatch>>(
    `/tournaments/matches/${matchId}`,
    payload,
  );
  return data.data;
}

export async function fetchMySportsProfile() {
  const { data } = await api.get<ApiResponse<SportsProfileData>>('/tournaments/profile/me');
  return data.data;
}

export async function fetchLeaderboard(sportType?: string) {
  const { data } = await api.get<ApiResponse<LeaderboardEntry[]>>('/tournaments/leaderboard', {
    params: sportType ? { sportType } : undefined,
  });
  return data.data;
}
