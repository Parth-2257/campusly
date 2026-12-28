import { describe, expect, it } from 'vitest';
import {
  assertCanManageGroup,
  assertGroupCapacityAvailable,
  buildSessionIcs,
} from './studygroups.service.js';

describe('study groups capacity & membership rules', () => {
  it('allows joining when memberCount is below maxSize and blocks when full', () => {
    expect(() => assertGroupCapacityAvailable(4, 10)).not.toThrow();
    expect(() => assertGroupCapacityAvailable(10, 10)).toThrow();
    expect(() => assertGroupCapacityAvailable(12, 10)).toThrow();
  });

  it('allows only OWNER or ADMIN to manage group requests and members', () => {
    expect(() => assertCanManageGroup('OWNER')).not.toThrow();
    expect(() => assertCanManageGroup('ADMIN')).not.toThrow();
    expect(() => assertCanManageGroup('MEMBER')).toThrow();
    expect(() => assertCanManageGroup(null)).toThrow();
  });

  it('generates valid RFC 5545 .ics calendar content for study sessions', () => {
    const ics = buildSessionIcs({
      id: 'sess-1',
      title: 'Midterm Review',
      description: 'Chapter 1-4',
      startsAt: new Date('2026-12-30T10:00:00.000Z'),
      endsAt: new Date('2026-12-30T11:30:00.000Z'),
      location: 'Library Room 204',
      groupName: 'DBMS Pod',
    });

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('SUMMARY:[DBMS Pod] Midterm Review');
    expect(ics).toContain('LOCATION:Library Room 204');
    expect(ics).toContain('END:VCALENDAR');
  });
});
