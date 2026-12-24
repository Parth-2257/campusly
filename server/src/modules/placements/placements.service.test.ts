import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PlacementApplicationStatus,
  PlacementPostingStatus,
  PlacementPostingType,
  Role,
} from '@prisma/client';
import { requireRole } from '../../middleware/auth.middleware.js';
import type { NextFunction, Request, Response } from 'express';

const mockPrisma = {
  user: { findUnique: vi.fn() },
  placementPosting: { findUnique: vi.fn() },
  placementApplication: { findUnique: vi.fn(), create: vi.fn() },
  resume: { findUnique: vi.fn() },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));
vi.mock('../notifications/notifications.service.js', () => ({
  notify: vi.fn(async () => ({ createdCount: 1, pushedCount: 0 })),
}));

const {
  applyToPosting,
  escapeCsvCell,
  evaluateEligibility,
  getApplicationResumeAccess,
  isPastDeadline,
} = await import('./placements.service.js');

const student = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };
const otherStudent = { id: 'stu-2', email: 's2@campusly.local', role: Role.STUDENT };
const officer = { id: 'po-1', email: 'placement@campusly.local', role: Role.PLACEMENT_OFFICER };
const admin = { id: 'adm-1', email: 'admin@campusly.local', role: Role.ADMIN };

describe('placements eligibility logic', () => {
  it('approves candidate matching department, CGPA, and graduation year', () => {
    const result = evaluateEligibility(
      { departmentCode: 'CSE', cgpa: 8.5, graduationYear: 2027 },
      { eligibleDepartments: ['CSE', 'IT'], minCgpa: 7.5, graduationYears: [2027] },
    );
    expect(result).toEqual({ eligible: true, reasons: [] });
  });

  it('approves any candidate when criteria are unrestricted', () => {
    const result = evaluateEligibility(
      { departmentCode: null, cgpa: null, graduationYear: null },
      { eligibleDepartments: [], minCgpa: null, graduationYears: [] },
    );
    expect(result.eligible).toBe(true);
  });

  it('returns clear reasons for every failed eligibility check', () => {
    const result = evaluateEligibility(
      { departmentCode: 'ME', cgpa: 6.4, graduationYear: 2028 },
      { eligibleDepartments: ['CSE', 'IT'], minCgpa: 7.5, graduationYears: [2027] },
    );
    expect(result.eligible).toBe(false);
    expect(result.reasons).toHaveLength(3);
    expect(result.reasons[0]).toContain('ME');
    expect(result.reasons[1]).toContain('6.40');
    expect(result.reasons[2]).toContain('2028');
  });

  it('flags missing CGPA or graduation year clearly', () => {
    const result = evaluateEligibility(
      { departmentCode: 'CSE', cgpa: null, graduationYear: null },
      { eligibleDepartments: ['CSE'], minCgpa: 7.0, graduationYears: [2027] },
    );
    expect(result.eligible).toBe(false);
    expect(result.reasons[0]).toContain('CGPA not set');
    expect(result.reasons[1]).toContain('Graduation year not set');
  });
});

