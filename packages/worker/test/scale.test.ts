import { describe, it, expect } from 'vitest';
import { partsOf, scaleFor } from '../src/scale.js';
import { PARTS, row } from './helpers.js';

describe('scaleFor', () => {
  it('is 9,000 long for every score the ranks cover', () => {
    for (const s of [0, 800, 8500]) expect(scaleFor(s)).toEqual({ max: 9000, step: 1000 });
  });
  it('stretches for a higher score and never prints more than ten numbers', () => {
    for (const s of [8501, 9500, 12_000, 50_000]) {
      const { max, step } = scaleFor(s);
      expect(max).toBeGreaterThanOrEqual(s + 499);
      expect(max / step).toBeLessThanOrEqual(10);
      expect(max % step).toBe(0);
    }
  });
});

describe('partsOf', () => {
  it('returns the six parts in formula order and they reach the score', () => {
    const parts = partsOf(row());
    expect(parts.map((p) => p.points)).toEqual(Object.values(PARTS));
    expect(parts[0]!.text).toBe('2,805,937 lines of code');
    expect(parts[1]!.text).toBe('38.4B tokens');
    expect(parts[4]!.text).toBe('207 days in a row');
  });
  it('accepts rounding, refuses a breakdown that does not add up', () => {
    expect(partsOf(row({ vibe_score: 7775 }))).toHaveLength(6);
    expect(partsOf(row({ vibe_score: 7000 }))).toEqual([]);
  });
  it('refuses missing, negative and broken breakdowns', () => {
    for (const breakdown of ['{}', 'null', 'oops', '[]', JSON.stringify({ ...PARTS, streak: -1 }), JSON.stringify({ ...PARTS, volume: '3448' })]) {
      expect(partsOf(row({ breakdown }))).toEqual([]);
    }
  });
  it('does not label points for an efficiency that was not sent', () => {
    expect(partsOf(row({ tok_per_usd: null }))).toEqual([]);
  });
  it('counts an achievement once, and only a known one', () => {
    const achievements = JSON.stringify(['polyglot', 'polyglot', 'nope']);
    expect(partsOf(row({ achievements })).at(-1)!.text).toBe('1 achievement');
  });
  it('leaves out a part with no points and counts one thing in the singular', () => {
    const b = { volume: 100, leverage: 100, efficiency: 0, breadth: 312, streak: 1, achievements: 0 };
    const texts = partsOf(row({ vibe_score: 513, breakdown: JSON.stringify(b), projects: 1, streak_days: 1 })).map((p) => p.text);
    expect(texts).toHaveLength(4);
    expect(texts).toContain('1 project');
    expect(texts).toContain('1 day in a row');
  });
});
