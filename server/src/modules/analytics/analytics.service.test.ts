import { describe, it, expect } from 'vitest';
import { suppressSmallGroups, toCsv, MIN_PRIVACY_GROUP_SIZE } from './analytics.service.js';

describe('Analytics privacy & CSV export', () => {
  it('suppresses groups smaller than the privacy threshold', () => {
    const input = [
      { category: 'ACADEMICS', count: 12 },
      { category: 'HARASSMENT', count: 2 },
      { category: 'HOSTEL', count: MIN_PRIVACY_GROUP_SIZE },
      { category: 'OTHER', count: 4 },
    ];
    const result = suppressSmallGroups(input);
    expect(result.map((r) => r.category)).toEqual(['ACADEMICS', 'HOSTEL']);
  });

  it('escapes CSV fields properly', () => {
    const csv = toCsv(
      ['Category', 'Note'],
      [
        ['ACADEMICS', 'Normal'],
        ['HOSTEL', 'Has, "quotes"'],
      ],
    );
    expect(csv).toContain('Category,Note');
    expect(csv).toContain('"Has, ""quotes"""');
  });
});
