import { api, downloadProtectedFile, type ApiResponse } from '../../lib/api';

export type AssignmentStatus = 'PENDING' | 'SUBMITTED' | 'LATE' | 'GRADED';

export interface AssignmentCourse {
  id: string;
  code: string;
  name: string;
  semester: number;
  department?: { id: string; code: string; name: string };
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  textContent: string | null;
  fileUrl: string | null;
  fileName: string | null;
  fileMimeType: string | null;
  fileSize: number | null;
  status: 'SUBMITTED' | 'LATE' | 'GRADED';
  isLate: boolean;
  submittedAt: string;
  marks: number | null;
  feedback: string | null;
  gradedAt: string | null;
  gradedBy?: { id: string; name: string } | null;
  student?: {
    id: string;
    name: string;
    email: string;
    rollNumber: string | null;
    section: string | null;
  };
}

export interface AssignmentItem {
  id: string;
  courseId: string;
  teacherId: string;
  title: string;
  description: string;
  dueDate: string;
  maxMarks: number;
  allowLateSubmission: boolean;
  attachmentUrl: string | null;
  attachmentName: string | null;
  attachmentSize: number | null;
  createdAt: string;
  course: AssignmentCourse;
  teacher: { id: string; name: string; email: string };
  status?: AssignmentStatus;
  mySubmission?: AssignmentSubmission | null;
  stats?: {
    enrolledCount: number;
    totalSubmissions: number;
    gradedCount: number;
    ungradedCount: number;
    lateCount: number;
  };
}

export interface AssignmentDashboardResponse {
  role: 'STUDENT' | 'TEACHER' | 'ADMIN';
  dueSoon?: Array<{
    id: string;
    title: string;
    dueDate: string;
    maxMarks: number;
    allowLateSubmission: boolean;
    course: { id: string; code: string; name: string };
    status: AssignmentStatus;
    marks: number | null;
  }>;
  needsGrading?: Array<{
    id: string;
    title: string;
    dueDate: string;
    maxMarks: number;
    course: { id: string; code: string; name: string };
    ungradedCount: number;
    gradedCount: number;
    totalSubmissions: number;
  }>;
  stats: {
    pendingCount?: number;
    submittedCount?: number;
    lateCount?: number;
    gradedCount?: number;
    totalAssignments?: number;
    totalUngraded?: number;
  };
}

export interface AssignmentSubmissionsResponse {
  assignment: {
    id: string;
    title: string;
    dueDate: string;
    maxMarks: number;
    allowLateSubmission: boolean;
    course: { id: string; code: string; name: string };
  };
  submissions: AssignmentSubmission[];
  pendingStudents: Array<{
    id: string;
    name: string;
    email: string;
    rollNumber: string | null;
    section: string | null;
  }>;
}

export async function fetchAssignmentsMeta(): Promise<{ courses: AssignmentCourse[] }> {
  const { data } = await api.get<ApiResponse<{ courses: AssignmentCourse[] }>>('/assignments/meta');
  return data.data;
}

export async function fetchAssignmentsDashboard(): Promise<AssignmentDashboardResponse> {
  const { data } =
    await api.get<ApiResponse<AssignmentDashboardResponse>>('/assignments/dashboard');
  return data.data;
}

export async function fetchAssignments(filters: {
  courseId?: string;
  status?: AssignmentStatus;
  search?: string;
}): Promise<AssignmentItem[]> {
  const { data } = await api.get<ApiResponse<AssignmentItem[]>>('/assignments', {
    params: filters,
  });
  return data.data;
}

export async function createAssignment(formData: FormData): Promise<AssignmentItem> {
  const { data } = await api.post<ApiResponse<AssignmentItem>>('/assignments', formData);
  return data.data;
}

export async function updateAssignment(id: string, formData: FormData): Promise<AssignmentItem> {
  const { data } = await api.patch<ApiResponse<AssignmentItem>>(`/assignments/${id}`, formData);
  return data.data;
}

export async function deleteAssignment(id: string): Promise<{ id: string }> {
  const { data } = await api.delete<ApiResponse<{ id: string }>>(`/assignments/${id}`);
  return data.data;
}

export async function submitAssignment(
  id: string,
  formData: FormData,
): Promise<AssignmentSubmission> {
  const { data } = await api.post<ApiResponse<AssignmentSubmission>>(
    `/assignments/${id}/submissions`,
    formData,
  );
  return data.data;
}

export async function fetchAssignmentSubmissions(
  id: string,
): Promise<AssignmentSubmissionsResponse> {
  const { data } = await api.get<ApiResponse<AssignmentSubmissionsResponse>>(
    `/assignments/${id}/submissions`,
  );
  return data.data;
}

export async function gradeAssignmentSubmission(
  assignmentId: string,
  submissionId: string,
  payload: { marks: number; feedback?: string },
): Promise<AssignmentSubmission> {
  const { data } = await api.patch<ApiResponse<AssignmentSubmission>>(
    `/assignments/${assignmentId}/submissions/${submissionId}/grade`,
    payload,
  );
  return data.data;
}

export function downloadAssignmentAttachment(id: string, fileName: string): Promise<void> {
  return downloadProtectedFile(`/assignments/${id}/attachment`, fileName);
}

export function downloadSubmissionFile(
  assignmentId: string,
  submissionId: string,
  fileName: string,
): Promise<void> {
  return downloadProtectedFile(
    `/assignments/${assignmentId}/submissions/${submissionId}/file`,
    fileName,
  );
}
