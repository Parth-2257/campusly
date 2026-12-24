import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as placementsService from './placements.service.js';
import type {
  ApplyToPostingInput,
  CreateCompanyInput,
  CreatePostingInput,
  ListApplicantsQuery,
  ListCompaniesQuery,
  ListPostingsQuery,
  UpdateApplicationStatusInput,
  UpdateCompanyInput,
  UpdatePlacementProfileInput,
  UpdatePostingInput,
} from './placements.validation.js';

export async function getMeta(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.getPlacementsMeta(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getMyProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.getMyPlacementProfile(req.user!.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function updateMyProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.updateMyPlacementProfile(
      req.user!.id,
      req.body as UpdatePlacementProfileInput,
    );
    sendSuccess(res, { message: 'Placement profile updated', data });
  } catch (err) {
    next(err);
  }
}

export async function listCompanies(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.listCompanies(req.query as unknown as ListCompaniesQuery);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getCompanyLogo(req: Request, res: Response, next: NextFunction) {
  try {
    const file = await placementsService.getCompanyLogo(req.params.id as string);
    await sendStoredFile(res, { ...file, inline: true });
  } catch (err) {
    next(err);
  }
}

export async function createCompany(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.createCompany(
      req.user!,
      req.body as CreateCompanyInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Company created', data });
  } catch (err) {
    next(err);
  }
}

export async function updateCompany(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.updateCompany(
      req.params.id as string,
      req.body as UpdateCompanyInput,
      req.file,
    );
    sendSuccess(res, { message: 'Company updated', data });
  } catch (err) {
    next(err);
  }
}

export async function deleteCompany(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.deleteCompany(req.params.id as string);
    sendSuccess(res, { message: 'Company deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function listPostings(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.listPostings(
      req.user!,
      req.query as unknown as ListPostingsQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getPosting(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.getPostingDetail(req.user!, req.params.id as string);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getPostingAttachment(req: Request, res: Response, next: NextFunction) {
  try {
    const file = await placementsService.getPostingAttachment(req.params.id as string);
    await sendStoredFile(res, { ...file, inline: false });
  } catch (err) {
    next(err);
  }
}

export async function createPosting(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.createPosting(
      req.user!,
      req.body as CreatePostingInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Posting created', data });
  } catch (err) {
    next(err);
  }
}

export async function updatePosting(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.updatePosting(
      req.user!,
      req.params.id as string,
      req.body as UpdatePostingInput,
      req.file,
    );
    sendSuccess(res, { message: 'Posting updated', data });
  } catch (err) {
    next(err);
  }
}

export async function deletePosting(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.deletePosting(req.params.id as string);
    sendSuccess(res, { message: 'Posting deleted', data });
  } catch (err) {
    next(err);
  }
}

export async function addBookmark(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.addBookmark(req.user!.id, req.params.id as string);
    sendSuccess(res, { statusCode: 201, message: 'Posting saved', data });
  } catch (err) {
    next(err);
  }
}

export async function removeBookmark(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.removeBookmark(req.user!.id, req.params.id as string);
    sendSuccess(res, { message: 'Posting removed from saved', data });
  } catch (err) {
    next(err);
  }
}

export async function getBookmarkReminders(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.getUpcomingBookmarkReminders(req.user!.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function sendDeadlineReminders(req: Request, res: Response, next: NextFunction) {
  try {
    const hoursAhead = Number((req.body as { hoursAhead?: number }).hoursAhead ?? 48);
    const data = await placementsService.sendBookmarkDeadlineReminders(hoursAhead);
    sendSuccess(res, { message: `Sent ${data.notificationsSent} reminder(s)`, data });
  } catch (err) {
    next(err);
  }
}

export async function apply(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.applyToPosting(
      req.user!,
      req.params.id as string,
      req.body as ApplyToPostingInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Application submitted', data });
  } catch (err) {
    next(err);
  }
}

export async function listMyApplications(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.listMyApplications(req.user!.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function listApplicants(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.listPostingApplicants(
      req.params.id as string,
      req.query as unknown as ListApplicantsQuery,
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function updateApplicationStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.updateApplicationStatus(
      req.params.id as string,
      req.body as UpdateApplicationStatusInput,
    );
    sendSuccess(res, { message: 'Application status updated', data });
  } catch (err) {
    next(err);
  }
}

export async function exportApplicantsCsv(req: Request, res: Response, next: NextFunction) {
  try {
    const { filename, csv } = await placementsService.exportPostingApplicantsCsv(
      req.params.id as string,
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csv);
  } catch (err) {
    next(err);
  }
}

export async function getApplicationResume(req: Request, res: Response, next: NextFunction) {
  try {
    const application = await placementsService.getApplicationResumeAccess(
      req.user!,
      req.params.id as string,
    );
    if (application.resumeFileUrl) {
      await sendStoredFile(res, {
        url: application.resumeFileUrl,
        name: application.resumeFileName || 'resume.pdf',
        mimeType: application.resumeFileMimeType || 'application/pdf',
        inline: true,
      });
      return;
    }
    sendSuccess(res, {
      data: {
        type: 'SNAPSHOT',
        resume: application.resumeSnapshot,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getStats(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await placementsService.getPlacementStats();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}
