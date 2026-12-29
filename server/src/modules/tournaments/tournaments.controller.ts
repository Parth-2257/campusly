import type { NextFunction, Request, Response } from 'express';
import type { SportFacilityType, TournamentStatus } from '@prisma/client';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as tournamentsService from './tournaments.service.js';

export async function listTournaments(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await tournamentsService.listTournaments({
      sportType: req.query.sportType as SportFacilityType | undefined,
      status: req.query.status as TournamentStatus | undefined,
    });
    sendSuccess(res, { data: items });
  } catch (err) {
    next(err);
  }
}

export async function getTournament(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await tournamentsService.getTournamentDetail(req.params.id);
    sendSuccess(res, { data: item });
  } catch (err) {
    next(err);
  }
}

export async function createTournament(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await tournamentsService.createTournament(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Tournament created', data: item });
  } catch (err) {
    next(err);
  }
}

export async function updateTournament(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await tournamentsService.updateTournament(req.params.id, req.body);
    sendSuccess(res, { message: 'Tournament updated', data: item });
  } catch (err) {
    next(err);
  }
}

export async function registerTeam(req: Request, res: Response, next: NextFunction) {
  try {
    const team = await tournamentsService.registerTeam(req.user!, req.params.id, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Team registered', data: team });
  } catch (err) {
    next(err);
  }
}

export async function reviewTeam(req: Request, res: Response, next: NextFunction) {
  try {
    const team = await tournamentsService.reviewTeamRegistration(
      req.user!,
      req.params.id,
      req.params.teamId,
      req.body,
    );
    sendSuccess(res, { message: 'Team registration updated', data: team });
  } catch (err) {
    next(err);
  }
}

export async function generateFixtures(req: Request, res: Response, next: NextFunction) {
  try {
    const matches = await tournamentsService.generateFixtures(req.params.id);
    sendSuccess(res, { message: 'Fixtures generated', data: matches });
  } catch (err) {
    next(err);
  }
}

export async function updateMatch(req: Request, res: Response, next: NextFunction) {
  try {
    const match = await tournamentsService.updateMatchScore(
      req.user!,
      req.params.matchId,
      req.body,
    );
    sendSuccess(res, { message: 'Match score updated', data: match });
  } catch (err) {
    next(err);
  }
}

export async function getMyProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const profile = await tournamentsService.getSportsProfile(req.user!.id);
    sendSuccess(res, { data: profile });
  } catch (err) {
    next(err);
  }
}

export async function getUserProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const profile = await tournamentsService.getSportsProfile(req.params.userId);
    sendSuccess(res, { data: profile });
  } catch (err) {
    next(err);
  }
}

export async function awardAchievement(req: Request, res: Response, next: NextFunction) {
  try {
    const ach = await tournamentsService.awardAchievement(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Achievement awarded', data: ach });
  } catch (err) {
    next(err);
  }
}

export async function getLeaderboard(req: Request, res: Response, next: NextFunction) {
  try {
    const board = await tournamentsService.getLeaderboard(
      req.query.sportType as SportFacilityType | undefined,
    );
    sendSuccess(res, { data: board });
  } catch (err) {
    next(err);
  }
}
