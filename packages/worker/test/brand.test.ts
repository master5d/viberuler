import { describe, it, expect } from 'vitest';
import { ACHIEVEMENTS, nextRank, rankForVibe } from '../src/brand.js';
import { KNOWN_ACHIEVEMENTS } from '../src/validation.js';

describe('brand', () => {
  // RANK_TABLE thresholds duplicated here as fixture — SOURCE OF TRUTH is
  // packages/cli/src/score.ts RANK_TABLE. If this drifts, fix brand.ts to match score.ts.
  it('rankForVibe agrees with score.ts RANK_TABLE at boundaries', () => {
    expect(rankForVibe(8000)).toBe('Singularity Adjacent');
    expect(rankForVibe(6500)).toBe('GIGACHAD SHIPPER');
    expect(rankForVibe(5000)).toBe('Ship Machine');
    expect(rankForVibe(3500)).toBe('Context Goblin');
    expect(rankForVibe(2000)).toBe('Token Burner');
    expect(rankForVibe(800)).toBe('Vibe Apprentice');
    expect(rankForVibe(0)).toBe('Prompt Peasant');
  });

  it('nextRank names the closest rank above, and none at the top', () => {
    expect(nextRank(7772)).toEqual({ name: 'Singularity Adjacent', points: 228 });
    expect(nextRank(0)).toEqual({ name: 'Vibe Apprentice', points: 800 });
    expect(nextRank(8000)).toBeNull();
  });

  it('every achievement the board accepts has a title and a rule', () => {
    expect(Object.keys(ACHIEVEMENTS).sort()).toEqual([...KNOWN_ACHIEVEMENTS].sort());
  });
});
