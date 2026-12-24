import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, Building2, Download, Eye, Plus, Trash2, Users } from 'lucide-react';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import DataTable, { type DataTableColumn } from '../../../components/ui/DataTable';
import FormModal from '../../../components/ui/FormModal';
import ProtectedImage from '../../../components/ui/ProtectedImage';
import { extractApiErrorMessage } from '../../../lib/api';
import ResumePreview from '../../resumes/components/ResumePreview';
import type { ResumeDraft } from '../../resumes/api';
import {
  createCompany,
  createPosting,
  deleteCompany,
  deletePosting,
  dispatchDeadlineReminders,
  downloadApplicationResumePdf,
  exportApplicantsCsv,
  fetchCompanies,
  fetchPostingApplicants,
  fetchPostings,
  updateApplicationStatus,
  type ApplicantItem,
  type Company,
  type DepartmentOption,
  type ExtraQuestion,
  type PlacementApplicationStatus,
  type PlacementPosting,
  type PlacementPostingStatus,
  type PlacementPostingType,
} from '../api';

const STATUS_STYLES: Record<PlacementApplicationStatus, string> = {
  APPLIED: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  SHORTLISTED: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
  INTERVIEW_SCHEDULED: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  SELECTED: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  REJECTED: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
};

interface OfficerConsoleTabProps {
  departments: DepartmentOption[];
}

