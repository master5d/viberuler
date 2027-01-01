// Ranks and achievements as the web shows them. No I/O, no request state.

// SOURCE OF TRUTH: packages/cli/src/score.ts RANK_TABLE. Keep in lockstep
// (guarded by brand.test.ts's boundary assertions).
export const RANK_TABLE: ReadonlyArray<readonly [number, string]> = [
  [8000, 'Singularity Adjacent'],
  [6500, 'GIGACHAD SHIPPER'],
  [5000, 'Ship Machine'],
  [3500, 'Context Goblin'],
  [2000, 'Token Burner'],
  [800, 'Vibe Apprentice'],
];

export function rankForVibe(vibe: number): string {
  for (const [min, name] of RANK_TABLE) if (vibe >= min) return name;
  return 'Prompt Peasant';
}

/** The next rank up, or null at the top. */
export function nextRank(vibe: number): { name: string; points: number } | null {
  let next: { name: string; points: number } | null = null;
  for (const [min, name] of RANK_TABLE) if (vibe < min) next = { name, points: Math.ceil(min - vibe) };
  return next;
}

// Titles and rules mirror packages/cli/src/achievements.ts.
export const ACHIEVEMENTS: Readonly<Record<string, readonly [title: string, rule: string]>> = {
  'token-billionaire': ['Token Billionaire', 'a billion tokens or more'],
  'free-tier-martyr': ['Free Tier Martyr', 'a million tokens for under a dollar'],
  'cache-whisperer': ['Cache Whisperer', 'over 90% of tokens read from cache'],
  polyglot: ['Polyglot', 'five languages or more'],
  'monorepo-menace': ['Monorepo Menace', 'over 100,000 lines in one repository'],
  'streak-freak': ['Streak Freak', '100 days in a row or more'],
  '3am-committer': ['3AM Committer', 'ten late-night commits or more'],
  'yolo-force-pusher': ['YOLO Force Pusher', 'history rewritten 20 times or more'],
  'high-roller': ['High Roller', '$1,000 of tokens or more'],
  'table-hopper': ['Table Hopper', 'three agents, a dollar or more on each'],
};
