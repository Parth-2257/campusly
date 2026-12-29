import {
  MatchStatus,
  TeamRegistrationStatus,
  TournamentFormat,
  TournamentStatus,
  type SportFacilityType,
} from '@prisma/client';
import { prisma } from '../../config/db.js';
import { emitTournamentUpdate } from '../../config/socket.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CreateAchievementInput,
  CreateTournamentInput,
  RegisterTeamInput,
  ReviewTeamInput,
  UpdateMatchScoreInput,
  UpdateTournamentInput,
} from './tournaments.validation.js';

export interface GeneratedFixture {
  round: number;
  matchNumber: number;
  bracketPosition: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  nextRound?: number;
  nextMatchNumber?: number;
  nextMatchSlot?: 'HOME' | 'AWAY';
  status: MatchStatus;
  winnerTeamId: string | null;
}

/**
 * Pure knockout bracket generator.
 * Pads teams to the next power of 2 with BYEs; auto-advances BYE winners.
 */
export function generateKnockoutFixtures(teamIds: string[]): GeneratedFixture[] {
  if (teamIds.length < 2) {
    throw new AppError(
      'At least 2 approved teams are required to generate fixtures.',
      400,
      'TOO_FEW_TEAMS',
    );
  }

  let bracketSize = 1;
  while (bracketSize < teamIds.length) bracketSize *= 2;
  const totalRounds = Math.log2(bracketSize);

  const slots: Array<string | null> = [...teamIds];
  while (slots.length < bracketSize) slots.push(null);

  const fixtures: GeneratedFixture[] = [];
  for (let round = 1; round <= totalRounds; round++) {
    const matchesInRound = bracketSize / Math.pow(2, round);
    for (let m = 1; m <= matchesInRound; m++) {
      const hasNext = round < totalRounds;
      const nextMatchNumber = hasNext ? Math.ceil(m / 2) : undefined;
      const nextMatchSlot: 'HOME' | 'AWAY' | undefined = hasNext
        ? m % 2 === 1
          ? 'HOME'
          : 'AWAY'
        : undefined;

      let homeTeamId: string | null = null;
      let awayTeamId: string | null = null;
      let status: MatchStatus = MatchStatus.SCHEDULED;
      let winnerTeamId: string | null = null;

      if (round === 1) {
        homeTeamId = slots[(m - 1) * 2] ?? null;
        awayTeamId = slots[(m - 1) * 2 + 1] ?? null;
        if (homeTeamId && !awayTeamId) {
          status = MatchStatus.WALKOVER;
          winnerTeamId = homeTeamId;
        } else if (!homeTeamId && awayTeamId) {
          status = MatchStatus.WALKOVER;
          winnerTeamId = awayTeamId;
        }
      }

      fixtures.push({
        round,
        matchNumber: m,
        bracketPosition: `R${round}-M${m}`,
        homeTeamId,
        awayTeamId,
        nextRound: hasNext ? round + 1 : undefined,
        nextMatchNumber,
        nextMatchSlot,
        status,
        winnerTeamId,
      });
    }
  }

  // Propagate round 1 BYEs into round 2
  const byKey = new Map(fixtures.map((f) => [`${f.round}-${f.matchNumber}`, f]));
  for (const f of fixtures) {
    if (f.round === 1 && f.winnerTeamId && f.nextRound && f.nextMatchNumber && f.nextMatchSlot) {
      const next = byKey.get(`${f.nextRound}-${f.nextMatchNumber}`);
      if (next) {
        if (f.nextMatchSlot === 'HOME') next.homeTeamId = f.winnerTeamId;
        else next.awayTeamId = f.winnerTeamId;
      }
    }
  }

  return fixtures;
}

/**
 * Pure circle-method round-robin generator.
 * Every team plays every other team exactly once.
 */
