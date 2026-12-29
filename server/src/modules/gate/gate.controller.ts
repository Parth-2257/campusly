import type { Request, Response, NextFunction } from 'express';
import { sendSuccess } from '../../utils/apiResponse.js';
import { sendStoredFile } from '../../utils/storage.util.js';
import * as gateService from './gate.service.js';
import type {
  CreateGateLogInput,
  CreateParkingLotInput,
  ListGateLogsQuery,
  LogVehicleGateInput,
  RegisterVehicleInput,
  ReviewVehicleInput,
  TriggerCampusAlertInput,
} from './gate.validation.js';

export async function listVehicles(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.listVehicles(req.user!);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function registerVehicle(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.registerVehicle(
      req.user!,
      req.body as RegisterVehicleInput,
      req.file,
    );
    sendSuccess(res, { statusCode: 201, message: 'Vehicle registered', data });
  } catch (err) {
    next(err);
  }
}

export async function downloadVehicleDocument(req: Request, res: Response, next: NextFunction) {
  try {
    const meta = await gateService.getVehicleDocumentMeta(req.user!, req.params.id);
    await sendStoredFile(res, meta);
  } catch (err) {
    next(err);
  }
}

export async function reviewVehicle(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.reviewVehicle(
      req.user!,
      req.params.id,
      req.body as ReviewVehicleInput,
    );
    sendSuccess(res, { message: 'Vehicle registration reviewed', data });
  } catch (err) {
    next(err);
  }
}

export async function getVehicleQr(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.getVehicleQr(req.user!, req.params.id);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function lookupVehicle(req: Request, res: Response, next: NextFunction) {
  try {
    const plate = String(req.query.plate || '');
    const data = await gateService.lookupVehicleByPlate(plate);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function logVehicleGate(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.logVehicleGateEvent(
      req.user!,
      req.body as LogVehicleGateInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Vehicle gate event logged', data });
  } catch (err) {
    next(err);
  }
}

export async function listParkingLots(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.listParkingLots();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createParkingLot(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.createParkingLot(req.body as CreateParkingLotInput);
    sendSuccess(res, { statusCode: 201, message: 'Parking lot created', data });
  } catch (err) {
    next(err);
  }
}

export async function listLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.listGateLogs(req.query as unknown as ListGateLogsQuery);
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function createLog(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.createGateLog(req.user!, req.body as CreateGateLogInput);
    sendSuccess(res, { statusCode: 201, message: 'Gate log recorded', data });
  } catch (err) {
    next(err);
  }
}

export async function getInsideCampus(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.getCurrentlyInsideCampus();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getSummary(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.getDailyGateSummary();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function getActiveAlerts(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.getActiveAlerts();
    sendSuccess(res, { data });
  } catch (err) {
    next(err);
  }
}

export async function triggerAlert(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.triggerCampusAlert(
      req.user!,
      req.body as TriggerCampusAlertInput,
    );
    sendSuccess(res, { statusCode: 201, message: 'Campus emergency alert triggered', data });
  } catch (err) {
    next(err);
  }
}

export async function resolveAlert(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await gateService.resolveCampusAlert(req.user!, req.params.id);
    sendSuccess(res, { message: 'Campus alert resolved', data });
  } catch (err) {
    next(err);
  }
}