export default function OfficerConsoleTab({ departments }: OfficerConsoleTabProps) {
  const queryClient = useQueryClient();
  const [section, setSection] = useState<'postings' | 'companies' | 'applicants'>('postings');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Company modal
  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [companyWebsite, setCompanyWebsite] = useState('');
  const [companyIndustry, setCompanyIndustry] = useState('');
  const [companyDescription, setCompanyDescription] = useState('');
  const [companyLogo, setCompanyLogo] = useState<File | null>(null);
  const [companyError, setCompanyError] = useState<string | null>(null);
  const [deletingCompany, setDeletingCompany] = useState<Company | null>(null);

  // Posting modal
  const [postingModalOpen, setPostingModalOpen] = useState(false);
  const [postingError, setPostingError] = useState<string | null>(null);
  const [deletingPosting, setDeletingPosting] = useState<PlacementPosting | null>(null);
  const [pCompanyId, setPCompanyId] = useState('');
  const [pTitle, setPTitle] = useState('');
  const [pType, setPType] = useState<PlacementPostingType>('JOB');
  const [pStatus, setPStatus] = useState<PlacementPostingStatus>('OPEN');
  const [pLocation, setPLocation] = useState('');
  const [pWorkMode, setPWorkMode] = useState('HYBRID');
  const [pCompLabel, setPCompLabel] = useState('');
  const [pPackageLpa, setPPackageLpa] = useState('');
  const [pStipend, setPStipend] = useState('');
  const [pDepts, setPDepts] = useState<string[]>([]);
  const [pMinCgpa, setPMinCgpa] = useState('');
  const [pGradYears, setPGradYears] = useState('2026, 2027');
  const [pSkills, setPSkills] = useState('');
  const [pDeadline, setPDeadline] = useState('');
  const [pDescription, setPDescription] = useState('');
  const [pQuestions, setPQuestions] = useState<ExtraQuestion[]>([]);
  const [pAttachment, setPAttachment] = useState<File | null>(null);

  // Applicants view
  const [selectedPostingId, setSelectedPostingId] = useState('');
  const [applicantStatusFilter, setApplicantStatusFilter] = useState<
    PlacementApplicationStatus | ''
  >('');
  const [applicantSearch, setApplicantSearch] = useState('');
  const [viewingApplicant, setViewingApplicant] = useState<ApplicantItem | null>(null);
  const [resumePreviewApplicant, setResumePreviewApplicant] = useState<ApplicantItem | null>(null);
  const [editStatus, setEditStatus] = useState<PlacementApplicationStatus>('APPLIED');
  const [editInterviewAt, setEditInterviewAt] = useState('');
  const [editInterviewNotes, setEditInterviewNotes] = useState('');
  const [editOfficerNotes, setEditOfficerNotes] = useState('');
  const [editOfferedLpa, setEditOfferedLpa] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);

  const { data: companies = [] } = useQuery({
    queryKey: ['placements', 'companies'],
    queryFn: () => fetchCompanies(),
  });

  const { data: postingsData, isLoading: postingsLoading } = useQuery({
    queryKey: ['placements', 'postings', 'manage'],
    queryFn: () => fetchPostings({ limit: 50, sortBy: 'newest' }),
  });
  const postings = postingsData?.items ?? [];

  const { data: applicantsData, isLoading: applicantsLoading } = useQuery({
    queryKey: [
      'placements',
      'applicants',
      selectedPostingId,
      applicantStatusFilter,
      applicantSearch,
    ],
    queryFn: () =>
      fetchPostingApplicants(selectedPostingId, {
        status: applicantStatusFilter || undefined,
        search: applicantSearch || undefined,
      }),
    enabled: section === 'applicants' && Boolean(selectedPostingId),
  });

  const companyMutation = useMutation({
    mutationFn: createCompany,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['placements'] });
      setCompanyModalOpen(false);
      setCompanyName('');
      setCompanyWebsite('');
      setCompanyIndustry('');
      setCompanyDescription('');
      setCompanyLogo(null);
      setFeedback('Company profile added.');
    },
    onError: (err) => setCompanyError(extractApiErrorMessage(err, 'Failed to create company')),
  });

  const deleteCompanyMutation = useMutation({
    mutationFn: deleteCompany,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['placements'] });
      setDeletingCompany(null);
      setFeedback('Company deleted.');
    },
  });

  const postingMutation = useMutation({
    mutationFn: createPosting,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['placements'] });
      setPostingModalOpen(false);
      setPTitle('');
      setPLocation('');
      setPCompLabel('');
      setPPackageLpa('');
      setPStipend('');
      setPDepts([]);
      setPMinCgpa('');
      setPSkills('');
      setPDeadline('');
      setPDescription('');
      setPQuestions([]);
      setPAttachment(null);
      setFeedback('Placement posting published.');
    },
    onError: (err) => setPostingError(extractApiErrorMessage(err, 'Failed to create posting')),
  });

  const deletePostingMutation = useMutation({
    mutationFn: deletePosting,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['placements'] });
      setDeletingPosting(null);
      setFeedback('Posting deleted.');
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Parameters<typeof updateApplicationStatus>[1];
    }) => updateApplicationStatus(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['placements'] });
      setViewingApplicant(null);
      setFeedback('Applicant status updated and student notified.');
    },
    onError: (err) => setStatusError(extractApiErrorMessage(err, 'Failed to update status')),
  });

  const reminderMutation = useMutation({
    mutationFn: () => dispatchDeadlineReminders(48),
    onSuccess: (res) => {
      setFeedback(`Dispatched ${res.notificationsSent} deadline reminder notification(s).`);
    },
  });

  function openStatusModal(applicant: ApplicantItem) {
    setViewingApplicant(applicant);
    setEditStatus(applicant.status);
    setEditInterviewAt(
      applicant.interviewAt ? new Date(applicant.interviewAt).toISOString().slice(0, 16) : '',
    );
    setEditInterviewNotes(applicant.interviewNotes ?? '');
    setEditOfficerNotes(applicant.officerNotes ?? '');
    setEditOfferedLpa(
      applicant.offeredPackageLpa !== null && applicant.offeredPackageLpa !== undefined
        ? String(applicant.offeredPackageLpa)
        : '',
    );
    setStatusError(null);
  }

  function handleCompanySubmit(e: FormEvent) {
    e.preventDefault();
    setCompanyError(null);
    companyMutation.mutate({
      name: companyName.trim(),
      website: companyWebsite.trim() || undefined,
      industry: companyIndustry.trim() || undefined,
      description: companyDescription.trim() || undefined,
      logo: companyLogo,
    });
  }

  function handlePostingSubmit(e: FormEvent) {
    e.preventDefault();
    setPostingError(null);
    if (!pCompanyId) {
      setPostingError('Please select a company first.');
      return;
    }
    const years = pGradYears
      .split(',')
      .map((y) => Number(y.trim()))
      .filter((y) => Number.isInteger(y) && y >= 2000 && y <= 2100);
    postingMutation.mutate({
      companyId: pCompanyId,
      title: pTitle.trim(),
      type: pType,
      status: pStatus,
      location: pLocation.trim(),
      workMode: pWorkMode,
      compensationLabel: pCompLabel.trim(),
      packageLpa: pPackageLpa.trim() || undefined,
      stipendMonthly: pStipend.trim() || undefined,
      eligibleDepartments: pDepts,
      minCgpa: pMinCgpa.trim() || undefined,
      graduationYears: years,
      requiredSkills: pSkills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      extraQuestions: pQuestions.filter((q) => q.label.trim()),
      deadline: new Date(pDeadline).toISOString(),
      description: pDescription.trim(),
      attachment: pAttachment,
    });
  }

  const postingColumns: DataTableColumn<PlacementPosting>[] = [
    {
      key: 'title',
      header: 'Posting',
      render: (p) => (
        <div>
          <p className="font-semibold text-slate-900 dark:text-white">{p.title}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {p.company.name} • {p.location}
          </p>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (p) => (
        <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
          {p.type}
        </span>
      ),
    },
    {
      key: 'comp',
      header: 'Compensation',
      render: (p) => <span className="text-xs font-medium">{p.compensationLabel}</span>,
    },
    {
      key: 'deadline',
      header: 'Deadline',
      render: (p) => (
        <span className={`text-xs ${p.isExpired ? 'text-rose-600 dark:text-rose-400' : ''}`}>
          {new Date(p.deadline).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: 'apps',
      header: 'Applicants',
      render: (p) => (
        <button
          type="button"
          onClick={() => {
            setSelectedPostingId(p.id);
            setSection('applicants');
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-indigo-950/60"
        >
          <Users className="h-3.5 w-3.5" />
          {p.applicationsCount}
        </button>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (p) => (
        <button
          type="button"
          onClick={() => setDeletingPosting(p)}
          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
          aria-label="Delete posting"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      ),
    },
  ];

  const applicantColumns: DataTableColumn<ApplicantItem>[] = [
    {
      key: 'student',
      header: 'Student',
      render: (a) => (
        <div>
          <p className="font-semibold text-slate-900 dark:text-white">{a.user.name}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {a.user.rollNumber || a.user.email}
          </p>
        </div>
      ),
    },
    {
      key: 'dept',
      header: 'Dept / CGPA',
      render: (a) => (
        <span className="text-xs">
          {a.user.department?.code ?? '—'} •{' '}
          {a.user.placementProfile?.cgpa !== null && a.user.placementProfile?.cgpa !== undefined
            ? a.user.placementProfile.cgpa.toFixed(2)
            : 'N/A'}
        </span>
      ),
    },
    {
      key: 'resume',
      header: 'Resume',
      render: (a) =>
        a.hasResumeFile ? (
          <button
            type="button"
            onClick={() =>
              void downloadApplicationResumePdf(a.id, a.resumeFileName || 'resume.pdf')
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            <Download className="h-3.5 w-3.5" />
            PDF
          </button>
        ) : a.hasResumeSnapshot ? (
          <button
            type="button"
            onClick={() => setResumePreviewApplicant(a)}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            <Eye className="h-3.5 w-3.5" />
            View Resume
          </button>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (a) => (
        <span
          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_STYLES[a.status]}`}
        >
          {a.status.replace(/_/g, ' ')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Update',
      render: (a) => (
        <button
          type="button"
          onClick={() => openStatusModal(a)}
          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Manage
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} className="text-xs font-semibold">
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {(['postings', 'companies', 'applicants'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSection(tab)}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold capitalize transition-colors ${
                section === tab
                  ? 'bg-indigo-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={reminderMutation.isPending}
            onClick={() => reminderMutation.mutate()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
          >
            <BellRing className="h-3.5 w-3.5" />
            Send Reminders (48h)
          </button>
          <button
            type="button"
            onClick={() => {
              setCompanyError(null);
              setCompanyModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Building2 className="h-3.5 w-3.5" />
            Add Company
          </button>
          <button
            type="button"
            onClick={() => {
              setPostingError(null);
              if (!pCompanyId && companies.length > 0) setPCompanyId(companies[0].id);
              setPostingModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            New Posting
          </button>
        </div>
      </div>

      {section === 'postings' && (
        <DataTable
          columns={postingColumns}
          data={postings}
          rowKey={(p) => p.id}
          isLoading={postingsLoading}
          emptyMessage="No postings created yet."
        />
      )}

      {section === 'companies' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {companies.map((c) => (
            <div
              key={c.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    {c.logoUrl ? (
                      <ProtectedImage
                        apiPath={c.logoUrl}
                        alt={c.name}
                        className="h-10 w-10 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                      />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-sm font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {c.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-white">{c.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {c.industry || 'Partner'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeletingCompany(c)}
                    className="rounded-lg p-1 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    aria-label="Delete company"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                {c.description && (
                  <p className="mt-3 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                    {c.description}
                  </p>
                )}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span>{c.postingsCount} posting(s)</span>
                {c.website && (
                  <a
                    href={c.website}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Website
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {section === 'applicants' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <select
              value={selectedPostingId}
              onChange={(e) => setSelectedPostingId(e.target.value)}
              className="min-w-[220px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Select a posting...</option>
              {postings.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.company.name} — {p.title} ({p.applicationsCount})
                </option>
              ))}
            </select>
            <select
              value={applicantStatusFilter}
              onChange={(e) =>
                setApplicantStatusFilter(e.target.value as PlacementApplicationStatus | '')
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">All Statuses</option>
              <option value="APPLIED">Applied</option>
              <option value="SHORTLISTED">Shortlisted</option>
              <option value="INTERVIEW_SCHEDULED">Interview Scheduled</option>
              <option value="SELECTED">Selected</option>
              <option value="REJECTED">Rejected</option>
            </select>
            <input
              type="search"
              placeholder="Search student..."
              value={applicantSearch}
              onChange={(e) => setApplicantSearch(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            {selectedPostingId && (
              <button
                type="button"
                onClick={() => void exportApplicantsCsv(selectedPostingId)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            )}
          </div>

          {selectedPostingId ? (
            <DataTable
              columns={applicantColumns}
              data={applicantsData?.applicants ?? []}
              rowKey={(a) => a.id}
              isLoading={applicantsLoading}
              emptyMessage="No applicants match your filters."
            />
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
              Pick a posting above to review, shortlist, update statuses, or export applicants.
            </div>
          )}
        </div>
      )}

      {/* Create Company Modal */}
      <FormModal
        open={companyModalOpen}
        title="Add Company Profile"
        errorMessage={companyError}
        onClose={() => setCompanyModalOpen(false)}
      >
        <form onSubmit={handleCompanySubmit} className="space-y-4">
          <input
            required
            placeholder="Company Name *"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              placeholder="Industry (e.g. Cloud, FinTech)"
              value={companyIndustry}
              onChange={(e) => setCompanyIndustry(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="url"
              placeholder="Website (https://...)"
              value={companyWebsite}
              onChange={(e) => setCompanyWebsite(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <textarea
            rows={3}
            placeholder="Short description"
            value={companyDescription}
            onChange={(e) => setCompanyDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Logo (optional image)
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setCompanyLogo(e.target.files?.[0] ?? null)}
              className="w-full text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCompanyModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={companyMutation.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {companyMutation.isPending ? 'Saving...' : 'Create Company'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Create Posting Modal */}
      <FormModal
        open={postingModalOpen}
        title="Publish Placement Posting"
        maxWidthClass="max-w-2xl"
        errorMessage={postingError}
        onClose={() => setPostingModalOpen(false)}
      >
        <form onSubmit={handlePostingSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              required
              value={pCompanyId}
              onChange={(e) => setPCompanyId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="">Select Company *</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              required
              placeholder="Role Title *"
              value={pTitle}
              onChange={(e) => setPTitle(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={pType}
              onChange={(e) => setPType(e.target.value as PlacementPostingType)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="JOB">Full-time Job</option>
              <option value="INTERNSHIP">Internship</option>
            </select>
            <select
              value={pStatus}
              onChange={(e) => setPStatus(e.target.value as PlacementPostingStatus)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="OPEN">Open</option>
              <option value="DRAFT">Draft</option>
              <option value="CLOSED">Closed</option>
            </select>
            <select
              value={pWorkMode}
              onChange={(e) => setPWorkMode(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="HYBRID">Hybrid</option>
              <option value="ONSITE">Onsite</option>
              <option value="REMOTE">Remote</option>
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              required
              placeholder="Location *"
              value={pLocation}
              onChange={(e) => setPLocation(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              required
              placeholder="Compensation label * (e.g. 14 LPA)"
              value={pCompLabel}
              onChange={(e) => setPCompLabel(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              required
              type="datetime-local"
              value={pDeadline}
              onChange={(e) => setPDeadline(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="number"
              step="0.1"
              placeholder="Package (LPA)"
              value={pPackageLpa}
              onChange={(e) => setPPackageLpa(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="number"
              placeholder="Stipend / mo"
              value={pStipend}
              onChange={(e) => setPStipend(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="number"
              step="0.1"
              min="0"
              max="10"
              placeholder="Min CGPA"
              value={pMinCgpa}
              onChange={(e) => setPMinCgpa(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              placeholder="Grad Years (2026,2027)"
              value={pGradYears}
              onChange={(e) => setPGradYears(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              Eligible Departments (leave all unchecked for All)
            </p>
            <div className="flex flex-wrap gap-2">
              {departments.map((d) => {
                const checked = pDepts.includes(d.code);
                return (
                  <button
                    key={d.code}
                    type="button"
                    onClick={() =>
                      setPDepts((prev) =>
                        checked ? prev.filter((c) => c !== d.code) : [...prev, d.code],
                      )
                    }
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                      checked
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {d.code}
                  </button>
                );
              })}
            </div>
          </div>

          <input
            placeholder="Required skills (comma-separated)"
            value={pSkills}
            onChange={(e) => setPSkills(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />

          <textarea
            required
            rows={4}
            placeholder="Job description, responsibilities, and process *"
            value={pDescription}
            onChange={(e) => setPDescription(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Extra Application Questions
              </p>
              <button
                type="button"
                onClick={() =>
                  setPQuestions((prev) => [
                    ...prev,
                    { id: `q-${Date.now()}`, label: '', required: false },
                  ])
                }
                className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                + Add Question
              </button>
            </div>
            {pQuestions.map((q, idx) => (
              <div key={q.id} className="flex items-center gap-2">
                <input
                  placeholder="Question text"
                  value={q.label}
                  onChange={(e) =>
                    setPQuestions((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, label: e.target.value } : item,
                      ),
                    )
                  }
                  className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={q.required}
                    onChange={(e) =>
                      setPQuestions((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, required: e.target.checked } : item,
                        ),
                      )
                    }
                  />
                  Req
                </label>
                <button
                  type="button"
                  onClick={() => setPQuestions((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-xs text-rose-500"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              JD Attachment (PDF/DOCX/Image)
            </label>
            <input
              type="file"
              onChange={(e) => setPAttachment(e.target.files?.[0] ?? null)}
              className="w-full text-xs"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPostingModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={postingMutation.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {postingMutation.isPending ? 'Publishing...' : 'Publish Posting'}
            </button>
          </div>
        </form>
      </FormModal>

      {/* Update Applicant Status Modal */}
      <FormModal
        open={Boolean(viewingApplicant)}
        title={viewingApplicant ? `Review: ${viewingApplicant.user.name}` : 'Review'}
        errorMessage={statusError}
        onClose={() => setViewingApplicant(null)}
      >
        {viewingApplicant && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              statusMutation.mutate({
                id: viewingApplicant.id,
                payload: {
                  status: editStatus,
                  interviewAt: editInterviewAt ? new Date(editInterviewAt).toISOString() : null,
                  interviewNotes: editInterviewNotes.trim() || null,
                  officerNotes: editOfficerNotes.trim() || null,
                  offeredPackageLpa: editOfferedLpa.trim() ? Number(editOfferedLpa) : null,
                },
              });
            }}
            className="space-y-4"
          >
            {viewingApplicant.coverNote && (
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <p className="mb-1 font-semibold text-slate-900 dark:text-white">Cover Note</p>
                {viewingApplicant.coverNote}
              </div>
            )}
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as PlacementApplicationStatus)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="APPLIED">Applied</option>
              <option value="SHORTLISTED">Shortlisted</option>
              <option value="INTERVIEW_SCHEDULED">Interview Scheduled</option>
              <option value="SELECTED">Selected</option>
              <option value="REJECTED">Rejected</option>
            </select>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Interview Date & Time
                </label>
                <input
                  type="datetime-local"
                  value={editInterviewAt}
                  onChange={(e) => setEditInterviewAt(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Offered Package (LPA)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={editOfferedLpa}
                  onChange={(e) => setEditOfferedLpa(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>
            <textarea
              rows={2}
              placeholder="Interview details / link (visible to student)"
              value={editInterviewNotes}
              onChange={(e) => setEditInterviewNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <textarea
              rows={2}
              placeholder="Internal officer notes"
              value={editOfficerNotes}
              onChange={(e) => setEditOfficerNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setViewingApplicant(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={statusMutation.isPending}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {statusMutation.isPending ? 'Saving...' : 'Save Status'}
              </button>
            </div>
          </form>
        )}
      </FormModal>

      {/* Submitted Resume Snapshot Modal */}
      <FormModal
        open={Boolean(resumePreviewApplicant)}
        title={
          resumePreviewApplicant
            ? `Submitted Resume — ${resumePreviewApplicant.user.name}`
            : 'Resume'
        }
        maxWidthClass="max-w-3xl"
        onClose={() => setResumePreviewApplicant(null)}
      >
        {resumePreviewApplicant?.resumeSnapshot && (
          <ResumePreview resume={resumePreviewApplicant.resumeSnapshot as Partial<ResumeDraft>} />
        )}
      </FormModal>

      <ConfirmDialog
        open={Boolean(deletingCompany)}
        title="Delete Company"
        description={`Delete "${deletingCompany?.name}" and all its postings?`}
        confirmLabel="Delete"
        isLoading={deleteCompanyMutation.isPending}
        onConfirm={() => deletingCompany && deleteCompanyMutation.mutate(deletingCompany.id)}
        onCancel={() => setDeletingCompany(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingPosting)}
        title="Delete Posting"
        description={`Delete "${deletingPosting?.title}" and its applications?`}
        confirmLabel="Delete"
        isLoading={deletePostingMutation.isPending}
        onConfirm={() => deletingPosting && deletePostingMutation.mutate(deletingPosting.id)}
        onCancel={() => setDeletingPosting(null)}
      />
    </div>
  );
}
