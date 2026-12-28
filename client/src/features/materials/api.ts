import { api } from '../../lib/api';

export interface CourseMaterial {
  id: string;
  courseId: string;
  teacherId: string;
  title: string;
  description: string | null;
  unit: string;
  tags: string[];
  type: 'FILE' | 'LINK' | 'NOTE';
  fileUrl: string | null;
  fileName: string | null;
  fileMimeType: string | null;
  fileSize: number | null;
  linkUrl: string | null;
  content: string | null;
  orderIndex: number;
  isDraft: boolean;
  publishAt: string | null;
  viewCount: number;
  downloadCount: number;
  createdAt: string;
  isNew?: boolean;
  teacher: { id: string; name: string };
}

export async function listCourseMaterials(
  courseId: string,
  params?: { q?: string; type?: string; unit?: string; includeDrafts?: boolean },
) {
  const res = await api.get<{ data: CourseMaterial[] }>(`/materials/course/${courseId}`, {
    params,
  });
  return res.data.data;
}

export async function createCourseMaterial(formData: FormData) {
  const res = await api.post<{ data: CourseMaterial }>('/materials', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data.data;
}

export async function deleteCourseMaterial(id: string) {
  await api.delete(`/materials/${id}`);
}

export async function recordMaterialView(id: string) {
  await api.post(`/materials/${id}/view`);
}

export function getMaterialDownloadUrl(id: string) {
  return `${api.defaults.baseURL || '/api'}/materials/${id}/download`;
}
