// /u/<login>: one score on the ruler, and what it is made of.
import { ACHIEVEMENTS, RANK_TABLE, nextRank, rankForVibe } from '../brand.js';
import { latestForLogin, totals } from '../db.js';
import { countWord, escapeHtml, fmtCompact, fmtInt } from '../format.js';
import type { Env } from '../index.js';
import { imageVersion } from '../raster.js';
import { TOKENS, htmlResponse, pageHtml } from '../ruler.js';
import { parseStrings, partsOf, scaleFor, type Part, type Scale, type ScoreRow } from '../scale.js';

const CSS = `
.hero{padding-block:36px 64px}
.hero h1{font-size:clamp(56px,10.4vw,150px)}
.hero h1.long{font-size:clamp(36px,6vw,88px)}
.hero h1 span{display:block;overflow-wrap:anywhere}
.lede{margin:22px 0 44px;font-size:20px;line-height:1.45;font-weight:500;max-width:52ch;text-wrap:pretty}
.measure{position:relative}
.ranks{position:relative;height:72px;margin:0;padding:0;list-style:none}
.ranks li{position:absolute;bottom:0;height:36px;border-left:2px solid ${TOKENS.ink};font-size:15px;line-height:24px;font-weight:650;white-space:nowrap}
.ranks li:nth-child(even){height:68px}
.ranks span{display:block;padding:0 9px;background:${TOKENS.yellow}}
.ranks .back{border-left:0;border-right:2px solid ${TOKENS.ink};transform:translateX(-100%)}
.ranks .now span{background:${TOKENS.ink};color:${TOKENS.yellow}}
.edge{border-top:3px solid ${TOKENS.ink}}
.edge svg{display:block;width:100%;height:52px;overflow:visible}
.edge path{stroke:${TOKENS.ink};stroke-width:1.7;vector-effect:non-scaling-stroke;fill:none}
.nums{position:relative;height:40px}
.nums b{position:absolute;transform:translateX(-50%);font-size:32px;line-height:40px;font-weight:800;font-stretch:75%;color:${TOKENS.red}}
.nums span{font-size:18px}
.at{position:absolute;left:var(--x);top:72px;bottom:-14px;width:12px;background:${TOKENS.red}}
.parts{margin:18px 0 0;padding:0;list-style:none;position:relative}
.parts li{position:relative;height:44px}
.parts i{position:absolute;left:var(--s);width:var(--w);top:6px;bottom:6px;background:${TOKENS.ink}}
.parts p{position:absolute;z-index:1;font-size:17px;line-height:32px;margin-block:6px;font-weight:550;white-space:nowrap}
.parts b{font-size:24px;font-weight:850;font-stretch:75%;margin-right:4px}
.parts .after p{left:calc(var(--s) + var(--w) + 12px)}
.parts .before p{right:calc(100% - var(--s) + 12px)}
.parts .past p{left:calc(var(--x) + 24px)}
.parts .in p{left:calc(var(--s) + 12px);color:${TOKENS.yellow}}
.sec{padding-block:80px}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(380px,100%),1fr));gap:64px}
dl{margin:28px 0 0}
dl div{display:flex;flex-wrap:wrap;gap:2px 24px;justify-content:space-between;align-items:baseline;border-top:2px solid ${TOKENS.ink};padding:12px 0}
dt{font-size:17px;font-weight:500}
dd{margin:0;font-size:28px;font-weight:850;font-stretch:75%}
dd.names{font-size:20px}
.won dt{font-size:22px;font-weight:800;font-stretch:78%}
.won dd{font-size:16px;font-weight:400;font-stretch:100%;color:${TOKENS.grey}}
#share{background:${TOKENS.band}}
#share .wrap{display:flex;flex-wrap:wrap;gap:28px 64px;align-items:center;justify-content:space-between;padding-block:56px}
#share p{margin-top:12px;font-size:17px;line-height:1.5;max-width:46ch}
.act{display:flex;flex-wrap:wrap;gap:4px 24px;align-items:center}
.act button{min-height:52px;padding:0 24px;border:0;border-radius:3px;background:${TOKENS.ink};color:#fff;font:700 18px Archivo,Arial,sans-serif;cursor:pointer}
.act button:hover{background:${TOKENS.red}}
.act button:disabled{opacity:.6;cursor:default}
.act a{font-weight:700;line-height:44px}
#share .act p{flex-basis:100%;min-height:24px;margin-top:4px;font-size:16px;font-weight:700}
.own{background:${TOKENS.ink};color:#fff}
.own :focus-visible{outline-color:${TOKENS.yellow}}
.own .wrap{padding-block:72px}
.own p{margin:16px 0 24px;font-size:18px;line-height:1.5;max-width:46ch}
.own .cmd{min-height:52px;padding:0 20px;background:${TOKENS.yellow};color:${TOKENS.ink};font-size:18px}
.own .cmd:hover{background:#fff}
.own .copied{margin:12px 0 0}
.foot{padding-block:32px 40px;font-size:16px;line-height:1.5;display:flex;flex-wrap:wrap;gap:8px 32px;justify-content:space-between;align-items:center}
@media (max-width:1100px){
.ranks{height:34px}
.ranks li,.ranks li:nth-child(even){height:16px}
.ranks span{display:none}
.ranks li.now{height:34px}
.ranks .now span{display:block}
.ranks .now.mid{border-left:0;border-right:2px solid ${TOKENS.ink};transform:translateX(-100%)}
.at{top:34px;width:6px}
/* labels sit on the left here, so a low stop would cut through them */
.at.low{bottom:auto;height:106px}
.parts li{height:auto;padding-bottom:28px}
.parts li[class] p{position:relative;left:auto;right:auto;margin:0;width:fit-content;padding-right:8px;white-space:normal;color:${TOKENS.ink};background:${TOKENS.yellow}}
.parts i{top:auto;bottom:8px;height:18px}
}
@media (max-width:720px){.nums b{font-size:26px}.nums span{display:none}.sec{padding-block:56px}}
@media (prefers-reduced-motion:no-preference){
.parts i{animation:pull .5s cubic-bezier(.16,1,.3,1) calc(var(--i)*90ms) backwards}
@keyframes pull{from{clip-path:inset(0 100% 0 0)}}
}
`;

