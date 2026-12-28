import { api } from '../../lib/api';

export interface CourseAnnouncement {
  id: string;
  courseId: string;
  title: string;
  body: string;
  isPinned: boolean;
  createdAt: string;
  author: { id: string; name: string; role: string };
}

export interface CourseAnswer {
  id: string;
  body: string;
  isAccepted: boolean;
  createdAt: string;
  author: { id: string; name: string; role: string };
}

export interface CourseQuestion {
  id: string;
  title: string;
  body: string;
  isAnonymous: boolean;
  isResolved: boolean;
  isHidden: boolean;
  createdAt: string;
  author: { id: string; name: string; role: string };
  answers: CourseAnswer[];
  _count?: { reports: number };
}

export interface CourseHubOverview {
  course: { id: string; code: string; name: string; semester: number };
  announcements: CourseAnnouncement[];
  questions: CourseQuestion[];
  materialsCount: number;
  assignmentsCount: number;
}

export interface StudentCourseProgress {
  totalAssignments: number;
  submittedCount: number;
  lateCount: number;
  completionRate: number;
  averagePercent: number | null;
}

export interface TeacherCourseAnalytics {
  submissionRates: Array<{
    assignmentId: string;
    title: string;
    submittedCount: number;
    totalStudents: number;
    ratePercent: number;
  }>;
  gradeDistribution: Record<string, number>;
  atRiskStudents: Array<{
    studentId: string;
    name: string;
    rollNumber: string | null;
    missedCount: number;
    lateCount: number;
  }>;
}

export async function getCourseHubOverview(courseId: string) {
  const res = await api.get<{ data: CourseHubOverview }>(`/coursehub/${courseId}/overview`);
  return res.data.data;
}

export async function createAnnouncement(
  courseId: string,
  payload: { title: string; body: string; isPinned?: boolean },
) {
  const res = await api.post<{ data: CourseAnnouncement }>(
    `/coursehub/${courseId}/announcements`,
    payload,
  );
  return res.data.data;
}

export async function createQuestion(
  courseId: string,
  payload: { title: string; body: string; isAnonymous?: boolean },
) {
  const res = await api.post<{ data: CourseQuestion }>(`/coursehub/${courseId}/questions`, payload);
  return res.data.data;
}

export async function createAnswer(questionId: string, body: string) {
  const res = await api.post<{ data: CourseAnswer }>(`/coursehub/questions/${questionId}/answers`, {
    body,
  });
  return res.data.data;
}

export async function acceptAnswer(questionId: string, answerId: string) {
  await api.patch(`/coursehub/questions/${questionId}/answers/${answerId}/accept`);
}

export async function reportQuestion(questionId: string, reason: string) {
  await api.post(`/coursehub/questions/${questionId}/report`, { reason });
}

export async function getStudentProgress(courseId: string) {
  const res = await api.get<{ data: StudentCourseProgress }>(`/coursehub/${courseId}/progress`);
  return res.data.data;
}

export async function getTeacherAnalytics(courseId: string) {
  const res = await api.get<{ data: TeacherCourseAnalytics }>(`/coursehub/${courseId}/analytics`);
  return res.data.data;
}
