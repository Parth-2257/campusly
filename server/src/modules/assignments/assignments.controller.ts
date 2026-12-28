import type { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as assignmentsService from './assignments.service.js';
import * as lmsService from './assignments.lms.service.js';
import type {
  CreateAssignmentInput,
  GradeSubmissionInput,
  ListAssignmentsQuery,
  SubmitAssignmentInput,
  UpdateAssignmentInput,
} from './assignments.validation.js';

export async function getMeta(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await assignmentsService.getAssignmentsMeta(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await assignmentsService.getDashboardWidgets(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function list(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await assignmentsService.listAssignments(
      req.user!,
      req.query as unknown as ListAssignmentsQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getOne(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await assignmentsService.getAssignmentById(req.user!, req.params.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await assignmentsService.createAssignment(
      req.user!,
      req.body as CreateAssignmentInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Assignment created', data });
  } catch (err) {
    next(err);
  }
}

export async function update(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await assignmentsService.updateAssignment(
      req.user!,
      req.params.id,
      req.body as UpdateAssignmentInput,
      req.file,
    );
    sendSuccess(res, { message: 'Assignment updated', data });
  } catch (err) {
    next(err);
  }
}

export async function remove(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await assignmentsService.deleteAssignment(req.user!, req.params.id);
    sendSuccess(res, { message: 'Assignment deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function downloadAttachment(req: Request, res: Response, next: NextFunction) {
  try {
    const meta = await assignmentsService.getAssignmentAttachmentMeta(req.user!, req.params.id);
    await sendStoredFile(res, meta);
  } catch (err) {
    next(err);
  }
}

export async function submit(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await assignmentsService.submitAssignment(
      req.user!,
      req.params.id,
      req.body as SubmitAssignmentInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Assignment submitted', data });
  } catch (err) {
    next(err);
  }
}

export async function listSubmissions(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await assignmentsService.listSubmissionsForAssignment(req.user!, req.params.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function grade(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await assignmentsService.gradeSubmission(
      req.user!,
      req.params.id,
      req.params.submissionId,
      req.body as GradeSubmissionInput,
    );
    sendSuccess(res, { message: 'Submission graded', data });
  } catch (err) {
    next(err);
  }
}

export async function downloadSubmissionFile(req: Request, res: Response, next: NextFunction) {
  try {
    const meta = await assignmentsService.getSubmissionFileMeta(
      req.user!,
      req.params.id,
      req.params.submissionId,
    );
    await sendStoredFile(res, meta);
  } catch (err) {
    next(err);
  }
}

export async function returnSubmission(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lmsService.returnSubmissionForResubmission(
      req.user!,
      req.params.id as string,
      req.params.submissionId as string,
      req.body.returnComment,
    );
    sendSuccess(res, { message: 'Submission returned for resubmission', data });
  } catch (err) {
    next(err);
  }
}

export async function bulkPublishGrades(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lmsService.bulkPublishGrades(
      req.user!,
      req.params.id as string,
      req.body.submissionIds,
    );
    sendSuccess(res, { message: 'Grades published', data });
  } catch (err) {
    next(err);
  }
}

export async function getSimilarity(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lmsService.getAssignmentSimilarity(req.user!, req.params.id as string);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function remindPending(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lmsService.remindPendingStudents(req.user!, req.params.id as string);
    sendSuccess(res, { message: 'Reminders sent', data });
  } catch (err) {
    next(err);
  }
}

export async function downloadIcs(req: Request, res: Response, next: NextFunction) {
  try {
    const { ics, filename } = await lmsService.getAssignmentIcs(req.user!, req.params.id as string);
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(ics);
  } catch (err) {
    next(err);
  }
}

export async function downloadAllZip(req: Request, res: Response, next: NextFunction) {
  try {
    const { buffer, filename } = await lmsService.downloadAllSubmissionsZip(
      req.user!,
      req.params.id as string,
    );
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function upcomingDeadlines(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await lmsService.getUpcomingDeadlines(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}
