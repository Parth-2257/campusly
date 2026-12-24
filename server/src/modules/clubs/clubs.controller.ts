import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as clubsService from './clubs.service.js';
import type {
  CreateClubAnnouncementInput,
  CreateClubInput,
  ListClubsQuery,
  UpdateClubInput,
  UpdateClubMemberRoleInput,
  UpsertClubMemberInput,
} from './clubs.validation.js';

export async function getMeta(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await clubsService.getClubsMeta(req.user!.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await clubsService.listClubs(
      req.user!,
      req.query as unknown as ListClubsQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getById(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await clubsService.getClubDetail(req.user!, req.params.id as string);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getLogo(req: Request, res: Response, next: NextFunction) {
  try {
    const file = await clubsService.getClubLogo(req.params.id as string);
    await sendStoredFile(res, { ...file, inline: true });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await clubsService.createClub(
      req.user!,
      req.body as CreateClubInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Club created', data });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await clubsService.updateClub(
      req.user!,
      req.params.id as string,
      req.body as UpdateClubInput,
      req.file,
    );
    sendSuccess(res, { message: 'Club updated', data });
  } catch (err) {
    next(err);
  }
}

export async function join(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await clubsService.joinClub(req.user!, req.params.id as string);
    sendSuccess(res, { statusCode: 201, message: 'Joined club', data });
  } catch (err) {
    next(err);
  }
}

export async function leave(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await clubsService.leaveClub(req.user!, req.params.id as string);
    sendSuccess(res, { message: 'Left club', data });
  } catch (err) {
    next(err);
  }
}

export async function upsertMember(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await clubsService.upsertClubMember(
      req.user!,
      req.params.id as string,
      req.body as UpsertClubMemberInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Club member updated', data });
  } catch (err) {
    next(err);
  }
}

export async function updateMemberRole(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await clubsService.updateClubMemberRole(
      req.user!,
      req.params.id as string,
      req.params.userId as string,
      req.body as UpdateClubMemberRoleInput,
    );
    sendSuccess(res, { message: 'Member role updated', data });
  } catch (err) {
    next(err);
  }
}

export async function removeMember(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await clubsService.removeClubMember(
      req.user!,
      req.params.id as string,
      req.params.userId as string,
    );
    sendSuccess(res, { message: 'Member removed from club', data });
  } catch (err) {
    next(err);
  }
}

export async function createAnnouncement(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await clubsService.createClubAnnouncement(
      req.user!,
      req.params.id as string,
      req.body as CreateClubAnnouncementInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Announcement posted', data });
  } catch (err) {
    next(err);
  }
}

export async function deleteAnnouncement(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await clubsService.deleteClubAnnouncement(
      req.user!,
      req.params.id as string,
      req.params.announcementId as string,
    );
    sendSuccess(res, { message: 'Announcement deleted', data });
  } catch (err) {
    next(err);
  }
}
