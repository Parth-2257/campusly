import type { NextFunction, Request, Response } from 'express';
import { Role } from '@prisma/client';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as libraryService from './library.service.js';
import type {
  CreateBookInput,
  IssueBookInput,
  ListBooksQuery,
  UpdateBookInput,
} from './library.validation.js';

export async function listBooks(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await libraryService.listBooks(req.query as unknown as ListBooksQuery);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getBook(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await libraryService.getBookById(req.params.id as string);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createBook(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await libraryService.createBook(req.body as CreateBookInput);
    sendSuccess(res, { statusCode: 201, message: 'Book added to catalogue', data });
  } catch (err) {
    next(err);
  }
}

export async function updateBook(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await libraryService.updateBook(
      req.params.id as string,
      req.body as UpdateBookInput,
    );
    sendSuccess(res, { message: 'Book updated', data });
  } catch (err) {
    next(err);
  }
}

export async function deleteBook(req: Request, res: Response, next: NextFunction) {
  try {
    await libraryService.deleteBook(req.params.id as string);
    sendSuccess(res, { message: 'Book deleted' });
  } catch (err) {
    next(err);
  }
}

export async function reserveBook(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await libraryService.reserveBook(req.params.id as string, req.user!.id);
    sendSuccess(res, { statusCode: 201, message: 'Book reserved', data });
  } catch (err) {
    next(err);
  }
}

export async function cancelReservation(req: Request, res: Response, next: NextFunction) {
  try {
    const isStaff = req.user!.role === Role.ADMIN || req.user!.role === Role.LIBRARIAN;
    await libraryService.cancelReservation(req.params.id as string, req.user!.id, isStaff);
    sendSuccess(res, { message: 'Reservation cancelled' });
  } catch (err) {
    next(err);
  }
}

export async function joinWaitlist(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await libraryService.joinWaitlist(req.params.id as string, req.user!.id);
    sendSuccess(res, { statusCode: 201, message: 'Added to waitlist', data });
  } catch (err) {
    next(err);
  }
}

export async function issueBook(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await libraryService.issueBook(req.body as IssueBookInput, req.user!.id);
    sendSuccess(res, { statusCode: 201, message: 'Book issued', data });
  } catch (err) {
    next(err);
  }
}

export async function returnBook(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await libraryService.returnBook(req.params.id as string);
    sendSuccess(res, { message: 'Book returned', data });
  } catch (err) {
    next(err);
  }
}

export async function renewBook(req: Request, res: Response, next: NextFunction) {
  try {
    const isStaff = req.user!.role === Role.ADMIN || req.user!.role === Role.LIBRARIAN;
    const data = await libraryService.renewBook(req.params.id as string, req.user!.id, isStaff);
    sendSuccess(res, { message: 'Book renewed', data });
  } catch (err) {
    next(err);
  }
}

export async function markFinePaid(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await libraryService.markFinePaid(req.params.id as string);
    sendSuccess(res, { message: 'Fine marked as paid', data });
  } catch (err) {
    next(err);
  }
}

export async function getMyBooks(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await libraryService.getMyBooks(req.user!.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getDashboard(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await libraryService.getLibrarianDashboard();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function exportCsv(_req: Request, res: Response, next: NextFunction) {
  try {
    const csv = await libraryService.exportDashboardCsv();
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="library-issues.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
}
