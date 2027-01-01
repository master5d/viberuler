import type { Env } from '../index.js';
import { leaderboard, totals, type BoardRow } from '../db.js';
import { PROJECTS, type App, type ShelfItem, type Tool } from '../data/projects.js';
import { countWord, escapeHtml, fmtCompact, fmtInt } from '../format.js';
import { AUTHOR_LD, AUTHOR_URL, LAB } from '../data/lab.js';
import { TOKENS, YEAR, htmlResponse, pageHtml, rulerHtml } from '../ruler.js';

const OWNER = 'master5d';

const CSS = `
.hero{padding-top:40px}
.lead{display:flex;flex-wrap:wrap;gap:24px 72px;align-items:flex-end;margin-bottom:28px}
.lead h1{font-size:clamp(56px,8.6vw,124px)}
.lead p{flex:1 1 320px;max-width:44ch;margin-bottom:6px;font-size:20px;line-height:1.45;font-weight:500;text-wrap:pretty}
.sec{padding-block:88px}
.intro{margin:18px 0 40px;font-size:18px;line-height:1.5;max-width:56ch}
h3{font-weight:800;font-stretch:78%;line-height:1}
h3 a{text-decoration:none}
h3 a:hover{text-decoration:underline;text-decoration-thickness:3px}
.meta{font-size:14px;line-height:1.5;color:${TOKENS.grey}}
.tool{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr));gap:12px 40px;padding:28px 0;border-top:2px solid ${TOKENS.ink};align-items:start}
.tool h3{font-size:40px}
.tool .meta{margin-top:10px}
.tool .q{font-size:21px;line-height:1.35;font-weight:600;text-wrap:pretty}
.tool .a{font-size:16px;line-height:1.5;color:${TOKENS.grey};text-wrap:pretty;margin-bottom:10px}
#apps{background:${TOKENS.band}}
.shots{display:flex;flex-wrap:wrap;gap:48px 40px;margin:40px 0 56px}
.shot{flex:1 1 440px;min-width:0;display:flex;flex-direction:column;gap:16px}
.shot img{display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover;object-position:top;border:2px solid ${TOKENS.ink}}
.shot h3{font-size:34px;margin-top:4px}
.shot p{max-width:58ch}
.shot .t{font-size:17px;line-height:1.5;text-wrap:pretty}
.shot>a{font-size:16px;font-weight:700;line-height:44px;align-self:flex-start}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:40px}
.small{display:flex;flex-direction:column;gap:10px;border-top:2px solid ${TOKENS.ink};padding-top:18px}
.small h3{font-size:26px;line-height:1.05}
.small .t{font-size:16px;line-height:1.5;text-wrap:pretty}
#shelf h2{margin-bottom:40px}
#lab{background:${TOKENS.yellow}}
#lab .since{margin:20px 0 56px;font-size:20px;line-height:1.45;font-weight:500;max-width:52ch;text-wrap:pretty}
.verdicts{display:flex;height:115px;border-top:3px solid ${TOKENS.ink}}
.verdicts i{flex:1}
.verdicts i::before{content:'';display:block;width:3px;height:44px;background:${TOKENS.ink}}
.verdicts .kept::before{width:10px;height:112px}
.judged{display:flex;flex-wrap:wrap;gap:6px 32px;margin:12px 0 56px;font-size:18px;line-height:1.4}
.rules{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:40px}
.rules div{border-top:2px solid ${TOKENS.ink};padding-top:18px}
.rules h3{font-size:30px;margin-bottom:12px}
.rules p{font-size:17px;line-height:1.5;text-wrap:pretty}
.by{margin-top:56px;font-size:20px;line-height:1.5;font-weight:500}
.by a{font-weight:800}
#board{background:${TOKENS.ink};color:#fff}
#board a:hover{color:${TOKENS.yellow}}
#board :focus-visible{outline-color:${TOKENS.yellow}}
#board .wrap{display:flex;flex-wrap:wrap;gap:40px 64px;align-items:flex-start;padding-block:80px}
.say{flex:1 1 380px;min-width:0}
.say p{margin:18px 0 24px;font-size:18px;line-height:1.5;max-width:44ch}
.say .cmd{min-height:52px;padding:0 20px;background:${TOKENS.yellow};color:${TOKENS.ink};font-size:18px}
.say .cmd:hover{background:#fff}
.rows{flex:1 1 460px;min-width:0;overflow-x:auto}
table{width:100%;min-width:340px;font-size:17px;border-collapse:collapse}
th,td{padding:14px 8px;border-bottom:1px solid #4a4d55;font-weight:600;text-align:left}
thead th{color:#B9BEC7;font-size:15px}
.n{text-align:right}
.you{color:${TOKENS.yellow}}
.foot{padding-block:32px 40px;font-size:16px}
.foot .line{display:flex;flex-wrap:wrap;gap:8px 32px;justify-content:space-between;line-height:1.5}
.foot .line p{padding:10px 0}
.contact{margin-top:24px;max-width:560px}
.contact summary{display:inline-block;cursor:pointer;font-weight:700;line-height:44px;text-decoration:underline;text-underline-offset:.16em}
.contact form{display:flex;flex-direction:column;gap:14px;padding:12px 0}
.contact label{display:flex;flex-direction:column;gap:6px;font-weight:600}
.contact input,.contact textarea{font:inherit;font-weight:400;padding:10px 12px;border:2px solid ${TOKENS.ink};border-radius:3px;background:#fff;color:${TOKENS.ink};width:100%}
.contact textarea{min-height:110px;resize:vertical}
.contact button{align-self:flex-start;min-height:44px;padding:0 20px;border:0;border-radius:3px;background:${TOKENS.ink};color:#fff;font:700 16px Archivo,Arial,sans-serif;cursor:pointer}
.contact button:hover{background:${TOKENS.red}}
.contact button:disabled{opacity:.6;cursor:default}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.status{min-height:24px;font-weight:700}
.status.err{color:${TOKENS.red}}
@media (max-width:720px){.verdicts i::before{width:2px}.verdicts .kept::before{width:5px}.sec{padding-block:64px}.bar nav{column-gap:16px}}
`;