const pct = (n: number, scale: Scale): number => (n / scale.max) * 100;
const css = (n: number): string => `${n.toFixed(2)}%`;

function ticks({ max, step }: Scale): string {
  const n = (max / step) * 10;
  const d = Array.from({ length: n + 1 }, (_, i) => `M${i} 0V${i % 10 === 0 ? 100 : i % 5 === 0 ? 64 : 36}`).join('');
  return `<svg viewBox="0 0 ${n} 100" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
}

function ranksHtml(score: number | null, scale: Scale): string {
  const now = score === null ? null : rankForVibe(score);
  return [...RANK_TABLE]
    .reverse()
    // A stretched ruler squeezes the ranks together: keep only the one that counts.
    .filter(([, name]) => scale.max <= 10_000 || name === now)
    .map(([min, name]) => {
      const cls = [min >= 8000 && scale.max <= 10_000 ? 'back' : '', name === now ? 'now' : '', pct(min, scale) >= 50 ? 'mid' : '']
        .filter(Boolean)
        .join(' ');
      return `<li class="${cls}" style="left:${css(pct(min, scale))}"><span>${name}</span></li>`;
    })
    .join('');
}

function numbersHtml(score: number | null, scale: Scale): string {
  let out = '';
  for (let n = scale.step; n < scale.max; n += scale.step) {
    if (score !== null && Math.abs(n - score) < scale.max * 0.04) continue; // the red stop stands there
    out += `<b style="left:${css(pct(n, scale))}">${n / 1000}<span>,000</span></b>`;
  }
  return out;
}

/** Where a part's label has room, in % of the ruler. A label takes up to 33%. */
function labelSide(start: number, width: number, stop: number): string {
  const end = start + width;
  if (start >= 34) return 'before';
  if (end + 33 <= stop) return 'after';
  if (width >= 34) return 'in';
  return stop <= 66 ? 'past' : 'after';
}

function partsHtml(parts: Part[], score: number, scale: Scale): string {
  let at = 0;
  const rows = parts.map((p, i) => {
    const s = pct(at, scale);
    const w = pct(p.points, scale);
    at += p.points;
    return `<li class="${labelSide(s, w, pct(score, scale))}" style="--s:${css(s)};--w:${css(w)};--i:${i}"><i></i><p><b>${fmtInt(p.points)}</b> ${p.text}</p></li>`;
  });
  return rows.length ? `<ul class="parts" role="list" aria-label="Where the points come from">${rows.join('')}</ul>` : '';
}

function scoreRuler(score: number | null, parts: Part[] = []): string {
  const scale = scaleFor(score ?? 0);
  const stop = score === null ? '' : `<div class="at${pct(score, scale) < 70 ? ' low' : ''}"></div>`;
  return `<div class="measure" style="--x:${css(pct(score ?? 0, scale))}"><div aria-hidden="true"><ul class="ranks">${ranksHtml(score, scale)}</ul>
<div class="edge">${ticks(scale)}<div class="nums">${numbersHtml(score, scale)}</div></div></div>
${score === null ? '' : partsHtml(parts, score, scale)}${stop}</div>`;
}

const fact = (label: string, value: string, cls = ''): string =>
  `<div><dt>${label}</dt><dd${cls}>${value}</dd></div>`;

function factsHtml(row: ScoreRow, hasParts: boolean): string {
  const agents = parseStrings(row.agents);
  const facts = [
    // Without the parts on the ruler these numbers have no other place.
    !hasParts && row.loc > 0 ? fact('Lines of code', fmtInt(row.loc)) : '',
    !hasParts && row.tokens > 0 ? fact('Tokens', fmtCompact(row.tokens)) : '',
    !hasParts && row.tok_per_usd !== null ? fact('Tokens per dollar', fmtInt(row.tok_per_usd)) : '',
    !hasParts && row.projects > 0 ? fact('Projects', fmtInt(row.projects)) : '',
    !hasParts && row.streak_days ? fact('Days in a row', fmtInt(row.streak_days)) : '',
    row.feats_shipped ? fact('Features', fmtInt(row.feats_shipped)) : '',
    row.prs_merged ? fact('Pull requests merged', fmtInt(row.prs_merged)) : '',
    row.tok_per_loc !== null ? fact('Tokens for each line of code', fmtInt(row.tok_per_loc)) : '',
    agents.length ? fact('Agents on the rig', agents.map(escapeHtml).join(', '), ' class="names"') : '',
  ].join('');
  return facts ? `<div><h2>What shipped</h2><dl>${facts}</dl></div>` : '';
}

function achievementsHtml(row: ScoreRow): string {
  const won = [...new Set(parseStrings(row.achievements))].flatMap((id) => (Object.hasOwn(ACHIEVEMENTS, id) ? [ACHIEVEMENTS[id]!] : []));
  if (won.length === 0) return '';
  return `<div class="won"><h2>${countWord(won.length)} achievement${won.length === 1 ? '' : 's'}</h2><dl>${won.map(([t, rule]) => fact(t, rule)).join('')}</dl></div>`;
}

function shareHtml(row: ScoreRow, rank: string): string {
  const login = encodeURIComponent(row.gh_login);
  const text = `My VIBE score is ${fmtInt(row.vibe_score)}, certified ${rank}. What's yours? npx viberuler https://viberuler.dev/u/${login}`;
  return `<section id="share"><div class="wrap"><div><h2>Show it off</h2>
<p>On a phone this opens the share sheet with a story-size card. On a computer it downloads the card.</p></div>
<div class="act"><button type="button" id="story" data-img="/story/${login}/${imageVersion(row)}.png" data-text="${escapeHtml(text)}">Share to Stories</button>
<a href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Send via WhatsApp</a>
<p id="story-status" role="status"></p></div></div></section>`;
}

