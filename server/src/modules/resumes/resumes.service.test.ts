import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '@prisma/client';

const mockPrisma = {
  resume: { findUnique: vi.fn() },
  placementApplication: { findFirst: vi.fn() },
};

vi.mock('../../config/db.js', () => ({ prisma: mockPrisma }));

const { computeResumeScore, getResumeById } = await import('./resumes.service.js');

const owner = { id: 'stu-1', email: 's1@campusly.local', role: Role.STUDENT };
const otherStudent = { id: 'stu-2', email: 's2@campusly.local', role: Role.STUDENT };
const officer = { id: 'po-1', email: 'po@campusly.local', role: Role.PLACEMENT_OFFICER };
const admin = { id: 'adm-1', email: 'admin@campusly.local', role: Role.ADMIN };

describe('resume scoring engine', () => {
  it('awards 100/100 to a complete ATS-friendly resume with quantified impact', () => {
    const result = computeResumeScore({
      personalInfo: { fullName: 'Aarav Patel', email: 'aarav@campusly.local', phone: '9999999999' },
      summary:
        'Final-year computer science undergraduate specializing in distributed systems, backend APIs, and full-stack TypeScript web engineering with internship experience.',
      education: [
        {
          id: 'e1',
          institution: 'Campusly Institute',
          degree: 'B.Tech',
          field: 'CSE',
          startYear: '2023',
          endYear: '2027',
          score: '8.7',
          highlights: '',
        },
      ],
      experience: [
        {
          id: 'x1',
          company: 'Acme',
          role: 'SWE Intern',
          location: 'Remote',
          startDate: 'May 2025',
          endDate: 'Jul 2025',
          current: false,
          bullets: ['Reduced API response latency by 35% for 200k+ daily requests.'],
        },
      ],
      projects: [],
      skills: [
        { id: 's1', category: 'Core', items: ['TypeScript', 'React', 'Node.js', 'SQL', 'Docker'] },
      ],
      certifications: [],
      achievements: [],
      links: [{ id: 'l1', label: 'GitHub', url: 'https://github.com/aarav' }],
    });

    expect(result.score).toBe(100);
    expect(result.grade).toBe('Excellent');
    expect(result.checks.every((c) => c.passed)).toBe(true);
  });

  it('flags missing sections, overly long summary, and missing metrics', () => {
    const result = computeResumeScore({
      personalInfo: { fullName: 'Aarav' },
      summary: 'a'.repeat(500),
      education: [],
      experience: [],
      projects: [],
      skills: [{ id: 's1', category: 'Core', items: ['JS'] }],
      certifications: [],
      achievements: [],
      links: [],
    });

    expect(result.score).toBeLessThan(30);
    expect(result.grade).toBe('Needs Work');
    expect(result.checks.find((c) => c.key === 'summary')?.passed).toBe(false);
    expect(result.checks.find((c) => c.key === 'quantified')?.passed).toBe(false);
  });
});

describe('resume access permissions', () => {
  const sampleResume = {
    id: 'res-1',
    userId: 'stu-1',
    title: 'My Resume',
    template: 'MODERN',
    isDefault: true,
    sectionOrder: ['summary'],
    personalInfo: {},
    summary: '',
    education: [],
    experience: [],
    projects: [],
    skills: [],
    certifications: [],
    achievements: [],
    links: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.resume.findUnique.mockResolvedValue(sampleResume);
  });

  it('allows owner and admin to view a resume, and blocks other students', async () => {
    await expect(getResumeById(owner, 'res-1')).resolves.toMatchObject({ id: 'res-1' });
    await expect(getResumeById(admin, 'res-1')).resolves.toMatchObject({ id: 'res-1' });
    await expect(getResumeById(otherStudent, 'res-1')).rejects.toMatchObject({ statusCode: 403 });
  });

  it('allows placement officer only when resume was submitted to an application', async () => {
    mockPrisma.placementApplication.findFirst.mockResolvedValue(null);
    await expect(getResumeById(officer, 'res-1')).rejects.toMatchObject({ statusCode: 403 });

    mockPrisma.placementApplication.findFirst.mockResolvedValue({ id: 'app-1' });
    await expect(getResumeById(officer, 'res-1')).resolves.toMatchObject({ id: 'res-1' });
  });
});
