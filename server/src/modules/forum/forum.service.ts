import type { Prisma } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  awardReputation,
  getReputationBadge,
  getReputationPointsConfig,
} from '../../utils/reputation.util.js';
import {
  removeStoredFile,
  persistUploadedFile,
  FORUM_IMAGE_POLICY,
} from '../../utils/storage.util.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  CreateForumAnswerInput,
  CreateForumCommentInput,
  CreateForumQuestionInput,
  ListForumQuery,
  ModerateReportInput,
  ReportForumContentInput,
  SuspendForumUserInput,
} from './forum.validation.js';

const BANNED_PROFANITY_TERMS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'slut',
  'whore',
  'dickhead',
  'motherfucker',
];

export function isModeratorRole(role: AuthUser['role']): boolean {
  return role === 'ADMIN' || role === 'MODERATOR';
}

export function isFacultyOrModerator(role: AuthUser['role']): boolean {
  return role === 'TEACHER' || role === 'ADMIN' || role === 'MODERATOR';
}

export function normalizeForumTags(rawTags: string[]): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const tag of rawTags) {
    const clean = tag.trim().toLowerCase().replace(/\s+/g, '-');
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      normalized.push(clean.slice(0, 32));
    }
    if (normalized.length >= 6) break;
  }
  return normalized;
}

