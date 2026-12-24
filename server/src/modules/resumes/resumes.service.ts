import { Role } from '@prisma/client';
import { prisma } from '../../config/db.js';
import type { AuthUser } from '../../types/express.js';
import { AppError } from '../../utils/AppError.js';
import {
  DEFAULT_SECTION_ORDER,
  type AchievementItem,
  type CertificationItem,
  type CreateResumeInput,
  type EducationItem,
  type ExperienceItem,
  type LinkItem,
  type PersonalInfo,
  type ProjectItem,
  type SkillGroup,
  type UpdateResumeInput,
} from './resumes.validation.js';

export interface ResumeScoreCheck {
  key: string;
  label: string;
  passed: boolean;
  points: number;
  maxPoints: number;
  tip: string;
}

export interface ResumeScoreResult {
  score: number;
  maxScore: number;
  grade: 'Excellent' | 'Good' | 'Needs Work';
  checks: ResumeScoreCheck[];
}

export interface ResumeScoreInput {
  personalInfo: Partial<PersonalInfo>;
  summary: string;
  education: EducationItem[];
  experience: ExperienceItem[];
  projects: ProjectItem[];
  skills: SkillGroup[];
  certifications: CertificationItem[];
  achievements: AchievementItem[];
  links: LinkItem[];
}

const QUANTIFIED_PATTERN =
  /\b\d+(?:\.\d+)?(?:\s*%|\+|x|k|m|lpa|ms|s|hrs?|users?|students?|downloads?|requests?|lines?)\b/i;

/**
 * Pure rule-based ATS resume completeness & quality checker.
 */
export function computeResumeScore(data: ResumeScoreInput): ResumeScoreResult {
  const checks: ResumeScoreCheck[] = [];

  const hasBasicContact = Boolean(
    data.personalInfo.fullName?.trim() &&
    data.personalInfo.email?.trim() &&
    data.personalInfo.phone?.trim(),
  );
  checks.push({
    key: 'contact',
    label: 'Complete contact details',
    passed: hasBasicContact,
    points: hasBasicContact ? 15 : 0,
    maxPoints: 15,
    tip: hasBasicContact
      ? 'Name, email, and phone are filled in.'
      : 'Add your full name, email address, and phone number.',
  });

  const summaryLen = data.summary.trim().length;
  const summaryIdeal = summaryLen >= 80 && summaryLen <= 450;
  checks.push({
    key: 'summary',
    label: 'Focused professional summary',
    passed: summaryIdeal,
    points: summaryIdeal ? 15 : summaryLen > 0 ? 5 : 0,
    maxPoints: 15,
    tip: summaryIdeal
      ? 'Great summary length (80–450 characters).'
      : summaryLen === 0
        ? 'Add a 2–3 sentence summary highlighting your strengths and goal.'
        : summaryLen < 80
          ? 'Expand your summary slightly (aim for 80–450 characters).'
          : 'Trim your summary under 450 characters so recruiters scan it quickly.',
  });

  const hasEducation = data.education.some((e) => e.institution.trim() && e.degree.trim());
  checks.push({
    key: 'education',
    label: 'Education section populated',
    passed: hasEducation,
    points: hasEducation ? 15 : 0,
    maxPoints: 15,
    tip: hasEducation
      ? 'Education entry includes institution and degree.'
      : 'Add at least one education entry with institution and degree.',
  });

  const hasExpOrProj =
    data.experience.some((e) => e.company.trim() && e.role.trim()) ||
    data.projects.some((p) => p.name.trim());
  checks.push({
    key: 'experience_projects',
    label: 'Experience or projects included',
    passed: hasExpOrProj,
    points: hasExpOrProj ? 15 : 0,
    maxPoints: 15,
    tip: hasExpOrProj
      ? 'Includes hands-on experience or projects.'
      : 'Add at least one internship/experience or academic project.',
  });

  const totalSkills = data.skills.reduce(
    (sum, group) => sum + group.items.filter((i) => i.trim().length > 0).length,
    0,
  );
  const enoughSkills = totalSkills >= 5;
  checks.push({
    key: 'skills',
    label: 'At least 5 relevant skills',
    passed: enoughSkills,
    points: enoughSkills ? 15 : totalSkills > 0 ? 8 : 0,
    maxPoints: 15,
    tip: enoughSkills
      ? `${totalSkills} skills listed across ${data.skills.length} group(s).`
      : `Add ${Math.max(1, 5 - totalSkills)} more relevant technical or domain skills.`,
  });

  const allText = [
    ...data.experience.flatMap((e) => e.bullets),
    ...data.projects.flatMap((p) => p.bullets),
    ...data.achievements.map((a) => `${a.title} ${a.description}`),
  ].join(' ');
  const hasQuantified = QUANTIFIED_PATTERN.test(allText);
  checks.push({
    key: 'quantified',
    label: 'Quantified impact & metrics',
    passed: hasQuantified,
    points: hasQuantified ? 15 : 0,
    maxPoints: 15,
    tip: hasQuantified
      ? 'Good use of numbers/metrics to quantify your impact.'
      : 'Add measurable impact (e.g., "reduced latency by 30%", "500+ users").',
  });

  const hasExtras =
    data.certifications.some((c) => c.name.trim()) ||
    data.achievements.some((a) => a.title.trim()) ||
    data.links.some((l) => l.url.trim());
  checks.push({
    key: 'extras',
    label: 'Links, certifications, or achievements',
    passed: hasExtras,
    points: hasExtras ? 10 : 0,
    maxPoints: 10,
    tip: hasExtras
      ? 'Nice bonus context with links, certifications, or achievements.'
      : 'Include GitHub/LinkedIn links, certifications, or key achievements.',
  });

  const score = checks.reduce((sum, c) => sum + c.points, 0);
  const maxScore = checks.reduce((sum, c) => sum + c.maxPoints, 0);
  const grade: ResumeScoreResult['grade'] =
    score >= 80 ? 'Excellent' : score >= 55 ? 'Good' : 'Needs Work';

  return { score, maxScore, grade, checks };
}