describe('placements deadline & duplicate application checks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('correctly detects past deadlines', () => {
    const now = new Date('2026-12-25T10:00:00Z');
    expect(isPastDeadline(new Date('2026-12-25T09:59:59Z'), now)).toBe(true);
    expect(isPastDeadline(new Date('2026-12-25T10:00:01Z'), now)).toBe(false);
  });

  it('blocks applications after deadline', async () => {
    mockPrisma.placementPosting.findUnique.mockResolvedValue({
      id: 'post-1',
      title: 'SDE Intern',
      type: PlacementPostingType.INTERNSHIP,
      status: PlacementPostingStatus.OPEN,
      deadline: new Date(Date.now() - 60_000),
      eligibleDepartments: [],
      minCgpa: null,
      graduationYears: [],
      extraQuestions: [],
      company: { name: 'Acme' },
    });

    await expect(applyToPosting(student, 'post-1', { resumeId: 'res-1' })).rejects.toMatchObject({
      statusCode: 400,
      code: 'DEADLINE_PASSED',
    });
  });

  it('prevents duplicate applications', async () => {
    mockPrisma.placementPosting.findUnique.mockResolvedValue({
      id: 'post-1',
      title: 'SDE Intern',
      type: PlacementPostingType.INTERNSHIP,
      status: PlacementPostingStatus.OPEN,
      deadline: new Date(Date.now() + 86_400_000),
      eligibleDepartments: [],
      minCgpa: null,
      graduationYears: [],
      extraQuestions: [],
      company: { name: 'Acme' },
    });
    mockPrisma.placementApplication.findUnique.mockResolvedValue({ id: 'app-existing' });

    await expect(applyToPosting(student, 'post-1', { resumeId: 'res-1' })).rejects.toMatchObject({
      statusCode: 409,
      code: 'DUPLICATE_APPLICATION',
    });
  });

  it('blocks non-students from applying', async () => {
    await expect(applyToPosting(officer, 'post-1', { resumeId: 'res-1' })).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });
  });

  it('enforces eligibility server-side on apply', async () => {
    mockPrisma.placementPosting.findUnique.mockResolvedValue({
      id: 'post-1',
      title: 'ML Engineer',
      type: PlacementPostingType.JOB,
      status: PlacementPostingStatus.OPEN,
      deadline: new Date(Date.now() + 86_400_000),
      eligibleDepartments: ['CSE'],
      minCgpa: 8.0,
      graduationYears: [2027],
      extraQuestions: [],
      company: { name: 'Acme' },
    });
    mockPrisma.placementApplication.findUnique.mockResolvedValue(null);
    mockPrisma.user.findUnique.mockResolvedValue({
      department: { code: 'ECE' },
      placementProfile: { cgpa: 7.2, graduationYear: 2027 },
    });

    await expect(applyToPosting(student, 'post-1', { resumeId: 'res-1' })).rejects.toMatchObject({
      statusCode: 403,
      code: 'NOT_ELIGIBLE',
    });
  });

  it('creates application with resume snapshot for eligible student', async () => {
    mockPrisma.placementPosting.findUnique.mockResolvedValue({
      id: 'post-1',
      title: 'Backend Engineer',
      type: PlacementPostingType.JOB,
      status: PlacementPostingStatus.OPEN,
      deadline: new Date(Date.now() + 86_400_000),
      eligibleDepartments: ['CSE'],
      minCgpa: 7.5,
      graduationYears: [2027],
      extraQuestions: [{ id: 'q1', label: 'Why Acme?', required: true }],
      company: { name: 'Acme' },
    });
    mockPrisma.placementApplication.findUnique.mockResolvedValue(null);
    mockPrisma.user.findUnique.mockResolvedValue({
      department: { code: 'CSE' },
      placementProfile: { cgpa: 8.4, graduationYear: 2027 },
    });
    mockPrisma.resume.findUnique.mockResolvedValue({
      id: 'res-1',
      userId: 'stu-1',
      title: 'SDE v1',
      template: 'MODERN',
      sectionOrder: ['summary'],
      personalInfo: { fullName: 'Aarav' },
      summary: 'Summary',
      education: [],
      experience: [],
      projects: [],
      skills: [],
      certifications: [],
      achievements: [],
      links: [],
    });
    mockPrisma.placementApplication.create.mockResolvedValue({
      id: 'app-new',
      status: PlacementApplicationStatus.APPLIED,
    });

    const created = await applyToPosting(student, 'post-1', {
      resumeId: 'res-1',
      answers: { q1: 'Strong systems focus' },
    });
    expect(created.id).toBe('app-new');
    expect(mockPrisma.placementApplication.create).toHaveBeenCalledTimes(1);
  });
});

describe('placements role permissions & CSV safety', () => {
  it('restricts officer routes to PLACEMENT_OFFICER and ADMIN', () => {
    const guard = requireRole(Role.PLACEMENT_OFFICER, Role.ADMIN);

    const runGuard = (role: Role) => {
      let capturedError: unknown = null;
      const req = { user: { id: 'u1', email: 'u@x.com', role } } as Request;
      const res = {} as Response;
      const next: NextFunction = (err) => {
        capturedError = err ?? null;
      };
      guard(req, res, next);
      return capturedError;
    };

    expect(runGuard(officer.role)).toBeNull();
    expect(runGuard(admin.role)).toBeNull();
    expect(runGuard(student.role)).toMatchObject({ statusCode: 403 });
    expect(runGuard(Role.TEACHER)).toMatchObject({ statusCode: 403 });
  });

  it('allows applicant, officer, and admin to view submitted resume, blocking other students', async () => {
    mockPrisma.placementApplication.findUnique.mockResolvedValue({
      id: 'app-1',
      userId: 'stu-1',
      resumeSnapshot: { title: 'SDE' },
      resumeFileUrl: null,
      resumeFileName: null,
      resumeFileMimeType: null,
    });

    await expect(getApplicationResumeAccess(student, 'app-1')).resolves.toMatchObject({
      id: 'app-1',
    });
    await expect(getApplicationResumeAccess(officer, 'app-1')).resolves.toMatchObject({
      id: 'app-1',
    });
    await expect(getApplicationResumeAccess(admin, 'app-1')).resolves.toMatchObject({
      id: 'app-1',
    });
    await expect(getApplicationResumeAccess(otherStudent, 'app-1')).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it('escapes formula injection characters in CSV export', () => {
    expect(escapeCsvCell('=1+1')).toBe("'=1+1");
    expect(escapeCsvCell('hello, world')).toBe('"hello, world"');
  });
});