export function generateRoundRobinFixtures(teamIds: string[]): GeneratedFixture[] {
  if (teamIds.length < 2) {
    throw new AppError(
      'At least 2 approved teams are required to generate fixtures.',
      400,
      'TOO_FEW_TEAMS',
    );
  }

  const teams: Array<string | null> = [...teamIds];
  if (teams.length % 2 === 1) {
    teams.push(null); // BYE
  }
  const n = teams.length;
  const totalRounds = n - 1;
  const half = n / 2;

  const fixtures: GeneratedFixture[] = [];
  let rotation = [...teams];

  for (let round = 1; round <= totalRounds; round++) {
    let matchNum = 1;
    for (let i = 0; i < half; i++) {
      const home = rotation[i];
      const away = rotation[n - 1 - i];
      if (home && away) {
        fixtures.push({
          round,
          matchNumber: matchNum,
          bracketPosition: `RR-R${round}-M${matchNum}`,
          homeTeamId: home,
          awayTeamId: away,
          status: MatchStatus.SCHEDULED,
          winnerTeamId: null,
        });
        matchNum += 1;
      }
    }
    // Rotate all except index 0
    const fixed = rotation[0];
    const last = rotation[n - 1];
    rotation = [fixed, last, ...rotation.slice(1, n - 1)];
  }

  return fixtures;
}

export async function listTournaments(query: {
  sportType?: SportFacilityType;
  status?: TournamentStatus;
}) {
  return prisma.tournament.findMany({
    where: {
      ...(query.sportType ? { sportType: query.sportType } : {}),
      ...(query.status ? { status: query.status } : {}),
    },
    include: {
      _count: { select: { teams: true, matches: true } },
    },
    orderBy: [{ startDate: 'desc' }],
  });
}

export async function getTournamentDetail(id: string) {
  const tournament = await prisma.tournament.findUnique({
    where: { id },
    include: {
      teams: {
        include: {
          captain: { select: { id: true, name: true, email: true, rollNumber: true } },
          members: {
            include: { user: { select: { id: true, name: true, email: true, rollNumber: true } } },
          },
        },
        orderBy: [{ seed: 'asc' }, { createdAt: 'asc' }],
      },
      matches: {
        include: {
          homeTeam: { select: { id: true, name: true } },
          awayTeam: { select: { id: true, name: true } },
          winnerTeam: { select: { id: true, name: true } },
        },
        orderBy: [{ round: 'asc' }, { matchNumber: 'asc' }],
      },
      createdBy: { select: { id: true, name: true, email: true } },
    },
  });

  if (!tournament) {
    throw new AppError('Tournament not found', 404, 'TOURNAMENT_NOT_FOUND');
  }

  const pointsTable = computePointsTable(tournament.teams, tournament.matches);

  return { ...tournament, pointsTable };
}

function computePointsTable(
  teams: Array<{ id: string; name: string; registrationStatus: TeamRegistrationStatus }>,
  matches: Array<{
    homeTeamId: string | null;
    awayTeamId: string | null;
    homeScore: number | null;
    awayScore: number | null;
    winnerTeamId: string | null;
    status: MatchStatus;
  }>,
) {
  const stats = new Map<
    string,
    {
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
  >();

  for (const t of teams) {
    if (t.registrationStatus === TeamRegistrationStatus.APPROVED) {
      stats.set(t.id, {
        teamId: t.id,
        teamName: t.name,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        scored: 0,
        conceded: 0,
        points: 0,
      });
    }
  }

  for (const m of matches) {
    if (m.status !== MatchStatus.COMPLETED && m.status !== MatchStatus.WALKOVER) continue;
    if (!m.homeTeamId || !m.awayTeamId) continue;
    const home = stats.get(m.homeTeamId);
    const away = stats.get(m.awayTeamId);
    if (!home || !away) continue;

    home.played += 1;
    away.played += 1;
    const hs = m.homeScore ?? 0;
    const as = m.awayScore ?? 0;
    home.scored += hs;
    home.conceded += as;
    away.scored += as;
    away.conceded += hs;

    if (m.winnerTeamId === m.homeTeamId || (m.winnerTeamId === null && hs > as)) {
      home.won += 1;
      home.points += 3;
      away.lost += 1;
    } else if (m.winnerTeamId === m.awayTeamId || (m.winnerTeamId === null && as > hs)) {
      away.won += 1;
      away.points += 3;
      home.lost += 1;
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
    }
  }

  return Array.from(stats.values()).sort(
    (a, b) =>
      b.points - a.points || b.scored - b.conceded - (a.scored - a.conceded) || b.won - a.won,
  );
}

export async function createTournament(authUser: AuthUser, input: CreateTournamentInput) {
  return prisma.tournament.create({
    data: {
      name: input.name,
      sportType: input.sportType,
      format: input.format,
      status: input.status,
      description: input.description ?? null,
      rules: input.rules ?? null,
      prizes: input.prizes ?? null,
      venue: input.venue ?? null,
      startDate: new Date(input.startDate),
      endDate: new Date(input.endDate),
      registrationDeadline: new Date(input.registrationDeadline),
      teamSizeMin: input.teamSizeMin,
      teamSizeMax: input.teamSizeMax,
      maxTeams: input.maxTeams,
      createdById: authUser.id,
    },
  });
}

export async function updateTournament(id: string, input: UpdateTournamentInput) {
  const existing = await prisma.tournament.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Tournament not found', 404, 'TOURNAMENT_NOT_FOUND');
  }
  return prisma.tournament.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.rules !== undefined ? { rules: input.rules } : {}),
      ...(input.prizes !== undefined ? { prizes: input.prizes } : {}),
      ...(input.venue !== undefined ? { venue: input.venue } : {}),
      ...(input.startDate ? { startDate: new Date(input.startDate) } : {}),
      ...(input.endDate ? { endDate: new Date(input.endDate) } : {}),
      ...(input.registrationDeadline
        ? { registrationDeadline: new Date(input.registrationDeadline) }
        : {}),
    },
  });
}

