import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as sportsService from './sports.service.js';
import type { EquipmentLoanStatus, SportFacilityType } from '@prisma/client';

export async function listFacilities(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await sportsService.listFacilities(req.user!, {
      sportType: req.query.sportType as SportFacilityType | undefined,
      includeInactive: req.query.includeInactive === 'true',
    });
    sendSuccess(res, { data: items });
  } catch (err) {
    next(err);
  }
}

export async function getFacility(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await sportsService.getFacilityById(req.params.id);
    sendSuccess(res, { data: item });
  } catch (err) {
    next(err);
  }
}

export async function createFacility(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await sportsService.createFacility(req.user!, req.body, req.file);
    sendSuccess(res, { statusCode: 201, message: 'Facility created', data: item });
  } catch (err) {
    next(err);
  }
}

export async function updateFacility(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await sportsService.updateFacility(req.params.id, req.body, req.file);
    sendSuccess(res, { message: 'Facility updated', data: item });
  } catch (err) {
    next(err);
  }
}

export async function deleteFacility(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await sportsService.deleteFacility(req.params.id);
    sendSuccess(res, { message: 'Facility deleted', data: result });
  } catch (err) {
    next(err);
  }
}

export async function addBlock(req: Request, res: Response, next: NextFunction) {
  try {
    const block = await sportsService.addMaintenanceBlock(req.user!, req.params.id, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Maintenance block added', data: block });
  } catch (err) {
    next(err);
  }
}

export async function removeBlock(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await sportsService.removeMaintenanceBlock(req.params.id, req.params.blockId);
    sendSuccess(res, { message: 'Maintenance block removed', data: result });
  } catch (err) {
    next(err);
  }
}

export async function getAvailability(req: Request, res: Response, next: NextFunction) {
  try {
    const grid = await sportsService.getFacilityAvailability(
      req.params.id,
      String(req.query.date),
    );
    sendSuccess(res, { data: grid });
  } catch (err) {
    next(err);
  }
}

export async function createBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const booking = await sportsService.createSportsBooking(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Slot booked successfully', data: booking });
  } catch (err) {
    next(err);
  }
}

export async function listMyBookings(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sportsService.listMyBookings(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getBookingQr(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await sportsService.getBookingQr(req.user!, req.params.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function cancelBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const booking = await sportsService.cancelSportsBooking(req.user!, req.params.id);
    sendSuccess(res, { message: 'Booking cancelled', data: booking });
  } catch (err) {
    next(err);
  }
}

export async function rescheduleBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const booking = await sportsService.rescheduleSportsBooking(req.user!, req.params.id, req.body);
    sendSuccess(res, { message: 'Booking rescheduled', data: booking });
  } catch (err) {
    next(err);
  }
}

export async function staffToday(req: Request, res: Response, next: NextFunction) {
  try {
    const bookings = await sportsService.listStaffBookings({
      date: req.query.date as string | undefined,
      facilityId: req.query.facilityId as string | undefined,
    });
    sendSuccess(res, { data: bookings });
  } catch (err) {
    next(err);
  }
}

export async function checkInBooking(req: Request, res: Response, next: NextFunction) {
  try {
    const booking = await sportsService.checkInBooking(req.user!, req.params.id);
    sendSuccess(res, { message: 'Booking checked in', data: booking });
  } catch (err) {
    next(err);
  }
}

export async function qrCheckIn(req: Request, res: Response, next: NextFunction) {
  try {
    const booking = await sportsService.checkInBookingByQr(req.user!, req.body.token);
    sendSuccess(res, { message: 'QR check-in successful', data: booking });
  } catch (err) {
    next(err);
  }
}

export async function markNoShow(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await sportsService.markBookingNoShow(req.user!, req.params.id);
    sendSuccess(res, { message: 'Marked as no-show', data: result });
  } catch (err) {
    next(err);
  }
}

export async function listRestrictions(_req: Request, res: Response, next: NextFunction) {
  try {
    const items = await sportsService.listRestrictions();
    sendSuccess(res, { data: items });
  } catch (err) {
    next(err);
  }
}

export async function searchUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const users = await sportsService.searchRegisteredUsers(String(req.query.q));
    sendSuccess(res, { data: users });
  } catch (err) {
    next(err);
  }
}

export async function listEquipment(req: Request, res: Response, next: NextFunction) {
  try {
    const items = await sportsService.listEquipment(req.user!, {
      category: req.query.category as string | undefined,
      includeInactive: req.query.includeInactive === 'true',
    });
    sendSuccess(res, { data: items });
  } catch (err) {
    next(err);
  }
}

export async function createEquipment(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await sportsService.createEquipment(req.body, req.file);
    sendSuccess(res, { statusCode: 201, message: 'Equipment added', data: item });
  } catch (err) {
    next(err);
  }
}

export async function updateEquipment(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await sportsService.updateEquipment(req.params.id, req.body, req.file);
    sendSuccess(res, { message: 'Equipment updated', data: item });
  } catch (err) {
    next(err);
  }
}

export async function createLoan(req: Request, res: Response, next: NextFunction) {
  try {
    const loan = await sportsService.createEquipmentLoan(req.user!, req.body);
    sendSuccess(res, { statusCode: 201, message: 'Equipment reserved', data: loan });
  } catch (err) {
    next(err);
  }
}

export async function listMyLoans(req: Request, res: Response, next: NextFunction) {
  try {
    const loans = await sportsService.listMyLoans(req.user!);
    sendSuccess(res, { data: loans });
  } catch (err) {
    next(err);
  }
}

export async function listAllLoans(req: Request, res: Response, next: NextFunction) {
  try {
    const loans = await sportsService.listAllLoans({
      status: req.query.status as EquipmentLoanStatus | undefined,
      overdueOnly: req.query.overdueOnly === 'true',
    });
    sendSuccess(res, { data: loans });
  } catch (err) {
    next(err);
  }
}

export async function issueLoan(req: Request, res: Response, next: NextFunction) {
  try {
    const loan = await sportsService.issueEquipmentLoan(req.user!, req.params.id);
    sendSuccess(res, { message: 'Equipment issued', data: loan });
  } catch (err) {
    next(err);
  }
}

export async function returnLoan(req: Request, res: Response, next: NextFunction) {
  try {
    const loan = await sportsService.returnEquipmentLoan(req.user!, req.params.id);
    sendSuccess(res, { message: 'Equipment returned', data: loan });
  } catch (err) {
    next(err);
  }
}

export async function flagOverdue(_req: Request, res: Response, next: NextFunction) {
  try {
    const result = await sportsService.flagOverdueEquipment();
    sendSuccess(res, { message: 'Overdue check completed', data: result });
  } catch (err) {
    next(err);
  }
}
