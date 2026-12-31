// /2026: the report behind the red stop at the end of the ruler. Nothing in the
// menu or the sitemap points here on purpose.
import { PROJECTS } from '../data/projects.js';
import { fmtInt } from '../format.js';
import { TOKENS, YEAR, busiestDay, dayIndex, htmlResponse, longDate, pageHtml, rulerHtml } from '../ruler.js';

const CSS = `
body{background:${TOKENS.yellow}}
.year{padding-block:22px 72px}
.back{font-size:16px;font-weight:700;line-height:44px}
.year h1{margin-top:28px;font-size:clamp(56px,9.4vw,132px);max-width:12ch}
.lede{margin:24px 0 40px;font-size:20px;line-height:1.45;font-weight:500;max-width:54ch;text-wrap:pretty}
.months b{font-size:28px}
.tape-in{padding-right:0}
.facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:44px 40px;margin:64px 0 0;padding:0;list-style:none}
.facts li{border-top:2px solid ${TOKENS.ink};padding-top:14px}
.facts b{display:block;font-size:64px;line-height:.95;font-weight:900;font-stretch:66%}
.facts strong{display:block;margin-top:8px;font-size:18px;line-height:1.35}
.facts p{margin-top:6px;font-size:16px;line-height:1.5;text-wrap:pretty}
.night{display:flex;flex-wrap:wrap;gap:32px 64px;align-items:flex-end;margin-top:72px}
.night>div{min-width:0}
.night p{margin-top:16px;font-size:18px;line-height:1.5;max-width:42ch}
.bars{display:flex;gap:4px;align-items:flex-end;height:140px;border-bottom:3px solid ${TOKENS.ink}}
.bars i{flex:1 1 0;background:${TOKENS.ink}}
.bars i.late{background:${TOKENS.red}}
.hours{display:flex;justify-content:space-between;font-size:15px;font-weight:600;line-height:2}
.end{margin-top:72px;padding-top:20px;border-top:3px solid ${TOKENS.ink};font-size:26px;line-height:1.3;font-weight:700;max-width:40ch;text-wrap:balance}
`;

const WORDS = ['None', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

function clock(hour: number): string {
  return `${hour % 12 || 12} ${hour < 12 ? 'am' : 'pm'}`;
}

const fact = (n: string, what: string, more: string): string =>
  `<li><b>${n}</b><strong>${what}</strong><p>${more}</p></li>`;

export function handleYear(): Response {
  const hours = Object.values(YEAR.by_hour);
  const peak = Math.max(...hours);
  const peakHour = hours.indexOf(peak);
  const late = hours.slice(0, 5).reduce((a, b) => a + b, 0);
  const december = YEAR.by_month['2026-12'];
  const lastTen = PROJECTS.filter((p) => dayIndex(p.opened) >= dayIndex('2026-12-22')).length;
  const tokens = Math.floor((23.8e9 + YEAR.tokens.from_2026_11_26) / 1e10) * 10;

  const facts = [
    fact(fmtInt(YEAR.commits), `commits in ${YEAR.repositories} repositories`, `${fmtInt(december)} of them in December, the busiest month. Merge commits are not counted.`),
    fact(String(YEAR.active_days), 'days with at least one commit', `The longest run was ${YEAR.longest_streak.days} days in a row. It ended on ${longDate(YEAR.longest_streak.ended)}.`),
    fact(String(YEAR.busiest_day.commits), `commits on ${busiestDay}`, 'The longest tick on the ruler.'),
    fact(`${(YEAR.lines_added / 1e6).toFixed(2)}M`, 'lines of code added', 'Generated files are left out. Reverts, rewrites and release copies are left in.'),
    fact(fmtInt(YEAR.by_type.docs), 'commits labelled docs', `More than the ${fmtInt(YEAR.by_type.feat)} labelled as features.`),
    fact(`${tokens}B+`, 'tokens on record', `${YEAR.tokens.certified_to_2026_09_28} certified by September 28 and ${(YEAR.tokens.from_2026_11_26 / 1e9).toFixed(1)}B since November 26. The weeks between were not measured.`),
  ];

  const body = `<main class="wrap year"><a class="back" href="/">Roll the ruler back in</a>
<h1>You reached the end of ${YEAR.year}</h1>
<p class="lede">Most people let go of the tape before this. Here is what the year measured, counted on ${longDate(YEAR.measured_at)}. Written with agents, signed by one person.</p>
${rulerHtml({ pins: false })}
<ul class="facts" role="list">${facts.join('')}</ul>
<div class="night"><div style="flex:1 1 300px"><h2>${fmtInt(late)} commits between midnight and 5 am</h2>
<p>The peak hour was a respectable ${clock(peakHour)}. The red bars are the ones to work on in ${YEAR.year + 1}.</p></div>
<div style="flex:1 1 300px"><div class="bars" role="img" aria-label="Commits by hour of day, midnight to 11 pm. The peak is ${clock(peakHour)} with ${fmtInt(peak)}.">${hours
    .map((h, i) => `<i${i < 5 ? ' class="late"' : ''} style="height:${Math.round((h / peak) * 100)}%"></i>`)
    .join('')}</div><div class="hours" aria-hidden="true"><span>midnight</span><span>6 am</span><span>noon</span><span>6 pm</span><span>11 pm</span></div></div></div>
<p class="end">${WORDS[lastTen] ?? lastTen} of the ${PROJECTS.length} open projects came out in the last ten days of December. The tape for ${YEAR.year + 1} starts at zero.</p></main>`;

  return htmlResponse(
    pageHtml(
      {
        title: `The end of ${YEAR.year}, measured`,
        description: `${fmtInt(YEAR.commits)} commits, ${YEAR.active_days} working days and a few late nights: one lab's year on a ruler.`,
        path: `/${YEAR.year}`,
        css: CSS,
      },
      body,
    ),
    'public, max-age=3600',
  );
}
