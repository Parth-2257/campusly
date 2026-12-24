import { PlacementApplicationStatus, PlacementPostingStatus, Prisma, Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  COMPANY_LOGO_POLICY,
  PLACEMENT_ATTACHMENT_POLICY,
  persistUploadedFile,
  removeStoredFile,
  RESUME_PDF_POLICY,
} from '../../utils/storage.util.js';
import { notify } from '../notifications/notifications.service.js';
import type {
  ApplyToPostingInput,
  CreateCompanyInput,
  CreatePostingInput,
  ExtraQuestion,
  ListApplicantsQuery,
  ListCompaniesQuery,
  ListPostingsQuery,
  UpdateApplicationStatusInput,
  UpdateCompanyInput,
  UpdatePlacementProfileInput,
  UpdatePostingInput,
} from './placements.validation.js';

export interface StudentEligibilityCandidate {
  departmentCode: string | null;
  cgpa: number | null;
  graduationYear: number | null;
}

export interface PostingEligibilityCriteria {
  eligibleDepartments: string[];
  minCgpa: number | null;
  graduationYears: number[];
}

export interface EligibilityResult {
  eligible: boolean;
  reasons: string[];
}

export function isPlacementManager(role: Role): boolean {
  return role === Role.PLACEMENT_OFFICER || role === Role.ADMIN;
}

/**
 * Pure eligibility evaluator shared by listing, detail view, application guard, and unit tests.
 */
export function evaluateEligibility(
  candidate: StudentEligibilityCandidate,
  criteria: PostingEligibilityCriteria,
): EligibilityResult {
  const reasons: string[] = [];

  if (criteria.eligibleDepartments.length > 0) {
    const normalizedAllowed = criteria.eligibleDepartments.map((d) => d.toUpperCase());
    const studentDept = candidate.departmentCode?.toUpperCase() ?? null;
    if (!studentDept) {
      reasons.push(`Department not set (allowed: ${normalizedAllowed.join(', ')})`);
    } else if (!normalizedAllowed.includes(studentDept)) {
      reasons.push(
        `Department ${studentDept} not eligible (allowed: ${normalizedAllowed.join(', ')})`,
      );
    }
  }

  if (criteria.minCgpa !== null && criteria.minCgpa !== undefined) {
    if (candidate.cgpa === null || candidate.cgpa === undefined) {
      reasons.push(`CGPA not set in your placement profile (minimum ${criteria.minCgpa} required)`);
    } else if (candidate.cgpa < criteria.minCgpa) {
      reasons.push(
        `CGPA ${candidate.cgpa.toFixed(2)} is below minimum ${criteria.minCgpa.toFixed(2)}`,
      );
    }
  }

  if (criteria.graduationYears.length > 0) {
    if (candidate.graduationYear === null || candidate.graduationYear === undefined) {
      reasons.push(
        `Graduation year not set in your placement profile (allowed: ${criteria.graduationYears.join(', ')})`,
      );
    } else if (!criteria.graduationYears.includes(candidate.graduationYear)) {
      reasons.push(
        `Graduation year ${candidate.graduationYear} not eligible (allowed: ${criteria.graduationYears.join(', ')})`,
      );
    }
  }

  return { eligible: reasons.length === 0, reasons };
}

export function isPastDeadline(deadline: Date, now = new Date()): boolean {
  return now.getTime() > deadline.getTime();
}

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

function parseExtraQuestions(value: Prisma.JsonValue | null | undefined): ExtraQuestion[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is ExtraQuestion => {
    return (
      typeof item === 'object' &&
      item !== null &&
      typeof (item as ExtraQuestion).id === 'string' &&
      typeof (item as ExtraQuestion).label === 'string'
    );
  });
}

async function getStudentCandidate(userId: string): Promise<StudentEligibilityCandidate> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      department: { select: { code: true } },
      placementProfile: {
        select: { cgpa: true, graduationYear: true },
      },
    },
  });

  return {
    departmentCode: user?.department?.code ?? null,
    cgpa: user?.placementProfile?.cgpa ?? null,
    graduationYear: user?.placementProfile?.graduationYear ?? null,
  };
}

// ============================================================================
// Metadata & Student Placement Profile
// ============================================================================

export async function getPlacementsMeta(authUser: AuthUser) {
  const [departments, companies, profile] = await Promise.all([
    prisma.department.findMany({
      orderBy: { code: 'asc' },
      select: { id: true, code: true, name: true },
    }),
    prisma.company.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, industry: true },
    }),
    prisma.placementProfile.findUnique({ where: { userId: authUser.id } }),
  ]);

  return {
    departments,
    companies,
    canManage: isPlacementManager(authUser.role),
    profile,
  };
}

export async function getMyPlacementProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      rollNumber: true,
      year: true,
      semester: true,
      department: { select: { id: true, code: true, name: true } },
      placementProfile: true,
    },
  });
  if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    rollNumber: user.rollNumber,
    year: user.year,
    semester: user.semester,
    department: user.department,
    cgpa: user.placementProfile?.cgpa ?? null,
    graduationYear: user.placementProfile?.graduationYear ?? null,
    skills: user.placementProfile?.skills ?? [],
    linkedinUrl: user.placementProfile?.linkedinUrl ?? null,
    githubUrl: user.placementProfile?.githubUrl ?? null,
    portfolioUrl: user.placementProfile?.portfolioUrl ?? null,
  };
}