function shell(heading: string, lede: string, ruler: string, rest: string): string {
  return `<header class="top"><div class="wrap bar"><a class="brand" href="/">viberuler.dev</a>
<nav aria-label="Site"><a href="/leaderboard">Leaderboard</a></nav></div></header>
<main><section class="top"><div class="wrap hero">${heading}<p class="lede">${lede}</p>
${ruler}</div></section>
${rest}
<section class="own"><div class="wrap"><h2>Measure your own rig</h2>
<p>It reads your agent logs and git history on your own machine. Nothing is sent until you say yes.</p>
<button type="button" class="cmd" data-cmd="npx viberuler">npx viberuler</button><p class="copied" role="status" id="copied"></p></div></section></main>
<footer class="wrap foot"><p>The VIBE score is scientifically meaningless. The arithmetic behind it is not.</p>
<nav aria-label="Documents"><a href="https://github.com/master5d/viberuler/blob/master/METHODOLOGY.md">Methodology</a></nav></footer>`;
}

const heading = (first: string, second: string): string =>
  `<h1${first.length > 16 ? ' class="long"' : ''}><span>${escapeHtml(first)}</span> <span>${second}</span></h1>`;

const day = (sqlite: string): string =>
  new Date(`${sqlite.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' });

export async function handleShare(_req: Request, env: Env, url: URL): Promise<Response> {
  let login: string;
  try { login = decodeURIComponent(url.pathname.slice('/u/'.length)); } catch { login = ''; }
  const row = await latestForLogin(env.DB, login);
  const cache = 'public, max-age=60';

  if (!row) {
    const who = /^[a-z\d-]{1,39}$/i.test(login) ? `@${login}` : 'This coder';
    return htmlResponse(
      pageHtml(
        {
          title: 'Not measured yet: viberuler.dev',
          description: 'Nobody has published a VIBE score under this name. Get yours: npx viberuler',
          path: '/',
          css: CSS,
        },
        shell(heading(who, 'is not measured yet'), 'Nobody has published a score under this name.', scoreRuler(null), ''),
      ),
      cache,
      404,
    );
  }

  const name = `@${row.gh_login}`;
  const path = `/u/${encodeURIComponent(row.gh_login)}`;
  const imagePath = `/og/${encodeURIComponent(row.gh_login)}/${imageVersion(row)}.png`;

  if (row.sus) {
    return htmlResponse(
      pageHtml(
        {
          title: `${name} is under review`,
          description: `This submission is under review. Get your own VIBE score: npx viberuler`,
          path,
          css: CSS,
          image: { path: imagePath, alt: `An empty yellow ruler: ${name} is under review` },
        },
        shell(
          heading(name, 'is under review'),
          'The last submission did not pass an automatic check, so its numbers stay hidden. A new one that passes replaces it.',
          scoreRuler(null),
          '',
        ),
      ),
      cache,
    );
  }

  const score = fmtInt(row.vibe_score);
  const rank = rankForVibe(row.vibe_score);
  const next = nextRank(row.vibe_score);
  const { users } = await totals(env.DB);
  const gap = next ? `${fmtInt(next.points)} point${next.points === 1 ? '' : 's'} short of ${next.name}` : 'the top of the scale';
  const place = users === 1 ? 'First on a board of one' : `Number ${fmtInt(row.rank)} of ${fmtInt(users)} on the board`;
  const parts = partsOf(row);
  const details = factsHtml(row, parts.length > 0) + achievementsHtml(row);

  const description = `${[
    `VIBE ${score}`,
    row.tok_per_usd !== null ? `${fmtInt(row.tok_per_usd)} tokens per dollar` : '',
    row.loc > 0 ? `${fmtInt(row.loc)} lines of code` : '',
    `certified ${rank}`,
  ].filter(Boolean).join(', ')}. Get yours: npx viberuler`;

  return htmlResponse(
    pageHtml(
      {
        title: `${name} measures ${score}`,
        description,
        path,
        css: CSS,
        image: { path: imagePath, alt: `A yellow ruler with a red stop at ${score}: the VIBE score of ${name}` },
      },
      shell(
        heading(name, `measures ${score}`),
        `Certified ${rank}, ${gap}. ${place}. Measured ${day(row.submitted_at)}.`,
        scoreRuler(row.vibe_score, parts),
        (details ? `<section class="wrap sec two">${details}</section>\n` : '') + shareHtml(row, rank),
      ),
    ),
    cache,
  );
}
