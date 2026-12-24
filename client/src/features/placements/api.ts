import { api, downloadProtectedFile, type ApiResponse } from '../../lib/api';

export type PlacementPostingType = 'JOB' | 'INTERNSHIP';
export type PlacementPostingStatus = 'DRAFT' | 'OPEN' | 'CLOSED';
export type PlacementApplicationStatus =
  'APPLIED' | 'SHORTLISTED' | 'INTERVIEW_SCHEDULED' | 'SELECTED' | 'REJECTED';

export interface ExtraQuestion {
  id: string;
  label: string;
  required: boolean;
}

export interface DepartmentOption {
  id: string;
  code: string;
  name: string;
}

export interface PlacementProfile {
  userId?: string;
  name?: string;
  email?: string;
  rollNumber?: string | null;
  year?: number | null;
  semester?: number | null;
  department?: DepartmentOption | null;
  cgpa: number | null;
  graduationYear: number | null;
  skills: string[];
  linkedinUrl: string | null;
  githubUrl: string | null;
  portfolioUrl: string | null;
}

export interface Company {
  id: string;
  name: string;
  website: string | null;
  industry: string | null;
  description: string | null;
  hasLogo: boolean;
  logoUrl: string | null;
  postingsCount: number;
  createdAt: string;
}

export interface PlacementPosting {
  id: string;
  title: string;
  type: PlacementPostingType;
  status: PlacementPostingStatus;
  location: string;
  workMode: string | null;
  compensationLabel: string;
  packageLpa: number | null;
  stipendMonthly: number | null;
  eligibleDepartments: string[];
  minCgpa: number | null;
  graduationYears: number[];
  requiredSkills: string[];
  extraQuestions: ExtraQuestion[];
  deadline: string;
  isExpired: boolean;
  description: string;
  hasAttachment: boolean;
  attachmentName: string | null;
  company: {
    id: string;
    name: string;
    industry: string | null;
    website: string | null;
    description?: string | null;
    hasLogo: boolean;
    logoUrl: string | null;
  };
  applicationsCount: number;
  bookmarksCount: number;
  isBookmarked: boolean;
  myApplication: {
    id: string;
    status: PlacementApplicationStatus;
    appliedAt: string;
    interviewAt: string | null;
    interviewNotes?: string | null;
    offeredPackageLpa?: number | null;
  } | null;
  eligibility: {
    eligible: boolean;
    reasons: string[];
  };
  createdAt: string;
}

export interface PlacementsMeta {
  departments: DepartmentOption[];
  companies: Array<{ id: string; name: string; industry: string | null }>;
  canManage: boolean;
  profile: PlacementProfile | null;
}

export interface MyApplicationItem {
  id: string;
  status: PlacementApplicationStatus;
  coverNote: string | null;
  interviewAt: string | null;
  interviewNotes: string | null;
  offeredPackageLpa: number | null;
  appliedAt: string;
  updatedAt: string;
  posting: {
    id: string;
    title: string;
    type: PlacementPostingType;
    location: string;
    compensationLabel: string;
    deadline: string;
    status: PlacementPostingStatus;
    company: { id: string; name: string; logoUrl: string | null };
  };
}

export interface ApplicantItem {
  id: string;
  status: PlacementApplicationStatus;
  coverNote: string | null;
  answers: Record<string, string> | null;
  interviewAt: string | null;
  interviewNotes: string | null;
  officerNotes: string | null;
  offeredPackageLpa: number | null;
  appliedAt: string;
  updatedAt: string;
  hasResumeSnapshot: boolean;
  hasResumeFile: boolean;
  resumeFileName: string | null;
  resumeSnapshot: Record<string, unknown> | null;
  user: {
    id: string;
    name: string;
    email: string;
    rollNumber: string | null;
    year: number | null;
    semester: number | null;
    department: DepartmentOption | null;
    placementProfile: {
      cgpa: number | null;
      graduationYear: number | null;
      skills: string[];
      linkedinUrl: string | null;
      githubUrl: string | null;
    } | null;
  };
}

export interface BookmarkReminder {
  postingId: string;
  title: string;
  companyName: string;
  type: PlacementPostingType;
  deadline: string;
  hoursLeft: number;
}

