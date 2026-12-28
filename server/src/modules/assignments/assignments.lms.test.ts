import { describe, expect, it } from 'vitest';
import {
  applyLatePenalty,
  computeLateStatus,
  validateAllowedFileType,
} from './assignments.policy.js';
import { computeTextSimilarity, findSimilarSubmissionPairs } from './assignments.similarity.js';
import { buildZipBuffer } from '../../utils/zip.util.js';

describe('assignments.policy', () => {
  it('allows on-time submissions and marks isLate=false', () => {
    const due = new Date('2026-12-30T12:00:00Z');
    const submitted = new Date('2026-12-30T11:59:00Z');
    expect(computeLateStatus(due, submitted, false)).toEqual({ isLate: false });
  });

  it('throws when late submission is disallowed', () => {
    const due = new Date('2026-12-30T12:00:00Z');
    const submitted = new Date('2026-12-30T12:01:00Z');
    expect(() => computeLateStatus(due, submitted, false)).toThrow(
      'Late submissions are not allowed',
    );
  });

  it('marks isLate=true when late submission is allowed', () => {
    const due = new Date('2026-12-30T12:00:00Z');
    const submitted = new Date('2026-12-30T13:00:00Z');
    expect(computeLateStatus(due, submitted, true)).toEqual({ isLate: true });
  });

  it('applies late penalty percentage when late', () => {
    expect(applyLatePenalty(80, 100, true, 20)).toBe(64);
    expect(applyLatePenalty(80, 100, false, 20)).toBe(80);
  });

  it('validates allowed file types', () => {
    expect(() => validateAllowedFileType('report.pdf', ['.pdf', '.docx'])).not.toThrow();
    expect(() => validateAllowedFileType('script.exe', ['.pdf', '.docx'])).toThrow(
      'is not allowed',
    );
  });
});

describe('assignments.similarity', () => {
  it('flags highly similar submission pairs', () => {
    const text =
      'Binary search trees maintain sorted order where left subtree has smaller keys and right subtree has larger keys.';
    const sim = computeTextSimilarity(text, text);
    expect(sim).toBe(1);

    const pairs = findSimilarSubmissionPairs(
      [
        { submissionId: 's1', studentId: 'u1', studentName: 'Alice', textContent: text },
        { submissionId: 's2', studentId: 'u2', studentName: 'Bob', textContent: text },
        {
          submissionId: 's3',
          studentId: 'u3',
          studentName: 'Charlie',
          textContent: 'Completely unrelated essay about operating system scheduling algorithms.',
        },
      ],
      0.65,
    );
    expect(pairs).toHaveLength(1);
    expect(pairs[0]?.studentAName).toBe('Alice');
    expect(pairs[0]?.studentBName).toBe('Bob');
  });
});

describe('zip.util', () => {
  it('builds a valid ZIP buffer with PK header', () => {
    const buf = buildZipBuffer([{ name: 'hello.txt', data: Buffer.from('hello world') }]);
    expect(buf.readUInt32LE(0)).toBe(0x04034b50);
  });
});
