import type { NextFunction, Request, Response } from 'express';
import { HostelRoomStatus, Role, RoomApplicationStatus } from '@prisma/client';
import { sendSuccess } from '../../utils/apiResponse.js';
import * as hostelService from './hostel.service.js';

export async function listHostels(_req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, { data: await hostelService.listHostels() });
  } catch (err) {
    next(err);
  }
}

export async function createHostel(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Hostel created',
      data: await hostelService.createHostel(req.user!, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateHostel(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Hostel updated',
      data: await hostelService.updateHostel(req.user!, req.params.id as string, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function createBlock(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Block created',
      data: await hostelService.createBlock(req.user!, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function listBlocks(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      data: await hostelService.listBlocks(req.query.hostelId as string | undefined),
    });
  } catch (err) {
    next(err);
  }
}

export async function createFloor(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Floor created',
      data: await hostelService.createFloor(req.user!, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function listFloors(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      data: await hostelService.listFloors(req.query.hostelId as string | undefined),
    });
  } catch (err) {
    next(err);
  }
}

export async function createRoom(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Room created',
      data: await hostelService.createRoom(req.user!, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function updateRoom(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Room updated',
      data: await hostelService.updateRoom(req.user!, req.params.id as string, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function createBed(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Bed added',
      data: await hostelService.createBed(req.user!, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function listRooms(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      data: await hostelService.listRooms({
        hostelId: req.query.hostelId as string | undefined,
        blockId: req.query.blockId as string | undefined,
        status: req.query.status as HostelRoomStatus | undefined,
      }),
    });
  } catch (err) {
    next(err);
  }
}

export async function listStudents(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      data: await hostelService.listStudentsForAllocation(
        req.user!,
        req.query.search as string | undefined,
      ),
    });
  } catch (err) {
    next(err);
  }
}

export async function allocateStudent(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Student allocated',
      data: await hostelService.allocateStudent(req.body, req.user!),
    });
  } catch (err) {
    next(err);
  }
}

export async function vacateStudent(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Room vacated',
      data: await hostelService.vacateStudent(req.params.id as string, req.body, req.user!),
    });
  } catch (err) {
    next(err);
  }
}

export async function listAllocations(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      data: await hostelService.listActiveAllocations(
        req.user!,
        req.query.hostelId as string | undefined,
      ),
    });
  } catch (err) {
    next(err);
  }
}

export async function exportResidentsCsv(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await hostelService.exportResidentsCsv(
      req.user!,
      req.query.hostelId as string | undefined,
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.csv);
  } catch (err) {
    next(err);
  }
}

export async function getMyHostel(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, { data: await hostelService.getMyHostel(req.user!.id) });
  } catch (err) {
    next(err);
  }
}

export async function createApplication(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Hostel application submitted',
      data: await hostelService.createApplication(req.user!.id, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function listApplications(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      data: await hostelService.listApplications(req.user!, {
        hostelId: req.query.hostelId as string | undefined,
        status: req.query.status as RoomApplicationStatus | undefined,
      }),
    });
  } catch (err) {
    next(err);
  }
}

export async function reviewApplication(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Application reviewed',
      data: await hostelService.reviewApplication(req.user!, req.params.id as string, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function requestRoomChange(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Room change requested',
      data: await hostelService.requestRoomChange(req.user!.id, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function listRoomChanges(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, { data: await hostelService.listRoomChangeRequests(req.user!) });
  } catch (err) {
    next(err);
  }
}

export async function reviewRoomChange(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Room change reviewed',
      data: await hostelService.reviewRoomChange(
        req.params.id as string,
        req.user!.id,
        req.body.status,
        req.body.reviewReason,
        req.user!,
      ),
    });
  } catch (err) {
    next(err);
  }
}

export async function createComplaint(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Complaint submitted',
      data: await hostelService.createComplaint(req.user!.id, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function listComplaints(req: Request, res: Response, next: NextFunction) {
  try {
    const isWarden = req.user!.role === Role.WARDEN || req.user!.role === Role.ADMIN;
    sendSuccess(res, { data: await hostelService.listComplaints(req.user!.id, isWarden) });
  } catch (err) {
    next(err);
  }
}

export async function updateComplaintStatus(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Complaint updated',
      data: await hostelService.updateComplaintStatus(req.params.id as string, req.body.status),
    });
  } catch (err) {
    next(err);
  }
}

export async function addComplaintComment(req: Request, res: Response, next: NextFunction) {
  try {
    const isStaff = req.user!.role === Role.WARDEN || req.user!.role === Role.ADMIN;
    sendSuccess(res, {
      statusCode: 201,
      message: 'Comment added',
      data: await hostelService.addComplaintComment(
        req.params.id as string,
        req.user!.id,
        req.body.content,
        isStaff,
      ),
    });
  } catch (err) {
    next(err);
  }
}

export async function rateComplaint(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Complaint rated',
      data: await hostelService.rateComplaint(
        req.params.id as string,
        req.user!.id,
        req.body.rating,
        req.body.feedback,
      ),
    });
  } catch (err) {
    next(err);
  }
}

export async function createOutpass(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Outpass requested',
      data: await hostelService.createOutpass(req.user!.id, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function listOutpasses(req: Request, res: Response, next: NextFunction) {
  try {
    const isWarden = req.user!.role === Role.WARDEN || req.user!.role === Role.ADMIN;
    sendSuccess(res, { data: await hostelService.listOutpasses(req.user!.id, isWarden) });
  } catch (err) {
    next(err);
  }
}

export async function reviewOutpass(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Outpass reviewed',
      data: await hostelService.reviewOutpass(
        req.params.id as string,
        req.user!.id,
        req.body.status,
        req.body.reviewReason,
      ),
    });
  } catch (err) {
    next(err);
  }
}

export async function recordVisitor(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Visitor recorded',
      data: await hostelService.recordVisitor(req.user!.id, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function checkoutVisitor(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Visitor checked out',
      data: await hostelService.checkoutVisitor(req.params.id as string),
    });
  } catch (err) {
    next(err);
  }
}

export async function listVisitors(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      data: await hostelService.listVisitors(req.query.hostelId as string | undefined),
    });
  } catch (err) {
    next(err);
  }
}

export async function upsertMessMenu(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      message: 'Mess menu updated',
      data: await hostelService.upsertMessMenu(req.user!.id, req.body),
    });
  } catch (err) {
    next(err);
  }
}

export async function createAnnouncement(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, {
      statusCode: 201,
      message: 'Announcement posted',
      data: await hostelService.createAnnouncement(req.user!.id, req.body, req.user!),
    });
  } catch (err) {
    next(err);
  }
}

export async function getDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    sendSuccess(res, { data: await hostelService.getWardenDashboard(req.user!) });
  } catch (err) {
    next(err);
  }
}
