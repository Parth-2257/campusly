import { api, downloadProtectedFile, type ApiResponse } from '../../lib/api';

export type ExamType = 'INTERNAL' | 'MIDTERM' | 'FINAL' | 'PRACTICAL';
export type ReEvaluationStatus = 'PENDING' | 'APPROVED' | 'DECLINED';

export interface ExamItem {
  id: string;
  courseId: string;
  title: string;
  type: ExamType;
  examDate: string;
  startTime: string;
  endTime: string;
  room: string;
  maxMarks: number;
  passingMarks: number;
  syllabusNote?: string | null;
  semester: number;
  resultsPublished: boolean;
  publishedAt?: string | null;
  course: {
    id: string;
    code: string;
    name: string;
    semester: number;
    credits: number;
    department?: { code: string; name: string };
    teacher?: { id: string; name: string } | null;
  };
  _count?: { results: number };
}

export interface ManageableCourse {
  id: string;
  code: string;
  name: string;
  semester: number;
  credits: number;
  department?: { code: string; name: string };
  teacher?: { id: string; name: string } | null;
}

export interface ExamRosterEntry {
  student: {
    id: string;
    name: string;
    email: string;
    rollNumber?: string | null;
    enrollmentNumber?: string | null;
  };
  result: {
    id: string;
    marksObtained: number;
    isAbsent: boolean;
    grade: string;
    gradePoint: number;
    isPassed: boolean;
    remarks?: string | null;
  } | null;
}

export interface ExamStatistics {
  exam: {
    id: string;
    title: string;
    course: { id: string; code: string; name: string };
    maxMarks: number;
    passingMarks: number;
    resultsPublished: boolean;
  };
  totalGraded: number;
  appeared: number;
  absent: number;
  average: number;
  highest: number;
  lowest: number;
  passCount: number;
  failCount: number;
  passPercentage: number;
  gradeDistribution: Array<{ grade: string; count: number }>;
}

export interface PublishedSemesterResult {
  id: string;
  examId: string;
  examTitle: string;
  examType: ExamType;
  examDate: string;
  courseCode: string;
  courseName: string;
  credits: number;
  maxMarks: number;
  passingMarks: number;
  marksObtained: number;
  isAbsent: boolean;
  percentage: number;
  grade: string;
  gradePoint: number;
  isPassed: boolean;
  remarks?: string | null;
  latestReEvaluation: {
    id: string;
    status: ReEvaluationStatus;
    reviewerRemark?: string | null;
  } | null;
}

export interface MyResultsResponse {
  cgpa: number;
  semesters: Array<{
    semester: number;
    sgpa: number;
    totalCredits: number;
    earnedCredits: number;
    status: 'PASS' | 'FAIL';
    results: PublishedSemesterResult[];
  }>;
}

export interface ReEvaluationItem {
  id: string;
  resultId: string;
  reason: string;
  status: ReEvaluationStatus;
  reviewerRemark?: string | null;
  revisedMarks?: number | null;
  reviewedAt?: string | null;
  createdAt: string;
  student?: { id: string; name: string; email: string; rollNumber?: string | null };
  reviewer?: { id: string; name: string } | null;
  result: {
    id: string;
    marksObtained: number;
    grade: string;
    exam: {
      id: string;
      title: string;
      maxMarks: number;
      course: { code: string; name: string };
    };
  };
}

export async function fetchExams(params?: {
  type?: ExamType;
  semester?: number;
  upcomingOnly?: boolean;
}) {
  const res = await api.get<ApiResponse<ExamItem[]>>('/exams', { params });
  return res.data.data;
}

export async function fetchManageableCourses() {
  const res = await api.get<ApiResponse<ManageableCourse[]>>('/exams/courses');
  return res.data.data;
}

export async function createExam(payload: {
  courseId: string;
  title: string;
  type: ExamType;
  examDate: string;
  startTime: string;
  endTime: string;
  room: string;
  maxMarks: number;
  passingMarks?: number;
  syllabusNote?: string;
  semester?: number;
}) {
  const res = await api.post<ApiResponse<ExamItem>>('/exams', payload);
  return res.data.data;
}

export async function deleteExam(examId: string) {
  const res = await api.delete<ApiResponse<{ id: string; deleted: boolean }>>(`/exams/${examId}`);
  return res.data.data;
}

export async function fetchExamRoster(examId: string) {
  const res = await api.get<ApiResponse<{ exam: ExamItem; roster: ExamRosterEntry[] }>>(
    `/exams/${examId}/results`,
  );
  return res.data.data;
}

export async function enterStudentMark(
  examId: string,
  payload: { studentId: string; marksObtained: number; isAbsent?: boolean; remarks?: string },
) {
  const res = await api.post<ApiResponse<unknown>>(`/exams/${examId}/results`, payload);
  return res.data.data;
}

export async function uploadBulkMarksCsv(examId: string, csvText: string) {
  const res = await api.post<
    ApiResponse<{
      updatedCount: number;
      errorCount: number;
      errors: Array<{ line: number; message: string }>;
    }>
  >(`/exams/${examId}/results/bulk-csv`, { csvText });
  return res.data.data;
}

export async function publishExamResults(examId: string, publish: boolean) {
  const res = await api.patch<ApiResponse<ExamItem>>(`/exams/${examId}/publish`, { publish });
  return res.data.data;
}

export async function fetchExamStats(examId: string) {
  const res = await api.get<ApiResponse<ExamStatistics>>(`/exams/${examId}/statistics`);
  return res.data.data;
}

export async function fetchMyResults(semester?: number) {
  const res = await api.get<ApiResponse<MyResultsResponse>>('/exams/my-results', {
    params: semester ? { semester } : undefined,
  });
  return res.data.data;
}

export async function downloadSemesterMarksheet(semester: number) {
  await downloadProtectedFile(`/exams/marksheet/${semester}/pdf`, `marksheet-sem-${semester}.pdf`);
}

export async function fetchReEvaluations(status?: ReEvaluationStatus) {
  const res = await api.get<ApiResponse<ReEvaluationItem[]>>('/exams/re-evaluations', {
    params: status ? { status } : undefined,
  });
  return res.data.data;
}

export async function createReEvaluation(payload: { resultId: string; reason: string }) {
  const res = await api.post<ApiResponse<ReEvaluationItem>>('/exams/re-evaluations', payload);
  return res.data.data;
}

export async function reviewReEvaluation(
  id: string,
  payload: { status: 'APPROVED' | 'DECLINED'; reviewerRemark: string; revisedMarks?: number },
) {
  const res = await api.patch<ApiResponse<ReEvaluationItem>>(
    `/exams/re-evaluations/${id}/review`,
    payload,
  );
  return res.data.data;
}