const link = (href: string, text: string): string => `<a href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
const cmd = (c: string): string => `<button type="button" class="cmd" data-cmd="${escapeHtml(c)}">${escapeHtml(c)}</button>`;

function toolHtml(p: Tool): string {
  return `<article class="tool" id="${p.id}">
<div><h3>${link(p.url, p.name)}</h3><p class="meta">${p.registry}, ${p.licence}</p></div>
<p class="q">${escapeHtml(p.question)}</p>
<div><p class="a">${escapeHtml(p.answer)}</p>${cmd(p.command)}</div>
</article>`;
}

const appMeta = (p: App): string => `<p class="meta">${escapeHtml(p.built)}. ${p.licence}</p>`;

function shotHtml(p: App & { image: NonNullable<App['image']> }): string {
  const i = p.image;
  return `<article class="shot" id="${p.id}"><img src="${i.src}" alt="${escapeHtml(i.alt)}" width="${i.width}" height="${i.height}" loading="lazy">
<h3>${link(p.url, p.name)}</h3><p class="t">${escapeHtml(p.text)}</p>${appMeta(p)}${p.link ? link(p.link.href, p.link.label) : link(p.url, 'Read the source')}</article>`;
}

const smallHtml = (p: App | ShelfItem, meta: string): string =>
  `<article class="small" id="${p.id}"><h3>${link(p.url, p.name)}</h3><p class="t">${escapeHtml(p.text)}</p>${meta}</article>`;

function standing(rows: BoardRow[], users: number): string {
  if (rows.length === 0) return 'Nobody is on it yet. Be the first.';
  if (rows.length === 1 && rows[0]!.gh_login === OWNER) {
    return 'One coder is on it so far: the one who built it. Second place is open.';
  }
  return `${fmtInt(users)} coder${users === 1 ? ' is' : 's are'} on it so far.`;
}

function boardHtml(rows: BoardRow[]): string {
  const body = rows
    .map(
      (r, i) => `<tr><td>${i + 1}</td><th scope="row"><a href="/u/${encodeURIComponent(r.gh_login)}">@${escapeHtml(r.gh_login)}</a></th>
<td class="n">${fmtInt(r.vibe_score)}</td><td class="n">${r.tok_per_usd !== null ? fmtCompact(r.tok_per_usd) : 'not known'}</td></tr>`,
    )
    .join('');
  const you = rows.length < 25
    ? `<tr class="you"><td>${rows.length + 1}</td><th scope="row">You</th><td></td><td></td></tr>` : '';
  return `<table><thead><tr><th scope="col">#</th><th scope="col">Coder</th><th scope="col" class="n">VIBE score</th><th scope="col" class="n">Tokens per $</th></tr></thead><tbody>${body}${you}</tbody></table>`;
}

function labHtml(): string {
  const { judged, kept } = LAB.hypotheses;
  const ticks = Array.from({ length: judged }, (_, i) => (i < kept ? '<i class="kept"></i>' : '<i></i>')).join('');
  return `<section id="lab"><div class="wrap sec"><h2>The lab behind it</h2>
<p class="since">SOVRN has been running since ${LAB.since}. Agents do most of the work, one person sets the rules and answers for the result.</p>
<div class="verdicts" role="img" aria-label="${judged} hypotheses judged, ${kept} survived">${ticks}</div>
<p class="judged"><b>${judged} trading hypotheses judged, ${kept} survived.</b><span>The pass mark is written before the data arrives. These are verdicts, not returns.</span></p>
<div class="rules">${LAB.rules.map((x) => `<div><h3>${escapeHtml(x.title)}</h3><p>${escapeHtml(x.text)}</p></div>`).join('')}</div>
<p class="by">Built by Alexander Mamaev, who also drives, coaches, teaches and collects: <a rel="me" href="${AUTHOR_URL}">mamaev.coach</a></p></div></section>
<script type="application/ld+json">${JSON.stringify(AUTHOR_LD)}</script>`;
}

