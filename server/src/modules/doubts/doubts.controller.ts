import type { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as doubtsService from './doubts.service.js';
import type {
  CreateAnswerInput,
  CreateCommentInput,
  CreateQuestionInput,
  ListQuestionsQuery,
  VoteInput,
} from './doubts.validation.js';

export async function getMeta(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await doubtsService.getDoubtsMeta();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await doubtsService.listQuestions(
      req.user!,
      req.query as unknown as ListQuestionsQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getOne(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await doubtsService.getQuestionDetail(req.user!, req.params.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await doubtsService.createQuestion(
      req.user!,
      req.body as CreateQuestionInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Question posted', data });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await doubtsService.deleteQuestion(req.user!, req.params.id);
    sendSuccess(res, { message: 'Question deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function getImage(req: Request, res: Response, next: NextFunction) {
  try {
    const meta = await doubtsService.getQuestionImageMeta(req.params.id);
    await sendStoredFile(res, meta);
  } catch (err) {
    next(err);
  }
}

export async function createAnswer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await doubtsService.postAnswer(
      req.user!,
      req.params.id,
      req.body as CreateAnswerInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Answer posted', data });
  } catch (err) {
    next(err);
  }
}

export async function commentOnQuestion(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await doubtsService.addQuestionComment(
      req.user!,
      req.params.id,
      req.body as CreateCommentInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Comment added', data });
  } catch (err) {
    next(err);
  }
}

export async function commentOnAnswer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await doubtsService.addAnswerComment(
      req.user!,
      req.params.answerId,
      req.body as CreateCommentInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Comment added', data });
  } catch (err) {
    next(err);
  }
}

export async function voteQuestion(req: Request, res: Response, next: NextFunction) {
  try {
    const { value } = req.body as VoteInput;
    const data = await doubtsService.voteQuestion(req.user!, req.params.id, value);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function voteAnswer(req: Request, res: Response, next: NextFunction) {
  try {
    const { value } = req.body as VoteInput;
    const data = await doubtsService.voteAnswer(req.user!, req.params.answerId, value);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function markBestAnswer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await doubtsService.markBestAnswer(req.user!, req.params.id, req.params.answerId);
    sendSuccess(res, { message: 'Best answer updated', data });
  } catch (err) {
    next(err);
  }
}

export async function verifyAnswer(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await doubtsService.toggleVerifyAnswer(req.user!, req.params.answerId);
    sendSuccess(res, {
      message: data.isVerified ? 'Answer verified' : 'Verification removed',
      data,
    });
  } catch (err) {
    next(err);
  }
}
