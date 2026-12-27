import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as service from './fees.service.js';
import type {
  AssignFeeInput,
  CreateFeeStructureInput,
  InitiatePaymentInput,
  ManualMarkPaidInput,
  VerifyPaymentInput,
} from './fees.validation.js';

export async function listStructures(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.listFeeStructures(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createStructure(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.createFeeStructure(req.user!, req.body as CreateFeeStructureInput);
    sendSuccess(res, { statusCode: 201, message: 'Fee structure created', data });
  } catch (err) {
    next(err);
  }
}

export async function assignStructure(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.assignFeeStructure(
      req.user!,
      req.params.id,
      req.body as AssignFeeInput,
    );
    sendSuccess(res, { message: 'Fee assigned to students', data });
  } catch (err) {
    next(err);
  }
}

export async function getMyFees(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.getMyFees(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function initiatePayment(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.initiateFeePayment(req.user!, req.body as InitiatePaymentInput);
    sendSuccess(res, { statusCode: 201, message: 'Test payment order created', data });
  } catch (err) {
    next(err);
  }
}

export async function verifyPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.verifyFeePayment(req.user!, req.body as VerifyPaymentInput);
    sendSuccess(res, { message: 'Payment verified and confirmed', data });
  } catch (err) {
    next(err);
  }
}

export async function downloadReceiptPdf(req: Request, res: Response, next: NextFunction) {
  try {
    const { buffer, filename } = await service.generateReceiptPdf(req.user!, req.params.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (err) {
    next(err);
  }
}

export async function manualMarkPaid(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.manualMarkAsPaid(req.user!, req.body as ManualMarkPaidInput);
    sendSuccess(res, { statusCode: 201, message: 'Manual payment recorded', data });
  } catch (err) {
    next(err);
  }
}

export async function getAdminDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await service.getAdminFeeDashboard(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function exportDefaultersCsv(req: Request, res: Response, next: NextFunction) {
  try {
    const csv = await service.exportDefaultersCsv(req.user!);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="fee-defaulters.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
}

export async function sendDueReminders(req: Request, res: Response, next: NextFunction) {
  try {
    await service.dispatchFeeDueReminders();
    sendSuccess(res, { message: 'Fee due reminders dispatched' });
  } catch (err) {
    next(err);
  }
}
