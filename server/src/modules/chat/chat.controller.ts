import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../utils/AppError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import {
  CHAT_ATTACHMENT_POLICY,
  persistUploadedFile,
  sendStoredFile,
} from '../../utils/storage.util.js';
import * as chatService from './chat.service.js';
import type {
  AddMembersInput,
  CreateDirectInput,
  CreateGroupInput,
  DeleteMessageQuery,
  ListMessagesQuery,
  RenameConversationInput,
  SearchUsersQuery,
  SendMessageInput,
  ToggleMuteInput,
} from './chat.validation.js';

export async function searchUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.query as unknown as SearchUsersQuery;
    const data = await chatService.searchChatUsers(req.user!.id, query);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function listConversations(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await chatService.listConversations(req.user!.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createDirect(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as CreateDirectInput;
    const data = await chatService.createOrGetDirectConversation(req.user!.id, body.targetUserId);
    sendSuccess(res, { statusCode: 201, data });
  } catch (err) {
    next(err);
  }
}

export async function createGroup(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as CreateGroupInput;
    const data = await chatService.createGroupConversation(req.user!.id, body);
    sendSuccess(res, { statusCode: 201, message: 'Group conversation created', data });
  } catch (err) {
    next(err);
  }
}

export async function ensureCourseChat(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await chatService.ensureCourseConversation(req.user!, req.params.courseId);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function rename(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as RenameConversationInput;
    const data = await chatService.renameConversation(req.user!.id, req.params.id, body.name);
    sendSuccess(res, { message: 'Conversation renamed', data });
  } catch (err) {
    next(err);
  }
}

export async function addMembers(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as AddMembersInput;
    const data = await chatService.addGroupMembers(req.user!.id, req.params.id, body.memberIds);
    sendSuccess(res, { message: 'Members added', data });
  } catch (err) {
    next(err);
  }
}

export async function removeMember(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await chatService.removeGroupMember(
      req.user!.id,
      req.params.id,
      req.params.userId,
    );
    sendSuccess(res, { message: 'Member removed', data });
  } catch (err) {
    next(err);
  }
}

export async function leaveGroup(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await chatService.leaveGroup(req.user!.id, req.params.id);
    sendSuccess(res, { message: 'Left group conversation', data });
  } catch (err) {
    next(err);
  }
}

export async function toggleMute(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as ToggleMuteInput;
    const data = await chatService.toggleMuteConversation(req.user!.id, req.params.id, body.muted);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function listMessages(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.query as unknown as ListMessagesQuery;
    const data = await chatService.listMessages(req.user!.id, req.params.id, query);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function sendMessage(req: Request, res: Response, next: NextFunction) {
  try {
    const body = req.body as SendMessageInput;
    const data = await chatService.sendMessage(req.user!.id, req.params.id, body.content);
    sendSuccess(res, { statusCode: 201, data });
  } catch (err) {
    next(err);
  }
}

export async function sendAttachment(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.file) {
      throw new AppError('Attachment file is required', 400, 'FILE_REQUIRED');
    }
    const stored = await persistUploadedFile(req.file, CHAT_ATTACHMENT_POLICY);
    const caption = typeof req.body?.content === 'string' ? req.body.content : '';
    const data = await chatService.sendMessage(req.user!.id, req.params.id, caption, stored);
    sendSuccess(res, { statusCode: 201, data });
  } catch (err) {
    next(err);
  }
}

export async function getAttachment(req: Request, res: Response, next: NextFunction) {
  try {
    const fileMeta = await chatService.getChatAttachment(
      req.user!.id,
      req.params.id,
      req.params.messageId,
    );
    await sendStoredFile(res, fileMeta);
  } catch (err) {
    next(err);
  }
}

export async function markRead(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await chatService.markConversationRead(req.user!.id, req.params.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function deleteMessage(req: Request, res: Response, next: NextFunction) {
  try {
    const query = req.query as unknown as DeleteMessageQuery;
    const data = await chatService.deleteMessage(req.user!.id, req.params.messageId, query.scope);
    sendSuccess(res, { message: 'Message deleted', data });
  } catch (err) {
    next(err);
  }
}