export async function registerTeam(
  authUser: AuthUser,
  tournamentId: string,
  input: RegisterTeamInput,
) {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: { _count: { select: { teams: true } } },
  });
  if (!tournament) {
    throw new AppError('Tournament not found', 404, 'TOURNAMENT_NOT_FOUND');
  }
  if (tournament.status !== TournamentStatus.REGISTRATION_OPEN) {
    throw new AppError('Registration is not open for this tournament.', 400, 'REGISTRATION_CLOSED');
  }
  if (tournament.registrationDeadline.getTime() < Date.now()) {
    throw new AppError('Registration deadline has passed.', 400, 'DEADLINE_PASSED');
  }
  if (tournament._count.teams >= tournament.maxTeams) {
    throw new AppError('Maximum number of teams reached.', 409, 'TOURNAMENT_FULL');
  }

  const allMemberIds = Array.from(new Set([authUser.id, ...(input.memberIds ?? [])]));
  if (
    allMemberIds.length < tournament.teamSizeMin ||
    allMemberIds.length > tournament.teamSizeMax
  ) {
    throw new AppError(
      `Team size must be between ${tournament.teamSizeMin} and ${tournament.teamSizeMax} players (including captain).`,
      400,
      'INVALID_TEAM_SIZE',
    );
  }

  const validUsers = await prisma.user.findMany({
    where: { id: { in: allMemberIds }, isActive: true },
    select: { id: true },
  });
  if (validUsers.length !== allMemberIds.length) {
    throw new AppError('All team members must be active registered users.', 400, 'INVALID_MEMBERS');
  }

  const team = await prisma.tournamentTeam.create({
    data: {
      tournamentId,
      name: input.name,
      captainId: authUser.id,
      registrationStatus: TeamRegistrationStatus.PENDING,
      members: {
        create: allMemberIds.map((userId) => ({ userId })),
      },
    },
    include: {
      captain: { select: { id: true, name: true, email: true } },
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
    },
  });

  const others = allMemberIds.filter((id) => id !== authUser.id);
  if (others.length > 0) {
    void notify(others, {
      type: 'SPORTS',
      title: `Joined team ${team.name}`,
      body: `You were registered on team ${team.name} for ${tournament.name}.`,
      link: `/tournaments?id=${tournamentId}`,
    }).catch(() => {});
  }

  return team;
}

export async function reviewTeamRegistration(
  staff: AuthUser,
  tournamentId: string,
  teamId: string,
  input: ReviewTeamInput,
) {
  const team = await prisma.tournamentTeam.findFirst({
    where: { id: teamId, tournamentId },
    include: {
      tournament: { select: { name: true } },
      members: { select: { userId: true } },
    },
  });
  if (!team) {
    throw new AppError('Team not found in this tournament', 404, 'TEAM_NOT_FOUND');
  }

  const updated = await prisma.tournamentTeam.update({
    where: { id: teamId },
    data: {
      registrationStatus: input.status,
      seed: input.seed ?? team.seed,
      reviewNote: input.reviewNote ?? null,
      reviewedById: staff.id,
      reviewedAt: new Date(),
    },
    include: {
      captain: { select: { id: true, name: true, email: true } },
      members: { include: { user: { select: { id: true, name: true, email: true } } } },
    },
  });

  const memberIds = team.members.map((m) => m.userId);
  void notify(memberIds, {
    type: 'SPORTS',
    title: `Team ${input.status.toLowerCase()}: ${team.name}`,
    body: `Your registration for ${team.tournament.name} was ${input.status.toLowerCase()}.`,
    link: `/tournaments?id=${tournamentId}`,
  }).catch(() => {});

  return updated;
}

