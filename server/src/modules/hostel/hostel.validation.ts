import {
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  DayOfWeek,
  HostelRoomStatus,
  HostelType,
} from '@prisma/client';
import { z } from 'zod';

export const idParamsSchema = z.object({ id: z.string().min(1) });

export const hostelFilterQuerySchema = z.object({
  hostelId: z.string().trim().min(1).optional(),
});

export const createHostelSchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.nativeEnum(HostelType),
  wardenId: z.string().min(1).optional(),
  rules: z.string().trim().max(5000).optional(),
});

export const createFloorSchema = z.object({
  hostelId: z.string().min(1),
  floorNumber: z.coerce.number().int().min(0).max(50),
  name: z.string().trim().max(80).optional(),
});

export const createRoomSchema = z.object({
  hostelId: z.string().min(1),
  floorId: z.string().min(1),
  roomNumber: z.string().trim().min(1).max(30),
  capacity: z.coerce.number().int().min(1).max(20).default(2),
  type: z.string().trim().min(1).max(40).default('DOUBLE'),
  status: z.nativeEnum(HostelRoomStatus).default(HostelRoomStatus.AVAILABLE),
});

export const allocateRoomSchema = z.object({
  hostelId: z.string().min(1),
  roomId: z.string().min(1),
  bedId: z.string().min(1).optional(),
  studentId: z.string().min(1),
});

export const roomChangeRequestSchema = z.object({
  requestedRoomId: z.string().min(1).optional(),
  reason: z.string().trim().min(5).max(1000),
});

export const reviewDecisionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  reviewReason: z.string().trim().max(500).optional(),
});

export const createComplaintSchema = z.object({
  category: z.nativeEnum(ComplaintCategory),
  priority: z.nativeEnum(ComplaintPriority).default(ComplaintPriority.MEDIUM),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(5).max(2000),
  photoKey: z.string().trim().max(500).optional(),
});

export const updateComplaintStatusSchema = z.object({
  status: z.nativeEnum(ComplaintStatus),
});

export const complaintCommentSchema = z.object({
  content: z.string().trim().min(1).max(1000),
});

export const rateComplaintSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  feedback: z.string().trim().max(500).optional(),
});

export const createOutpassSchema = z.object({
  fromDate: z.coerce.date(),
  toDate: z.coerce.date(),
  reason: z.string().trim().min(3).max(1000),
});

export const createVisitorSchema = z.object({
  hostelId: z.string().min(1),
  studentId: z.string().min(1),
  visitorName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(20).optional(),
  purpose: z.string().trim().max(300).optional(),
});

export const upsertMessMenuSchema = z.object({
  hostelId: z.string().min(1),
  dayOfWeek: z.nativeEnum(DayOfWeek),
  breakfast: z.string().trim().min(1).max(500),
  lunch: z.string().trim().min(1).max(500),
  snacks: z.string().trim().min(1).max(500),
  dinner: z.string().trim().min(1).max(500),
});

export const createAnnouncementSchema = z.object({
  hostelId: z.string().min(1),
  title: z.string().trim().min(2).max(200),
  content: z.string().trim().min(2).max(3000),
});
