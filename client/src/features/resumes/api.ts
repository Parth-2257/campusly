import { api, type ApiResponse } from '../../lib/api';

export type ResumeTemplate = 'CLASSIC' | 'MODERN' | 'MINIMAL';

export type ResumeSectionKey =
  | 'summary'
  | 'education'
  | 'experience'
  | 'projects'
  | 'skills'
  | 'certifications'
  | 'achievements'
  | 'links';

export const DEFAULT_SECTION_ORDER: ResumeSectionKey[] = [
  'summary',
  'education',
  'experience',
  'projects',
  'skills',
  'certifications',
  'achievements',
  'links',
];

export const SECTION_LABELS: Record<ResumeSectionKey, string> = {
  summary: 'Summary',
  education: 'Education',
  experience: 'Experience',
  projects: 'Projects',
  skills: 'Skills',
  certifications: 'Certifications',
  achievements: 'Achievements',
  links: 'Links',
};

export interface PersonalInfo {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  department: string;
  rollNumber: string;
}

export interface EducationItem {
  id: string;
  institution: string;
  degree: string;
  field: string;
  startYear: string;
  endYear: string;
  score: string;
  highlights: string;
}

export interface ExperienceItem {
  id: string;
  company: string;
  role: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  bullets: string[];
}

export interface ProjectItem {
  id: string;
  name: string;
  techStack: string;
  url: string;
  date: string;
  bullets: string[];
}

export interface SkillGroup {
  id: string;
  category: string;
  items: string[];
}

export interface CertificationItem {
  id: string;
  name: string;
  issuer: string;
  date: string;
  url: string;
}

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  date: string;
}

export interface LinkItem {
  id: string;
  label: string;
  url: string;
}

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

export interface ResumeDraft {
  title: string;
  template: ResumeTemplate;
  isDefault: boolean;
  sectionOrder: ResumeSectionKey[];
  personalInfo: PersonalInfo;
  summary: string;
  education: EducationItem[];
  experience: ExperienceItem[];
  projects: ProjectItem[];
  skills: SkillGroup[];
  certifications: CertificationItem[];
  achievements: AchievementItem[];
  links: LinkItem[];
}

export interface ResumeRecord extends ResumeDraft {
  id: string;
  userId: string;
  score: ResumeScoreResult;
  createdAt: string;
  updatedAt: string;
}

export interface ResumePrefill {
  personalInfo: PersonalInfo;
  summary: string;
  education: EducationItem[];
  skills: SkillGroup[];
  links: LinkItem[];
  sectionOrder: ResumeSectionKey[];
}

export async function fetchResumePrefill(): Promise<ResumePrefill> {
  const { data } = await api.get<ApiResponse<ResumePrefill>>('/resumes/prefill');
  return data.data;
}

export async function fetchMyResumes(): Promise<ResumeRecord[]> {
  const { data } = await api.get<ApiResponse<ResumeRecord[]>>('/resumes');
  return data.data;
}

export async function fetchResumeById(id: string): Promise<ResumeRecord> {
  const { data } = await api.get<ApiResponse<ResumeRecord>>(`/resumes/${id}`);
  return data.data;
}

export async function createResume(payload: ResumeDraft): Promise<ResumeRecord> {
  const { data } = await api.post<ApiResponse<ResumeRecord>>('/resumes', payload);
  return data.data;
}

export async function updateResume(
  id: string,
  payload: Partial<ResumeDraft>,
): Promise<ResumeRecord> {
  const { data } = await api.patch<ApiResponse<ResumeRecord>>(`/resumes/${id}`, payload);
  return data.data;
}

export async function duplicateResume(id: string): Promise<ResumeRecord> {
  const { data } = await api.post<ApiResponse<ResumeRecord>>(`/resumes/${id}/duplicate`);
  return data.data;
}

export async function deleteResume(id: string): Promise<void> {
  await api.delete(`/resumes/${id}`);
}
