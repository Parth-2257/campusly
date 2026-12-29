import { z } from 'zod';
import { CampusAlertSeverity, GateDirection, GateLogEntityType, VehicleType } from '@prisma/client';

export const idParamsSchema = z.object({
  id: z.string().min(1),
});

export const registerVehicleSchema = z.object({
  vehicleType: z.nativeEnum(VehicleType),
  numberPlate: z.string().trim().min(4).max(20),
  makeModel: z.string().trim().max(80).optional(),
  color: z.string().trim().max(40).optional(),
});

export const reviewVehicleSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  rejectionReason: z.string().trim().max(300).optional(),
});

export const lookupVehicleQuerySchema = z.object({
  plate: z.string().trim().min(2).max(20),
});

export const logVehicleGateSchema = z.object({
  numberPlate: z.string().trim().min(2).max(20).optional(),
  token: z.string().min(10).optional(),
  direction: z.nativeEnum(GateDirection),
  gateName: z.string().trim().min(2).max(80).default('Main Gate'),
  parkingLotId: z.string().min(1).optional(),
  notes: z.string().trim().max(300).optional(),
});

export const createParkingLotSchema = z.object({
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(100),
  capacity: z.number().int().min(1).max(5000),
  locationDesc: z.string().trim().max(200).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

export const createGateLogSchema = z.object({
  gateName: z.string().trim().min(2).max(80).default('Main Gate'),
  entityType: z.nativeEnum(GateLogEntityType),
  direction: z.nativeEnum(GateDirection),
  subjectName: z.string().trim().min(2).max(120),
  identifier: z.string().trim().max(60).optional(),
  userId: z.string().min(1).optional(),
  outpassId: z.string().min(1).optional(),
  notes: z.string().trim().max(300).optional(),
});

export const listGateLogsQuerySchema = z.object({
  entityType: z.nativeEnum(GateLogEntityType).optional(),
  direction: z.nativeEnum(GateDirection).optional(),
  gateName: z.string().trim().max(80).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  search: z.string().trim().max(100).optional(),
});

export const triggerCampusAlertSchema = z.object({
  severity: z.nativeEnum(CampusAlertSeverity),
  title: z.string().trim().min(3).max(140),
  message: z.string().trim().min(5).max(800),
  reason: z.string().trim().min(5).max(400),
  confirm: z.literal(true, {
    errorMap: () => ({ message: 'Explicit confirmation is required to trigger a campus alert' }),
  }),
});

export type RegisterVehicleInput = z.infer<typeof registerVehicleSchema>;
export type ReviewVehicleInput = z.infer<typeof reviewVehicleSchema>;
export type LogVehicleGateInput = z.infer<typeof logVehicleGateSchema>;
export type CreateParkingLotInput = z.infer<typeof createParkingLotSchema>;
export type CreateGateLogInput = z.infer<typeof createGateLogSchema>;
export type ListGateLogsQuery = z.infer<typeof listGateLogsQuerySchema>;
export type TriggerCampusAlertInput = z.infer<typeof triggerCampusAlertSchema>;
