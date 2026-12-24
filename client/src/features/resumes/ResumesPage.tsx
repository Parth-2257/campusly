import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  FileText,
  Plus,
  Printer,
  Save,
  Sparkles,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { extractApiErrorMessage } from '../../lib/api';
import {
  createResume,
  DEFAULT_SECTION_ORDER,
  deleteResume,
  duplicateResume,
  fetchMyResumes,
  fetchResumePrefill,
  SECTION_LABELS,
  updateResume,
  type AchievementItem,
  type CertificationItem,
  type EducationItem,
  type ExperienceItem,
  type LinkItem,
  type ProjectItem,
  type ResumeDraft,
  type ResumeSectionKey,
  type ResumeTemplate,
  type SkillGroup,
} from './api';
import ResumePreview from './components/ResumePreview';

function uid(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function moveItem<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const copy = [...list];
  [copy[index], copy[target]] = [copy[target], copy[index]];
  return copy;
}

const QUANTIFIED_PATTERN =
  /\b\d+(?:\.\d+)?(?:\s*%|\+|x|k|m|lpa|ms|s|hrs?|users?|students?|downloads?|requests?|lines?)\b/i;

function computeClientScore(draft: ResumeDraft) {
  const checks = [
    {
      label: 'Complete contact details',
      passed: Boolean(
        draft.personalInfo.fullName.trim() &&
        draft.personalInfo.email.trim() &&
        draft.personalInfo.phone.trim(),
      ),
      points:
        draft.personalInfo.fullName.trim() &&
        draft.personalInfo.email.trim() &&
        draft.personalInfo.phone.trim()
          ? 15
          : 0,
      tip: 'Fill name, email, and phone number.',
    },
    {
      label: 'Focused summary (80–450 chars)',
      passed: draft.summary.trim().length >= 80 && draft.summary.trim().length <= 450,
      points:
        draft.summary.trim().length >= 80 && draft.summary.trim().length <= 450
          ? 15
          : draft.summary.trim().length > 0
            ? 5
            : 0,
      tip: 'Keep summary concise between 80 and 450 characters.',
    },
    {
      label: 'Education populated',
      passed: draft.education.some((e) => e.institution.trim() && e.degree.trim()),
      points: draft.education.some((e) => e.institution.trim() && e.degree.trim()) ? 15 : 0,
      tip: 'Add at least one institution and degree.',
    },
    {
      label: 'Experience or projects included',
      passed:
        draft.experience.some((e) => e.company.trim() && e.role.trim()) ||
        draft.projects.some((p) => p.name.trim()),
      points:
        draft.experience.some((e) => e.company.trim() && e.role.trim()) ||
        draft.projects.some((p) => p.name.trim())
          ? 15
          : 0,
      tip: 'Add an internship or project.',
    },
    {
      label: 'At least 5 skills listed',
      passed: draft.skills.reduce((sum, g) => sum + g.items.filter((i) => i.trim()).length, 0) >= 5,
      points:
        draft.skills.reduce((sum, g) => sum + g.items.filter((i) => i.trim()).length, 0) >= 5
          ? 15
          : draft.skills.some((g) => g.items.some((i) => i.trim()))
            ? 8
            : 0,
      tip: 'Add at least 5 relevant technical/domain skills.',
    },
    {
      label: 'Quantified impact & metrics',
      passed: QUANTIFIED_PATTERN.test(
        [
          ...draft.experience.flatMap((e) => e.bullets),
          ...draft.projects.flatMap((p) => p.bullets),
          ...draft.achievements.map((a) => `${a.title} ${a.description}`),
        ].join(' '),
      ),
      points: QUANTIFIED_PATTERN.test(
        [
          ...draft.experience.flatMap((e) => e.bullets),
          ...draft.projects.flatMap((p) => p.bullets),
          ...draft.achievements.map((a) => `${a.title} ${a.description}`),
        ].join(' '),
      )
        ? 15
        : 0,
      tip: 'Include numbers like "30% faster" or "500+ users".',
    },
    {
      label: 'Links, certs, or achievements',
      passed:
        draft.certifications.some((c) => c.name.trim()) ||
        draft.achievements.some((a) => a.title.trim()) ||
        draft.links.some((l) => l.url.trim()),
      points:
        draft.certifications.some((c) => c.name.trim()) ||
        draft.achievements.some((a) => a.title.trim()) ||
        draft.links.some((l) => l.url.trim())
          ? 10
          : 0,
      tip: 'Add GitHub/LinkedIn links, certifications, or achievements.',
    },
  ];
  const score = checks.reduce((sum, c) => sum + c.points, 0);
  return { score, checks };
}

