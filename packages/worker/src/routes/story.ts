import { rankForVibe } from '../brand.js';
import { latestForLogin } from '../db.js';
import { fmtCompact, fmtInt } from '../format.js';
import type { Env } from '../index.js';
import { json } from '../index.js';
import { box, command, headline, loginFromImagePath, pngResponse, sheet } from '../raster.js';
import { TOKENS } from '../ruler.js';
import { partsOf, scaleFor, type ScoreRow } from '../scale.js';

const W = 920;
const H = 1060;
const RULER = 150;
const LABEL_GAP = 78;

const abs = (left: number, top: number, style: string, inner = ''): string =>
  box(`position:absolute;left:${left}px;top:${top.toFixed(1)}px;${style}`, inner);

/** The ruler stood on end: the parts of the score stack up to the red stop. */
function column(row: ScoreRow | null): string {
  const score = row?.vibe_score ?? 0;
  const { max, step } = scaleFor(score);
  const y = (n: number): number => H - (n / max) * H;
  let out = abs(0, 0, `width:4px;height:${H + 3}px;background:${TOKENS.ink}`);
  for (let i = 0; i <= (max / step) * 10; i++) {
    const w = i % 10 === 0 ? 70 : i % 5 === 0 ? 46 : 26;
    out += abs(4, y((i * step) / 10), `width:${w}px;height:3px;background:${TOKENS.ink}`);
  }
  for (let n = step; n < max; n += step) {
    if (row && Math.abs(n - score) < max * 0.03) continue;
    out += abs(84, y(n) - 24, `font-family:Display;font-size:40px;line-height:1.2;color:${TOKENS.red}`, fmtCompact(n));
  }
  if (row) {
    const parts = partsOf(row);
    let at = 0;
    const labels: number[] = [];
    for (const p of parts) {
      const top = y(at + p.points);
      const h = (p.points / max) * H;
      out += abs(RULER + 20, top + 3, `width:90px;height:${Math.max(3, h - 3).toFixed(1)}px;background:${TOKENS.ink}`);
      // Short parts would print their labels on top of each other: push them up.
      labels.push(Math.min(top + h / 2 - 34, (labels.at(-1) ?? Infinity) - LABEL_GAP));
      at += p.points;
    }
    // And back down if the pile left the ruler.
    for (let i = labels.length - 1, floor = 0; i >= 0; i--, floor += LABEL_GAP) labels[i] = Math.max(labels[i]!, floor);
    parts.forEach((p, i) => {
      out += abs(
        RULER + 140, labels[i]!, 'align-items:center;height:68px',
        box('font-family:Display;font-size:56px;margin-right:18px', fmtInt(p.points)) + box('font-size:33px', p.text),
      );
    });
    if (parts.length === 0) {
      const facts = [`${fmtInt(row.loc)} lines of code`, `${fmtCompact(row.tokens)} tokens`, `${fmtInt(row.projects)} projects`];
      facts.forEach((f, i) => { out += abs(RULER + 140, H / 2 + i * LABEL_GAP, 'font-size:40px', f); });
    }
    out += abs(0, y(score) - 14, `width:${RULER + 110}px;height:14px;background:${TOKENS.red}`);
  }
  return box(`position:relative;width:${W}px;height:${H + 3}px`, out);
}

/** 1080x1920 for phone stories. */
export function storyHtml(row: ScoreRow): string {
  const head = row.sus
    ? headline([`@${row.gh_login}`, 'is under review'], W, 170)
    : headline([`@${row.gh_login}`, `measures ${fmtInt(row.vibe_score)}`], W, 170) +
      box('font-size:38px', `${rankForVibe(row.vibe_score)}, number ${fmtInt(row.rank)} on the board`);
  return sheet(
    1080, 1920, 80,
    box('flex-direction:column;height:450px;justify-content:space-between', head) +
      column(row.sus ? null : row) +
      box('justify-content:space-between;align-items:center', box('font-family:Display;font-size:52px', 'viberuler.dev') + command(36)),
  );
}

export async function handleStory(_req: Request, env: Env, url: URL): Promise<Response> {
  const login = loginFromImagePath(url.pathname, 'story');
  const row = login ? await latestForLogin(env.DB, login) : null;
  if (!row) return json({ error: 'not found' }, 404);
  return pngResponse(storyHtml(row), 1080, 1920, 'public, max-age=3600');
}
