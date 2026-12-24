import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import FormModal from '../../../components/ui/FormModal';
import { extractApiErrorMessage } from '../../../lib/api';
import { updatePlacementProfile, type PlacementProfile } from '../api';

interface ProfileModalProps {
  open: boolean;
  profile: PlacementProfile | null | undefined;
  onClose: () => void;
}

export default function ProfileModal({ open, profile, onClose }: ProfileModalProps) {
  const queryClient = useQueryClient();
  const [cgpa, setCgpa] = useState('');
  const [graduationYear, setGraduationYear] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCgpa(profile?.cgpa !== null && profile?.cgpa !== undefined ? String(profile.cgpa) : '');
    setGraduationYear(
      profile?.graduationYear !== null && profile?.graduationYear !== undefined
        ? String(profile.graduationYear)
        : '',
    );
    setSkillsText((profile?.skills ?? []).join(', '));
    setLinkedinUrl(profile?.linkedinUrl ?? '');
    setGithubUrl(profile?.githubUrl ?? '');
    setPortfolioUrl(profile?.portfolioUrl ?? '');
    setError(null);
  }, [open, profile]);

  const mutation = useMutation({
    mutationFn: updatePlacementProfile,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['placements'] });
      onClose();
    },
    onError: (err) => setError(extractApiErrorMessage(err, 'Failed to save placement profile')),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsedCgpa = cgpa.trim() ? Number(cgpa) : null;
    if (parsedCgpa !== null && (Number.isNaN(parsedCgpa) || parsedCgpa < 0 || parsedCgpa > 10)) {
      setError('CGPA must be between 0 and 10.');
      return;
    }
    const parsedYear = graduationYear.trim() ? Number(graduationYear) : null;
    if (
      parsedYear !== null &&
      (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100)
    ) {
      setError('Graduation year must be a valid 4-digit year.');
      return;
    }

    mutation.mutate({
      cgpa: parsedCgpa,
      graduationYear: parsedYear,
      skills: skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      linkedinUrl: linkedinUrl.trim() || null,
      githubUrl: githubUrl.trim() || null,
      portfolioUrl: portfolioUrl.trim() || null,
    });
  }

  return (
    <FormModal
      open={open}
      title="Placement Eligibility Profile"
      subtitle="Used to check job eligibility and prefill your Resume Builder."
      errorMessage={error}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              CGPA (0–10)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="10"
              value={cgpa}
              onChange={(e) => setCgpa(e.target.value)}
              placeholder="e.g. 8.45"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Graduation Year
            </label>
            <input
              type="number"
              min="2000"
              max="2100"
              value={graduationYear}
              onChange={(e) => setGraduationYear(e.target.value)}
              placeholder="e.g. 2027"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Skills (comma-separated)
          </label>
          <input
            type="text"
            value={skillsText}
            onChange={(e) => setSkillsText(e.target.value)}
            placeholder="React, TypeScript, Node.js, SQL, DSA"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              LinkedIn URL
            </label>
            <input
              type="url"
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              placeholder="https://linkedin.com/in/..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              GitHub URL
            </label>
            <input
              type="url"
              value={githubUrl}
              onChange={(e) => setGithubUrl(e.target.value)}
              placeholder="https://github.com/..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Portfolio URL
            </label>
            <input
              type="url"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
        </div>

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
            {mutation.isPending ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>
    </FormModal>
  );
}
