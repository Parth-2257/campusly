import { DoubtStatus, type Prisma } from '@prisma/client';
import { prisma } from '../../config/db.js';
import { emitUserNotification } from '../../config/socket.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  DOUBT_IMAGE_POLICY,
  persistUploadedFile,
  removeStoredFile,
  type StoredFileMeta,
} from '../../utils/storage.util.js';
import type {
  CreateAnswerInput,
  CreateCommentInput,
  CreateQuestionInput,
  ListQuestionsQuery,
} from './doubts.validation.js';

export function normalizeDoubtTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const clean = raw.trim().toLowerCase().slice(0, 30);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      result.push(clean);
    }
    if (result.length >= 10) break;
  }
  return result;
}

export function computeVoteTransition(
  existingValue: number | null,
  nextValue: 1 | -1,
): { action: 'create' | 'update' | 'delete'; delta: number; resultingVote: number } {
  if (existingValue === null) {
    return { action: 'create', delta: nextValue, resultingVote: nextValue };
  }
  if (existingValue === nextValue) {
    return { action: 'delete', delta: -existingValue, resultingVote: 0 };
  }
  return { action: 'update', delta: nextValue - existingValue, resultingVote: nextValue };
}

export function assertCanMarkBestAnswer(user: AuthUser, question: { authorId: string }): void {
  if (question.authorId === user.id) return;
  throw new AppError(
    'Only the question owner can mark the best answer',
    403,
    'BEST_ANSWER_FORBIDDEN',
  );
}

export function assertCanVerifyAnswer(user: AuthUser): void {
  if (user.role === 'TEACHER' || user.role === 'ADMIN') return;
  throw new AppError('Only teachers or admins can verify answers', 403, 'VERIFY_ANSWER_FORBIDDEN');
}

interface RawComment {
  id: string;
  questionId: string | null;
  answerId: string | null;
  parentId: string | null;
  authorId: string;
  content: string;
  createdAt: Date;
  updatedAt: Date;
  author: { id: string; name: string; role: string };
}

export interface ThreadedComment extends RawComment {
  replies: ThreadedComment[];
}

