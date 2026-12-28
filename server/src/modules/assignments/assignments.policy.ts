import { AppError } from '../../utils/AppError.js';

export function computeLateStatus(
  dueDate: Date,
  submittedAt: Date,
  allowLateSubmission: boolean,
): { isLate: boolean } {
  const isLate = submittedAt.getTime() > dueDate.getTime();
  if (isLate && !allowLateSubmission) {
    throw new AppError('Late submissions are not allowed for this assignment', 400);
  }
  return { isLate };
}

export function applyLatePenalty(
  rawMarks: number,
  maxMarks: number,
  isLate: boolean,
  latePenaltyPercent: number,
): number {
  const bounded = Math.max(0, Math.min(rawMarks, maxMarks));
  if (!isLate || latePenaltyPercent <= 0) {
    return bounded;
  }
  const penalty = Math.round((bounded * latePenaltyPercent) / 100);
  return Math.max(0, bounded - penalty);
}

export function validateAllowedFileType(fileName: string, allowedFileTypes: string[]) {
  if (!allowedFileTypes || allowedFileTypes.length === 0) return;
  const dotIdx = fileName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? fileName.slice(dotIdx).toLowerCase() : '';
  const normalized = allowedFileTypes.map((t) =>
    t.startsWith('.') ? t.toLowerCase() : `.${t.toLowerCase()}`,
  );
  if (!ext || !normalized.includes(ext)) {
    throw new AppError(
      `File type ${ext || 'unknown'} is not allowed. Allowed: ${normalized.join(', ')}`,
      400,
    );
  }
}
