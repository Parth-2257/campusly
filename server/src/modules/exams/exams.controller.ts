import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as service from './exams.service.js';
import type {
  BulkMarksCsvInput,
  CreateExamInput,
  CreateReEvalInput,
  EnterMarkInput,
  ListExamsQuery,
  ReviewReEvalInput,
  UpdateExamInput,
  UpdateGradeScaleInput,
} from './exams.validation.js';
import type { ReEvaluationStatus } from '@prisma/client';

export async function listExams(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.listExams(req.user!, req.query as unknown as ListExamsQuery);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function listCourses(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.listManageableCourses(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createExam(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.createExam(req.user!, req.body as CreateExamInput);
    sendSuccess(res, { statusCode: 201, message: 'Exam scheduled', data });
  } catch (err) {
    next(err);
  }
}

export async function updateExam(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.updateExam(req.user!, req.params.id, req.body as UpdateExamInput);
    sendSuccess(res, { message: 'Exam updated', data });
  } catch (err) {
    next(err);
  }
}

export async function deleteExam(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.deleteExam(req.user!, req.params.id);
    sendSuccess(res, { message: 'Exam deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function getExamResults(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.getExamResultsForStaff(req.user!, req.params.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function enterMark(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.enterSingleResult(
      req.user!,
      req.params.id,
      req.body as EnterMarkInput,
    );
    sendSuccess(res, { message: 'Marks saved', data });
  } catch (err) {
    next(err);
  }
}

export async function bulkUploadMarks(req: Request, res: Response, next: NextFunction) {
  try {
    const { csvText } = req.body as BulkMarksCsvInput;
    const data = await service.bulkUploadMarksCsv(req.user!, req.params.id, csvText);
    sendSuccess(res, { message: 'Bulk marks processed', data });
  } catch (err) {
    next(err);
  }
}

export async function publishResults(req: Request, res: Response, next: NextFunction) {
  try {
    const { publish } = req.body as { publish: boolean };
    const data = await service.setResultsPublished(req.user!, req.params.id, publish);
    sendSuccess(res, {
      message: publish ? 'Results published' : 'Results unpublished',
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function getExamStats(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.getExamStatistics(req.user!, req.params.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getMyResults(req: Request, res: Response, next: NextFunction) {
  try {
    const semester = (req.query as { semester?: number }).semester;
    const data = await service.getStudentPublishedResults(req.user!, semester);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function downloadMarksheetPdf(req: Request, res: Response, next: NextFunction) {
  try {
    const semester = Number(req.params.semester);
    const { buffer, filename } = await service.generateMarksheetPdf(req.user!, semester);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function createReEval(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.createReEvaluationRequest(req.user!, req.body as CreateReEvalInput);
    sendSuccess(res, { statusCode: 201, message: 'Re-evaluation request submitted', data });
  } catch (err) {
    next(err);
  }
}

export async function listReEvals(req: Request, res: Response, next: NextFunction) {
  try {
    const status = (req.query as { status?: ReEvaluationStatus }).status;
    const data = await service.listReEvaluationRequests(req.user!, status);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function reviewReEval(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.reviewReEvaluationRequest(
      req.user!,
      req.params.id,
      req.body as ReviewReEvalInput,
    );
    sendSuccess(res, { message: 'Re-evaluation reviewed', data });
  } catch (err) {
    next(err);
  }
}

export async function getGradeScale(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.getActiveGradeScale();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function updateGradeScale(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.updateGradeScale(req.user!, req.body as UpdateGradeScaleInput);
    sendSuccess(res, { message: 'Grade scale updated', data });
  } catch (err) {
    next(err);
  }
}
