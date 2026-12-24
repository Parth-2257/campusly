import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Upload } from 'lucide-react';
import FormModal from '../../../components/ui/FormModal';
import { extractApiErrorMessage } from '../../../lib/api';
import { fetchMyResumes } from '../../resumes/api';
import { applyToPosting, type PlacementPosting } from '../api';

interface ApplyModalProps {
  posting: PlacementPosting | null;
  onClose: () => void;
}

export default function ApplyModal({ posting, onClose }: ApplyModalProps) {
  const queryClient = useQueryClient();
  const [resumeMode, setResumeMode] = useState<'builder' | 'upload'>('builder');
  const [resumeId, setResumeId] = useState('');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [coverNote, setCoverNote] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const { data: resumes = [] } = useQuery({
    queryKey: ['resumes'],
    queryFn: fetchMyResumes,
    enabled: Boolean(posting),
  });

  useEffect(() => {
    if (!posting) return;
    setError(null);
    setCoverNote('');
    setAnswers({});
    setResumeFile(null);
    if (resumes.length > 0) {
      const def = resumes.find((r) => r.isDefault) ?? resumes[0];
      setResumeId(def.id);
      setResumeMode('builder');
    } else {
      setResumeId('');
      setResumeMode('upload');
    }
  }, [posting, resumes]);

  const mutation = useMutation({
    mutationFn: (payload: {
      resumeId?: string;
      resumeFile?: File | null;
      coverNote?: string;
      answers?: Record<string, string>;
    }) => applyToPosting(posting!.id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['placements'] });
      onClose();
    },
    onError: (err) => setError(extractApiErrorMessage(err, 'Failed to submit application')),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!posting) return;
    setError(null);

    if (resumeMode === 'builder' && !resumeId) {
      setError('Select a resume from Resume Builder or switch to PDF upload.');
      return;
    }
    if (resumeMode === 'upload' && !resumeFile) {
      setError('Please attach a PDF resume.');
      return;
    }

    mutation.mutate({
      resumeId: resumeMode === 'builder' ? resumeId : undefined,
      resumeFile: resumeMode === 'upload' ? resumeFile : undefined,
      coverNote: coverNote.trim() || undefined,
      answers,
    });
  }

  return (
    <FormModal
      open={Boolean(posting)}
      title={posting ? `Apply: ${posting.title}` : 'Apply'}
      subtitle={posting ? `${posting.company.name} • ${posting.compensationLabel}` : undefined}
      errorMessage={error}
      onClose={onClose}
    >
      {posting && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <p className="mb-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              Choose Resume Source
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setResumeMode('builder')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                  resumeMode === 'builder'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <FileText className="h-4 w-4" />
                Resume Builder
              </button>
              <button
                type="button"
                onClick={() => setResumeMode('upload')}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                  resumeMode === 'upload'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Upload className="h-4 w-4" />
                Upload PDF
              </button>
            </div>
          </div>

          {resumeMode === 'builder' ? (
            <div>
              {resumes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-600 dark:border-slate-700 dark:text-slate-400">
                  You have no saved resumes yet.{' '}
                  <Link
                    to="/resumes"
                    className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Create one in Resume Builder
                  </Link>{' '}
                  or upload a PDF.
                </div>
              ) : (
                <select
                  value={resumeId}
                  onChange={(e) => setResumeId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title} ({r.template} • Score {r.score.score}/100)
                      {r.isDefault ? ' — Default' : ''}
                    </option>
                  ))}
                </select>
              )}
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                A snapshot of your selected resume is locked with this application.
              </p>
            </div>
          ) : (
            <div>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setResumeFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-indigo-700 hover:file:bg-indigo-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:file:bg-indigo-950/60 dark:file:text-indigo-300"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                PDF only, maximum 5 MB.
              </p>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Cover Note (optional)
            </label>
            <textarea
              rows={3}
              value={coverNote}
              onChange={(e) => setCoverNote(e.target.value)}
              placeholder="Briefly highlight why you're a strong fit for this role..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {posting.extraQuestions.length > 0 && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/50">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Additional Questions
              </p>
              {posting.extraQuestions.map((q) => (
                <div key={q.id}>
                  <label className="mb-1 block text-xs text-slate-700 dark:text-slate-300">
                    {q.label} {q.required && <span className="text-rose-500">*</span>}
                  </label>
                  <input
                    type="text"
                    required={q.required}
                    value={answers[q.id] ?? ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {mutation.isPending ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </form>
      )}
    </FormModal>
  );
}