function makeEmptyDraft(prefill?: Partial<ResumeDraft>): ResumeDraft {
  return {
    title: 'Software Engineering Resume',
    template: 'MODERN',
    isDefault: false,
    sectionOrder: prefill?.sectionOrder ?? [...DEFAULT_SECTION_ORDER],
    personalInfo: prefill?.personalInfo ?? {
      fullName: '',
      headline: '',
      email: '',
      phone: '',
      location: '',
      department: '',
      rollNumber: '',
    },
    summary: prefill?.summary ?? '',
    education: prefill?.education ?? [],
    experience: [],
    projects: [],
    skills: prefill?.skills ?? [],
    certifications: [],
    achievements: [],
    links: prefill?.links ?? [],
  };
}

export default function ResumesPage() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ResumeDraft>(() => makeEmptyDraft());
  const [activeSection, setActiveSection] = useState<ResumeSectionKey | 'personal'>('personal');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const { data: resumes = [], isLoading } = useQuery({
    queryKey: ['resumes'],
    queryFn: fetchMyResumes,
  });

  const { data: prefill } = useQuery({
    queryKey: ['resumes', 'prefill'],
    queryFn: fetchResumePrefill,
  });

  useEffect(() => {
    if (isLoading) return;
    if (selectedId) {
      const match = resumes.find((r) => r.id === selectedId);
      if (match) return;
    }
    if (resumes.length > 0) {
      const first = resumes[0];
      setSelectedId(first.id);
      setDraft({
        title: first.title,
        template: first.template,
        isDefault: first.isDefault,
        sectionOrder:
          first.sectionOrder.length > 0 ? first.sectionOrder : [...DEFAULT_SECTION_ORDER],
        personalInfo: first.personalInfo,
        summary: first.summary,
        education: first.education,
        experience: first.experience,
        projects: first.projects,
        skills: first.skills,
        certifications: first.certifications,
        achievements: first.achievements,
        links: first.links,
      });
    } else if (prefill && !selectedId) {
      setDraft(makeEmptyDraft(prefill));
    }
  }, [isLoading, resumes, prefill, selectedId]);

  const liveScore = useMemo(() => computeClientScore(draft), [draft]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (selectedId) {
        return updateResume(selectedId, draft);
      }
      return createResume(draft);
    },
    onSuccess: (saved) => {
      setSelectedId(saved.id);
      setErrorMsg(null);
      setStatusMsg('Resume saved.');
      void queryClient.invalidateQueries({ queryKey: ['resumes'] });
    },
    onError: (err) => setErrorMsg(extractApiErrorMessage(err, 'Failed to save resume')),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => duplicateResume(id),
    onSuccess: (copy) => {
      setSelectedId(copy.id);
      setDraft({
        title: copy.title,
        template: copy.template,
        isDefault: copy.isDefault,
        sectionOrder: copy.sectionOrder,
        personalInfo: copy.personalInfo,
        summary: copy.summary,
        education: copy.education,
        experience: copy.experience,
        projects: copy.projects,
        skills: copy.skills,
        certifications: copy.certifications,
        achievements: copy.achievements,
        links: copy.links,
      });
      setStatusMsg('Created a new version copy.');
      void queryClient.invalidateQueries({ queryKey: ['resumes'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteResume(id),
    onSuccess: () => {
      setDeleteConfirmOpen(false);
      setSelectedId(null);
      setDraft(makeEmptyDraft(prefill));
      setStatusMsg('Resume deleted.');
      void queryClient.invalidateQueries({ queryKey: ['resumes'] });
    },
  });

  function selectResume(id: string) {
    const target = resumes.find((r) => r.id === id);
    if (!target) return;
    setSelectedId(target.id);
    setStatusMsg(null);
    setErrorMsg(null);
    setDraft({
      title: target.title,
      template: target.template,
      isDefault: target.isDefault,
      sectionOrder:
        target.sectionOrder.length > 0 ? target.sectionOrder : [...DEFAULT_SECTION_ORDER],
      personalInfo: target.personalInfo,
      summary: target.summary,
      education: target.education,
      experience: target.experience,
      projects: target.projects,
      skills: target.skills,
      certifications: target.certifications,
      achievements: target.achievements,
      links: target.links,
    });
  }

  function startNewResume() {
    setSelectedId(null);
    setStatusMsg(null);
    setErrorMsg(null);
    setDraft(makeEmptyDraft(prefill));
  }

  const inputCls =
    'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white';

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* Header & Version Controls (hidden in print) */}
      <div className="flex flex-wrap items-start justify-between gap-4 print:hidden">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-white">
            <FileText className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Resume Builder
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Craft ATS-friendly resumes, reorder sections, check your score, and export clean PDFs.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={startNewResume}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Plus className="h-3.5 w-3.5" />
            New Version
          </button>
          {selectedId && (
            <>
              <button
                type="button"
                onClick={() => duplicateMutation.mutate(selectedId)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Copy className="h-3.5 w-3.5" />
                Duplicate
              </button>
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900 dark:bg-indigo-950/60 dark:text-indigo-300"
          >
            <Printer className="h-3.5 w-3.5" />
            Export PDF
          </button>
          <button
            type="button"
            disabled={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {saveMutation.isPending ? 'Saving...' : 'Save Resume'}
          </button>
        </div>
      </div>

      {/* Saved Versions Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 print:hidden dark:border-slate-800 dark:bg-slate-900">
        <span className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
          Versions:
        </span>
        {resumes.length === 0 ? (
          <span className="text-xs text-slate-400">Unsaved draft — click Save Resume to store</span>
        ) : (
          resumes.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => selectResume(r.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                selectedId === r.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {r.title}
              {r.isDefault ? ' ★' : ''}
            </button>
          ))
        )}
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800 print:hidden dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 print:hidden dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Editor Panel (hidden in print) */}
        <div className="space-y-4 print:hidden xl:col-span-6">
          {/* Meta & Template Switcher */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Version Title
                </label>
                <input
                  className={inputCls}
                  value={draft.title}
                  onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                  placeholder="e.g. Backend Intern 2027"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Template
                </label>
                <select
                  className={inputCls}
                  value={draft.template}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, template: e.target.value as ResumeTemplate }))
                  }
                >
                  <option value="MODERN">Modern ATS</option>
                  <option value="CLASSIC">Classic Serif</option>
                  <option value="MINIMAL">Minimal Clean</option>
                </select>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={draft.isDefault}
                onChange={(e) => setDraft((d) => ({ ...d, isDefault: e.target.checked }))}
              />
              Set as default resume for job applications
            </label>
          </div>

          {/* Section Order & Tabs */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              Sections (click to edit, arrows to reorder in PDF)
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveSection('personal')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  activeSection === 'personal'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                Personal Info
              </button>
              {draft.sectionOrder.map((key, idx) => (
                <div
                  key={key}
                  className={`inline-flex items-center rounded-lg text-xs font-medium ${
                    activeSection === key
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveSection(key)}
                    className="px-2.5 py-1.5"
                  >
                    {SECTION_LABELS[key]}
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        sectionOrder: moveItem(d.sectionOrder, idx, -1),
                      }))
                    }
                    className="px-1 py-1 opacity-70 hover:opacity-100 disabled:opacity-30"
                    aria-label={`Move ${SECTION_LABELS[key]} up`}
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === draft.sectionOrder.length - 1}
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        sectionOrder: moveItem(d.sectionOrder, idx, 1),
                      }))
                    }
                    className="pr-1.5 py-1 opacity-70 hover:opacity-100 disabled:opacity-30"
                    aria-label={`Move ${SECTION_LABELS[key]} down`}
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Active Section Form */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            {activeSection === 'personal' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  className={inputCls}
                  placeholder="Full Name"
                  value={draft.personalInfo.fullName}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      personalInfo: { ...d.personalInfo, fullName: e.target.value },
                    }))
                  }
                />
                <input
                  className={inputCls}
                  placeholder="Headline (e.g. Full-Stack Engineer)"
                  value={draft.personalInfo.headline}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      personalInfo: { ...d.personalInfo, headline: e.target.value },
                    }))
                  }
                />
                <input
                  className={inputCls}
                  placeholder="Email"
                  value={draft.personalInfo.email}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      personalInfo: { ...d.personalInfo, email: e.target.value },
                    }))
                  }
                />
                <input
                  className={inputCls}
                  placeholder="Phone"
                  value={draft.personalInfo.phone}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      personalInfo: { ...d.personalInfo, phone: e.target.value },
                    }))
                  }
                />
                <input
                  className={inputCls}
                  placeholder="Location"
                  value={draft.personalInfo.location}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      personalInfo: { ...d.personalInfo, location: e.target.value },
                    }))
                  }
                />
                <input
                  className={inputCls}
                  placeholder="Department"
                  value={draft.personalInfo.department}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      personalInfo: { ...d.personalInfo, department: e.target.value },
                    }))
                  }
                />
              </div>
            )}

            {activeSection === 'summary' && (
              <div>
                <textarea
                  rows={5}
                  className={inputCls}
                  placeholder="Write a crisp 2–3 sentence summary (aim for 80–450 characters)."
                  value={draft.summary}
                  onChange={(e) => setDraft((d) => ({ ...d, summary: e.target.value }))}
                />
                <p className="mt-1 text-xs text-slate-500">
                  {draft.summary.trim().length} / 450 characters
                </p>
              </div>
            )}

            {activeSection === 'education' && (
              <div className="space-y-3">
                {draft.education.map((item, idx) => (
                  <div
                    key={item.id}
                    className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700"
                  >
                    <div className="flex justify-between">
                      <span className="text-xs font-semibold text-slate-500">
                        Education #{idx + 1}
                      </span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({ ...d, education: moveItem(d.education, idx, -1) }))
                          }
                          className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({ ...d, education: moveItem(d.education, idx, 1) }))
                          }
                          className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({
                              ...d,
                              education: d.education.filter((_, i) => i !== idx),
                            }))
                          }
                          className="rounded p-1 text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        className={inputCls}
                        placeholder="Institution"
                        value={item.institution}
                        onChange={(e) =>
                          updateListItem<EducationItem>(
                            draft.education,
                            idx,
                            { institution: e.target.value },
                            (next) => setDraft((d) => ({ ...d, education: next })),
                          )
                        }
                      />
                      <input
                        className={inputCls}
                        placeholder="Degree (e.g. B.Tech)"
                        value={item.degree}
                        onChange={(e) =>
                          updateListItem<EducationItem>(
                            draft.education,
                            idx,
                            { degree: e.target.value },
                            (next) => setDraft((d) => ({ ...d, education: next })),
                          )
                        }
                      />
                      <input
                        className={inputCls}
                        placeholder="Field of Study"
                        value={item.field}
                        onChange={(e) =>
                          updateListItem<EducationItem>(
                            draft.education,
                            idx,
                            { field: e.target.value },
                            (next) => setDraft((d) => ({ ...d, education: next })),
                          )
                        }
                      />
                      <input
                        className={inputCls}
                        placeholder="Score / CGPA"
                        value={item.score}
                        onChange={(e) =>
                          updateListItem<EducationItem>(
                            draft.education,
                            idx,
                            { score: e.target.value },
                            (next) => setDraft((d) => ({ ...d, education: next })),
                          )
                        }
                      />
                      <input
                        className={inputCls}
                        placeholder="Start Year"
                        value={item.startYear}
                        onChange={(e) =>
                          updateListItem<EducationItem>(
                            draft.education,
                            idx,
                            { startYear: e.target.value },
                            (next) => setDraft((d) => ({ ...d, education: next })),
                          )
                        }
                      />
                      <input
                        className={inputCls}
                        placeholder="End Year"
                        value={item.endYear}
                        onChange={(e) =>
                          updateListItem<EducationItem>(
                            draft.education,
                            idx,
                            { endYear: e.target.value },
                            (next) => setDraft((d) => ({ ...d, education: next })),
                          )
                        }
                      />
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      education: [
                        ...d.education,
                        {
                          id: uid('edu'),
                          institution: '',
                          degree: '',
                          field: '',
                          startYear: '',
                          endYear: '',
                          score: '',
                          highlights: '',
                        },
                      ],
                    }))
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  + Add Education
                </button>
              </div>
            )}

            {activeSection === 'experience' && (
              <div className="space-y-3">
                {draft.experience.map((item, idx) => (
                  <div
                    key={item.id}
                    className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700"
                  >
                    <div className="flex justify-between">
                      <span className="text-xs font-semibold text-slate-500">
                        Experience #{idx + 1}
                      </span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({ ...d, experience: moveItem(d.experience, idx, -1) }))
                          }
                          className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({ ...d, experience: moveItem(d.experience, idx, 1) }))
                          }
                          className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({
                              ...d,
                              experience: d.experience.filter((_, i) => i !== idx),
                            }))
                          }
                          className="rounded p-1 text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        className={inputCls}
                        placeholder="Company"
                        value={item.company}
                        onChange={(e) =>
                          updateListItem<ExperienceItem>(
                            draft.experience,
                            idx,
                            { company: e.target.value },
                            (next) => setDraft((d) => ({ ...d, experience: next })),
                          )
                        }
                      />
                      <input
                        className={inputCls}
                        placeholder="Role"
                        value={item.role}
                        onChange={(e) =>
                          updateListItem<ExperienceItem>(
                            draft.experience,
                            idx,
                            { role: e.target.value },
                            (next) => setDraft((d) => ({ ...d, experience: next })),
                          )
                        }
                      />
                      <input
                        className={inputCls}
                        placeholder="Start Date (e.g. May 2025)"
                        value={item.startDate}
                        onChange={(e) =>
                          updateListItem<ExperienceItem>(
                            draft.experience,
                            idx,
                            { startDate: e.target.value },
                            (next) => setDraft((d) => ({ ...d, experience: next })),
                          )
                        }
                      />
                      <input
                        className={inputCls}
                        placeholder="End Date"
                        disabled={item.current}
                        value={item.endDate}
                        onChange={(e) =>
                          updateListItem<ExperienceItem>(
                            draft.experience,
                            idx,
                            { endDate: e.target.value },
                            (next) => setDraft((d) => ({ ...d, experience: next })),
                          )
                        }
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={item.current}
                        onChange={(e) =>
                          updateListItem<ExperienceItem>(
                            draft.experience,
                            idx,
                            { current: e.target.checked },
                            (next) => setDraft((d) => ({ ...d, experience: next })),
                          )
                        }
                      />
                      Currently working here
                    </label>
                    <textarea
                      rows={3}
                      className={inputCls}
                      placeholder="Impact bullets (one per line, e.g. Reduced API latency by 35%)"
                      value={item.bullets.join('\n')}
                      onChange={(e) =>
                        updateListItem<ExperienceItem>(
                          draft.experience,
                          idx,
                          { bullets: e.target.value.split('\n') },
                          (next) => setDraft((d) => ({ ...d, experience: next })),
                        )
                      }
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      experience: [
                        ...d.experience,
                        {
                          id: uid('exp'),
                          company: '',
                          role: '',
                          location: '',
                          startDate: '',
                          endDate: '',
                          current: false,
                          bullets: [],
                        },
                      ],
                    }))
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  + Add Experience
                </button>
              </div>
            )}

            {activeSection === 'projects' && (
              <div className="space-y-3">
                {draft.projects.map((item, idx) => (
                  <div
                    key={item.id}
                    className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700"
                  >
                    <div className="flex justify-between">
                      <span className="text-xs font-semibold text-slate-500">
                        Project #{idx + 1}
                      </span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({ ...d, projects: moveItem(d.projects, idx, -1) }))
                          }
                          className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({ ...d, projects: moveItem(d.projects, idx, 1) }))
                          }
                          className="rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({
                              ...d,
                              projects: d.projects.filter((_, i) => i !== idx),
                            }))
                          }
                          className="rounded p-1 text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        className={inputCls}
                        placeholder="Project Name"
                        value={item.name}
                        onChange={(e) =>
                          updateListItem<ProjectItem>(
                            draft.projects,
                            idx,
                            { name: e.target.value },
                            (next) => setDraft((d) => ({ ...d, projects: next })),
                          )
                        }
                      />
                      <input
                        className={inputCls}
                        placeholder="Tech Stack"
                        value={item.techStack}
                        onChange={(e) =>
                          updateListItem<ProjectItem>(
                            draft.projects,
                            idx,
                            { techStack: e.target.value },
                            (next) => setDraft((d) => ({ ...d, projects: next })),
                          )
                        }
                      />
                      <input
                        className={inputCls}
                        placeholder="URL (GitHub/Demo)"
                        value={item.url}
                        onChange={(e) =>
                          updateListItem<ProjectItem>(
                            draft.projects,
                            idx,
                            { url: e.target.value },
                            (next) => setDraft((d) => ({ ...d, projects: next })),
                          )
                        }
                      />
                      <input
                        className={inputCls}
                        placeholder="Date"
                        value={item.date}
                        onChange={(e) =>
                          updateListItem<ProjectItem>(
                            draft.projects,
                            idx,
                            { date: e.target.value },
                            (next) => setDraft((d) => ({ ...d, projects: next })),
                          )
                        }
                      />
                    </div>
                    <textarea
                      rows={3}
                      className={inputCls}
                      placeholder="Highlights (one bullet per line)"
                      value={item.bullets.join('\n')}
                      onChange={(e) =>
                        updateListItem<ProjectItem>(
                          draft.projects,
                          idx,
                          { bullets: e.target.value.split('\n') },
                          (next) => setDraft((d) => ({ ...d, projects: next })),
                        )
                      }
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      projects: [
                        ...d.projects,
                        {
                          id: uid('proj'),
                          name: '',
                          techStack: '',
                          url: '',
                          date: '',
                          bullets: [],
                        },
                      ],
                    }))
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  + Add Project
                </button>
              </div>
            )}

            {activeSection === 'skills' && (
              <div className="space-y-3">
                {draft.skills.map((group, idx) => (
                  <div
                    key={group.id}
                    className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        className={inputCls}
                        placeholder="Category (e.g. Languages)"
                        value={group.category}
                        onChange={(e) =>
                          updateListItem<SkillGroup>(
                            draft.skills,
                            idx,
                            { category: e.target.value },
                            (next) => setDraft((d) => ({ ...d, skills: next })),
                          )
                        }
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({ ...d, skills: d.skills.filter((_, i) => i !== idx) }))
                        }
                        className="rounded p-1.5 text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <input
                      className={inputCls}
                      placeholder="Comma-separated skills (TypeScript, React, SQL...)"
                      value={group.items.join(', ')}
                      onChange={(e) =>
                        updateListItem<SkillGroup>(
                          draft.skills,
                          idx,
                          {
                            items: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          },
                          (next) => setDraft((d) => ({ ...d, skills: next })),
                        )
                      }
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      skills: [...d.skills, { id: uid('sk'), category: 'Skills', items: [] }],
                    }))
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  + Add Skill Group
                </button>
              </div>
            )}

            {activeSection === 'certifications' && (
              <div className="space-y-3">
                {draft.certifications.map((item, idx) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700 sm:grid-cols-3"
                  >
                    <input
                      className={inputCls}
                      placeholder="Certification Name"
                      value={item.name}
                      onChange={(e) =>
                        updateListItem<CertificationItem>(
                          draft.certifications,
                          idx,
                          { name: e.target.value },
                          (next) => setDraft((d) => ({ ...d, certifications: next })),
                        )
                      }
                    />
                    <input
                      className={inputCls}
                      placeholder="Issuer"
                      value={item.issuer}
                      onChange={(e) =>
                        updateListItem<CertificationItem>(
                          draft.certifications,
                          idx,
                          { issuer: e.target.value },
                          (next) => setDraft((d) => ({ ...d, certifications: next })),
                        )
                      }
                    />
                    <div className="flex gap-2">
                      <input
                        className={inputCls}
                        placeholder="Date"
                        value={item.date}
                        onChange={(e) =>
                          updateListItem<CertificationItem>(
                            draft.certifications,
                            idx,
                            { date: e.target.value },
                            (next) => setDraft((d) => ({ ...d, certifications: next })),
                          )
                        }
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            certifications: d.certifications.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      certifications: [
                        ...d.certifications,
                        { id: uid('cert'), name: '', issuer: '', date: '', url: '' },
                      ],
                    }))
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  + Add Certification
                </button>
              </div>
            )}

            {activeSection === 'achievements' && (
              <div className="space-y-3">
                {draft.achievements.map((item, idx) => (
                  <div
                    key={item.id}
                    className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700"
                  >
                    <div className="flex gap-2">
                      <input
                        className={inputCls}
                        placeholder="Achievement Title"
                        value={item.title}
                        onChange={(e) =>
                          updateListItem<AchievementItem>(
                            draft.achievements,
                            idx,
                            { title: e.target.value },
                            (next) => setDraft((d) => ({ ...d, achievements: next })),
                          )
                        }
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            achievements: d.achievements.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <input
                      className={inputCls}
                      placeholder="Short description with metrics"
                      value={item.description}
                      onChange={(e) =>
                        updateListItem<AchievementItem>(
                          draft.achievements,
                          idx,
                          { description: e.target.value },
                          (next) => setDraft((d) => ({ ...d, achievements: next })),
                        )
                      }
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      achievements: [
                        ...d.achievements,
                        { id: uid('ach'), title: '', description: '', date: '' },
                      ],
                    }))
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  + Add Achievement
                </button>
              </div>
            )}

            {activeSection === 'links' && (
              <div className="space-y-3">
                {draft.links.map((item, idx) => (
                  <div key={item.id} className="flex items-center gap-2">
                    <input
                      className="w-36 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      placeholder="Label"
                      value={item.label}
                      onChange={(e) =>
                        updateListItem<LinkItem>(
                          draft.links,
                          idx,
                          { label: e.target.value },
                          (next) => setDraft((d) => ({ ...d, links: next })),
                        )
                      }
                    />
                    <input
                      className={inputCls}
                      placeholder="https://..."
                      value={item.url}
                      onChange={(e) =>
                        updateListItem<LinkItem>(
                          draft.links,
                          idx,
                          { url: e.target.value },
                          (next) => setDraft((d) => ({ ...d, links: next })),
                        )
                      }
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) => ({ ...d, links: d.links.filter((_, i) => i !== idx) }))
                      }
                      className="text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      links: [...d.links, { id: uid('lnk'), label: '', url: '' }],
                    }))
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  + Add Link
                </button>
              </div>
            )}
          </div>

          {/* ATS Resume Score & Tips */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <Sparkles className="h-4 w-4 text-amber-500" />
                ATS Resume Score
              </h3>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  liveScore.score >= 80
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : liveScore.score >= 55
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                {liveScore.score} / 100
              </span>
            </div>
            <div className="mt-3 space-y-1.5">
              {liveScore.checks.map((check) => (
                <div key={check.label} className="flex items-start gap-2 text-xs">
                  {check.passed ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                  )}
                  <span className="text-slate-700 dark:text-slate-300">
                    <strong>{check.label}</strong>
                    {!check.passed && <span className="text-slate-500"> — {check.tip}</span>}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Live Preview Panel (full width on print) */}
        <div className="xl:col-span-6">
          <div className="sticky top-4 print:static">
            <ResumePreview resume={draft} id="resume-print-area" />
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete Resume Version"
        description={`Are you sure you want to delete "${draft.title}"? Applications already submitted keep their snapshot.`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        onConfirm={() => selectedId && deleteMutation.mutate(selectedId)}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
}

function updateListItem<T>(
  list: T[],
  index: number,
  patch: Partial<T>,
  setter: (next: T[]) => void,
) {
  setter(list.map((item, i) => (i === index ? { ...item, ...patch } : item)));
}