const CONTACT = `<details class="contact" id="contact"><summary>Write to us</summary>
<form id="contact-form" method="post" action="/api/contact" novalidate>
<label>Name, if you like<input name="name" type="text" maxlength="100" autocomplete="name"></label>
<label>Your email<input name="email" type="email" maxlength="200" autocomplete="email" required></label>
<label>Message<textarea name="message" maxlength="5000" required></textarea></label>
<div class="hp" aria-hidden="true"><input name="fax" type="text" tabindex="-1" autocomplete="off"></div>
<button type="submit">Send</button>
<p class="status" role="status"></p>
</form>
<p>Or write to <a href="mailto:hello@viberuler.dev">hello@viberuler.dev</a>.</p></details>`;

export async function handleHome(_req: Request, env: Env, _url: URL): Promise<Response> {
  const [{ rows }, t] = await Promise.all([leaderboard(env.DB, 1, 25), totals(env.DB)]);

  const tools = PROJECTS.filter((p) => p.group === 'tool');
  const apps = PROJECTS.filter((p) => p.group === 'app');
  const shelf = PROJECTS.filter((p) => p.group === 'shelf');
  const withShot = apps.filter((p): p is App & { image: NonNullable<App['image']> } => p.image !== undefined);
  const rest = apps.filter((p) => p.image === undefined);
  const docs = 'https://github.com/master5d/viberuler/blob/master';

  const body = `<header class="top"><div class="wrap bar"><a class="brand" href="/">viberuler.dev</a>
<nav aria-label="Sections"><a href="#tools">Tools</a><a href="#apps">Apps</a><a href="#shelf">Shelf</a><a href="#lab">Lab</a><a href="#board">Leaderboard</a><a href="https://github.com/${OWNER}">GitHub</a></nav></div></header>
<main>
<section class="top"><div class="wrap hero"><div class="lead"><h1>One lab,<br>one year,<br>one ruler</h1>
<p>SOVRN is one person and a rack of agents. These are the ${PROJECTS.length} projects it has released as open source, each pinned to the day its repository opened. Every tick is a day of ${YEAR.year}; longer means more commits.</p></div>
${rulerHtml({ pins: true })}</div></section>
<section id="tools" class="wrap sec"><h2>${countWord(tools.length)} tools that check before you trust</h2>
<p class="intro">They all run on your own machine. Press a command to copy it.</p>
${tools.map(toolHtml).join('\n')}<p class="copied" role="status" id="copied"></p></section>
<section id="apps"><div class="wrap sec"><h2>${countWord(apps.length)} apps for actual work</h2>
<div class="shots">${withShot.map(shotHtml).join('\n')}</div>
<div class="grid">${rest.map((p) => smallHtml(p, appMeta(p))).join('\n')}</div></div></section>
<section id="shelf" class="wrap sec"><h2>${countWord(shelf.length)} things to read and reuse</h2>
<div class="grid">${shelf.map((p) => smallHtml(p, `<p class="meta">${p.note ? `${escapeHtml(p.note)}. ` : ''}${p.licence}</p>`)).join('\n')}</div></section>
${labHtml()}
<section id="board"><div class="wrap"><div class="say"><h2>Measure your own rig</h2>
<p>The board ranks tokens per dollar and what you shipped. ${standing(rows, t.users)}</p>${cmd('npx viberuler --submit')}</div>
<div class="rows">${boardHtml(rows)}</div></div></section>
</main>
<footer class="wrap foot"><div class="line"><p>The VIBE score is scientifically meaningless. The arithmetic behind it is not.</p>
<nav aria-label="Documents"><a href="${docs}/METHODOLOGY.md">Methodology</a><a href="${docs}/PRIVACY.md">Privacy</a><a href="/api/leaderboard">API</a><a rel="me" href="${AUTHOR_URL}">mamaev.coach</a></nav></div>
${CONTACT}</footer>`;

  return htmlResponse(
    pageHtml(
      {
        title: `viberuler.dev: ${PROJECTS.length} open source projects from one lab`,
        description:
          'Tools that check what your AI agents did, apps for actual work, and a leaderboard for tokens per dollar. All open source, all from one lab.',
        path: '/',
        css: CSS,
      },
      body,
    ),
    'public, max-age=60',
  );
}
