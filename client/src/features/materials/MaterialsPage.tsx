import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FileText,
  Link as LinkIcon,
  StickyNote,
  Plus,
  Trash2,
  Download,
  Search,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import {
  createCourseMaterial,
  deleteCourseMaterial,
  getMaterialDownloadUrl,
  listCourseMaterials,
  type CourseMaterial,
} from './api';

interface CourseOption {
  id: string;
  code: string;
  name: string;
}

export default function MaterialsPage() {
  const { user } = useAuth();
  const isTeacher = user?.role === 'TEACHER' || user?.role === 'ADMIN';
  const qc = useQueryClient();

  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState('');
  const [unit, setUnit] = useState('Unit 1');
  const [type, setType] = useState<'FILE' | 'LINK' | 'NOTE'>('FILE');
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [content, setContent] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const { data: courses = [] } = useQuery({
    queryKey: ['assignments-meta-courses'],
    queryFn: async () => {
      const res = await api.get<{ data: { courses: CourseOption[] } }>('/assignments/meta');
      return res.data.data.courses;
    },
  });

  const activeCourseId = selectedCourseId || courses[0]?.id || '';

  const { data: materials = [], isLoading } = useQuery({
    queryKey: ['course-materials', activeCourseId, search, typeFilter, unitFilter],
    queryFn: () =>
      listCourseMaterials(activeCourseId, {
        q: search || undefined,
        type: typeFilter || undefined,
        unit: unitFilter || undefined,
        includeDrafts: isTeacher,
      }),
    enabled: Boolean(activeCourseId),
  });

  const createMutation = useMutation({
    mutationFn: (fd: FormData) => createCourseMaterial(fd),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['course-materials', activeCourseId] });
      setShowCreate(false);
      setTitle('');
      setDescription('');
      setLinkUrl('');
      setContent('');
      setFile(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteCourseMaterial,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['course-materials', activeCourseId] }),
  });

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourseId) return;
    const fd = new FormData();
    fd.append('courseId', activeCourseId);
    fd.append('title', title);
    fd.append('unit', unit);
    fd.append('type', type);
    if (description) fd.append('description', description);
    if (type === 'LINK') fd.append('linkUrl', linkUrl);
    if (type === 'NOTE') fd.append('content', content);
    if (type === 'FILE' && file) fd.append('file', file);
    createMutation.mutate(fd);
  };

  const units = Array.from(new Set(materials.map((m) => m.unit)));

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Course Materials</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Browse lecture slides, notes, and reference links by unit.
          </p>
        </div>
        {isTeacher && activeCourseId && (
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Add Material
          </button>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <select
          value={activeCourseId}
          onChange={(e) => setSelectedCourseId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} - {c.name}
            </option>
          ))}
        </select>

        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search materials..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          <option value="">All Types</option>
          <option value="FILE">Files</option>
          <option value="LINK">Links</option>
          <option value="NOTE">Notes</option>
        </select>

        <select
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          <option value="">All Units</option>
          {units.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </div>

      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="grid gap-3 md:grid-cols-3">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Material title"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              required
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="Unit / Week (e.g. Week 1)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <select
              value={type}
              onChange={(e) => setType(e.target.value as 'FILE' | 'LINK' | 'NOTE')}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="FILE">File Upload</option>
              <option value="LINK">External Link</option>
              <option value="NOTE">Text Note</option>
            </select>
          </div>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          {type === 'FILE' && (
            <input
              type="file"
              required
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="block text-sm text-slate-600 dark:text-slate-300"
            />
          )}
          {type === 'LINK' && (
            <input
              type="url"
              required
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          )}
          {type === 'NOTE' && (
            <textarea
              required
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write lecture notes..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          )}
          <button
            type="submit"
            disabled={createMutation.isPending}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {createMutation.isPending ? 'Saving...' : 'Publish Material'}
          </button>
        </form>
      )}

      {isLoading ? (
        <div className="text-sm text-slate-500">Loading materials...</div>
      ) : materials.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700">
          No materials found for this course.
        </div>
      ) : (
        <div className="space-y-3">
          {materials.map((m: CourseMaterial) => (
            <div
              key={m.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {m.type === 'FILE' && <FileText className="h-4 w-4 text-indigo-500" />}
                  {m.type === 'LINK' && <LinkIcon className="h-4 w-4 text-emerald-500" />}
                  {m.type === 'NOTE' && <StickyNote className="h-4 w-4 text-amber-500" />}
                  <span className="font-semibold text-slate-900 dark:text-white">{m.title}</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {m.unit}
                  </span>
                  {m.isNew && (
                    <span className="rounded bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      New
                    </span>
                  )}
                </div>
                {m.description && (
                  <p className="text-sm text-slate-600 dark:text-slate-400">{m.description}</p>
                )}
                {m.type === 'NOTE' && m.content && (
                  <p className="whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {m.content}
                  </p>
                )}
                <div className="text-xs text-slate-400">
                  By {m.teacher.name} · {m.viewCount} views · {m.downloadCount} downloads
                </div>
              </div>

              <div className="flex items-center gap-2">
                {m.type === 'FILE' && (
                  <a
                    href={getMaterialDownloadUrl(m.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                )}
                {m.type === 'LINK' && m.linkUrl && (
                  <a
                    href={m.linkUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Open Link
                  </a>
                )}
                {isTeacher && (
                  <button
                    onClick={() => deleteMutation.mutate(m.id)}
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950"
                    title="Delete material"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
