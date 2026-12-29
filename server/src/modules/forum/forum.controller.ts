import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as forumService from './forum.service.js';
import type {
  CreateForumAnswerInput,
  CreateForumCommentInput,
  CreateForumQuestionInput,
  ListForumQuery,
  ModerateReportInput,
  ReportForumContentInput,
  SuspendForumUserInput,
} from './forum.validation.js';

export async function getMeta(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.getForumMeta(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getSimilar(req: Request, res: Response, next: NextFunction) {
  try {
    const title = String(req.query.title ?? '');
    const data = await forumService.findSimilarQuestions(title, req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getReputation(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.getReputationSummary(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.listQuestions(
      req.query as unknown as ListForumQuery,
      req.user!,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const files = Array.isArray(req.files) ? req.files : [];
    const data = await forumService.createQuestion(
      req.user!,
      req.body as CreateForumQuestionInput,
      files,
    );
    sendSuccess(res, { statusCode: 201, message: 'Question posted', data });
  } catch (err) {
    next(err);
  }
}

export async function getOne(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.getQuestionById(req.params.id, req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getImage(req: Request, res: Response, next: NextFunction) {
  try {
    const image = await forumService.getQuestionImage(req.params.id, req.params.imageId, req.user!);
    await sendStoredFile(res, {
      url: image.fileUrl,
      name: image.fileName,
      mimeType: image.fileMimeType,
      inline: true,
    });
  } catch (err) {
    next(err);
  }
}

export async function createAnswer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.createAnswer(
      req.params.id,
      req.user!,
      req.body as CreateForumAnswerInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Answer posted', data });
  } catch (err) {
    next(err);
  }
}

export async function commentQuestion(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.addComment(
      { questionId: req.params.id },
      req.user!,
      req.body as CreateForumCommentInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Comment added', data });
  } catch (err) {
    next(err);
  }
}

export async function commentAnswer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.addComment(
      { answerId: req.params.answerId },
      req.user!,
      req.body as CreateForumCommentInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Comment added', data });
  } catch (err) {
    next(err);
  }
}

export async function voteQuestion(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.voteQuestion(
      req.params.id,
      req.user!,
      (req.body as { value: 1 | -1 }).value,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function voteAnswer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.voteAnswer(
      req.params.answerId,
      req.user!,
      (req.body as { value: 1 | -1 }).value,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function acceptAnswer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.acceptAnswer(req.params.id, req.params.answerId, req.user!);
    sendSuccess(res, { message: 'Accepted answer updated', data });
  } catch (err) {
    next(err);
  }
}

export async function verifyAnswer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.verifyAnswer(req.params.answerId, req.user!);
    sendSuccess(res, { message: 'Faculty verification updated', data });
  } catch (err) {
    next(err);
  }
}

export async function toggleFollowQuestion(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.toggleFollowQuestion(req.params.id, req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function toggleFollowTag(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.toggleFollowTag((req.body as { tag: string }).tag, req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function reportContent(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.reportContent(req.user!, req.body as ReportForumContentInput);
    sendSuccess(res, { statusCode: 201, message: 'Report submitted', data });
  } catch (err) {
    next(err);
  }
}

export async function listModeration(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.listModerationReports(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function moderateReport(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.moderateReport(
      req.params.reportId,
      req.user!,
      req.body as ModerateReportInput,
    );
    sendSuccess(res, { message: 'Moderation action applied', data });
  } catch (err) {
    next(err);
  }
}

export async function toggleLock(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as { isLocked: boolean; reason?: string };
    const data = await forumService.toggleLockQuestion(
      req.params.id,
      req.user!,
      body.isLocked,
      body.reason,
    );
    sendSuccess(res, { message: 'Thread lock status updated', data });
  } catch (err) {
    next(err);
  }
}

export async function suspendUser(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.suspendForumUser(
      req.params.userId,
      req.user!,
      req.body as SuspendForumUserInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'User suspended from forum', data });
  } catch (err) {
    next(err);
  }
}

export async function unsuspendUser(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await forumService.unsuspendForumUser(req.params.userId, req.user!);
    sendSuccess(res, { message: 'User suspension lifted', data });
  } catch (err) {
    next(err);
  }
}
