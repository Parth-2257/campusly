import type { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as notesService from './notes.service.js';
import type {
  CreateNoteInput,
  ListNotesQuery,
  RateNoteInput,
  ReportNoteInput,
  ResolveReportInput,
  UpdateNoteInput,
} from './notes.validation.js';

export async function getMeta(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notesService.getNotesMeta();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notesService.listNotes(req.user!, req.query as unknown as ListNotesQuery);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notesService.createNote(req.user!, req.body as CreateNoteInput, req.file);
    sendSuccess(res, { statusCode: 201, message: 'Note uploaded', data });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notesService.updateNote(
      req.user!,
      req.params.id,
      req.body as UpdateNoteInput,
    );
    sendSuccess(res, { message: 'Note updated', data });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notesService.deleteNote(req.user!, req.params.id);
    sendSuccess(res, { message: 'Note deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function download(req: Request, res: Response, next: NextFunction) {
  try {
    const meta = await notesService.getNoteDownloadMeta(req.params.id);
    await sendStoredFile(res, meta);
  } catch (err) {
    next(err);
  }
}

export async function rate(req: Request, res: Response, next: NextFunction) {
  try {
    const { rating } = req.body as RateNoteInput;
    const data = await notesService.rateNote(req.user!, req.params.id, rating);
    sendSuccess(res, { message: 'Rating saved', data });
  } catch (err) {
    next(err);
  }
}

export async function toggleBookmark(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notesService.toggleBookmark(req.user!, req.params.id);
    sendSuccess(res, {
      message: data.bookmarked ? 'Note bookmarked' : 'Bookmark removed',
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function report(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notesService.reportNote(
      req.user!,
      req.params.id,
      req.body as ReportNoteInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Note reported for review', data });
  } catch (err) {
    next(err);
  }
}

export async function listReports(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notesService.listNoteReports();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function resolveReport(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await notesService.resolveNoteReport(
      req.params.reportId,
      req.body as ResolveReportInput,
    );
    sendSuccess(res, { message: 'Report updated', data });
  } catch (err) {
    next(err);
  }
}
