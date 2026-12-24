import { describe, expect, it } from 'vitest';
import {
  assertCanMarkBestAnswer,
  assertCanVerifyAnswer,
  computeVoteTransition,
  normalizeDoubtTags,
} from './doubts.service.js';

const owner = { id: 'student-owner', email: 'owner@campusly.local', role: 'STUDENT' as const };
const otherStudent = { id: 'student-2', email: 's2@campusly.local', role: 'STUDENT' as const };
const teacher = { id: 'teacher-1', email: 't1@campusly.local', role: 'TEACHER' as const };
const admin = { id: 'admin-1', email: 'admin@campusly.local', role: 'ADMIN' as const };

describe('doubt forum voting rules', () => {
  it('creates a vote when user has not voted yet', () => {
    expect(computeVoteTransition(null, 1)).toEqual({
      action: 'create',
      delta: 1,
      resultingVote: 1,
    });
    expect(computeVoteTransition(null, -1)).toEqual({
      action: 'create',
      delta: -1,
      resultingVote: -1,
    });
  });

  it('toggles off instead of double-counting when same vote is sent again', () => {
    expect(computeVoteTransition(1, 1)).toEqual({
      action: 'delete',
      delta: -1,
      resultingVote: 0,
    });
    expect(computeVoteTransition(-1, -1)).toEqual({
      action: 'delete',
      delta: 1,
      resultingVote: 0,
    });
  });

  it('updates existing vote with accurate score delta when flipped', () => {
    expect(computeVoteTransition(1, -1)).toEqual({
      action: 'update',
      delta: -2,
      resultingVote: -1,
    });
    expect(computeVoteTransition(-1, 1)).toEqual({
      action: 'update',
      delta: 2,
      resultingVote: 1,
    });
  });
});

describe('doubt forum best-answer and verification permissions', () => {
  it('allows only the question owner to mark the best answer', () => {
    const question = { authorId: 'student-owner' };
    expect(() => assertCanMarkBestAnswer(owner, question)).not.toThrow();
    expect(() => assertCanMarkBestAnswer(otherStudent, question)).toThrow();
    expect(() => assertCanMarkBestAnswer(teacher, question)).toThrow();
  });

  it('allows only teachers or admins to verify answers', () => {
    expect(() => assertCanVerifyAnswer(teacher)).not.toThrow();
    expect(() => assertCanVerifyAnswer(admin)).not.toThrow();
    expect(() => assertCanVerifyAnswer(owner)).toThrow();
    expect(() => assertCanVerifyAnswer(otherStudent)).toThrow();
  });

  it('normalizes tags consistently', () => {
    expect(normalizeDoubtTags(['DBMS', 'dbms', ' Indexing '])).toEqual(['dbms', 'indexing']);
  });
});