export async function updateMyPlacementProfile(userId: string, input: UpdatePlacementProfileInput) {
  await prisma.placementProfile.upsert({
    where: { userId },
    create: {
      userId,
      cgpa: input.cgpa ?? null,
      graduationYear: input.graduationYear ?? null,
      skills: input.skills ?? [],
      linkedinUrl: input.linkedinUrl ?? null,
      githubUrl: input.githubUrl ?? null,
      portfolioUrl: input.portfolioUrl ?? null,
    },
    update: {
      ...(input.cgpa !== undefined ? { cgpa: input.cgpa } : {}),
      ...(input.graduationYear !== undefined ? { graduationYear: input.graduationYear } : {}),
      ...(input.skills !== undefined ? { skills: input.skills } : {}),
      ...(input.linkedinUrl !== undefined ? { linkedinUrl: input.linkedinUrl } : {}),
      ...(input.githubUrl !== undefined ? { githubUrl: input.githubUrl } : {}),
      ...(input.portfolioUrl !== undefined ? { portfolioUrl: input.portfolioUrl } : {}),
    },
  });

  return getMyPlacementProfile(userId);
}

// ============================================================================
// Companies (Placement Officer / Admin manage)
// ============================================================================

export async function listCompanies(query: ListCompaniesQuery) {
  const where: Prisma.CompanyWhereInput = query.search
    ? {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { industry: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
        ],
      }
    : {};

  const companies = await prisma.company.findMany({
    where,
    orderBy: { name: 'asc' },
    include: {
      _count: { select: { postings: true } },
    },
  });

  return companies.map((company) => ({
    id: company.id,
    name: company.name,
    website: company.website,
    industry: company.industry,
    description: company.description,
    hasLogo: Boolean(company.logoUrl),
    logoUrl: company.logoUrl ? `/placements/companies/${company.id}/logo` : null,
    postingsCount: company._count.postings,
    createdAt: company.createdAt,
  }));
}

export async function getCompanyLogo(companyId: string) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { logoUrl: true, logoName: true, logoMimeType: true },
  });
  if (!company?.logoUrl) {
    throw new AppError('Company logo not found', 404, 'FILE_NOT_FOUND');
  }
  return {
    url: company.logoUrl,
    name: company.logoName || 'logo.png',
    mimeType: company.logoMimeType || 'image/png',
  };
}