export async function generateFixtures(tournamentId: string) {
  const tournament = await prisma.tournament.findUnique({
    where: { id: tournamentId },
    include: {
      teams: {
        where: { registrationStatus: TeamRegistrationStatus.APPROVED },
        include: { members: { select: { userId: true } } },
        orderBy: [{ seed: 'asc' }, { createdAt: 'asc' }],
      },
    },
  });
  if (!tournament) {
    throw new AppError('Tournament not found', 404, 'TOURNAMENT_NOT_FOUND');
  }

  const teamIds = tournament.teams.map((t) => t.id);
  const generated =
    tournament.format === TournamentFormat.ROUND_ROBIN
      ? generateRoundRobinFixtures(teamIds)
      : generateKnockoutFixtures(teamIds);

  const createdMatches = await prisma.$transaction(async (tx) => {
    await tx.tournamentMatch.deleteMany({ where: { tournamentId } });

    const keyToId = new Map<string, string>();
    const results = [];
    for (const f of generated) {
      const scheduledAt = new Date(
        tournament.startDate.getTime() + (f.round - 1) * 24 * 60 * 60 * 1000,
      );
      const match = await tx.tournamentMatch.create({
        data: {
          tournamentId,
          round: f.round,
          matchNumber: f.matchNumber,
          bracketPosition: f.bracketPosition,
          homeTeamId: f.homeTeamId,
          awayTeamId: f.awayTeamId,
          winnerTeamId: f.winnerTeamId,
          status: f.status,
          scheduledAt,
          venue: tournament.venue,
          nextMatchSlot: f.nextMatchSlot ?? null,
        },
      });
      keyToId.set(`${f.round}-${f.matchNumber}`, match.id);
      results.push({ spec: f, id: match.id });
    }

    // Wire nextMatchId references for knockout
    for (const entry of results) {
      if (entry.spec.nextRound && entry.spec.nextMatchNumber) {
        const nextId = keyToId.get(`${entry.spec.nextRound}-${entry.spec.nextMatchNumber}`);
        if (nextId) {
          await tx.tournamentMatch.update({
            where: { id: entry.id },
            data: { nextMatchId: nextId },
          });
        }
      }
    }

    await tx.tournament.update({
      where: { id: tournamentId },
      data: { status: TournamentStatus.IN_PROGRESS },
    });

    return tx.tournamentMatch.findMany({
      where: { tournamentId },
      include: {
        homeTeam: { select: { id: true, name: true } },
        awayTeam: { select: { id: true, name: true } },
        winnerTeam: { select: { id: true, name: true } },
      },
      orderBy: [{ round: 'asc' }, { matchNumber: 'asc' }],
    });
  });

  const allPlayerIds = tournament.teams.flatMap((t) => t.members.map((m) => m.userId));
  void notify(allPlayerIds, {
    type: 'SPORTS',
    title: `Fixtures published: ${tournament.name}`,
    body: `Match fixtures (${createdMatches.length} matches) are now live for ${tournament.name}.`,
    link: `/tournaments?id=${tournamentId}`,
  }).catch(() => {});

  emitTournamentUpdate(tournamentId, 'tournament:fixtures', {
    matchesCount: createdMatches.length,
  });

  return createdMatches;
}

