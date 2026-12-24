import { describe, expect, it } from 'vitest';
import {
  DOUBT_IMAGE_POLICY,
  NOTE_UPLOAD_POLICY,
  resolveSafeLocalPath,
  validateFileAgainstPolicy,
} from '../../utils/storage.util.js';
import {
  assertCanDeleteNote,
  assertCanEditNote,
  computeAverageRating,
  normalizeTags,
} from './notes.service.js';

const owner = { id: 'student-1', email: 's1@campusly.local', role: 'STUDENT' as const };
const otherStudent = { id: 'student-2', email: 's2@campusly.local', role: 'STUDENT' as const };
const teacher = { id: 'teacher-1', email: 't1@campusly.local', role: 'TEACHER' as const };
const admin = { id: 'admin-1', email: 'admin@campusly.local', role: 'ADMIN' as const };

describe('notes file validation', () => {
  it('accepts valid PDF, DOCX, PPTX, and image files within size limits', () => {
    expect(
      validateFileAgainstPolicy(
        { originalname: 'lecture.pdf', mimetype: 'application/pdf', size: 1024 * 1024 },
        NOTE_UPLOAD_POLICY,
      ),
    ).toEqual({ valid: true });

    expect(
      validateFileAgainstPolicy(
        {
          originalname: 'slides.pptx',
          mimetype: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          size: 2 * 1024 * 1024,
        },
        NOTE_UPLOAD_POLICY,
      ),
    ).toEqual({ valid: true });

    expect(
      validateFileAgainstPolicy(
        { originalname: 'diagram.png', mimetype: 'image/png', size: 512 * 1024 },
        DOUBT_IMAGE_POLICY,
      ),
    ).toEqual({ valid: true });
  });

  it('rejects unsupported file types, empty files, and oversized files', () => {
    const exe = validateFileAgainstPolicy(
      { originalname: 'virus.exe', mimetype: 'application/octet-stream', size: 500 },
      NOTE_UPLOAD_POLICY,
    );
    expect(exe.valid).toBe(false);
    if (!exe.valid) expect(exe.code).toBe('INVALID_FILE_TYPE');

    const empty = validateFileAgainstPolicy(
      { originalname: 'blank.pdf', mimetype: 'application/pdf', size: 0 },
      NOTE_UPLOAD_POLICY,
    );
    expect(empty.valid).toBe(false);
    if (!empty.valid) expect(empty.code).toBe('EMPTY_FILE');

    const tooBig = validateFileAgainstPolicy(
      { originalname: 'huge.pdf', mimetype: 'application/pdf', size: 20 * 1024 * 1024 },
      NOTE_UPLOAD_POLICY,
    );
    expect(tooBig.valid).toBe(false);
    if (!tooBig.valid) expect(tooBig.code).toBe('FILE_TOO_LARGE');
  });

  it('blocks directory traversal in local upload paths', () => {
    expect(() => resolveSafeLocalPath('local:../../etc/passwd')).toThrow();
    expect(resolveSafeLocalPath('local:notes/abc.pdf')).toContain('uploads/notes/abc.pdf');
  });
});

describe('notes ownership permissions and helpers', () => {
  const note = { authorId: 'student-1' };

  it('allows only owner or admin to edit a note', () => {
    expect(() => assertCanEditNote(owner, note)).not.toThrow();
    expect(() => assertCanEditNote(admin, note)).not.toThrow();
    expect(() => assertCanEditNote(otherStudent, note)).toThrow();
    expect(() => assertCanEditNote(teacher, note)).toThrow();
  });

  it('allows owner, teacher, or admin to delete a note, but blocks other students', () => {
    expect(() => assertCanDeleteNote(owner, note)).not.toThrow();
    expect(() => assertCanDeleteNote(teacher, note)).not.toThrow();
    expect(() => assertCanDeleteNote(admin, note)).not.toThrow();
    expect(() => assertCanDeleteNote(otherStudent, note)).toThrow();
  });

  it('normalizes tags and computes average ratings accurately', () => {
    expect(normalizeTags([' OS ', 'os', 'MidTerm', ''])).toEqual(['os', 'midterm']);
    expect(computeAverageRating([])).toEqual({ averageRating: 0, ratingCount: 0 });
    expect(computeAverageRating([5, 4, 4])).toEqual({ averageRating: 4.33, ratingCount: 3 });
  });
});