export async function createCompany(
  authUser: AuthUser,
  input: CreateCompanyInput,
  logoFile?: Express.Multer.File,
) {
  const existing = await prisma.company.findUnique({
    where: { name: input.name },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(`Company "${input.name}" already exists`, 409, 'COMPANY_EXISTS');
  }

  let storedLogo: { url: string; name: string; mimeType: string; size: number } | null = null;
  if (logoFile) {
    storedLogo = await persistUploadedFile(logoFile, COMPANY_LOGO_POLICY);
  }

  const company = await prisma.company.create({
    data: {
      name: input.name,
      website: input.website ?? null,
      industry: input.industry ?? null,
      description: input.description ?? null,
      createdById: authUser.id,
      ...(storedLogo
        ? {
            logoUrl: storedLogo.url,
            logoName: storedLogo.name,
            logoMimeType: storedLogo.mimeType,
            logoSize: storedLogo.size,
          }
        : {}),
    },
    include: { _count: { select: { postings: true } } },
  });

  return {
    id: company.id,
    name: company.name,
    website: company.website,
    industry: company.industry,
    description: company.description,
    hasLogo: Boolean(company.logoUrl),
    logoUrl: company.logoUrl ? `/placements/companies/${company.id}/logo` : null,
    postingsCount: company._count.postings,
    createdAt: company.createdAt,
  };
}

export async function updateCompany(
  companyId: string,
  input: UpdateCompanyInput,
  logoFile?: Express.Multer.File,
) {
  const existing = await prisma.company.findUnique({ where: { id: companyId } });
  if (!existing) throw new AppError('Company not found', 404, 'COMPANY_NOT_FOUND');

  if (input.name && input.name !== existing.name) {
    const duplicate = await prisma.company.findUnique({
      where: { name: input.name },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppError(`Company "${input.name}" already exists`, 409, 'COMPANY_EXISTS');
    }
  }

  let storedLogo: { url: string; name: string; mimeType: string; size: number } | null = null;
  if (logoFile) {
    storedLogo = await persistUploadedFile(logoFile, COMPANY_LOGO_POLICY);
  }

  const updated = await prisma.company.update({
    where: { id: companyId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.website !== undefined ? { website: input.website } : {}),
      ...(input.industry !== undefined ? { industry: input.industry } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(storedLogo
        ? {
            logoUrl: storedLogo.url,
            logoName: storedLogo.name,
            logoMimeType: storedLogo.mimeType,
            logoSize: storedLogo.size,
          }
        : {}),
    },
    include: { _count: { select: { postings: true } } },
  });

  if (storedLogo && existing.logoUrl) {
    await removeStoredFile(existing.logoUrl);
  }

  return {
    id: updated.id,
    name: updated.name,
    website: updated.website,
    industry: updated.industry,
    description: updated.description,
    hasLogo: Boolean(updated.logoUrl),
    logoUrl: updated.logoUrl ? `/placements/companies/${updated.id}/logo` : null,
    postingsCount: updated._count.postings,
    createdAt: updated.createdAt,
  };
}

export async function deleteCompany(companyId: string) {
  const existing = await prisma.company.findUnique({ where: { id: companyId } });
  if (!existing) throw new AppError('Company not found', 404, 'COMPANY_NOT_FOUND');

  await prisma.company.delete({ where: { id: companyId } });
  if (existing.logoUrl) await removeStoredFile(existing.logoUrl);
  return { id: companyId, deleted: true };
}

// ============================================================================
// Postings
// ============================================================================

async function validateDepartmentCodes(codes: string[]): Promise<void> {
  if (codes.length === 0) return;
  const normalized = Array.from(new Set(codes.map((c) => c.toUpperCase())));
  const found = await prisma.department.findMany({
    where: { code: { in: normalized } },
    select: { code: true },
  });
  const foundSet = new Set(found.map((d) => d.code.toUpperCase()));
  const missing = normalized.filter((c) => !foundSet.has(c));
  if (missing.length > 0) {
    throw new AppError(
      `Unknown department code(s): ${missing.join(', ')}`,
      400,
      'INVALID_DEPARTMENTS',
    );
  }
}

export async function listPostings(authUser: AuthUser, query: ListPostingsQuery) {
  const manager = isPlacementManager(authUser.role);
  const where: Prisma.PlacementPostingWhereInput = {};

  if (!manager) {
    where.status = { not: PlacementPostingStatus.DRAFT };
    if (query.status && query.status !== PlacementPostingStatus.DRAFT) {
      where.status = query.status;
    }
  } else if (query.status) {
    where.status = query.status;
  }

  if (query.type) where.type = query.type;
  if (query.companyId) where.companyId = query.companyId;
  if (query.location) {
    where.location = { contains: query.location, mode: 'insensitive' };
  }
  if (query.department) {
    const deptCode = query.department.toUpperCase();
    where.OR = [
      { eligibleDepartments: { has: deptCode } },
      { eligibleDepartments: { isEmpty: true } },
    ];
  }
  if (query.deadlineBefore) {
    const dt = new Date(query.deadlineBefore);
    if (!Number.isNaN(dt.getTime())) {
      where.deadline = { lte: dt };
    }
  }
  if (query.bookmarkedOnly) {
    where.bookmarks = { some: { userId: authUser.id } };
  }
  if (query.search) {
    const searchOr: Prisma.PlacementPostingWhereInput[] = [
      { title: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
      { location: { contains: query.search, mode: 'insensitive' } },
      { company: { name: { contains: query.search, mode: 'insensitive' } } },
    ];
    if (where.AND) {
      (where.AND as Prisma.PlacementPostingWhereInput[]).push({ OR: searchOr });
    } else {
      where.AND = [{ OR: searchOr }];
    }
  }

  const orderBy: Prisma.PlacementPostingOrderByWithRelationInput =
    query.sortBy === 'newest'
      ? { createdAt: 'desc' }
      : query.sortBy === 'package'
        ? { packageLpa: 'desc' }
        : { deadline: 'asc' };

  const [postings, candidate] = await Promise.all([
    prisma.placementPosting.findMany({
      where,
      orderBy,
      include: {
        company: {
          select: { id: true, name: true, industry: true, website: true, logoUrl: true },
        },
        _count: { select: { applications: true, bookmarks: true } },
        bookmarks: { where: { userId: authUser.id }, select: { id: true } },
        applications: {
          where: { userId: authUser.id },
          select: { id: true, status: true, appliedAt: true, interviewAt: true },
        },
      },
    }),
    getStudentCandidate(authUser.id),
  ]);

  const now = new Date();
  let mapped = postings.map((p) => {
    const eligibility = evaluateEligibility(candidate, {
      eligibleDepartments: p.eligibleDepartments,
      minCgpa: p.minCgpa,
      graduationYears: p.graduationYears,
    });
    const myApp = p.applications[0] ?? null;

    return {
      id: p.id,
      title: p.title,
      type: p.type,
      status: p.status,
      location: p.location,
      workMode: p.workMode,
      compensationLabel: p.compensationLabel,
      packageLpa: p.packageLpa,
      stipendMonthly: p.stipendMonthly,
      eligibleDepartments: p.eligibleDepartments,
      minCgpa: p.minCgpa,
      graduationYears: p.graduationYears,
      requiredSkills: p.requiredSkills,
      extraQuestions: parseExtraQuestions(p.extraQuestions),
      deadline: p.deadline,
      isExpired: isPastDeadline(p.deadline, now),
      description: p.description,
      hasAttachment: Boolean(p.attachmentUrl),
      attachmentName: p.attachmentName,
      company: {
        id: p.company.id,
        name: p.company.name,
        industry: p.company.industry,
        website: p.company.website,
        hasLogo: Boolean(p.company.logoUrl),
        logoUrl: p.company.logoUrl ? `/placements/companies/${p.company.id}/logo` : null,
      },
      applicationsCount: p._count.applications,
      bookmarksCount: p._count.bookmarks,
      isBookmarked: p.bookmarks.length > 0,
      myApplication: myApp,
      eligibility,
      createdAt: p.createdAt,
    };
  });

  if (query.eligibleOnly) {
    mapped = mapped.filter((p) => p.eligibility.eligible);
  }

  const total = mapped.length;
  const skip = (query.page - 1) * query.limit;
  const items = mapped.slice(skip, skip + query.limit);

  return {
    items,
    profileIncomplete: candidate.cgpa === null || candidate.graduationYear === null,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getPostingDetail(authUser: AuthUser, postingId: string) {
  const manager = isPlacementManager(authUser.role);
  const p = await prisma.placementPosting.findUnique({
    where: { id: postingId },
    include: {
      company: {
        select: {
          id: true,
          name: true,
          industry: true,
          website: true,
          description: true,
          logoUrl: true,
        },
      },
      _count: { select: { applications: true, bookmarks: true } },
      bookmarks: { where: { userId: authUser.id }, select: { id: true } },
      applications: {
        where: { userId: authUser.id },
        select: {
          id: true,
          status: true,
          coverNote: true,
          answers: true,
          appliedAt: true,
          interviewAt: true,
          interviewNotes: true,
          offeredPackageLpa: true,
          resumeId: true,
          resumeFileName: true,
        },
      },
    },
  });

  if (!p || (!manager && p.status === PlacementPostingStatus.DRAFT)) {
    throw new AppError('Posting not found', 404, 'POSTING_NOT_FOUND');
  }

  const candidate = await getStudentCandidate(authUser.id);
  const eligibility = evaluateEligibility(candidate, {
    eligibleDepartments: p.eligibleDepartments,
    minCgpa: p.minCgpa,
    graduationYears: p.graduationYears,
  });

  return {
    id: p.id,
    title: p.title,
    type: p.type,
    status: p.status,
    location: p.location,
    workMode: p.workMode,
    compensationLabel: p.compensationLabel,
    packageLpa: p.packageLpa,
    stipendMonthly: p.stipendMonthly,
    eligibleDepartments: p.eligibleDepartments,
    minCgpa: p.minCgpa,
    graduationYears: p.graduationYears,
    requiredSkills: p.requiredSkills,
    extraQuestions: parseExtraQuestions(p.extraQuestions),
    deadline: p.deadline,
    isExpired: isPastDeadline(p.deadline),
    description: p.description,
    hasAttachment: Boolean(p.attachmentUrl),
    attachmentName: p.attachmentName,
    company: {
      id: p.company.id,
      name: p.company.name,
      industry: p.company.industry,
      website: p.company.website,
      description: p.company.description,
      hasLogo: Boolean(p.company.logoUrl),
      logoUrl: p.company.logoUrl ? `/placements/companies/${p.company.id}/logo` : null,
    },
    applicationsCount: p._count.applications,
    bookmarksCount: p._count.bookmarks,
    isBookmarked: p.bookmarks.length > 0,
    myApplication: p.applications[0] ?? null,
    eligibility,
    createdAt: p.createdAt,
  };
}

export async function getPostingAttachment(postingId: string) {
  const posting = await prisma.placementPosting.findUnique({
    where: { id: postingId },
    select: { attachmentUrl: true, attachmentName: true, attachmentMimeType: true },
  });
  if (!posting?.attachmentUrl) {
    throw new AppError('Attachment not found', 404, 'FILE_NOT_FOUND');
  }
  return {
    url: posting.attachmentUrl,
    name: posting.attachmentName || 'attachment.pdf',
    mimeType: posting.attachmentMimeType || 'application/pdf',
  };
}

export async function createPosting(
  authUser: AuthUser,
  input: CreatePostingInput,
  attachmentFile?: Express.Multer.File,
) {
  const company = await prisma.company.findUnique({
    where: { id: input.companyId },
    select: { id: true, name: true },
  });
  if (!company) throw new AppError('Company not found', 404, 'COMPANY_NOT_FOUND');

  await validateDepartmentCodes(input.eligibleDepartments);

  let storedFile: { url: string; name: string; mimeType: string; size: number } | null = null;
  if (attachmentFile) {
    storedFile = await persistUploadedFile(attachmentFile, PLACEMENT_ATTACHMENT_POLICY);
  }

  const created = await prisma.placementPosting.create({
    data: {
      companyId: input.companyId,
      createdById: authUser.id,
      title: input.title,
      type: input.type,
      status: input.status,
      location: input.location,
      workMode: input.workMode ?? null,
      compensationLabel: input.compensationLabel,
      packageLpa: input.packageLpa ?? null,
      stipendMonthly: input.stipendMonthly ?? null,
      eligibleDepartments: input.eligibleDepartments,
      minCgpa: input.minCgpa ?? null,
      graduationYears: input.graduationYears,
      requiredSkills: input.requiredSkills,
      extraQuestions: input.extraQuestions ?? [],
      deadline: input.deadline,
      description: input.description,
      ...(storedFile
        ? {
            attachmentUrl: storedFile.url,
            attachmentName: storedFile.name,
            attachmentMimeType: storedFile.mimeType,
            attachmentSize: storedFile.size,
          }
        : {}),
    },
    include: {
      company: { select: { id: true, name: true, industry: true, logoUrl: true } },
    },
  });

  if (created.status === PlacementPostingStatus.OPEN) {
    // Non-blocking notification to eligible students
    void (async () => {
      const students = await prisma.user.findMany({
        where: { role: Role.STUDENT, isActive: true },
        select: {
          id: true,
          department: { select: { code: true } },
          placementProfile: { select: { cgpa: true, graduationYear: true } },
        },
      });
      const recipientIds = students
        .filter(
          (s) =>
            evaluateEligibility(
              {
                departmentCode: s.department?.code ?? null,
                cgpa: s.placementProfile?.cgpa ?? null,
                graduationYear: s.placementProfile?.graduationYear ?? null,
              },
              {
                eligibleDepartments: created.eligibleDepartments,
                minCgpa: created.minCgpa,
                graduationYears: created.graduationYears,
              },
            ).eligible,
        )
        .map((s) => s.id);
      if (recipientIds.length > 0) {
        await notify(recipientIds, {
          type: 'PLACEMENT',
          title: `New ${created.type === 'INTERNSHIP' ? 'Internship' : 'Job'}: ${company.name}`,
          body: `${created.title} (${created.compensationLabel}) — Apply before ${created.deadline.toLocaleDateString()}.`,
          link: `/placements?postingId=${created.id}`,
          metadata: { postingId: created.id },
        });
      }
    })().catch(() => {});
  }

  return getPostingDetail(authUser, created.id);
}

export async function updatePosting(
  authUser: AuthUser,
  postingId: string,
  input: UpdatePostingInput,
  attachmentFile?: Express.Multer.File,
) {
  const existing = await prisma.placementPosting.findUnique({ where: { id: postingId } });
  if (!existing) throw new AppError('Posting not found', 404, 'POSTING_NOT_FOUND');

  if (input.companyId) {
    const company = await prisma.company.findUnique({
      where: { id: input.companyId },
      select: { id: true },
    });
    if (!company) throw new AppError('Company not found', 404, 'COMPANY_NOT_FOUND');
  }

  if (input.eligibleDepartments) {
    await validateDepartmentCodes(input.eligibleDepartments);
  }

  let storedFile: { url: string; name: string; mimeType: string; size: number } | null = null;
  if (attachmentFile) {
    storedFile = await persistUploadedFile(attachmentFile, PLACEMENT_ATTACHMENT_POLICY);
  }

  await prisma.placementPosting.update({
    where: { id: postingId },
    data: {
      ...(input.companyId !== undefined ? { companyId: input.companyId } : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.workMode !== undefined ? { workMode: input.workMode } : {}),
      ...(input.compensationLabel !== undefined
        ? { compensationLabel: input.compensationLabel }
        : {}),
      ...(input.packageLpa !== undefined ? { packageLpa: input.packageLpa } : {}),
      ...(input.stipendMonthly !== undefined ? { stipendMonthly: input.stipendMonthly } : {}),
      ...(input.eligibleDepartments !== undefined
        ? { eligibleDepartments: input.eligibleDepartments }
        : {}),
      ...(input.minCgpa !== undefined ? { minCgpa: input.minCgpa } : {}),
      ...(input.graduationYears !== undefined ? { graduationYears: input.graduationYears } : {}),
      ...(input.requiredSkills !== undefined ? { requiredSkills: input.requiredSkills } : {}),
      ...(input.extraQuestions !== undefined ? { extraQuestions: input.extraQuestions } : {}),
      ...(input.deadline !== undefined ? { deadline: input.deadline } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(storedFile
        ? {
            attachmentUrl: storedFile.url,
            attachmentName: storedFile.name,
            attachmentMimeType: storedFile.mimeType,
            attachmentSize: storedFile.size,
          }
        : {}),
    },
  });

  if (storedFile && existing.attachmentUrl) {
    await removeStoredFile(existing.attachmentUrl);
  }

  return getPostingDetail(authUser, postingId);
}

export async function deletePosting(postingId: string) {
  const existing = await prisma.placementPosting.findUnique({ where: { id: postingId } });
  if (!existing) throw new AppError('Posting not found', 404, 'POSTING_NOT_FOUND');

  await prisma.placementPosting.delete({ where: { id: postingId } });
  if (existing.attachmentUrl) await removeStoredFile(existing.attachmentUrl);
  return { id: postingId, deleted: true };
}

// ============================================================================
// Bookmarks & Deadline Reminders
// ============================================================================

export async function addBookmark(userId: string, postingId: string) {
  const posting = await prisma.placementPosting.findUnique({
    where: { id: postingId },
    select: { id: true, status: true },
  });
  if (!posting || posting.status === PlacementPostingStatus.DRAFT) {
    throw new AppError('Posting not found', 404, 'POSTING_NOT_FOUND');
  }

  await prisma.placementBookmark.upsert({
    where: { postingId_userId: { postingId, userId } },
    create: { postingId, userId },
    update: {},
  });

  return { postingId, bookmarked: true };
}

export async function removeBookmark(userId: string, postingId: string) {
  await prisma.placementBookmark.deleteMany({ where: { postingId, userId } });
  return { postingId, bookmarked: false };
}

export async function getUpcomingBookmarkReminders(userId: string, hoursAhead = 72) {
  const now = new Date();
  const cutoff = new Date(now.getTime() + hoursAhead * 60 * 60 * 1000);

  const bookmarks = await prisma.placementBookmark.findMany({
    where: {
      userId,
      posting: {
        status: PlacementPostingStatus.OPEN,
        deadline: { gte: now, lte: cutoff },
      },
    },
    include: {
      posting: {
        select: {
          id: true,
          title: true,
          type: true,
          deadline: true,
          company: { select: { name: true } },
          applications: { where: { userId }, select: { id: true } },
        },
      },
    },
    orderBy: { posting: { deadline: 'asc' } },
  });

  return bookmarks
    .filter((b) => b.posting.applications.length === 0)
    .map((b) => ({
      postingId: b.posting.id,
      title: b.posting.title,
      companyName: b.posting.company.name,
      type: b.posting.type,
      deadline: b.posting.deadline,
      hoursLeft: Math.max(
        1,
        Math.round((b.posting.deadline.getTime() - now.getTime()) / 3_600_000),
      ),
    }));
}

export async function sendBookmarkDeadlineReminders(hoursAhead = 48) {
  const now = new Date();
  const cutoff = new Date(now.getTime() + hoursAhead * 60 * 60 * 1000);

  const bookmarks = await prisma.placementBookmark.findMany({
    where: {
      posting: {
        status: PlacementPostingStatus.OPEN,
        deadline: { gte: now, lte: cutoff },
      },
    },
    include: {
      posting: {
        select: {
          id: true,
          title: true,
          deadline: true,
          company: { select: { name: true } },
          applications: { select: { userId: true } },
        },
      },
    },
  });

  let notificationsSent = 0;
  for (const bm of bookmarks) {
    const alreadyApplied = bm.posting.applications.some((a) => a.userId === bm.userId);
    if (alreadyApplied) continue;

    const hoursLeft = Math.max(
      1,
      Math.round((bm.posting.deadline.getTime() - now.getTime()) / 3_600_000),
    );
    const result = await notify(bm.userId, {
      type: 'PLACEMENT',
      title: `Deadline soon: ${bm.posting.company.name}`,
      body: `Saved posting "${bm.posting.title}" closes in about ${hoursLeft}h.`,
      link: `/placements?postingId=${bm.posting.id}`,
      metadata: { postingId: bm.posting.id, kind: 'DEADLINE_REMINDER' },
    });
    notificationsSent += result.createdCount;
  }

  return { notificationsSent };
}

// ============================================================================
// Applications
// ============================================================================

export async function applyToPosting(
  authUser: AuthUser,
  postingId: string,
  input: ApplyToPostingInput,
  resumeFile?: Express.Multer.File,
) {
  if (authUser.role !== Role.STUDENT) {
    throw new AppError('Only students can apply to placement postings', 403, 'FORBIDDEN');
  }

  const posting = await prisma.placementPosting.findUnique({
    where: { id: postingId },
    include: { company: { select: { name: true } } },
  });

  if (!posting || posting.status === PlacementPostingStatus.DRAFT) {
    throw new AppError('Posting not found', 404, 'POSTING_NOT_FOUND');
  }

  if (posting.status !== PlacementPostingStatus.OPEN) {
    throw new AppError('This posting is no longer accepting applications', 400, 'POSTING_CLOSED');
  }

  if (isPastDeadline(posting.deadline)) {
    throw new AppError('Application deadline has passed', 400, 'DEADLINE_PASSED');
  }

  const existing = await prisma.placementApplication.findUnique({
    where: { postingId_userId: { postingId, userId: authUser.id } },
    select: { id: true },
  });
  if (existing) {
    throw new AppError('You have already applied to this posting', 409, 'DUPLICATE_APPLICATION');
  }

  const candidate = await getStudentCandidate(authUser.id);
  const eligibility = evaluateEligibility(candidate, {
    eligibleDepartments: posting.eligibleDepartments,
    minCgpa: posting.minCgpa,
    graduationYears: posting.graduationYears,
  });
  if (!eligibility.eligible) {
    throw new AppError(
      `You are not eligible for this posting: ${eligibility.reasons.join('; ')}`,
      403,
      'NOT_ELIGIBLE',
      { reasons: eligibility.reasons },
    );
  }

  // Validate required extra questions
  const questions = parseExtraQuestions(posting.extraQuestions);
  const answers = input.answers ?? {};
  for (const q of questions) {
    if (q.required && (!answers[q.id] || !answers[q.id].trim())) {
      throw new AppError(
        `Please answer the required question: "${q.label}"`,
        400,
        'MISSING_ANSWER',
      );
    }
  }

  if (!input.resumeId && !resumeFile) {
    throw new AppError(
      'Please select a Resume Builder resume or upload a PDF resume',
      400,
      'RESUME_REQUIRED',
    );
  }

  let resumeSnapshot: Prisma.InputJsonValue | undefined;
  let resumeIdToLink: string | null = null;
  if (input.resumeId) {
    const resume = await prisma.resume.findUnique({ where: { id: input.resumeId } });
    if (!resume || resume.userId !== authUser.id) {
      throw new AppError('Selected resume not found', 404, 'RESUME_NOT_FOUND');
    }
    resumeIdToLink = resume.id;
    resumeSnapshot = {
      id: resume.id,
      title: resume.title,
      template: resume.template,
      sectionOrder: resume.sectionOrder,
      personalInfo: resume.personalInfo,
      summary: resume.summary,
      education: resume.education,
      experience: resume.experience,
      projects: resume.projects,
      skills: resume.skills,
      certifications: resume.certifications,
      achievements: resume.achievements,
      links: resume.links,
    } as Prisma.InputJsonValue;
  }

  let storedResume: { url: string; name: string; mimeType: string; size: number } | null = null;
  if (resumeFile) {
    storedResume = await persistUploadedFile(resumeFile, RESUME_PDF_POLICY);
  }

  const created = await prisma.placementApplication.create({
    data: {
      postingId,
      userId: authUser.id,
      resumeId: resumeIdToLink,
      ...(resumeSnapshot !== undefined ? { resumeSnapshot } : {}),
      ...(storedResume
        ? {
            resumeFileUrl: storedResume.url,
            resumeFileName: storedResume.name,
            resumeFileMimeType: storedResume.mimeType,
            resumeFileSize: storedResume.size,
          }
        : {}),
      coverNote: input.coverNote ?? null,
      answers,
      status: PlacementApplicationStatus.APPLIED,
    },
    include: {
      posting: {
        select: {
          id: true,
          title: true,
          type: true,
          compensationLabel: true,
          deadline: true,
          company: { select: { id: true, name: true } },
        },
      },
    },
  });

  void notify(authUser.id, {
    type: 'PLACEMENT',
    title: `Application submitted: ${posting.company.name}`,
    body: `Your application for "${posting.title}" has been received.`,
    link: '/placements?tab=applications',
    metadata: { applicationId: created.id, postingId },
  }).catch(() => {});

  return created;
}

export async function listMyApplications(userId: string) {
  return prisma.placementApplication.findMany({
    where: { userId },
    orderBy: { appliedAt: 'desc' },
    include: {
      posting: {
        select: {
          id: true,
          title: true,
          type: true,
          location: true,
          compensationLabel: true,
          deadline: true,
          status: true,
          company: { select: { id: true, name: true, logoUrl: true } },
        },
      },
    },
  });
}

export async function listPostingApplicants(postingId: string, query: ListApplicantsQuery) {
  const posting = await prisma.placementPosting.findUnique({
    where: { id: postingId },
    select: {
      id: true,
      title: true,
      type: true,
      deadline: true,
      company: { select: { id: true, name: true } },
    },
  });
  if (!posting) throw new AppError('Posting not found', 404, 'POSTING_NOT_FOUND');

  const where: Prisma.PlacementApplicationWhereInput = {
    postingId,
    ...(query.status ? { status: query.status } : {}),
  };

  const applications = await prisma.placementApplication.findMany({
    where,
    orderBy: { appliedAt: 'desc' },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          rollNumber: true,
          year: true,
          semester: true,
          department: { select: { id: true, code: true, name: true } },
          placementProfile: {
            select: {
              cgpa: true,
              graduationYear: true,
              skills: true,
              linkedinUrl: true,
              githubUrl: true,
            },
          },
        },
      },
    },
  });

  let filtered = applications;
  if (query.department) {
    const dept = query.department.toUpperCase();
    filtered = filtered.filter((a) => a.user.department?.code.toUpperCase() === dept);
  }
  if (query.minCgpa !== undefined) {
    filtered = filtered.filter((a) => (a.user.placementProfile?.cgpa ?? -1) >= query.minCgpa!);
  }
  if (query.search) {
    const q = query.search.toLowerCase();
    filtered = filtered.filter(
      (a) =>
        a.user.name.toLowerCase().includes(q) ||
        a.user.email.toLowerCase().includes(q) ||
        (a.user.rollNumber ?? '').toLowerCase().includes(q),
    );
  }

  return {
    posting,
    applicants: filtered.map((a) => ({
      id: a.id,
      status: a.status,
      coverNote: a.coverNote,
      answers: a.answers,
      interviewAt: a.interviewAt,
      interviewNotes: a.interviewNotes,
      officerNotes: a.officerNotes,
      offeredPackageLpa: a.offeredPackageLpa,
      appliedAt: a.appliedAt,
      updatedAt: a.updatedAt,
      hasResumeSnapshot: Boolean(a.resumeSnapshot),
      hasResumeFile: Boolean(a.resumeFileUrl),
      resumeFileName: a.resumeFileName,
      resumeSnapshot: a.resumeSnapshot,
      user: a.user,
    })),
  };
}

export async function updateApplicationStatus(
  applicationId: string,
  input: UpdateApplicationStatusInput,
) {
  const existing = await prisma.placementApplication.findUnique({
    where: { id: applicationId },
    include: {
      posting: {
        select: { id: true, title: true, packageLpa: true, company: { select: { name: true } } },
      },
    },
  });
  if (!existing) throw new AppError('Application not found', 404, 'APPLICATION_NOT_FOUND');

  const updated = await prisma.placementApplication.update({
    where: { id: applicationId },
    data: {
      status: input.status,
      ...(input.interviewAt !== undefined ? { interviewAt: input.interviewAt } : {}),
      ...(input.interviewNotes !== undefined ? { interviewNotes: input.interviewNotes } : {}),
      ...(input.officerNotes !== undefined ? { officerNotes: input.officerNotes } : {}),
      ...(input.offeredPackageLpa !== undefined
        ? { offeredPackageLpa: input.offeredPackageLpa }
        : input.status === PlacementApplicationStatus.SELECTED &&
            existing.offeredPackageLpa === null
          ? { offeredPackageLpa: existing.posting.packageLpa }
          : {}),
    },
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  });

  const statusLabel = input.status.replace(/_/g, ' ').toLowerCase();
  void notify(existing.userId, {
    type: 'PLACEMENT',
    title: `Application update: ${existing.posting.company.name}`,
    body: `Your status for "${existing.posting.title}" is now ${statusLabel}.`,
    link: '/placements?tab=applications',
    metadata: { applicationId, postingId: existing.posting.id, status: input.status },
  }).catch(() => {});

  return updated;
}

export async function exportPostingApplicantsCsv(postingId: string) {
  const { posting, applicants } = await listPostingApplicants(postingId, {});
  const headers = [
    'Name',
    'Email',
    'Roll Number',
    'Department',
    'CGPA',
    'Graduation Year',
    'Status',
    'Offered Package (LPA)',
    'Interview At',
    'Applied At',
    'Resume Type',
  ];

  const rows = applicants.map((a) => [
    a.user.name,
    a.user.email,
    a.user.rollNumber ?? '',
    a.user.department?.code ?? '',
    a.user.placementProfile?.cgpa ?? '',
    a.user.placementProfile?.graduationYear ?? '',
    a.status,
    a.offeredPackageLpa ?? '',
    a.interviewAt ? new Date(a.interviewAt).toISOString() : '',
    new Date(a.appliedAt).toISOString(),
    a.hasResumeFile ? 'PDF Upload' : a.hasResumeSnapshot ? 'Resume Builder' : 'None',
  ]);

  const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  const slug = posting.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40);
  return { filename: `applicants-${slug}.csv`, csv };
}

export async function getApplicationResumeAccess(authUser: AuthUser, applicationId: string) {
  const application = await prisma.placementApplication.findUnique({
    where: { id: applicationId },
    select: {
      id: true,
      userId: true,
      resumeSnapshot: true,
      resumeFileUrl: true,
      resumeFileName: true,
      resumeFileMimeType: true,
    },
  });
  if (!application) throw new AppError('Application not found', 404, 'APPLICATION_NOT_FOUND');

  const allowed = application.userId === authUser.id || isPlacementManager(authUser.role);
  if (!allowed) {
    throw new AppError('You do not have permission to view this resume', 403, 'FORBIDDEN');
  }

  return application;
}

// ============================================================================
// Statistics Dashboard
// ============================================================================

export async function getPlacementStats() {
  const [students, selectedApps, allAppsCount, openPostingsCount, companiesCount] =
    await Promise.all([
      prisma.user.findMany({
        where: { role: Role.STUDENT, isActive: true },
        select: { id: true, department: { select: { code: true, name: true } } },
      }),
      prisma.placementApplication.findMany({
        where: { status: PlacementApplicationStatus.SELECTED },
        select: {
          userId: true,
          offeredPackageLpa: true,
          user: { select: { department: { select: { code: true, name: true } } } },
          posting: {
            select: {
              packageLpa: true,
              company: { select: { id: true, name: true } },
            },
          },
        },
      }),
      prisma.placementApplication.count(),
      prisma.placementPosting.count({ where: { status: PlacementPostingStatus.OPEN } }),
      prisma.company.count(),
    ]);

  const deptTotals = new Map<
    string,
    { code: string; name: string; totalStudents: number; placedStudents: Set<string> }
  >();
  for (const s of students) {
    const code = s.department?.code ?? 'UNASSIGNED';
    const name = s.department?.name ?? 'Unassigned';
    if (!deptTotals.has(code)) {
      deptTotals.set(code, { code, name, totalStudents: 0, placedStudents: new Set() });
    }
    deptTotals.get(code)!.totalStudents += 1;
  }

  const recruiterCounts = new Map<string, { companyId: string; name: string; offers: number }>();
  const packages: number[] = [];
  const placedStudentIds = new Set<string>();

  for (const app of selectedApps) {
    placedStudentIds.add(app.userId);
    const deptCode = app.user.department?.code ?? 'UNASSIGNED';
    if (!deptTotals.has(deptCode)) {
      deptTotals.set(deptCode, {
        code: deptCode,
        name: app.user.department?.name ?? 'Unassigned',
        totalStudents: 0,
        placedStudents: new Set(),
      });
    }
    deptTotals.get(deptCode)!.placedStudents.add(app.userId);

    const company = app.posting.company;
    if (!recruiterCounts.has(company.id)) {
      recruiterCounts.set(company.id, { companyId: company.id, name: company.name, offers: 0 });
    }
    recruiterCounts.get(company.id)!.offers += 1;

    const pkg = app.offeredPackageLpa ?? app.posting.packageLpa;
    if (typeof pkg === 'number' && pkg > 0) {
      packages.push(pkg);
    }
  }

  const averagePackageLpa =
    packages.length > 0
      ? Number((packages.reduce((sum, val) => sum + val, 0) / packages.length).toFixed(2))
      : 0;
  const highestPackageLpa = packages.length > 0 ? Math.max(...packages) : 0;

  const departmentBreakdown = Array.from(deptTotals.values())
    .map((d) => ({
      code: d.code,
      name: d.name,
      totalStudents: d.totalStudents,
      placedStudents: d.placedStudents.size,
      placementPercentage:
        d.totalStudents > 0
          ? Number(((d.placedStudents.size / d.totalStudents) * 100).toFixed(1))
          : 0,
    }))
    .sort((a, b) => b.placementPercentage - a.placementPercentage);

  const topRecruiters = Array.from(recruiterCounts.values())
    .sort((a, b) => b.offers - a.offers)
    .slice(0, 6);

  return {
    totalOffers: selectedApps.length,
    uniqueStudentsPlaced: placedStudentIds.size,
    totalStudents: students.length,
    overallPlacementPercentage:
      students.length > 0
        ? Number(((placedStudentIds.size / students.length) * 100).toFixed(1))
        : 0,
    averagePackageLpa,
    highestPackageLpa,
    totalApplications: allAppsCount,
    openPostings: openPostingsCount,
    companiesCount,
    departmentBreakdown,
    topRecruiters,
  };
}