export async function updateMatchScore(
  staff: AuthUser,
  matchId: string,
  input: UpdateMatchScoreInput,
) {
  const updated = await prisma.$transaction(async (tx) => {
    const match = await tx.tournamentMatch.findUnique({
      where: { id: matchId },
      include: { tournament: true },
    });
    if (!match) {
      throw new AppError('Match not found', 404, 'MATCH_NOT_FOUND');
    }

    let winnerTeamId: string | null = input.winnerTeamId ?? null;
    if (
      (input.status === MatchStatus.COMPLETED || input.status === MatchStatus.WALKOVER) &&
      !winnerTeamId
    ) {
      if (input.homeScore > input.awayScore) winnerTeamId = match.homeTeamId;
      else if (input.awayScore > input.homeScore) winnerTeamId = match.awayTeamId;
    }

    if (winnerTeamId && winnerTeamId !== match.homeTeamId && winnerTeamId !== match.awayTeamId) {
      throw new AppError('Winner must be one of the competing teams.', 400, 'INVALID_WINNER');
    }

    const saved = await tx.tournamentMatch.update({
      where: { id: matchId },
      data: {
        homeScore: input.homeScore,
        awayScore: input.awayScore,
        status: input.status,
        winnerTeamId,
        scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : match.scheduledAt,
        venue: input.venue !== undefined ? input.venue : match.venue,
        notes: input.notes !== undefined ? input.notes : match.notes,
        updatedById: staff.id,
      },
      include: {
        homeTeam: { select: { id: true, name: true } },
        awayTeam: { select: { id: true, name: true } },
        winnerTeam: { select: { id: true, name: true } },
      },
    });

    // Advance winner in knockout bracket
    if (
      winnerTeamId &&
      match.nextMatchId &&
      (input.status === MatchStatus.COMPLETED || input.status === MatchStatus.WALKOVER)
    ) {
      await tx.tournamentMatch.update({
        where: { id: match.nextMatchId },
        data:
          match.nextMatchSlot === 'HOME'
            ? { homeTeamId: winnerTeamId }
            : { awayTeamId: winnerTeamId },
      });
    } else if (
      !match.nextMatchId &&
      match.tournament.format === TournamentFormat.KNOCKOUT &&
      winnerTeamId &&
      (input.status === MatchStatus.COMPLETED || input.status === MatchStatus.WALKOVER)
    ) {
      await tx.tournament.update({
        where: { id: match.tournamentId },
        data: { status: TournamentStatus.COMPLETED },
      });
    }

    return saved;
  });

  emitTournamentUpdate(updated.tournamentId, 'tournament:score', { match: updated });

  return updated;
}

export async function getSportsProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      rollNumber: true,
      avatarUrl: true,
      department: { select: { name: true, code: true } },
    },
  });
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const [teamMemberships, achievements] = await Promise.all([
    prisma.tournamentTeamMember.findMany({
      where: { userId },
      include: {
        team: {
          include: {
            tournament: {
              select: { id: true, name: true, sportType: true, status: true, startDate: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.sportsAchievement.findMany({
      where: { userId },
      include: {
        tournament: { select: { id: true, name: true } },
      },
      orderBy: { awardedAt: 'desc' },
    }),
  ]);

  const totalPoints = achievements.reduce((acc, a) => acc + a.points, 0);

  return {
    user,
    totalPoints,
    tournamentsPlayed: teamMemberships.length,
    teams: teamMemberships.map((tm) => ({
      teamId: tm.team.id,
      teamName: tm.team.name,
      registrationStatus: tm.team.registrationStatus,
      isCaptain: tm.team.captainId === userId,
      tournament: tm.team.tournament,
    })),
    achievements,
  };
}

export async function awardAchievement(staff: AuthUser, input: CreateAchievementInput) {
  return prisma.sportsAchievement.create({
    data: {
      userId: input.userId,
      tournamentId: input.tournamentId ?? null,
      sportType: input.sportType,
      title: input.title,
      description: input.description ?? null,
      points: input.points,
      awardedById: staff.id,
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
      tournament: { select: { id: true, name: true } },
    },
  });
}

export async function getLeaderboard(sportType?: SportFacilityType) {
  const grouped = await prisma.sportsAchievement.groupBy({
    by: ['userId'],
    where: sportType ? { sportType } : undefined,
    _sum: { points: true },
    _count: { _all: true },
    orderBy: { _sum: { points: 'desc' } },
    take: 25,
  });

  const users = await prisma.user.findMany({
    where: { id: { in: grouped.map((g) => g.userId) } },
    select: { id: true, name: true, rollNumber: true, department: { select: { code: true } } },
  });
  const userMap = new Map(users.map((u) => [u.id, u]));

  return grouped.map((row, idx) => ({
    rank: idx + 1,
    userId: row.userId,
    name: userMap.get(row.userId)?.name ?? 'Unknown',
    rollNumber: userMap.get(row.userId)?.rollNumber ?? null,
    departmentCode: userMap.get(row.userId)?.department?.code ?? null,
    totalPoints: row._sum.points ?? 0,
    achievementsCount: row._count._all,
  }));
}