export interface PlacementStats {
  totalOffers: number;
  uniqueStudentsPlaced: number;
  totalStudents: number;
  overallPlacementPercentage: number;
  averagePackageLpa: number;
  highestPackageLpa: number;
  totalApplications: number;
  openPostings: number;
  companiesCount: number;
  departmentBreakdown: Array<{
    code: string;
    name: string;
    totalStudents: number;
    placedStudents: number;
    placementPercentage: number;
  }>;
  topRecruiters: Array<{
    companyId: string;
    name: string;
    offers: number;
  }>;
}

export async function fetchPlacementsMeta(): Promise<PlacementsMeta> {
  const { data } = await api.get<ApiResponse<PlacementsMeta>>('/placements/meta');
  return data.data;
}

export async function fetchPlacementProfile(): Promise<PlacementProfile> {
  const { data } = await api.get<ApiResponse<PlacementProfile>>('/placements/profile');
  return data.data;
}

export async function updatePlacementProfile(payload: {
  cgpa: number | null;
  graduationYear: number | null;
  skills: string[];
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  portfolioUrl?: string | null;
}): Promise<PlacementProfile> {
  const { data } = await api.put<ApiResponse<PlacementProfile>>('/placements/profile', payload);
  return data.data;
}

export async function fetchCompanies(search?: string): Promise<Company[]> {
  const { data } = await api.get<ApiResponse<Company[]>>('/placements/companies', {
    params: search ? { search } : undefined,
  });
  return data.data;
}

export async function createCompany(payload: {
  name: string;
  website?: string;
  industry?: string;
  description?: string;
  logo?: File | null;
}): Promise<Company> {
  const form = new FormData();
  form.append('name', payload.name);
  if (payload.website) form.append('website', payload.website);
  if (payload.industry) form.append('industry', payload.industry);
  if (payload.description) form.append('description', payload.description);
  if (payload.logo) form.append('logo', payload.logo);
  const { data } = await api.post<ApiResponse<Company>>('/placements/companies', form);
  return data.data;
}

export async function updateCompany(
  id: string,
  payload: {
    name?: string;
    website?: string;
    industry?: string;
    description?: string;
    logo?: File | null;
  },
): Promise<Company> {
  const form = new FormData();
  if (payload.name !== undefined) form.append('name', payload.name);
  if (payload.website !== undefined) form.append('website', payload.website);
  if (payload.industry !== undefined) form.append('industry', payload.industry);
  if (payload.description !== undefined) form.append('description', payload.description);
  if (payload.logo) form.append('logo', payload.logo);
  const { data } = await api.patch<ApiResponse<Company>>(`/placements/companies/${id}`, form);
  return data.data;
}

export async function deleteCompany(id: string): Promise<void> {
  await api.delete(`/placements/companies/${id}`);
}

