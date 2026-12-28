import { describe, expect, it } from 'vitest';
import {
  PEER_NOTE_UPLOAD_POLICY,
  computeBufferSha256,
  validateFileAgainstPolicy,
} from '../../utils/storage.util.js';
import {
  assertCanDeletePeerNote,
  computePeerNoteAverageRating,
  isPeerNoteModerator,
  normalizePeerNoteTags,
} from './peernotes.service.js';

const studentOwner = { id: 's1', email: 's1@campusly.local', role: 'STUDENT' as const };
const otherStudent = { id: 's2', email: 's2@campusly.local', role: 'STUDENT' as const };
const teacher = { id: 't1', email: 't1@campusly.local', role: 'TEACHER' as const };
const moderator = { id: 'm1', email: 'm1@campusly.local', role: 'MODERATOR' as const };

describe('peer notes duplicate hash & file validation', () => {
  it('computes deterministic SHA-256 hashes for duplicate file detection', () => {
    const a = computeBufferSha256(Buffer.from('DBMS lecture notes PDF content'));
    const b = computeBufferSha256(Buffer.from('DBMS lecture notes PDF content'));
    const c = computeBufferSha256(Buffer.from('Different lecture notes'));

    expect(a).toHaveLength(64);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it('validates allowed note file types and rejects executables/oversized files', () => {
    expect(
      validateFileAgainstPolicy(
        { originalname: 'unit1.pdf', mimetype: 'application/pdf', size: 1024 * 1024 },
        PEER_NOTE_UPLOAD_POLICY,
      ),
    ).toEqual({ valid: true });

    const invalid = validateFileAgainstPolicy(
      { originalname: 'malware.sh', mimetype: 'application/x-sh', size: 500 },
      PEER_NOTE_UPLOAD_POLICY,
    );
    expect(invalid.valid).toBe(false);
  });
});

describe('peer notes ratings and role permissions', () => {
  it('computes average ratings accurately', () => {
    expect(computePeerNoteAverageRating([])).toEqual({ averageRating: 0, ratingCount: 0 });
    expect(computePeerNoteAverageRating([5, 4, 5])).toEqual({
      averageRating: 4.67,
      ratingCount: 3,
    });
  });

  it('enforces delete and verify role permissions', () => {
    expect(isPeerNoteModerator(teacher.role)).toBe(true);
    expect(isPeerNoteModerator(moderator.role)).toBe(true);
    expect(isPeerNoteModerator(studentOwner.role)).toBe(false);

    expect(() => assertCanDeletePeerNote(studentOwner, { authorId: 's1' })).not.toThrow();
    expect(() => assertCanDeletePeerNote(teacher, { authorId: 's1' })).not.toThrow();
    expect(() => assertCanDeletePeerNote(otherStudent, { authorId: 's1' })).toThrow();
  });

  it('normalizes tags cleanly', () => {
    expect(normalizePeerNoteTags([' Operating Systems ', 'OS', 'os'])).toEqual([
      'operating-systems',
      'os',
    ]);
  });
});
