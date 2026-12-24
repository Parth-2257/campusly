import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../../utils/AppError.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import type { AuthUser } from '../../types/express.js';
import * as alumniService from './alumni.service.js';
import type {
  CreateAlumniPostInput,
  CreateMentorshipRequestInput,
  ListAdminProfilesQuery,
  ListAlumniPostsQuery,
  ListDirectoryQuery,
  ListMyMentorshipRequestsQuery,
  RespondMentorshipRequestInput,
  UpdateAlumniPostInput,
  UpsertAlumniProfileInput,
  VerifyAlumniInput,
} from './alumni.validation.js';

function getAuthUser(req: Request): AuthUser {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }
  return req.user;
}

export async function getMeta(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.getMeta(getAuthUser(req));
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getMyProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.getMyAlumniProfile(getAuthUser(req));
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function upsertMyProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.upsertMyAlumniProfile(
      getAuthUser(req),
      req.body as UpsertAlumniProfileInput,
    );
    sendSuccess(res, { message: 'Alumni profile saved', data });
  } catch (err) {
    next(err);
  }
}

export async function listAdminProfiles(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.listAdminProfiles(
      getAuthUser(req),
      req.query as unknown as ListAdminProfilesQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function verifyProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.verifyAlumniProfile(
      getAuthUser(req),
      req.params.id,
      req.body as VerifyAlumniInput,
    );
    sendSuccess(res, { message: 'Alumni verification updated', data });
  } catch (err) {
    next(err);
  }
}

export async function listDirectory(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.listDirectory(
      getAuthUser(req),
      req.query as unknown as ListDirectoryQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createMentorshipRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.createMentorshipRequest(
      getAuthUser(req),
      req.body as CreateMentorshipRequestInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Mentorship request sent', data });
  } catch (err) {
    next(err);
  }
}

export async function listMyMentorshipRequests(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.listMyMentorshipRequests(
      getAuthUser(req),
      req.query as unknown as ListMyMentorshipRequestsQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getAlumniDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.getAlumniDashboard(getAuthUser(req));
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function respondToMentorshipRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.respondToMentorshipRequest(
      getAuthUser(req),
      req.params.id,
      req.body as RespondMentorshipRequestInput,
    );
    sendSuccess(res, { message: 'Mentorship request updated', data });
  } catch (err) {
    next(err);
  }
}

export async function cancelMentorshipRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.cancelMentorshipRequest(getAuthUser(req), req.params.id);
    sendSuccess(res, { message: 'Mentorship request cancelled', data });
  } catch (err) {
    next(err);
  }
}

export async function listPosts(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.listAlumniPosts(
      req.query as unknown as ListAlumniPostsQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createPost(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.createAlumniPost(
      getAuthUser(req),
      req.body as CreateAlumniPostInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Alumni post published', data });
  } catch (err) {
    next(err);
  }
}

export async function updatePost(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.updateAlumniPost(
      getAuthUser(req),
      req.params.id,
      req.body as UpdateAlumniPostInput,
    );
    sendSuccess(res, { message: 'Alumni post updated', data });
  } catch (err) {
    next(err);
  }
}

export async function deletePost(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await alumniService.deleteAlumniPost(getAuthUser(req), req.params.id);
    sendSuccess(res, { message: 'Alumni post deleted', data });
  } catch (err) {
    next(err);
  }
}