function asArray<T>(val: unknown): T[] {
  return Array.isArray(val) ? (val as T[]) : [];
}

function formatResume(resume: {
  id: string;
  userId: string;
  title: string;
  template: string;
  isDefault: boolean;
  sectionOrder: string[];
  personalInfo: unknown;
  summary: string;
  education: unknown;
  experience: unknown;
  projects: unknown;
  skills: unknown;
  certifications: unknown;
  achievements: unknown;
  links: unknown;
  createdAt: Date;
  updatedAt: Date;
}) {
  const personalInfo = (resume.personalInfo ?? {}) as Partial<PersonalInfo>;
  const education = asArray<EducationItem>(resume.education);
  const experience = asArray<ExperienceItem>(resume.experience);
  const projects = asArray<ProjectItem>(resume.projects);
  const skills = asArray<SkillGroup>(resume.skills);
  const certifications = asArray<CertificationItem>(resume.certifications);
  const achievements = asArray<AchievementItem>(resume.achievements);
  const links = asArray<LinkItem>(resume.links);

  return {
    ...resume,
    personalInfo,
    education,
    experience,
    projects,
    skills,
    certifications,
    achievements,
    links,
    score: computeResumeScore({
      personalInfo,
      summary: resume.summary,
      education,
      experience,
      projects,
      skills,
      certifications,
      achievements,
      links,
    }),
  };
}

export async function getResumePrefill(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      name: true,
      email: true,
      phone: true,
      bio: true,
      rollNumber: true,
      year: true,
      department: { select: { name: true, code: true } },
      placementProfile: {
        select: {
          cgpa: true,
          graduationYear: true,
          skills: true,
          linkedinUrl: true,
          githubUrl: true,
          portfolioUrl: true,
        },
      },
    },
  });
  if (!user) throw new AppError('User not found', 404, 'USER_NOT_FOUND');

  const links: LinkItem[] = [];
  if (user.placementProfile?.linkedinUrl) {
    links.push({ id: 'lnk-linkedin', label: 'LinkedIn', url: user.placementProfile.linkedinUrl });
  }
  if (user.placementProfile?.githubUrl) {
    links.push({ id: 'lnk-github', label: 'GitHub', url: user.placementProfile.githubUrl });
  }
  if (user.placementProfile?.portfolioUrl) {
    links.push({
      id: 'lnk-portfolio',
      label: 'Portfolio',
      url: user.placementProfile.portfolioUrl,
    });
  }

  return {
    personalInfo: {
      fullName: user.name,
      headline: user.department ? `${user.department.code} Undergraduate` : 'Student',
      email: user.email,
      phone: user.phone ?? '',
      location: 'Campus',
      department: user.department?.name ?? '',
      rollNumber: user.rollNumber ?? '',
    },
    summary: user.bio ?? '',
    education: user.department
      ? [
          {
            id: 'edu-campusly',
            institution: 'Campusly Institute of Technology',
            degree: 'B.Tech',
            field: user.department.name,
            startYear: user.placementProfile?.graduationYear
              ? String(user.placementProfile.graduationYear - 4)
              : '',
            endYear: user.placementProfile?.graduationYear
              ? String(user.placementProfile.graduationYear)
              : '',
            score: user.placementProfile?.cgpa
              ? `CGPA ${user.placementProfile.cgpa.toFixed(2)}/10`
              : '',
            highlights: '',
          },
        ]
      : [],
    skills:
      user.placementProfile?.skills && user.placementProfile.skills.length > 0
        ? [{ id: 'sk-core', category: 'Core Skills', items: user.placementProfile.skills }]
        : [],
    links,
    sectionOrder: [...DEFAULT_SECTION_ORDER],
  };
}

