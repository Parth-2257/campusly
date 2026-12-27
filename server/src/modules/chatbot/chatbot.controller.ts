import type { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as chatbotService from './chatbot.service.js';
import type { FaqQueryInput } from './chatbot.validation.js';

export async function listConversations(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await chatbotService.listConversations(req.user!.id);
    sendSuccess(res, { data: items });
  } catch (err) {
    next(err);
  }
}

export async function getConversation(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await chatbotService.getConversation(req.user!.id, req.params.id);
    sendSuccess(res, { data: item });
  } catch (err) {
    next(err);
  }
}

export async function createConversation(req: Request, res: Response, next: NextFunction) {
  try {
    const title = (req.body as { title?: string } | undefined)?.title;
    const item = await chatbotService.createConversation(req.user!.id, title);
    sendSuccess(res, { statusCode: 201, message: 'Conversation created', data: item });
  } catch (err) {
    next(err);
  }
}

export async function deleteConversation(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await chatbotService.deleteConversation(req.user!.id, req.params.id);
    sendSuccess(res, { message: 'Conversation deleted', data: result });
  } catch (err) {
    next(err);
  }
}

export async function clearAllConversations(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await chatbotService.deleteAllConversations(req.user!.id);
    sendSuccess(res, { message: 'Chat history cleared', data: result });
  } catch (err) {
    next(err);
  }
}

export async function sendMessage(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await chatbotService.sendMessage(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, data: result });
  } catch (err) {
    next(err);
  }
}

export async function submitFeedback(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await chatbotService.submitMessageFeedback(
      req.user!.id,
      req.params.messageId,
      req.body,
    );
    sendSuccess(res, { message: 'Feedback saved', data: result });
  } catch (err) {
    next(err);
  }
}

export async function listFaqs(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await chatbotService.listFaqs(
      req.query as unknown as FaqQueryInput,
      req.user!.role === 'ADMIN',
    );
    sendSuccess(res, { data: items });
  } catch (err) {
    next(err);
  }
}

export async function createFaq(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await chatbotService.createFaq(req.user!.id, req.body);
    sendSuccess(res, { statusCode: 201, message: 'FAQ created', data: item });
  } catch (err) {
    next(err);
  }
}

export async function updateFaq(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await chatbotService.updateFaq(req.user!.id, req.params.id, req.body);
    sendSuccess(res, { message: 'FAQ updated', data: item });
  } catch (err) {
    next(err);
  }
}

export async function deleteFaq(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await chatbotService.deleteFaq(req.params.id);
    sendSuccess(res, { message: 'FAQ deleted', data: result });
  } catch (err) {
    next(err);
  }
}
