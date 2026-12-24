import { ResumeTemplate } from '@prisma/client';
import { z } from 'zod';

export const DEFAULT_SECTION_ORDER = [
  'summary',
  'education',
  'experience',
  'projects',
  'skills',
  'certifications',
  'achievements',
  'links',
] as const;

export const sectionKeySchema = z.enum(DEFAULT_SECTION_ORDER);

export const personalInfoSchema = z.object({
  fullName: z.string().trim().max(120).default(''),
  headline: z.string().trim().max(140).default(''),
  email: z.string().trim().max(160).default(''),
  phone: z.string().trim().max(40).default(''),
  location: z.string().trim().max(120).default(''),
  department: z.string().trim().max(120).default(''),
  rollNumber: z.string().trim().max(40).default(''),
});

export const educationItemSchema = z.object({
  id: z.string().min(1).max(60),
  institution: z.string().trim().max(160).default(''),
  degree: z.string().trim().max(160).default(''),
  field: z.string().trim().max(120).default(''),
  startYear: z.string().trim().max(20).default(''),
  endYear: z.string().trim().max(20).default(''),
  score: z.string().trim().max(40).default(''),
  highlights: z.string().trim().max(800).default(''),
});

export const experienceItemSchema = z.object({
  id: z.string().min(1).max(60),
  company: z.string().trim().max(140).default(''),
  role: z.string().trim().max(140).default(''),
  location: z.string().trim().max(120).default(''),
  startDate: z.string().trim().max(40).default(''),
  endDate: z.string().trim().max(40).default(''),
  current: z.boolean().default(false),
  bullets: z.array(z.string().trim().max(500)).max(15).default([]),
});

export const projectItemSchema = z.object({
  id: z.string().min(1).max(60),
  name: z.string().trim().max(140).default(''),
  techStack: z.string().trim().max(240).default(''),
  url: z.string().trim().max(300).default(''),
  date: z.string().trim().max(40).default(''),
  bullets: z.array(z.string().trim().max(500)).max(15).default([]),
});

export const skillGroupSchema = z.object({
  id: z.string().min(1).max(60),
  category: z.string().trim().max(80).default('Skills'),
  items: z.array(z.string().trim().max(60)).max(40).default([]),
});

export const certificationItemSchema = z.object({
  id: z.string().min(1).max(60),
  name: z.string().trim().max(160).default(''),
  issuer: z.string().trim().max(140).default(''),
  date: z.string().trim().max(40).default(''),
  url: z.string().trim().max(300).default(''),
});

export const achievementItemSchema = z.object({
  id: z.string().min(1).max(60),
  title: z.string().trim().max(180).default(''),
  description: z.string().trim().max(500).default(''),
  date: z.string().trim().max(40).default(''),
});

export const linkItemSchema = z.object({
  id: z.string().min(1).max(60),
  label: z.string().trim().max(80).default(''),
  url: z.string().trim().max(300).default(''),
});

export const resumeIdParamsSchema = z.object({
  id: z.string().min(1, 'Resume ID is required'),
});

export const createResumeSchema = z.object({
  title: z.string().trim().min(2).max(120),
  template: z.nativeEnum(ResumeTemplate).default(ResumeTemplate.MODERN),
  isDefault: z.boolean().optional().default(false),
  sectionOrder: z.array(sectionKeySchema).min(1).max(8).optional(),
  personalInfo: personalInfoSchema,
  summary: z.string().trim().max(2000).default(''),
  education: z.array(educationItemSchema).max(15).default([]),
  experience: z.array(experienceItemSchema).max(20).default([]),
  projects: z.array(projectItemSchema).max(20).default([]),
  skills: z.array(skillGroupSchema).max(15).default([]),
  certifications: z.array(certificationItemSchema).max(20).default([]),
  achievements: z.array(achievementItemSchema).max(20).default([]),
  links: z.array(linkItemSchema).max(15).default([]),
});

export const updateResumeSchema = createResumeSchema.partial();

export type CreateResumeInput = z.infer<typeof createResumeSchema>;
export type UpdateResumeInput = z.infer<typeof updateResumeSchema>;
export type PersonalInfo = z.infer<typeof personalInfoSchema>;
export type EducationItem = z.infer<typeof educationItemSchema>;
export type ExperienceItem = z.infer<typeof experienceItemSchema>;
export type ProjectItem = z.infer<typeof projectItemSchema>;
export type SkillGroup = z.infer<typeof skillGroupSchema>;
export type CertificationItem = z.infer<typeof certificationItemSchema>;
export type AchievementItem = z.infer<typeof achievementItemSchema>;
export type LinkItem = z.infer<typeof linkItemSchema>;
