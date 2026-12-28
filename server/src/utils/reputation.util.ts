import type { Prisma, ReputationSourceType } from '@prisma/client';
import { prisma } from '../config/db.js';

export interface ReputationBadge {
  level: string;
  minPoints: number;
  color: string;
}

const REPUTATION_LEVELS: readonly ReputationBadge[] = [
  { level: 'Campus Legend', minPoints: 1000, color: 'amber' },
  { level: 'Scholar', minPoints: 400, color: 'purple' },
  { level: 'Mentor', minPoints: 150, color: 'indigo' },
  { level: 'Contributor', minPoints: 50, color: 'emerald' },
  { level: 'Newcomer', minPoints: 0, color: 'slate' },
];

export function getReputationPointsConfig() {
  return {
    forumUpvote: Number(process.env.REP_FORUM_UPVOTE) || 5,
    forumAccepted: Number(process.env.REP_FORUM_ACCEPTED) || 15,
    forumVerified: Number(process.env.REP_FORUM_VERIFIED) || 20,
    noteUpload: Number(process.env.REP_NOTE_UPLOAD) || 10,
    noteVerified: Number(process.env.REP_NOTE_VERIFIED) || 20,
    noteFiveStar: Number(process.env.REP_NOTE_FIVE_STAR) || 5,
  };
}

export function getReputationBadge(points: number): ReputationBadge {
  const safePoints = Math.max(0, points);
  return (
    REPUTATION_LEVELS.find((tier) => safePoints >= tier.minPoints) ??
    REPUTATION_LEVELS[REPUTATION_LEVELS.length - 1]
  );
}

/**
 * Records a reputation event and updates the user's reputationPoints atomically.
 * Accepts an optional Prisma transaction client so callers can compose transactions.
 */
export async function awardReputation(
  params: {
    userId: string;
    sourceType: ReputationSourceType;
    sourceId: string;
    points: number;
    reason: string;
  },
  tx?: Prisma.TransactionClient,
): Promise<void> {
  if (params.points === 0) return;

  const client = tx ?? prisma;

  await client.reputationEvent.create({
    data: {
      userId: params.userId,
      sourceType: params.sourceType,
      sourceId: params.sourceId,
      points: params.points,
      reason: params.reason,
    },
  });

  await client.user.update({
    where: { id: params.userId },
    data: {
      reputationPoints: { increment: params.points },
    },
  });
}
