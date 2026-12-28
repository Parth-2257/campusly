import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as sgService from './studygroups.service.js';
import type {
  CreateGroupResourceInput,
  CreateGroupSessionInput,
  CreateStudyGroupInput,
  ListStudyGroupsQuery,
} from './studygroups.validation.js';

export async function getMeta(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.getStudyGroupsMeta();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.listStudyGroups(
      req.query as unknown as ListStudyGroupsQuery,
      req.user!,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function suggestions(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.getSuggestions(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.createStudyGroup(req.user!, req.body as CreateStudyGroupInput);
    sendSuccess(res, { statusCode: 201, message: 'Study group created', data });
  } catch (err) {
    next(err);
  }
}

export async function getOne(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.getStudyGroupDetail(req.params.id, req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function join(req: Request, res: Response, next: NextFunction) {
  try {
    const inviteCode = (req.body as { inviteCode?: string })?.inviteCode;
    const data = await sgService.joinPublicOrInviteGroup(req.params.id, req.user!, inviteCode);
    sendSuccess(res, { message: 'Joined study group', data });
  } catch (err) {
    next(err);
  }
}

export async function requestJoin(req: Request, res: Response, next: NextFunction) {
  try {
    const message = (req.body as { message?: string })?.message;
    const data = await sgService.requestToJoinGroup(req.params.id, req.user!, message);
    sendSuccess(res, { statusCode: 201, message: 'Join request submitted', data });
  } catch (err) {
    next(err);
  }
}

export async function reviewJoinRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const action = (req.body as { action: 'APPROVE' | 'REJECT' }).action;
    const data = await sgService.reviewJoinRequest(
      req.params.id,
      req.params.requestId,
      req.user!,
      action,
    );
    sendSuccess(res, { message: 'Join request updated', data });
  } catch (err) {
    next(err);
  }
}

export async function leave(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.leaveStudyGroup(req.params.id, req.user!);
    sendSuccess(res, { message: 'Left study group', data });
  } catch (err) {
    next(err);
  }
}

export async function removeMember(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.removeMember(req.params.id, req.params.userId, req.user!);
    sendSuccess(res, { message: 'Member removed', data });
  } catch (err) {
    next(err);
  }
}

export async function updateMember(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.updateMemberModeration(
      req.params.id,
      req.params.userId,
      req.user!,
      req.body as { isMuted?: boolean; muteHours?: number; role?: 'ADMIN' | 'MEMBER' },
    );
    sendSuccess(res, { message: 'Member updated', data });
  } catch (err) {
    next(err);
  }
}

export async function sendMessage(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.sendGroupMessage(
      req.params.id,
      req.user!,
      (req.body as { content: string }).content,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, data });
  } catch (err) {
    next(err);
  }
}

export async function togglePinMessage(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.togglePinMessage(req.params.id, req.params.messageId, req.user!);
    sendSuccess(res, { message: 'Message pin updated', data });
  } catch (err) {
    next(err);
  }
}

export async function addResource(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.addResource(
      req.params.id,
      req.user!,
      req.body as CreateGroupResourceInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Resource added', data });
  } catch (err) {
    next(err);
  }
}

export async function downloadResource(req: Request, res: Response, next: NextFunction) {
  try {
    const resource = await sgService.getGroupResource(
      req.params.id,
      req.params.resourceId,
      req.user!,
    );
    await sendStoredFile(res, {
      url: resource.fileUrl!,
      name: resource.fileName || 'resource',
      mimeType: resource.fileMimeType || 'application/octet-stream',
      inline: false,
    });
  } catch (err) {
    next(err);
  }
}

export async function createSession(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.createSession(
      req.params.id,
      req.user!,
      req.body as CreateGroupSessionInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Study session scheduled', data });
  } catch (err) {
    next(err);
  }
}

export async function rsvpSession(req: Request, res: Response, next: NextFunction) {
  try {
    const status = (req.body as { status: 'GOING' | 'MAYBE' | 'NOT_GOING' }).status;
    const data = await sgService.rsvpSession(
      req.params.id,
      req.params.sessionId,
      req.user!,
      status,
    );
    sendSuccess(res, { message: 'RSVP updated', data });
  } catch (err) {
    next(err);
  }
}

export async function downloadSessionIcs(req: Request, res: Response, next: NextFunction) {
  try {
    const ics = await sgService.getSessionForIcs(req.params.id, req.params.sessionId, req.user!);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="study-session-${req.params.sessionId}.ics"`,
    );
    res.send(ics);
  } catch (err) {
    next(err);
  }
}

export async function addGoal(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.addGoal(
      req.params.id,
      req.user!,
      (req.body as { title: string }).title,
    );
    sendSuccess(res, { statusCode: 201, message: 'Goal added', data });
  } catch (err) {
    next(err);
  }
}

export async function toggleGoal(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.toggleGoal(req.params.id, req.params.goalId, req.user!);
    sendSuccess(res, { message: 'Goal updated', data });
  } catch (err) {
    next(err);
  }
}

export async function report(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.reportGroupOrMessage(
      req.params.id,
      req.user!,
      req.body as { messageId?: string; reason: string },
    );
    sendSuccess(res, { statusCode: 201, message: 'Report submitted', data });
  } catch (err) {
    next(err);
  }
}

export async function disband(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sgService.disbandGroup(req.params.id, req.user!);
    sendSuccess(res, { message: 'Study group disbanded', data });
  } catch (err) {
    next(err);
  }
}