export async function listMyResumes(userId: string) {
  const resumes = await prisma.resume.findMany({
    where: { userId },
    orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }],
  });
  return resumes.map(formatResume);
}

export async function getResumeById(authUser: AuthUser, resumeId: string) {
  const resume = await prisma.resume.findUnique({ where: { id: resumeId } });
  if (!resume) throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');

  if (resume.userId === authUser.id || authUser.role === Role.ADMIN) {
    return formatResume(resume);
  }

  if (authUser.role === Role.PLACEMENT_OFFICER) {
    const applicationRef = await prisma.placementApplication.findFirst({
      where: { resumeId },
      select: { id: true },
    });
    if (applicationRef) {
      return formatResume(resume);
    }
  }

  throw new AppError('You do not have permission to view this resume', 403, 'FORBIDDEN');
}

export async function createResume(userId: string, input: CreateResumeInput) {
  if (input.isDefault) {
    await prisma.resume.updateMany({ where: { userId }, data: { isDefault: false } });
  }

  const created = await prisma.resume.create({
    data: {
      userId,
      title: input.title,
      template: input.template,
      isDefault: input.isDefault ?? false,
      sectionOrder: input.sectionOrder ?? [...DEFAULT_SECTION_ORDER],
      personalInfo: input.personalInfo,
      summary: input.summary,
      education: input.education,
      experience: input.experience,
      projects: input.projects,
      skills: input.skills,
      certifications: input.certifications,
      achievements: input.achievements,
      links: input.links,
    },
  });

  return formatResume(created);
}

export async function updateResume(userId: string, resumeId: string, input: UpdateResumeInput) {
  const existing = await prisma.resume.findUnique({ where: { id: resumeId } });
  if (!existing) throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
  if (existing.userId !== userId) {
    throw new AppError('You can only edit your own resumes', 403, 'FORBIDDEN');
  }

  if (input.isDefault) {
    await prisma.resume.updateMany({
      where: { userId, id: { not: resumeId } },
      data: { isDefault: false },
    });
  }

  const updated = await prisma.resume.update({
    where: { id: resumeId },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.template !== undefined ? { template: input.template } : {}),
      ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
      ...(input.sectionOrder !== undefined ? { sectionOrder: input.sectionOrder } : {}),
      ...(input.personalInfo !== undefined ? { personalInfo: input.personalInfo } : {}),
      ...(input.summary !== undefined ? { summary: input.summary } : {}),
      ...(input.education !== undefined ? { education: input.education } : {}),
      ...(input.experience !== undefined ? { experience: input.experience } : {}),
      ...(input.projects !== undefined ? { projects: input.projects } : {}),
      ...(input.skills !== undefined ? { skills: input.skills } : {}),
      ...(input.certifications !== undefined ? { certifications: input.certifications } : {}),
      ...(input.achievements !== undefined ? { achievements: input.achievements } : {}),
      ...(input.links !== undefined ? { links: input.links } : {}),
    },
  });

  return formatResume(updated);
}

export async function duplicateResume(userId: string, resumeId: string) {
  const existing = await prisma.resume.findUnique({ where: { id: resumeId } });
  if (!existing) throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
  if (existing.userId !== userId) {
    throw new AppError('You can only duplicate your own resumes', 403, 'FORBIDDEN');
  }

  const created = await prisma.resume.create({
    data: {
      userId,
      title: `${existing.title} (Copy)`.slice(0, 120),
      template: existing.template,
      isDefault: false,
      sectionOrder: existing.sectionOrder,
      personalInfo: existing.personalInfo ?? {},
      summary: existing.summary,
      education: existing.education ?? [],
      experience: existing.experience ?? [],
      projects: existing.projects ?? [],
      skills: existing.skills ?? [],
      certifications: existing.certifications ?? [],
      achievements: existing.achievements ?? [],
      links: existing.links ?? [],
    },
  });

  return formatResume(created);
}

export async function deleteResume(userId: string, resumeId: string) {
  const existing = await prisma.resume.findUnique({ where: { id: resumeId } });
  if (!existing) throw new AppError('Resume not found', 404, 'RESUME_NOT_FOUND');
  if (existing.userId !== userId) {
    throw new AppError('You can only delete your own resumes', 403, 'FORBIDDEN');
  }

  await prisma.resume.delete({ where: { id: resumeId } });
  return { id: resumeId, deleted: true };
}
