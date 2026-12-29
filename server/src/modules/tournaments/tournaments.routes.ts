import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import * as controller from './tournaments.controller.js';
import {
  createAchievementSchema,
  createTournamentSchema,
  leaderboardQuerySchema,
  listTournamentsQuerySchema,
  matchIdParamSchema,
  registerTeamSchema,
  reviewTeamSchema,
  teamIdParamSchema,
  tournamentIdParamSchema,
  updateMatchScoreSchema,
  updateTournamentSchema,
  userIdParamSchema,
} from './tournaments.validation.js';

const router = Router();
router.use(authenticate);

/**
 * @openapi
 * /tournaments:
 *   get:
 *     tags: [Tournaments]
 *     summary: List tournaments
 */
router.get('/', validate({ query: listTournamentsQuerySchema }), controller.listTournaments);

router.get('/profile/me', controller.getMyProfile);
router.get('/profile/:userId', validate({ params: userIdParamSchema }), controller.getUserProfile);
router.get(
  '/leaderboard',
  validate({ query: leaderboardQuerySchema }),
  controller.getLeaderboard,
);

router.post(
  '/achievements',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ body: createAchievementSchema }),
  controller.awardAchievement,
);

router.get('/:id', validate({ params: tournamentIdParamSchema }), controller.getTournament);

/**
 * @openapi
 * /tournaments:
 *   post:
 *     tags: [Tournaments]
 *     summary: Create a tournament (Admin or Sports Staff)
 */
router.post(
  '/',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ body: createTournamentSchema }),
  controller.createTournament,
);

router.patch(
  '/:id',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: tournamentIdParamSchema, body: updateTournamentSchema }),
  controller.updateTournament,
);

router.post(
  '/:id/teams',
  validate({ params: tournamentIdParamSchema, body: registerTeamSchema }),
  controller.registerTeam,
);

router.patch(
  '/:id/teams/:teamId/review',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: teamIdParamSchema, body: reviewTeamSchema }),
  controller.reviewTeam,
);

router.post(
  '/:id/fixtures/generate',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: tournamentIdParamSchema }),
  controller.generateFixtures,
);

router.patch(
  '/matches/:matchId',
  requireRole('ADMIN', 'SPORTS_STAFF'),
  validate({ params: matchIdParamSchema, body: updateMatchScoreSchema }),
  controller.updateMatch,
);

export default router;