export async function fetchPostings(params: {
  search?: string;
  type?: PlacementPostingType;
  status?: PlacementPostingStatus;
  companyId?: string;
  department?: string;
  location?: string;
  deadlineBefore?: string;
  eligibleOnly?: boolean;
  bookmarkedOnly?: boolean;
  sortBy?: 'deadline' | 'newest' | 'package';
  page?: number;
  limit?: number;
}): Promise<{
  items: PlacementPosting[];
  profileIncomplete: boolean;
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const { data } = await api.get<
    ApiResponse<{
      items: PlacementPosting[];
      profileIncomplete: boolean;
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>
  >('/placements/postings', { params });
  return data.data;
}

export async function createPosting(payload: {
  companyId: string;
  title: string;
  type: PlacementPostingType;
  status: PlacementPostingStatus;
  location: string;
  workMode?: string;
  compensationLabel: string;
  packageLpa?: string;
  stipendMonthly?: string;
  eligibleDepartments: string[];
  minCgpa?: string;
  graduationYears: number[];
  requiredSkills: string[];
  extraQuestions: ExtraQuestion[];
  deadline: string;
  description: string;
  attachment?: File | null;
}): Promise<PlacementPosting> {
  const form = new FormData();
  form.append('companyId', payload.companyId);
  form.append('title', payload.title);
  form.append('type', payload.type);
  form.append('status', payload.status);
  form.append('location', payload.location);
  if (payload.workMode) form.append('workMode', payload.workMode);
  form.append('compensationLabel', payload.compensationLabel);
  if (payload.packageLpa) form.append('packageLpa', payload.packageLpa);
  if (payload.stipendMonthly) form.append('stipendMonthly', payload.stipendMonthly);
  form.append('eligibleDepartments', JSON.stringify(payload.eligibleDepartments));
  if (payload.minCgpa) form.append('minCgpa', payload.minCgpa);
  form.append('graduationYears', JSON.stringify(payload.graduationYears));
  form.append('requiredSkills', JSON.stringify(payload.requiredSkills));
  form.append('extraQuestions', JSON.stringify(payload.extraQuestions));
  form.append('deadline', payload.deadline);
  form.append('description', payload.description);
  if (payload.attachment) form.append('attachment', payload.attachment);
  const { data } = await api.post<ApiResponse<PlacementPosting>>('/placements/postings', form);
  return data.data;
}

export async function deletePosting(id: string): Promise<void> {
  await api.delete(`/placements/postings/${id}`);
}

export async function downloadPostingAttachment(
  postingId: string,
  filename: string,
): Promise<void> {
  await downloadProtectedFile(`/placements/postings/${postingId}/attachment`, filename);
}

export async function toggleBookmark(postingId: string, isBookmarked: boolean): Promise<void> {
  if (isBookmarked) {
    await api.delete(`/placements/postings/${postingId}/bookmark`);
  } else {
    await api.post(`/placements/postings/${postingId}/bookmark`);
  }
}

export async function fetchBookmarkReminders(): Promise<BookmarkReminder[]> {
  const { data } = await api.get<ApiResponse<BookmarkReminder[]>>(
    '/placements/bookmarks/reminders',
  );
  return data.data;
}

export async function dispatchDeadlineReminders(
  hoursAhead = 48,
): Promise<{ notificationsSent: number }> {
  const { data } = await api.post<ApiResponse<{ notificationsSent: number }>>(
    '/placements/reminders/send',
    { hoursAhead },
  );
  return data.data;
}

export async function applyToPosting(
  postingId: string,
  payload: {
    resumeId?: string;
    resumeFile?: File | null;
    coverNote?: string;
    answers?: Record<string, string>;
  },
): Promise<void> {
  const form = new FormData();
  if (payload.resumeId) form.append('resumeId', payload.resumeId);
  if (payload.resumeFile) form.append('resumeFile', payload.resumeFile);
  if (payload.coverNote) form.append('coverNote', payload.coverNote);
  if (payload.answers) form.append('answers', JSON.stringify(payload.answers));
  await api.post(`/placements/postings/${postingId}/apply`, form);
}

export async function fetchMyApplications(): Promise<MyApplicationItem[]> {
  const { data } = await api.get<ApiResponse<MyApplicationItem[]>>('/placements/applications/me');
  return data.data;
}

export async function fetchPostingApplicants(
  postingId: string,
  params?: {
    status?: PlacementApplicationStatus;
    department?: string;
    minCgpa?: number;
    search?: string;
  },
): Promise<{
  posting: {
    id: string;
    title: string;
    type: PlacementPostingType;
    deadline: string;
    company: { id: string; name: string };
  };
  applicants: ApplicantItem[];
}> {
  const { data } = await api.get<
    ApiResponse<{
      posting: {
        id: string;
        title: string;
        type: PlacementPostingType;
        deadline: string;
        company: { id: string; name: string };
      };
      applicants: ApplicantItem[];
    }>
  >(`/placements/postings/${postingId}/applications`, { params });
  return data.data;
}

export async function updateApplicationStatus(
  applicationId: string,
  payload: {
    status: PlacementApplicationStatus;
    interviewAt?: string | null;
    interviewNotes?: string | null;
    officerNotes?: string | null;
    offeredPackageLpa?: number | null;
  },
): Promise<void> {
  await api.patch(`/placements/applications/${applicationId}/status`, payload);
}

export async function exportApplicantsCsv(postingId: string): Promise<void> {
  await downloadProtectedFile(
    `/placements/postings/${postingId}/applications/export`,
    `applicants-${postingId}.csv`,
  );
}

export async function downloadApplicationResumePdf(
  applicationId: string,
  filename: string,
): Promise<void> {
  await downloadProtectedFile(`/placements/applications/${applicationId}/resume`, filename);
}

export async function fetchPlacementStats(): Promise<PlacementStats> {
  const { data } = await api.get<ApiResponse<PlacementStats>>('/placements/stats');
  return data.data;
}
