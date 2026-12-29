import { z } from 'zod';
import {
  MatchStatus,
  SportFacilityType,
  TeamRegistrationStatus,
  TournamentFormat,
  TournamentStatus,
} from '@prisma/client';

export const tournamentIdParamSchema = z.object({
  id: z.string().min(1),
});

export const teamIdParamSchema = z.object({
  id: z.string().min(1),
  teamId: z.string().min(1),
});

export const matchIdParamSchema = z.object({
  matchId: z.string().min(1),
});

export const userIdParamSchema = z.object({
  userId: z.string().min(1),
});

export const createTournamentSchema = z
  .object({
    name: z.string().trim().min(3).max(160),
    sportType: z.nativeEnum(SportFacilityType),
    format: z.nativeEnum(TournamentFormat).default(TournamentFormat.KNOCKOUT),
    status: z.nativeEnum(TournamentStatus).optional().default(TournamentStatus.REGISTRATION_OPEN),
    description: z.string().trim().max(1500).optional().nullable(),
    rules: z.string().trim().max(3000).optional().nullable(),
    prizes: z.string().trim().max(1000).optional().nullable(),
    venue: z.string().trim().max(200).optional().nullable(),
    startDate: z.string().datetime(),
    endDate: z.string().datetime(),
    registrationDeadline: z.string().datetime(),
    teamSizeMin: z.coerce.number().int().min(1).max(30).default(1),
    teamSizeMax: z.coerce.number().int().min(1).max(30).default(11),
    maxTeams: z.coerce.number().int().min(2).max(64).default(16),
  })
  .refine((d) => new Date(d.endDate) >= new Date(d.startDate), {
    message: 'endDate must be on or after startDate',
    path: ['endDate'],
  })
  .refine((d) => d.teamSizeMax >= d.teamSizeMin, {
    message: 'teamSizeMax must be >= teamSizeMin',
    path: ['teamSizeMax'],
  });

export const updateTournamentSchema = z.object({
  name: z.string().trim().min(3).max(160).optional(),
  status: z.nativeEnum(TournamentStatus).optional(),
  description: z.string().trim().max(1500).optional().nullable(),
  rules: z.string().trim().max(3000).optional().nullable(),
  prizes: z.string().trim().max(1000).optional().nullable(),
  venue: z.string().trim().max(200).optional().nullable(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  registrationDeadline: z.string().datetime().optional(),
});

export const listTournamentsQuerySchema = z.object({
  sportType: z.nativeEnum(SportFacilityType).optional(),
  status: z.nativeEnum(TournamentStatus).optional(),
});

export const registerTeamSchema = z.object({
  name: z.string().trim().min(2).max(100),
  memberIds: z.array(z.string().min(1)).max(30).optional().default([]),
});

export const reviewTeamSchema = z.object({
  status: z.enum([TeamRegistrationStatus.APPROVED, TeamRegistrationStatus.REJECTED]),
  seed: z.coerce.number().int().min(1).max(64).optional().nullable(),
  reviewNote: z.string().trim().max(400).optional().nullable(),
});

export const updateMatchScoreSchema = z.object({
  homeScore: z.coerce.number().int().min(0).max(999),
  awayScore: z.coerce.number().int().min(0).max(999),
  status: z
    .enum([MatchStatus.LIVE, MatchStatus.COMPLETED, MatchStatus.WALKOVER])
    .default(MatchStatus.COMPLETED),
  winnerTeamId: z.string().min(1).optional().nullable(),
  scheduledAt: z.string().datetime().optional().nullable(),
  venue: z.string().trim().max(200).optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
});

export const createAchievementSchema = z.object({
  userId: z.string().min(1),
  tournamentId: z.string().min(1).optional().nullable(),
  sportType: z.nativeEnum(SportFacilityType),
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().max(500).optional().nullable(),
  points: z.coerce.number().int().min(1).max(1000).default(10),
});

export const leaderboardQuerySchema = z.object({
  sportType: z.nativeEnum(SportFacilityType).optional(),
});

export type CreateTournamentInput = z.infer<typeof createTournamentSchema>;
export type UpdateTournamentInput = z.infer<typeof updateTournamentSchema>;
export type RegisterTeamInput = z.infer<typeof registerTeamSchema>;
export type ReviewTeamInput = z.infer<typeof reviewTeamSchema>;
export type UpdateMatchScoreInput = z.infer<typeof updateMatchScoreSchema>;
export type CreateAchievementInput = z.infer<typeof createAchievementSchema>;
