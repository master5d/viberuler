import { latestForLogin } from '../db.js';
import { fmtCompact, fmtInt } from '../format.js';
import type { Env } from '../index.js';
import { json } from '../index.js';
import { rankForVibe } from '../brand.js';
import { box, command, headline, loginFromImagePath, pngResponse, rulerRow, sheet } from '../raster.js';
import type { ScoreRow } from '../scale.js';

const W = 1072;

/** 1200x630: what a link to /u/<login> looks like in a feed. */
export function ogHtml(row: ScoreRow): string {
  if (row.sus) {
    return sheet(1200, 630, 64, headline([`@${row.gh_login}`, 'is under review'], W, 112) + rulerRow(null, W - 14) + box('', command(24)));
  }
  const facts = [
    row.loc > 0 ? `${fmtCompact(row.loc)} lines of code` : '',
    row.tok_per_usd !== null ? `${fmtCompact(row.tok_per_usd)} tokens per dollar` : '',
    row.streak_days ? `${fmtInt(row.streak_days)}-day streak` : '',
  ].filter(Boolean);
  return sheet(
    1200, 630, 64,
    headline([`@${row.gh_login}`, `measures ${fmtInt(row.vibe_score)}`], W, 112) +
      box('font-size:30px', `${rankForVibe(row.vibe_score)}, number ${fmtInt(row.rank)} on the board`) +
      rulerRow(row.vibe_score, W - 14) +
      box('justify-content:space-between;align-items:center', box('font-size:25px', facts.join(', ')) + command(24)),
  );
}

export async function handleOg(_req: Request, env: Env, url: URL): Promise<Response> {
  const login = loginFromImagePath(url.pathname, 'og');
  const row = login ? await latestForLogin(env.DB, login) : null;
  if (!row) return json({ error: 'not found' }, 404);
  return pngResponse(ogHtml(row), 1200, 630, 'public, max-age=3600');
}
