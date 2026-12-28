import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as pnService from './peernotes.service.js';
import type {
  CreatePeerNoteInput,
  ListPeerNotesQuery,
  RatePeerNoteInput,
  ReportPeerNoteInput,
} from './peernotes.validation.js';

export async function getMeta(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await pnService.getPeerNotesMeta();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function leaderboard(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await pnService.getLeaderboard();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await pnService.listPeerNotes(
      req.query as unknown as ListPeerNotesQuery,
      req.user!,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await pnService.createPeerNote(
      req.user!,
      req.body as CreatePeerNoteInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Peer note uploaded', data });
  } catch (err) {
    next(err);
  }
}

export async function previewFile(req: Request, res: Response, next: NextFunction) {
  try {
    const note = await pnService.getPeerNoteFile(req.params.id, false);
    await sendStoredFile(res, {
      url: note.fileUrl!,
      name: note.fileName || 'note',
      mimeType: note.fileMimeType || 'application/pdf',
      inline: true,
    });
  } catch (err) {
    next(err);
  }
}

export async function downloadFile(req: Request, res: Response, next: NextFunction) {
  try {
    const note = await pnService.getPeerNoteFile(req.params.id, true);
    await sendStoredFile(res, {
      url: note.fileUrl!,
      name: note.fileName || 'note',
      mimeType: note.fileMimeType || 'application/octet-stream',
      inline: false,
    });
  } catch (err) {
    next(err);
  }
}

export async function rate(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await pnService.ratePeerNote(
      req.params.id,
      req.user!,
      req.body as RatePeerNoteInput,
    );
    sendSuccess(res, { message: 'Rating saved', data });
  } catch (err) {
    next(err);
  }
}

export async function toggleBookmark(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await pnService.toggleBookmark(req.params.id, req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function verify(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await pnService.verifyPeerNote(req.params.id, req.user!);
    sendSuccess(res, { message: 'Verification status updated', data });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await pnService.deletePeerNote(req.params.id, req.user!);
    sendSuccess(res, { message: 'Note deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function report(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await pnService.reportPeerNote(
      req.params.id,
      req.user!,
      req.body as ReportPeerNoteInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Report submitted', data });
  } catch (err) {
    next(err);
  }
}

export async function listReports(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await pnService.listPeerNoteReports(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function resolveReport(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await pnService.resolvePeerNoteReport(
      req.params.reportId,
      req.user!,
      req.body as { status: 'REVIEWED' | 'DISMISSED'; hideNote?: boolean },
    );
    sendSuccess(res, { message: 'Report resolved', data });
  } catch (err) {
    next(err);
  }
}
