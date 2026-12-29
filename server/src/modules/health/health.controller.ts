import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as healthService from './health.service.js';

export async function getEmergencyContacts(_req: Request, res: Response) {
  sendSuccess(res, { data: healthService.getEmergencyContacts() });
}

export async function listDoctors(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.listDoctors();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function listMyAvailability(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.listMyAvailability(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createAvailability(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.createAvailability(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Availability added', data });
  } catch (err) {
    next(err);
  }
}

export async function deleteAvailability(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.deleteAvailability(req.user!, req.params.id);
    sendSuccess(res, { message: 'Availability removed', data });
  } catch (err) {
    next(err);
  }
}

export async function getDoctorSlots(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.getDoctorSlotsForDate(
      String(req.query.doctorId),
      String(req.query.date),
    );
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function bookAppointment(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.bookAppointment(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Appointment booked', data });
  } catch (err) {
    next(err);
  }
}

export async function listMyAppointments(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.listMyAppointments(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function cancelAppointment(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.cancelAppointment(
      req.user!,
      req.params.id,
      req.body?.reason,
    );
    sendSuccess(res, { message: 'Appointment cancelled', data });
  } catch (err) {
    next(err);
  }
}

export async function rescheduleAppointment(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.rescheduleAppointment(req.user!, req.params.id, req.body);
    sendSuccess(res, { message: 'Appointment rescheduled', data });
  } catch (err) {
    next(err);
  }
}

export async function getVisitRecord(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.getVisitRecord(req.user!, req.params.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function upsertVisitRecord(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.upsertVisitRecord(req.user!, req.params.id, req.body);
    sendSuccess(res, { message: 'Visit record saved', data });
  } catch (err) {
    next(err);
  }
}

export async function getMyHealthProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.getMyHealthProfile(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function updateMyHealthProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.updateMyHealthProfile(req.user!, req.body);
    sendSuccess(res, { message: 'Health profile updated', data });
  } catch (err) {
    next(err);
  }
}

export async function getAppointmentProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.getPatientProfileForAppointment(req.user!, req.params.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function issueCertificate(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.issueCertificate(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Certificate issued', data });
  } catch (err) {
    next(err);
  }
}

export async function listMyCertificates(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.listMyCertificates(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function downloadCertificatePdf(req: Request, res: Response, next: NextFunction) {
  try {
    const { pdfBuffer, fileName } = await healthService.generateCertificatePdf(
      req.user!,
      req.params.id,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
}

export async function getCertificateQr(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.getCertificateQr(req.user!, req.params.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function verifyCertificatePublic(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.verifyCertificatePublic(String(req.query.token));
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function listMedicines(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.listMedicines();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createMedicine(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.createMedicine(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Medicine added', data });
  } catch (err) {
    next(err);
  }
}

export async function updateMedicine(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.updateMedicine(req.user!, req.params.id, req.body);
    sendSuccess(res, { message: 'Medicine updated', data });
  } catch (err) {
    next(err);
  }
}

export async function listAwareness(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.listAwarenessPosts();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createAwareness(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.createAwarenessPost(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Health announcement posted', data });
  } catch (err) {
    next(err);
  }
}

export async function getStats(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await healthService.getAggregatedHealthStats();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}
