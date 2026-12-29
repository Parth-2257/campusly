import { describe, expect, it } from 'vitest';
import { getReputationBadge } from '../../utils/reputation.util.js';
import {
  assertCanAcceptAnswer,
  assertCanVerifyAnswer,
  assertCanVoteOnPost,
  checkContentSafety,
  computeVoteTransition,
  normalizeForumTags,
  sanitizeAnonymousQuestion,
} from './forum.service.js';

const studentOwner = { id: 'student-1', email: 's1@campusly.local', role: 'STUDENT' as const };
const otherStudent = { id: 'student-2', email: 's2@campusly.local', role: 'STUDENT' as const };
const teacher = { id: 'teacher-1', email: 't1@campusly.local', role: 'TEACHER' as const };
const moderator = { id: 'mod-1', email: 'mod@campusly.local', role: 'MODERATOR' as const };
const admin = { id: 'admin-1', email: 'admin@campusly.local', role: 'ADMIN' as const };

describe('forum voting & anti-abuse rules', () => {
  it('blocks self-voting on own posts', () => {
    expect(() => assertCanVoteOnPost('student-1', 'student-1')).toThrow();
    expect(() => assertCanVoteOnPost('student-2', 'student-1')).not.toThrow();
  });

  it('prevents double-counting by toggling same vote and flipping opposite vote', () => {
    expect(computeVoteTransition(null, 1)).toEqual({
      action: 'create',
      delta: 1,
      resultingVote: 1,
    });
    expect(computeVoteTransition(1, 1)).toEqual({
      action: 'delete',
      delta: -1,
      resultingVote: 0,
    });
    expect(computeVoteTransition(1, -1)).toEqual({
      action: 'update',
      delta: -2,
      resultingVote: -1,
    });
  });
});

describe('forum anonymous post privacy', () => {
  const anonQuestion = {
    id: 'q1',
    authorId: 'student-1',
    isAnonymous: true,
    author: { id: 'student-1', name: 'Alice Student', role: 'STUDENT', reputationPoints: 120 },
  };

  it('never exposes authorId to students or teachers on anonymous posts', () => {
    const forOtherStudent = sanitizeAnonymousQuestion(anonQuestion, otherStudent);
    expect(forOtherStudent.authorId).toBeNull();
    expect(forOtherStudent.author?.id).toBeNull();
    expect(forOtherStudent.author?.name).toBe('Anonymous Student');
    expect(forOtherStudent.isOwner).toBe(false);

    const forSelf = sanitizeAnonymousQuestion(anonQuestion, studentOwner);
    expect(forSelf.authorId).toBeNull();
    expect(forSelf.isOwner).toBe(true);

    const forTeacher = sanitizeAnonymousQuestion(anonQuestion, teacher);
    expect(forTeacher.authorId).toBeNull();
  });

  it('reveals authorId to moderators and admins', () => {
    const forMod = sanitizeAnonymousQuestion(anonQuestion, moderator);
    expect(forMod.authorId).toBe('student-1');
    expect(forMod.author?.name).toBe('Alice Student');

    const forAdmin = sanitizeAnonymousQuestion(anonQuestion, admin);
    expect(forAdmin.authorId).toBe('student-1');
  });
});

describe('forum permissions, reputation badges, and content filter', () => {
  it('enforces accepted answer and faculty verification permissions', () => {
    expect(() => assertCanAcceptAnswer(studentOwner, { authorId: 'student-1' })).not.toThrow();
    expect(() => assertCanAcceptAnswer(otherStudent, { authorId: 'student-1' })).toThrow();

    expect(() => assertCanVerifyAnswer(teacher)).not.toThrow();
    expect(() => assertCanVerifyAnswer(moderator)).not.toThrow();
    expect(() => assertCanVerifyAnswer(studentOwner)).toThrow();
  });

  it('computes reputation badge levels accurately', () => {
    expect(getReputationBadge(0).level).toBe('Newcomer');
    expect(getReputationBadge(75).level).toBe('Contributor');
    expect(getReputationBadge(200).level).toBe('Mentor');
    expect(getReputationBadge(500).level).toBe('Scholar');
    expect(getReputationBadge(1200).level).toBe('Campus Legend');
  });

  it('detects profanity and spam and normalizes tags', () => {
    expect(checkContentSafety('How do I balance an AVL tree?').safe).toBe(true);
    expect(checkContentSafety('aaaaaaaaaaaaaaaaaaaa').safe).toBe(false);
    expect(normalizeForumTags([' DBMS ', 'dbms', 'B Tree'])).toEqual(['dbms', 'b-tree']);
  });
});
