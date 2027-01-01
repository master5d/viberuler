import type { ScoreRow } from '../src/scale.js';

/** Six parts that add up to 7,772, as the CLI sends them. */
export const PARTS = { volume: 3448, leverage: 2292, efficiency: 570, breadth: 805, streak: 207, achievements: 450 };

export const row = (over: Partial<ScoreRow> = {}): ScoreRow => ({
  gh_login: 'master5d', avatar_url: null, vibe_score: 7772, rank: 4, sus: 0,
  loc: 2_805_937, tokens: 38_437_923_081, projects: 48, tok_per_usd: 3_124_488, tok_per_loc: 13_699,
  streak_days: 207, feats_shipped: 6963, prs_merged: 260, agents: JSON.stringify(['Claude Code', 'Codex']),
  achievements: JSON.stringify(['polyglot', 'high-roller']), breakdown: JSON.stringify(PARTS),
  submitted_at: '2026-12-31 23:32:36', ...over,
});