export function checkContentSafety(text: string): { safe: boolean; reason?: string } {
  const lower = text.toLowerCase();
  for (const term of BANNED_PROFANITY_TERMS) {
    const regex = new RegExp(`\\b${term}\\b`, 'i');
    if (regex.test(lower)) {
      return { safe: false, reason: 'Content contains prohibited profanity.' };
    }
  }
  if (/(.)\1{12,}/.test(text)) {
    return { safe: false, reason: 'Content appears to contain spam (repeated characters).' };
  }
  const urlMatches = text.match(/https?:\/\//gi);
  if (urlMatches && urlMatches.length > 8) {
    return { safe: false, reason: 'Content contains too many external links.' };
  }
  return { safe: true };
}

export function assertContentSafe(text: string): void {
  const result = checkContentSafety(text);
  if (!result.safe) {
    throw new AppError(result.reason || 'Content failed moderation check', 400, 'CONTENT_REJECTED');
  }
}

export function computeVoteTransition(
  existingValue: number | null,
  incomingValue: 1 | -1,
): { action: 'create' | 'update' | 'delete'; delta: number; resultingVote: number } {
  if (existingValue === null) {
    return { action: 'create', delta: incomingValue, resultingVote: incomingValue };
  }
  if (existingValue === incomingValue) {
    return { action: 'delete', delta: -incomingValue, resultingVote: 0 };
  }
  return { action: 'update', delta: incomingValue - existingValue, resultingVote: incomingValue };
}

export function assertCanVoteOnPost(voterId: string, authorId: string): void {
  if (voterId === authorId) {
    throw new AppError('You cannot vote on your own post', 403, 'SELF_VOTE_FORBIDDEN');
  }
}

export function assertCanAcceptAnswer(user: AuthUser, question: { authorId: string }): void {
  if (question.authorId !== user.id) {
    throw new AppError('Only the question author can accept an answer', 403, 'FORBIDDEN');
  }
}

export function assertCanVerifyAnswer(user: AuthUser): void {
  if (!isFacultyOrModerator(user.role)) {
    throw new AppError('Only faculty members or moderators can verify answers', 403, 'FORBIDDEN');
  }
}

/**
 * Masks anonymous question author identity for everyone except ADMIN and MODERATOR.
 * Never leaks `authorId` in the response payload when `isAnonymous` is true.
 */
export function sanitizeAnonymousQuestion<
  T extends {
    authorId: string;
    isAnonymous: boolean;
    author: { id: string; name: string; role: string; reputationPoints?: number } | null;
  },
>(question: T, viewer: AuthUser) {
  const viewerIsMod = isModeratorRole(viewer.role);
  const isOwner = question.authorId === viewer.id;

  if (question.isAnonymous && !viewerIsMod) {
    return {
      ...question,
      authorId: null as string | null,
      isOwner,
      author: {
        id: null as string | null,
        name: 'Anonymous Student',
        role: null as string | null,
        reputationPoints: null as number | null,
        badge: null,
      },
    };
  }

  return {
    ...question,
    authorId: question.authorId as string | null,
    isOwner,
    author: question.author
      ? {
          ...question.author,
          badge:
            typeof question.author.reputationPoints === 'number'
              ? getReputationBadge(question.author.reputationPoints)
              : null,
        }
      : null,
  };
}

async function assertNotSuspended(userId: string): Promise<void> {
  const active = await prisma.forumSuspension.findFirst({
    where: {
      userId,
      isActive: true,
      expiresAt: { gt: new Date() },
    },
    orderBy: { expiresAt: 'desc' },
  });

  if (active) {
    throw new AppError(
      `Your forum posting privileges are suspended until ${active.expiresAt.toISOString()}. Reason: ${active.reason}`,
      403,
      'FORUM_SUSPENDED',
    );
  }
}

export async function getForumMeta(user: AuthUser) {
  const [departments, courses, followedTags, recentQuestions] = await Promise.all([
    prisma.department.findMany({
      orderBy: { code: 'asc' },
      select: { id: true, code: true, name: true },
    }),
    prisma.course.findMany({
      orderBy: [{ semester: 'asc' }, { code: 'asc' }],
      select: { id: true, code: true, name: true, departmentId: true, semester: true },
    }),
    prisma.forumTagFollow.findMany({
      where: { userId: user.id },
      select: { tag: true },
    }),
    prisma.forumQuestion.findMany({
      where: { isHidden: false },
      select: { tags: true },
      take: 250,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const tagCounts = new Map<string, number>();
  for (const q of recentQuestions) {
    for (const tag of q.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  const popularTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([tag, count]) => ({ tag, count }));

  return {
    departments,
    courses,
    popularTags,
    followedTags: followedTags.map((t) => t.tag),
  };
}

export async function findSimilarQuestions(title: string, viewer: AuthUser) {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 6);

  if (words.length === 0) return [];

  const matches = await prisma.forumQuestion.findMany({
    where: {
      isHidden: false,
      OR: words.map((word) => ({
        title: { contains: word, mode: 'insensitive' },
      })),
    },
    orderBy: [{ voteScore: 'desc' }, { answerCount: 'desc' }],
    take: 5,
    select: {
      id: true,
      title: true,
      voteScore: true,
      answerCount: true,
      acceptedAnswerId: true,
      isAnonymous: true,
      authorId: true,
      createdAt: true,
      author: { select: { id: true, name: true, role: true, reputationPoints: true } },
    },
  });

  return matches.map((m) => sanitizeAnonymousQuestion(m, viewer));
}

export async function listQuestions(query: ListForumQuery, viewer: AuthUser) {
  const where: Prisma.ForumQuestionWhereInput = {};
  if (!(query.includeHidden && isModeratorRole(viewer.role))) {
    where.isHidden = false;
  }
  if (query.courseId) where.courseId = query.courseId;
  if (query.departmentId) where.departmentId = query.departmentId;
  if (query.tag) where.tags = { has: query.tag.toLowerCase() };
  if (query.sort === 'unanswered') where.answerCount = 0;

  if (query.followedOnly) {
    where.follows = { some: { userId: viewer.id } };
  }

  if (query.q) {
    where.OR = [
      { title: { contains: query.q, mode: 'insensitive' } },
      { body: { contains: query.q, mode: 'insensitive' } },
      { tags: { has: query.q.toLowerCase() } },
    ];
  }

  let orderBy: Prisma.ForumQuestionOrderByWithRelationInput[] = [{ createdAt: 'desc' }];
  if (query.sort === 'top') {
    orderBy = [{ voteScore: 'desc' }, { createdAt: 'desc' }];
  } else if (query.sort === 'trending') {
    orderBy = [{ answerCount: 'desc' }, { voteScore: 'desc' }, { updatedAt: 'desc' }];
  } else if (query.sort === 'unanswered') {
    orderBy = [{ createdAt: 'desc' }];
  }

  const skip = (query.page - 1) * query.limit;
  const [total, items] = await Promise.all([
    prisma.forumQuestion.count({ where }),
    prisma.forumQuestion.findMany({
      where,
      orderBy,
      skip,
      take: query.limit,
      include: {
        author: { select: { id: true, name: true, role: true, reputationPoints: true } },
        course: { select: { id: true, code: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        images: { select: { id: true, fileName: true, fileMimeType: true, fileSize: true } },
        votes: { where: { userId: viewer.id }, select: { value: true } },
        follows: { where: { userId: viewer.id }, select: { id: true } },
      },
    }),
  ]);

  const sanitized = items.map((item) => {
    const { votes, follows, ...rest } = item;
    const base = sanitizeAnonymousQuestion(rest, viewer);
    return {
      ...base,
      myVote: votes[0]?.value ?? 0,
      isFollowed: follows.length > 0,
    };
  });

  return {
    items: sanitized,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function createQuestion(
  user: AuthUser,
  input: CreateForumQuestionInput,
  files: Express.Multer.File[] = [],
) {
  await assertNotSuspended(user.id);
  assertContentSafe(`${input.title}\n${input.body}`);

  const tags = normalizeForumTags(input.tags);
  const storedImages = await Promise.all(
    files.slice(0, 4).map((f) => persistUploadedFile(f, FORUM_IMAGE_POLICY)),
  );

  const created = await prisma.forumQuestion.create({
    data: {
      title: input.title,
      body: input.body,
      tags,
      courseId: input.courseId ?? null,
      departmentId: input.departmentId ?? null,
      authorId: user.id,
      isAnonymous: Boolean(input.isAnonymous),
      images: storedImages.length
        ? {
            create: storedImages.map((img) => ({
              fileUrl: img.url,
              fileName: img.name,
              fileMimeType: img.mimeType,
              fileSize: img.size,
            })),
          }
        : undefined,
      follows: {
        create: { userId: user.id },
      },
    },
    include: {
      author: { select: { id: true, name: true, role: true, reputationPoints: true } },
      course: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      images: { select: { id: true, fileName: true, fileMimeType: true, fileSize: true } },
    },
  });

  if (tags.length > 0) {
    const tagFollowers = await prisma.forumTagFollow.findMany({
      where: { tag: { in: tags }, userId: { not: user.id } },
      select: { userId: true },
    });
    const followerIds = tagFollowers.map((f) => f.userId);
    if (followerIds.length > 0) {
      void notify(followerIds, {
        type: 'FORUM',
        title: `New question in #${tags[0]}`,
        body: created.title.slice(0, 140),
        link: `/forum?questionId=${created.id}`,
        metadata: { questionId: created.id },
      }).catch(() => {});
    }
  }

  return sanitizeAnonymousQuestion(created, user);
}

export async function getQuestionById(id: string, viewer: AuthUser) {
  const question = await prisma.forumQuestion.findUnique({
    where: { id },
    include: {
      author: { select: { id: true, name: true, role: true, reputationPoints: true } },
      course: { select: { id: true, code: true, name: true } },
      department: { select: { id: true, code: true, name: true } },
      images: { select: { id: true, fileName: true, fileMimeType: true, fileSize: true } },
      votes: { where: { userId: viewer.id }, select: { value: true } },
      follows: { where: { userId: viewer.id }, select: { id: true } },
      comments: {
        where: isModeratorRole(viewer.role) ? undefined : { isHidden: false },
        orderBy: { createdAt: 'asc' },
        include: {
          author: { select: { id: true, name: true, role: true, reputationPoints: true } },
        },
      },
      answers: {
        where: isModeratorRole(viewer.role) ? undefined : { isHidden: false },
        orderBy: [{ isVerifiedByFaculty: 'desc' }, { voteScore: 'desc' }, { createdAt: 'asc' }],
        include: {
          author: { select: { id: true, name: true, role: true, reputationPoints: true } },
          verifiedBy: { select: { id: true, name: true, role: true } },
          votes: { where: { userId: viewer.id }, select: { value: true } },
          comments: {
            where: isModeratorRole(viewer.role) ? undefined : { isHidden: false },
            orderBy: { createdAt: 'asc' },
            include: {
              author: { select: { id: true, name: true, role: true, reputationPoints: true } },
            },
          },
        },
      },
    },
  });

  if (!question || (question.isHidden && !isModeratorRole(viewer.role))) {
    throw new AppError('Question not found', 404, 'NOT_FOUND');
  }

  void prisma.forumQuestion
    .update({ where: { id }, data: { viewCount: { increment: 1 } } })
    .catch(() => {});

  const { votes, follows, answers, ...rest } = question;
  const sanitized = sanitizeAnonymousQuestion(rest, viewer);

  return {
    ...sanitized,
    myVote: votes[0]?.value ?? 0,
    isFollowed: follows.length > 0,
    answers: answers.map((ans) => {
      const { votes: ansVotes, ...ansRest } = ans;
      return {
        ...ansRest,
        isAccepted: question.acceptedAnswerId === ans.id,
        myVote: ansVotes[0]?.value ?? 0,
        author: {
          ...ans.author,
          badge: getReputationBadge(ans.author.reputationPoints),
        },
      };
    }),
  };
}

export async function getQuestionImage(questionId: string, imageId: string, viewer: AuthUser) {
  const image = await prisma.forumQuestionImage.findFirst({
    where: { id: imageId, questionId },
    include: { question: { select: { isHidden: true } } },
  });
  if (!image || (image.question.isHidden && !isModeratorRole(viewer.role))) {
    throw new AppError('Image not found', 404, 'NOT_FOUND');
  }
  return image;
}

export async function createAnswer(
  questionId: string,
  user: AuthUser,
  input: CreateForumAnswerInput,
) {
  await assertNotSuspended(user.id);
  assertContentSafe(input.body);

  const question = await prisma.forumQuestion.findUnique({
    where: { id: questionId },
    select: { id: true, title: true, authorId: true, isLocked: true, isHidden: true },
  });
  if (!question || question.isHidden) {
    throw new AppError('Question not found', 404, 'NOT_FOUND');
  }
  if (question.isLocked && !isModeratorRole(user.role)) {
    throw new AppError(
      'This thread is locked and cannot receive new answers',
      403,
      'THREAD_LOCKED',
    );
  }

  const answer = await prisma.$transaction(async (tx) => {
    const created = await tx.forumAnswer.create({
      data: {
        questionId,
        authorId: user.id,
        body: input.body,
      },
      include: {
        author: { select: { id: true, name: true, role: true, reputationPoints: true } },
      },
    });
    await tx.forumQuestion.update({
      where: { id: questionId },
      data: { answerCount: { increment: 1 } },
    });
    return created;
  });

  const followers = await prisma.forumQuestionFollow.findMany({
    where: { questionId, userId: { not: user.id } },
    select: { userId: true },
  });
  const recipientIds = followers.map((f) => f.userId);
  if (recipientIds.length > 0) {
    void notify(recipientIds, {
      type: 'FORUM',
      title: 'New answer on a followed question',
      body: `${question.title.slice(0, 100)} received a new answer.`,
      link: `/forum?questionId=${questionId}`,
      metadata: { questionId, answerId: answer.id },
    }).catch(() => {});
  }

  return answer;
}

export async function addComment(
  target: { questionId?: string; answerId?: string },
  user: AuthUser,
  input: CreateForumCommentInput,
) {
  await assertNotSuspended(user.id);
  assertContentSafe(input.body);

  if (target.questionId) {
    const q = await prisma.forumQuestion.findUnique({
      where: { id: target.questionId },
      select: { isLocked: true, isHidden: true },
    });
    if (!q || q.isHidden) throw new AppError('Question not found', 404, 'NOT_FOUND');
    if (q.isLocked && !isModeratorRole(user.role)) {
      throw new AppError('Thread is locked', 403, 'THREAD_LOCKED');
    }
  } else if (target.answerId) {
    const a = await prisma.forumAnswer.findUnique({
      where: { id: target.answerId },
      include: { question: { select: { isLocked: true, isHidden: true } } },
    });
    if (!a || a.isHidden || a.question.isHidden) {
      throw new AppError('Answer not found', 404, 'NOT_FOUND');
    }
    if (a.question.isLocked && !isModeratorRole(user.role)) {
      throw new AppError('Thread is locked', 403, 'THREAD_LOCKED');
    }
  }

  return prisma.forumComment.create({
    data: {
      questionId: target.questionId ?? null,
      answerId: target.answerId ?? null,
      authorId: user.id,
      body: input.body,
    },
    include: {
      author: { select: { id: true, name: true, role: true, reputationPoints: true } },
    },
  });
}

async function assertNoVoteRingAbuse(voterId: string, targetAuthorId: string): Promise<void> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentVotesToSameAuthor = await prisma.forumVote.count({
    where: {
      userId: voterId,
      createdAt: { gte: oneHourAgo },
      OR: [{ question: { authorId: targetAuthorId } }, { answer: { authorId: targetAuthorId } }],
    },
  });
  if (recentVotesToSameAuthor >= 10) {
    throw new AppError(
      'Voting rate limit reached for this author to prevent vote-ring abuse',
      429,
      'VOTE_ABUSE_DETECTED',
    );
  }
}

export async function voteQuestion(questionId: string, user: AuthUser, value: 1 | -1) {
  const question = await prisma.forumQuestion.findUnique({
    where: { id: questionId },
    select: { id: true, authorId: true, isHidden: true },
  });
  if (!question || question.isHidden) {
    throw new AppError('Question not found', 404, 'NOT_FOUND');
  }
  assertCanVoteOnPost(user.id, question.authorId);

  const existing = await prisma.forumVote.findUnique({
    where: { questionId_userId: { questionId, userId: user.id } },
  });
  const transition = computeVoteTransition(existing?.value ?? null, value);

  if (transition.action === 'create' && value === 1) {
    await assertNoVoteRingAbuse(user.id, question.authorId);
  }

  const pts = getReputationPointsConfig().forumUpvote;

  const updated = await prisma.$transaction(async (tx) => {
    if (transition.action === 'create') {
      await tx.forumVote.create({ data: { questionId, userId: user.id, value } });
    } else if (transition.action === 'update') {
      await tx.forumVote.update({
        where: { id: existing!.id },
        data: { value },
      });
    } else if (existing) {
      await tx.forumVote.delete({ where: { id: existing.id } });
    }

    const updatedQ = await tx.forumQuestion.update({
      where: { id: questionId },
      data: { voteScore: { increment: transition.delta } },
      select: { id: true, voteScore: true },
    });

    const repDelta =
      transition.resultingVote === 1 && (existing?.value ?? 0) !== 1
        ? pts
        : (existing?.value ?? 0) === 1 && transition.resultingVote !== 1
          ? -pts
          : 0;

    if (repDelta !== 0) {
      await awardReputation(
        {
          userId: question.authorId,
          sourceType: 'FORUM_QUESTION_UPVOTE',
          sourceId: questionId,
          points: repDelta,
          reason: repDelta > 0 ? 'Question upvoted' : 'Question upvote removed',
        },
        tx,
      );
    }

    return updatedQ;
  });

  return { ...updated, myVote: transition.resultingVote };
}

export async function voteAnswer(answerId: string, user: AuthUser, value: 1 | -1) {
  const answer = await prisma.forumAnswer.findUnique({
    where: { id: answerId },
    select: { id: true, authorId: true, isHidden: true },
  });
  if (!answer || answer.isHidden) {
    throw new AppError('Answer not found', 404, 'NOT_FOUND');
  }
  assertCanVoteOnPost(user.id, answer.authorId);

  const existing = await prisma.forumVote.findUnique({
    where: { answerId_userId: { answerId, userId: user.id } },
  });
  const transition = computeVoteTransition(existing?.value ?? null, value);

  if (transition.action === 'create' && value === 1) {
    await assertNoVoteRingAbuse(user.id, answer.authorId);
  }

  const pts = getReputationPointsConfig().forumUpvote;

  const updated = await prisma.$transaction(async (tx) => {
    if (transition.action === 'create') {
      await tx.forumVote.create({ data: { answerId, userId: user.id, value } });
    } else if (transition.action === 'update') {
      await tx.forumVote.update({
        where: { id: existing!.id },
        data: { value },
      });
    } else if (existing) {
      await tx.forumVote.delete({ where: { id: existing.id } });
    }

    const updatedA = await tx.forumAnswer.update({
      where: { id: answerId },
      data: { voteScore: { increment: transition.delta } },
      select: { id: true, voteScore: true },
    });

    const repDelta =
      transition.resultingVote === 1 && (existing?.value ?? 0) !== 1
        ? pts
        : (existing?.value ?? 0) === 1 && transition.resultingVote !== 1
          ? -pts
          : 0;

    if (repDelta !== 0) {
      await awardReputation(
        {
          userId: answer.authorId,
          sourceType: 'FORUM_ANSWER_UPVOTE',
          sourceId: answerId,
          points: repDelta,
          reason: repDelta > 0 ? 'Answer upvoted' : 'Answer upvote removed',
        },
        tx,
      );
    }

    return updatedA;
  });

  return { ...updated, myVote: transition.resultingVote };
}

export async function acceptAnswer(questionId: string, answerId: string, user: AuthUser) {
  const question = await prisma.forumQuestion.findUnique({
    where: { id: questionId },
    select: { id: true, title: true, authorId: true, acceptedAnswerId: true, isHidden: true },
  });
  if (!question || question.isHidden) {
    throw new AppError('Question not found', 404, 'NOT_FOUND');
  }
  assertCanAcceptAnswer(user, question);

  const answer = await prisma.forumAnswer.findFirst({
    where: { id: answerId, questionId, isHidden: false },
    select: { id: true, authorId: true },
  });
  if (!answer) {
    throw new AppError('Answer not found on this question', 404, 'NOT_FOUND');
  }

  const pts = getReputationPointsConfig().forumAccepted;
  const alreadyAccepted = question.acceptedAnswerId === answerId;

  await prisma.$transaction(async (tx) => {
    await tx.forumQuestion.update({
      where: { id: questionId },
      data: { acceptedAnswerId: alreadyAccepted ? null : answerId },
    });

    if (!alreadyAccepted && answer.authorId !== user.id) {
      await awardReputation(
        {
          userId: answer.authorId,
          sourceType: 'FORUM_ACCEPTED_ANSWER',
          sourceId: answerId,
          points: pts,
          reason: 'Answer marked as accepted',
        },
        tx,
      );
    }
  });

  if (!alreadyAccepted && answer.authorId !== user.id) {
    void notify(answer.authorId, {
      type: 'FORUM',
      title: 'Your answer was accepted!',
      body: `Your answer on "${question.title.slice(0, 90)}" was marked as accepted (+${pts} rep).`,
      link: `/forum?questionId=${questionId}`,
      metadata: { questionId, answerId },
    }).catch(() => {});
  }

  return { acceptedAnswerId: alreadyAccepted ? null : answerId };
}

export async function verifyAnswer(answerId: string, user: AuthUser) {
  assertCanVerifyAnswer(user);

  const answer = await prisma.forumAnswer.findUnique({
    where: { id: answerId },
    select: {
      id: true,
      questionId: true,
      authorId: true,
      isVerifiedByFaculty: true,
      isHidden: true,
    },
  });
  if (!answer || answer.isHidden) {
    throw new AppError('Answer not found', 404, 'NOT_FOUND');
  }

  const nextState = !answer.isVerifiedByFaculty;
  const pts = getReputationPointsConfig().forumVerified;

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.forumAnswer.update({
      where: { id: answerId },
      data: {
        isVerifiedByFaculty: nextState,
        verifiedById: nextState ? user.id : null,
        verifiedAt: nextState ? new Date() : null,
      },
      select: { id: true, isVerifiedByFaculty: true, verifiedAt: true },
    });

    if (nextState && answer.authorId !== user.id) {
      await awardReputation(
        {
          userId: answer.authorId,
          sourceType: 'FORUM_VERIFIED_ANSWER',
          sourceId: answerId,
          points: pts,
          reason: 'Answer verified by faculty',
        },
        tx,
      );
    }

    return res;
  });

  return updated;
}

export async function toggleFollowQuestion(questionId: string, user: AuthUser) {
  const existing = await prisma.forumQuestionFollow.findUnique({
    where: { questionId_userId: { questionId, userId: user.id } },
  });
  if (existing) {
    await prisma.forumQuestionFollow.delete({ where: { id: existing.id } });
    return { followed: false };
  }
  await prisma.forumQuestionFollow.create({ data: { questionId, userId: user.id } });
  return { followed: true };
}

export async function toggleFollowTag(tag: string, user: AuthUser) {
  const clean = tag.trim().toLowerCase();
  const existing = await prisma.forumTagFollow.findUnique({
    where: { tag_userId: { tag: clean, userId: user.id } },
  });
  if (existing) {
    await prisma.forumTagFollow.delete({ where: { id: existing.id } });
    return { tag: clean, followed: false };
  }
  await prisma.forumTagFollow.create({ data: { tag: clean, userId: user.id } });
  return { tag: clean, followed: true };
}

export async function reportContent(user: AuthUser, input: ReportForumContentInput) {
  if (!input.questionId && !input.answerId) {
    throw new AppError('Must specify either questionId or answerId', 400, 'VALIDATION_ERROR');
  }
  return prisma.forumReport.create({
    data: {
      questionId: input.questionId ?? null,
      answerId: input.answerId ?? null,
      reporterId: user.id,
      reason: input.reason,
      details: input.details ?? null,
    },
  });
}

export async function listModerationReports(user: AuthUser) {
  if (!isModeratorRole(user.role)) {
    throw new AppError('Moderator or Admin access required', 403, 'FORBIDDEN');
  }

  const [reports, logs, suspensions] = await Promise.all([
    prisma.forumReport.findMany({
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 100,
      include: {
        reporter: { select: { id: true, name: true, role: true } },
        question: {
          select: {
            id: true,
            title: true,
            isHidden: true,
            isLocked: true,
            authorId: true,
            author: { select: { id: true, name: true } },
          },
        },
        answer: {
          select: {
            id: true,
            body: true,
            isHidden: true,
            questionId: true,
            authorId: true,
            author: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.forumModerationLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { actor: { select: { id: true, name: true, role: true } } },
    }),
    prisma.forumSuspension.findMany({
      where: { isActive: true, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true, email: true } },
        bannedBy: { select: { id: true, name: true } },
      },
    }),
  ]);

  return { reports, logs, suspensions };
}

export async function moderateReport(reportId: string, user: AuthUser, input: ModerateReportInput) {
  if (!isModeratorRole(user.role)) {
    throw new AppError('Moderator or Admin access required', 403, 'FORBIDDEN');
  }

  const report = await prisma.forumReport.findUnique({ where: { id: reportId } });
  if (!report) {
    throw new AppError('Report not found', 404, 'NOT_FOUND');
  }

  await prisma.$transaction(async (tx) => {
    if (report.questionId) {
      if (input.action === 'HIDE') {
        await tx.forumQuestion.update({
          where: { id: report.questionId },
          data: { isHidden: true },
        });
      } else if (input.action === 'RESTORE') {
        await tx.forumQuestion.update({
          where: { id: report.questionId },
          data: { isHidden: false },
        });
      } else if (input.action === 'DELETE') {
        const imgs = await tx.forumQuestionImage.findMany({
          where: { questionId: report.questionId },
          select: { fileUrl: true },
        });
        await tx.forumQuestion.delete({ where: { id: report.questionId } });
        for (const img of imgs) {
          void removeStoredFile(img.fileUrl);
        }
      }
    } else if (report.answerId) {
      if (input.action === 'HIDE') {
        await tx.forumAnswer.update({
          where: { id: report.answerId },
          data: { isHidden: true },
        });
      } else if (input.action === 'RESTORE') {
        await tx.forumAnswer.update({
          where: { id: report.answerId },
          data: { isHidden: false },
        });
      } else if (input.action === 'DELETE') {
        await tx.forumAnswer.delete({ where: { id: report.answerId } });
      }
    }

    if (input.action !== 'DELETE') {
      const nextStatus =
        input.action === 'HIDE' ? 'HIDDEN' : input.action === 'RESTORE' ? 'RESTORED' : 'DISMISSED';
      await tx.forumReport.update({
        where: { id: reportId },
        data: { status: nextStatus, reviewedById: user.id, reviewedAt: new Date() },
      });
    }

    const logAction =
      input.action === 'DISMISS'
        ? 'DISMISS_REPORT'
        : report.questionId
          ? (`${input.action}_QUESTION` as const)
          : (`${input.action}_ANSWER` as const);

    await tx.forumModerationLog.create({
      data: {
        actorId: user.id,
        action: logAction,
        targetType: report.questionId ? 'QUESTION' : 'ANSWER',
        targetId: report.questionId ?? report.answerId ?? reportId,
        reason: input.reason ?? report.reason,
      },
    });
  });

  return { reportId, action: input.action };
}

export async function toggleLockQuestion(
  questionId: string,
  user: AuthUser,
  isLocked: boolean,
  reason?: string,
) {
  if (!isModeratorRole(user.role)) {
    throw new AppError('Moderator or Admin access required', 403, 'FORBIDDEN');
  }

  const updated = await prisma.forumQuestion.update({
    where: { id: questionId },
    data: { isLocked },
    select: { id: true, isLocked: true },
  });

  await prisma.forumModerationLog.create({
    data: {
      actorId: user.id,
      action: isLocked ? 'LOCK_QUESTION' : 'UNLOCK_QUESTION',
      targetType: 'QUESTION',
      targetId: questionId,
      reason: reason ?? null,
    },
  });

  return updated;
}

export async function suspendForumUser(
  targetUserId: string,
  actor: AuthUser,
  input: SuspendForumUserInput,
) {
  if (!isModeratorRole(actor.role)) {
    throw new AppError('Moderator or Admin access required', 403, 'FORBIDDEN');
  }
  if (targetUserId === actor.id) {
    throw new AppError('You cannot suspend yourself', 400, 'BAD_REQUEST');
  }

  const expiresAt = new Date(Date.now() + input.durationHours * 60 * 60 * 1000);

  const suspension = await prisma.$transaction(async (tx) => {
    const created = await tx.forumSuspension.create({
      data: {
        userId: targetUserId,
        reason: input.reason,
        expiresAt,
        bannedById: actor.id,
      },
    });

    await tx.forumModerationLog.create({
      data: {
        actorId: actor.id,
        action: 'SUSPEND_USER',
        targetType: 'USER',
        targetId: targetUserId,
        reason: input.reason,
        metadata: { durationHours: input.durationHours, expiresAt: expiresAt.toISOString() },
      },
    });

    return created;
  });

  return suspension;
}

export async function unsuspendForumUser(targetUserId: string, actor: AuthUser) {
  if (!isModeratorRole(actor.role)) {
    throw new AppError('Moderator or Admin access required', 403, 'FORBIDDEN');
  }

  await prisma.$transaction(async (tx) => {
    await tx.forumSuspension.updateMany({
      where: { userId: targetUserId, isActive: true },
      data: { isActive: false },
    });

    await tx.forumModerationLog.create({
      data: {
        actorId: actor.id,
        action: 'UNSUSPEND_USER',
        targetType: 'USER',
        targetId: targetUserId,
      },
    });
  });

  return { userId: targetUserId, suspended: false };
}

export async function getReputationSummary(user: AuthUser) {
  const [me, events, leaderboard] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, name: true, reputationPoints: true },
    }),
    prisma.reputationEvent.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
    prisma.user.findMany({
      where: { isActive: true, reputationPoints: { gt: 0 } },
      orderBy: { reputationPoints: 'desc' },
      take: 10,
      select: {
        id: true,
        name: true,
        role: true,
        reputationPoints: true,
        department: { select: { code: true } },
      },
    }),
  ]);

  const points = me?.reputationPoints ?? 0;

  return {
    points,
    badge: getReputationBadge(points),
    recentEvents: events,
    leaderboard: leaderboard.map((u) => ({
      ...u,
      badge: getReputationBadge(u.reputationPoints),
    })),
  };
}
