import { describe, expect, it } from 'vitest';
import { MatchStatus } from '@prisma/client';
import { generateKnockoutFixtures, generateRoundRobinFixtures } from './tournaments.service.js';

describe('tournament fixture generation', () => {
  it('generates a valid knockout bracket with BYE auto-advancement for 3 teams', () => {
    const fixtures = generateKnockoutFixtures(['t1', 't2', 't3']);
    // Next power of 2 is 4 -> 2 R1 matches + 1 Final = 3 matches
    expect(fixtures).toHaveLength(3);
    const r1 = fixtures.filter((f) => f.round === 1);
    const final = fixtures.find((f) => f.round === 2);
    expect(r1).toHaveLength(2);
    expect(final).toBeDefined();

    const byeMatch = r1.find((m) => m.status === MatchStatus.WALKOVER);
    expect(byeMatch?.winnerTeamId).toBe('t3');
    expect(final?.awayTeamId).toBe('t3');
  });

  it('generates a round-robin schedule where every team plays every other team once', () => {
    const teams = ['A', 'B', 'C', 'D'];
    const fixtures = generateRoundRobinFixtures(teams);
    // 4 teams => 4*3/2 = 6 matches
    expect(fixtures).toHaveLength(6);

    const pairs = new Set<string>();
    for (const f of fixtures) {
      expect(f.homeTeamId).not.toBe(f.awayTeamId);
      const key = [f.homeTeamId, f.awayTeamId].sort().join('-');
      expect(pairs.has(key)).toBe(false);
      pairs.add(key);
    }
    expect(pairs.size).toBe(6);
  });

  it('rejects fewer than 2 teams', () => {
    expect(() => generateKnockoutFixtures(['only-one'])).toThrow();
    expect(() => generateRoundRobinFixtures(['only-one'])).toThrow();
  });
});
