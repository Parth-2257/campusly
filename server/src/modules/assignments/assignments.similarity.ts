function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

function buildShingles(tokens: string[], k = 3): Set<string> {
  if (tokens.length === 0) return new Set();
  if (tokens.length < k) return new Set([tokens.join(' ')]);
  const shingles = new Set<string>();
  for (let i = 0; i <= tokens.length - k; i++) {
    shingles.add(tokens.slice(i, i + k).join(' '));
  }
  return shingles;
}

export function computeTextSimilarity(a: string, b: string): number {
  const setA = buildShingles(tokenize(a));
  const setB = buildShingles(tokenize(b));
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : Number((intersection / union).toFixed(4));
}

export interface SubmissionTextItem {
  submissionId: string;
  studentId: string;
  studentName: string;
  textContent: string | null;
}

export interface SimilarityPair {
  submissionAId: string;
  studentAName: string;
  submissionBId: string;
  studentBName: string;
  similarity: number;
}

export function findSimilarSubmissionPairs(
  submissions: SubmissionTextItem[],
  threshold = 0.65,
): SimilarityPair[] {
  const pairs: SimilarityPair[] = [];
  const withText = submissions.filter((s) => s.textContent && s.textContent.trim().length > 20);

  for (let i = 0; i < withText.length; i++) {
    for (let j = i + 1; j < withText.length; j++) {
      const a = withText[i]!;
      const b = withText[j]!;
      const similarity = computeTextSimilarity(a.textContent!, b.textContent!);
      if (similarity >= threshold) {
        pairs.push({
          submissionAId: a.submissionId,
          studentAName: a.studentName,
          submissionBId: b.submissionId,
          studentBName: b.studentName,
          similarity,
        });
      }
    }
  }

  return pairs.sort((x, y) => y.similarity - x.similarity);
}
