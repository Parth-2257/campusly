import { Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

export async function getManagedHostelIds(actor: Pick<AuthUser, 'id' | 'role'>): Promise<string[]> {
  if (actor.role === Role.ADMIN) {
    const hostels = await prisma.hostel.findMany({ select: { id: true } });
    return hostels.map((h) => h.id);
  }
  if (actor.role === Role.WARDEN) {
    const hostels = await prisma.hostel.findMany({
      where: { wardenId: actor.id },
      select: { id: true },
    });
    return hostels.map((h) => h.id);
  }
  return [];
}

export async function assertCanManageHostel(
  actor: Pick<AuthUser, 'id' | 'role'>,
  hostelId: string,
): Promise<void> {
  if (actor.role === Role.ADMIN) return;
  if (actor.role !== Role.WARDEN) {
    throw new AppError('Only hostel wardens or admins can perform this action', 403, 'FORBIDDEN');
  }
  const hostel = await prisma.hostel.findUnique({
    where: { id: hostelId },
    select: { id: true, wardenId: true },
  });
  if (!hostel) {
    throw new AppError('Hostel not found', 404, 'HOSTEL_NOT_FOUND');
  }
  if (hostel.wardenId !== actor.id) {
    throw new AppError('You can only manage your assigned hostel', 403, 'FORBIDDEN');
  }
}

export function toUtcDateOnly(input: Date | string): Date {
  const d = typeof input === 'string' ? new Date(input) : input;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function dayOfWeekFromDate(
  date: Date,
): 'MONDAY' | 'TUESDAY' | 'WEDNESDAY' | 'THURSDAY' | 'FRIDAY' | 'SATURDAY' | 'SUNDAY' {
  const map = [
    'SUNDAY',
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ] as const;
  return map[date.getUTCDay()];
}
