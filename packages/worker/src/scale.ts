// The score on a ruler: one geometry for the profile page and the share images.
import type { latestForLogin } from './db.js';
import { ACHIEVEMENTS } from './brand.js';
import { fmtCompact, fmtInt } from './format.js';

export type ScoreRow = NonNullable<Awaited<ReturnType<typeof latestForLogin>>>;

export interface Scale {
  max: number;
  /** Distance between numbered marks. Ticks sit at a tenth of it. */
  step: number;
}

/** 0 to 9,000 fits every rank; a higher score stretches the ruler. */
export function scaleFor(score: number): Scale {
  const need = Math.max(9000, score + 500);
  const step = [1000, 2000, 5000, 10_000].find((s) => need / s <= 10) ?? 10_000;
  return { max: Math.ceil(need / step) * step, step };
}

export interface Part {
  points: number;
  text: string;
}

const plural = (n: number, one: string, many: string): string => `${fmtInt(n)} ${n === 1 ? one : many}`;

export function parseStrings(raw: string | null): string[] {
  try {
    const v: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Known ids, each once. */
export const achievementsOf = (row: ScoreRow): string[] =>
  [...new Set(parseStrings(row.achievements))].filter((id) => Object.hasOwn(ACHIEVEMENTS, id));

/**
 * What the score is made of, in formula order. Empty when the stored breakdown is
 * missing, incomplete or does not add up to the score: the bars would be a lie.
 */
export function partsOf(row: ScoreRow): Part[] {
  let b: Record<string, unknown>;
  try {
    b = Object(JSON.parse(row.breakdown)) as Record<string, unknown>;
  } catch {
    return [];
  }
  const keys = ['volume', 'leverage', 'efficiency', 'breadth', 'streak', 'achievements'] as const;
  const v = keys.map((k) => b[k]);
  if (!v.every((n): n is number => typeof n === 'number' && n >= 0)) return [];
  // The CLI rounds each of the six parts, so the sum may be a few points off.
  if (Math.abs(v.reduce((a, n) => a + n, 0) - row.vibe_score) > 6) return [];
  // Points for an efficiency nobody sent cannot be labelled.
  if (row.tok_per_usd === null && v[2]! >= 1) return [];
  const text = [
    plural(row.loc, 'line of code', 'lines of code'),
    `${fmtCompact(row.tokens)} tokens`,
    `${fmtInt(row.tok_per_usd ?? 0)} tokens per dollar`,
    plural(row.projects, 'project', 'projects'),
    plural(row.streak_days ?? v[4]!, 'day in a row', 'days in a row'),
    plural(achievementsOf(row).length, 'achievement', 'achievements'),
  ];
  return v.map((points, i) => ({ points, text: text[i]! })).filter((p) => p.points >= 1);
}