function buildCommentTree(comments: RawComment[]): ThreadedComment[] {
  const byId = new Map<string, ThreadedComment>();
  const roots: ThreadedComment[] = [];

  for (const comment of comments) {
    byId.set(comment.id, { ...comment, replies: [] });
  }

  for (const comment of comments) {
    const node = byId.get(comment.id)!;
    if (comment.parentId && byId.has(comment.parentId)) {
      byId.get(comment.parentId)!.replies.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

export async function getDoubtsMeta() {
  const [courses, tagRows] = await Promise.all([
    prisma.course.findMany({
      include: { department: { select: { id: true, code: true, name: true } } },
      orderBy: { code: 'asc' },
    }),
    prisma.doubtQuestion.findMany({
      select: { tags: true },
      take: 200,
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const counts = new Map<string, number>();
  for (const row of tagRows) {
    for (const tag of row.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }

  const tags = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25)
    .map(([name]) => name);

  return { courses, tags };
}

export async function listQuestions(user: AuthUser, query: ListQuestionsQuery) {
  const where: Prisma.DoubtQuestionWhereInput = {};

  if (query.courseId) where.courseId = query.courseId;
  if (query.tag) where.tags = { has: query.tag.trim().toLowerCase() };
  if (query.filter === 'unanswered') where.answerCount = 0;
  if (query.filter === 'solved') where.status = DoubtStatus.SOLVED;
  if (query.search) {
    where.OR = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const orderBy: Prisma.DoubtQuestionOrderByWithRelationInput[] =
    query.sort === 'most_voted'
      ? [{ voteScore: 'desc' }, { createdAt: 'desc' }]
      : [{ createdAt: 'desc' }];

  const skip = (query.page - 1) * query.limit;

  const [total, items] = await Promise.all([
    prisma.doubtQuestion.count({ where }),
    prisma.doubtQuestion.findMany({
      where,
      orderBy,
      skip,
      take: query.limit,
      include: {
        course: { select: { id: true, code: true, name: true } },
        author: { select: { id: true, name: true, role: true } },
        votes: { where: { userId: user.id }, select: { value: true } },
      },
    }),
  ]);

  return {
    items: items.map((q) => ({
      id: q.id,
      title: q.title,
      description: q.description,
      courseId: q.courseId,
      authorId: q.authorId,
      tags: q.tags,
      hasImage: Boolean(q.imageUrl),
      imageName: q.imageName,
      voteScore: q.voteScore,
      answerCount: q.answerCount,
      bestAnswerId: q.bestAnswerId,
      status: q.status,
      createdAt: q.createdAt,
      updatedAt: q.updatedAt,
      course: q.course,
      author: q.author,
      myVote: q.votes[0]?.value ?? 0,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getQuestionDetail(user: AuthUser, id: string) {
  const question = await prisma.doubtQuestion.findUnique({
    where: { id },
    include: {
      course: { select: { id: true, code: true, name: true } },
      author: { select: { id: true, name: true, role: true } },
      votes: { where: { userId: user.id }, select: { value: true } },
      comments: {
        include: { author: { select: { id: true, name: true, role: true } } },
        orderBy: { createdAt: 'asc' },
      },
      answers: {
        include: {
          author: { select: { id: true, name: true, role: true } },
          verifiedBy: { select: { id: true, name: true, role: true } },
          votes: { where: { userId: user.id }, select: { value: true } },
          comments: {
            include: { author: { select: { id: true, name: true, role: true } } },
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: [{ isVerified: 'desc' }, { voteScore: 'desc' }, { createdAt: 'asc' }],
      },
    },
  });

  if (!question) {
    throw new AppError('Question not found', 404, 'NOT_FOUND');
  }

  return {
    id: question.id,
    title: question.title,
    description: question.description,
    courseId: question.courseId,
    authorId: question.authorId,
    tags: question.tags,
    hasImage: Boolean(question.imageUrl),
    imageName: question.imageName,
    voteScore: question.voteScore,
    answerCount: question.answerCount,
    bestAnswerId: question.bestAnswerId,
    status: question.status,
    createdAt: question.createdAt,
    updatedAt: question.updatedAt,
    course: question.course,
    author: question.author,
    myVote: question.votes[0]?.value ?? 0,
    isOwner: question.authorId === user.id,
    comments: buildCommentTree(question.comments),
    answers: question.answers
      .map((a) => ({
        id: a.id,
        questionId: a.questionId,
        authorId: a.authorId,
        content: a.content,
        voteScore: a.voteScore,
        isVerified: a.isVerified,
        verifiedBy: a.verifiedBy,
        verifiedAt: a.verifiedAt,
        isBestAnswer: question.bestAnswerId === a.id,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
        author: a.author,
        myVote: a.votes[0]?.value ?? 0,
        comments: buildCommentTree(a.comments),
      }))
      .sort((a, b) => Number(b.isBestAnswer) - Number(a.isBestAnswer)),
  };
}

export async function createQuestion(
  user: AuthUser,
  input: CreateQuestionInput,
  file?: Express.Multer.File,
) {
  const course = await prisma.course.findUnique({
    where: { id: input.courseId },
    select: { id: true },
  });
  if (!course) {
    throw new AppError('Course not found', 404, 'COURSE_NOT_FOUND');
  }

  let stored: StoredFileMeta | null = null;
  if (file) {
    stored = await persistUploadedFile(file, DOUBT_IMAGE_POLICY);
  }

  const question = await prisma.doubtQuestion.create({
    data: {
      title: input.title,
      description: input.description,
      courseId: input.courseId,
      authorId: user.id,
      tags: normalizeDoubtTags(input.tags),
      imageUrl: stored?.url ?? null,
      imageName: stored?.name ?? null,
      imageMimeType: stored?.mimeType ?? null,
      imageSize: stored?.size ?? null,
    },
    include: {
      course: { select: { id: true, code: true, name: true } },
      author: { select: { id: true, name: true, role: true } },
    },
  });

  return {
    ...question,
    hasImage: Boolean(question.imageUrl),
    myVote: 0,
  };
}

export async function deleteQuestion(user: AuthUser, id: string) {
  const question = await prisma.doubtQuestion.findUnique({ where: { id } });
  if (!question) {
    throw new AppError('Question not found', 404, 'NOT_FOUND');
  }
  if (question.authorId !== user.id && user.role !== 'TEACHER' && user.role !== 'ADMIN') {
    throw new AppError(
      'You do not have permission to delete this question',
      403,
      'QUESTION_DELETE_DENIED',
    );
  }

  await prisma.doubtQuestion.delete({ where: { id } });
  await removeStoredFile(question.imageUrl);
  return { id };
}

export async function getQuestionImageMeta(id: string) {
  const question = await prisma.doubtQuestion.findUnique({
    where: { id },
    select: { imageUrl: true, imageName: true, imageMimeType: true },
  });
  if (!question || !question.imageUrl || !question.imageName) {
    throw new AppError('Question image not found', 404, 'FILE_NOT_FOUND');
  }
  return {
    url: question.imageUrl,
    name: question.imageName,
    mimeType: question.imageMimeType ?? 'image/png',
    inline: true,
  };
}

export async function postAnswer(user: AuthUser, questionId: string, input: CreateAnswerInput) {
  const question = await prisma.doubtQuestion.findUnique({
    where: { id: questionId },
    select: { id: true, title: true, authorId: true },
  });
  if (!question) {
    throw new AppError('Question not found', 404, 'NOT_FOUND');
  }

  const answer = await prisma.$transaction(async (tx) => {
    const created = await tx.doubtAnswer.create({
      data: {
        questionId,
        authorId: user.id,
        content: input.content,
      },
      include: {
        author: { select: { id: true, name: true, role: true } },
      },
    });

    await tx.doubtQuestion.update({
      where: { id: questionId },
      data: { answerCount: { increment: 1 } },
    });

    return created;
  });

  if (question.authorId !== user.id) {
    emitUserNotification(question.authorId, 'doubt:answer:created', {
      questionId: question.id,
      questionTitle: question.title,
      answerId: answer.id,
      answeredBy: answer.author.name,
      preview: answer.content.slice(0, 120),
      createdAt: answer.createdAt,
    });
  }

  return answer;
}

export async function addQuestionComment(
  user: AuthUser,
  questionId: string,
  input: CreateCommentInput,
) {
  const question = await prisma.doubtQuestion.findUnique({
    where: { id: questionId },
    select: { id: true },
  });
  if (!question) {
    throw new AppError('Question not found', 404, 'NOT_FOUND');
  }

  if (input.parentId) {
    const parent = await prisma.doubtComment.findFirst({
      where: { id: input.parentId, questionId },
      select: { id: true },
    });
    if (!parent) {
      throw new AppError('Parent comment not found', 404, 'NOT_FOUND');
    }
  }

  return prisma.doubtComment.create({
    data: {
      questionId,
      parentId: input.parentId ?? null,
      authorId: user.id,
      content: input.content,
    },
    include: { author: { select: { id: true, name: true, role: true } } },
  });
}

export async function addAnswerComment(
  user: AuthUser,
  answerId: string,
  input: CreateCommentInput,
) {
  const answer = await prisma.doubtAnswer.findUnique({
    where: { id: answerId },
    select: { id: true },
  });
  if (!answer) {
    throw new AppError('Answer not found', 404, 'NOT_FOUND');
  }

  if (input.parentId) {
    const parent = await prisma.doubtComment.findFirst({
      where: { id: input.parentId, answerId },
      select: { id: true },
    });
    if (!parent) {
      throw new AppError('Parent comment not found', 404, 'NOT_FOUND');
    }
  }

  return prisma.doubtComment.create({
    data: {
      answerId,
      parentId: input.parentId ?? null,
      authorId: user.id,
      content: input.content,
    },
    include: { author: { select: { id: true, name: true, role: true } } },
  });
}

export async function voteQuestion(user: AuthUser, questionId: string, value: 1 | -1) {
  const question = await prisma.doubtQuestion.findUnique({
    where: { id: questionId },
    select: { id: true, voteScore: true },
  });
  if (!question) {
    throw new AppError('Question not found', 404, 'NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.doubtQuestionVote.findUnique({
      where: { questionId_userId: { questionId, userId: user.id } },
    });

    const transition = computeVoteTransition(existing?.value ?? null, value);

    if (transition.action === 'create') {
      await tx.doubtQuestionVote.create({ data: { questionId, userId: user.id, value } });
    } else if (transition.action === 'delete') {
      await tx.doubtQuestionVote.delete({
        where: { questionId_userId: { questionId, userId: user.id } },
      });
    } else {
      await tx.doubtQuestionVote.update({
        where: { questionId_userId: { questionId, userId: user.id } },
        data: { value },
      });
    }

    const updated = await tx.doubtQuestion.update({
      where: { id: questionId },
      data: { voteScore: { increment: transition.delta } },
      select: { id: true, voteScore: true },
    });

    return { ...updated, myVote: transition.resultingVote };
  });
}

export async function voteAnswer(user: AuthUser, answerId: string, value: 1 | -1) {
  const answer = await prisma.doubtAnswer.findUnique({
    where: { id: answerId },
    select: { id: true, voteScore: true },
  });
  if (!answer) {
    throw new AppError('Answer not found', 404, 'NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.doubtAnswerVote.findUnique({
      where: { answerId_userId: { answerId, userId: user.id } },
    });

    const transition = computeVoteTransition(existing?.value ?? null, value);

    if (transition.action === 'create') {
      await tx.doubtAnswerVote.create({ data: { answerId, userId: user.id, value } });
    } else if (transition.action === 'delete') {
      await tx.doubtAnswerVote.delete({
        where: { answerId_userId: { answerId, userId: user.id } },
      });
    } else {
      await tx.doubtAnswerVote.update({
        where: { answerId_userId: { answerId, userId: user.id } },
        data: { value },
      });
    }

    const updated = await tx.doubtAnswer.update({
      where: { id: answerId },
      data: { voteScore: { increment: transition.delta } },
      select: { id: true, voteScore: true },
    });

    return { ...updated, myVote: transition.resultingVote };
  });
}

export async function markBestAnswer(user: AuthUser, questionId: string, answerId: string) {
  const question = await prisma.doubtQuestion.findUnique({
    where: { id: questionId },
    select: { id: true, authorId: true, bestAnswerId: true },
  });
  if (!question) {
    throw new AppError('Question not found', 404, 'NOT_FOUND');
  }

  assertCanMarkBestAnswer(user, question);

  const answer = await prisma.doubtAnswer.findFirst({
    where: { id: answerId, questionId },
    select: { id: true },
  });
  if (!answer) {
    throw new AppError('Answer not found for this question', 404, 'NOT_FOUND');
  }

  const nextBestId = question.bestAnswerId === answerId ? null : answerId;
  const nextStatus = nextBestId ? DoubtStatus.SOLVED : DoubtStatus.OPEN;

  return prisma.doubtQuestion.update({
    where: { id: questionId },
    data: { bestAnswerId: nextBestId, status: nextStatus },
    select: { id: true, bestAnswerId: true, status: true },
  });
}

export async function toggleVerifyAnswer(user: AuthUser, answerId: string) {
  assertCanVerifyAnswer(user);

  const answer = await prisma.doubtAnswer.findUnique({
    where: { id: answerId },
    select: { id: true, isVerified: true },
  });
  if (!answer) {
    throw new AppError('Answer not found', 404, 'NOT_FOUND');
  }

  const nextVerified = !answer.isVerified;
  return prisma.doubtAnswer.update({
    where: { id: answerId },
    data: {
      isVerified: nextVerified,
      verifiedById: nextVerified ? user.id : null,
      verifiedAt: nextVerified ? new Date() : null,
    },
    include: { verifiedBy: { select: { id: true, name: true, role: true } } },
  });
}
