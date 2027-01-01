// The showcase look, shared by the home page and the year report: yellow ruler,
// one tick per day. Profiles and share images measure a score on it (scale.ts).
import { PROJECTS, type Project } from './data/projects.js';
import year from './data/year-2026.json';
import { escapeHtml } from './format.js';

export const YEAR = year;

export const TOKENS = Object.freeze({
  yellow: '#FFC61A',
  ink: '#17181C',
  red: '#A1120D',
  paper: '#F4F6F6',
  band: '#E3E8EA',
  grey: '#565C66',
});

const DAY_MS = 86_400_000;

/** 0 for January 1. */
export function dayIndex(date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${year.year}-01-01T00:00:00Z`)) / DAY_MS);
}

export const longDate = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });

export const busiestDay = longDate(year.busiest_day.date);

function ticksPath(): string {
  const max = year.busiest_day.commits;
  return year.by_day.map((n, i) => `M${i * 10 + 5} 0V${12 + Math.round((n / max) * 96)}`).join('');
}

function monthsHtml(): string {
  return Array.from({ length: 12 }, (_, m) => {
    const days = new Date(Date.UTC(year.year, m + 1, 0)).getUTCDate();
    const name = new Date(Date.UTC(year.year, m, 1)).toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
    return `<div style="flex-grow:${days}"><b>${m + 1}</b><span>${name}</span></div>`;
  }).join('');
}

function pinHtml(p: Project): string {
  const right = 100 - ((dayIndex(p.opened) + 0.5) / year.by_day.length) * 100;
  return `<li style="right:${right.toFixed(2)}%;top:${p.row * 28}px"><a href="#${p.id}">${escapeHtml(p.name)}</a></li>`;
}

/** The ruler. With `pins` it carries the releases and the red end stop. */
export function rulerHtml(opts: { pins: boolean }): string {
  const label = `Commits per day in ${year.year}, one tick per day. The longest tick is ${busiestDay} with ${year.busiest_day.commits} commits.`;
  const pins = opts.pins ? `<ul class="pins" role="list">${PROJECTS.map(pinHtml).join('')}</ul>` : '';
  const stop = opts.pins ? `<a class="stop" href="/${year.year}" aria-label="December 31. Open the ${year.year} report"></a>` : '';
  return `<div class="tape" tabindex="0" role="region" aria-label="The ${year.year} ruler"><div class="tape-in">${pins}
<div class="scale"><svg role="img" aria-label="${label}" viewBox="0 0 ${year.by_day.length * 10} 110" preserveAspectRatio="none"><path d="${ticksPath()}"/></svg>
<div class="months" aria-hidden="true">${monthsHtml()}</div>${stop}</div></div></div>`;
}

export const BASE_CSS = `
@font-face{font-family:Archivo;src:url(/fonts/archivo.woff2) format('woff2');font-weight:100 900;font-stretch:62% 125%;font-display:swap}
@font-face{font-family:'JetBrains Mono';src:url(/fonts/jetbrains-mono.woff2) format('woff2');font-weight:400;font-display:swap}
*{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;background:${TOKENS.paper};color:${TOKENS.ink};font-family:Archivo,'Arial Narrow',Arial,sans-serif;font-variant-numeric:tabular-nums}
a{color:inherit;text-underline-offset:.16em}
a:hover{color:${TOKENS.red}}
:focus-visible{outline:3px solid ${TOKENS.red};outline-offset:3px}
h1,h2,h3,p{margin:0}
.wrap{max-width:1360px;margin:0 auto;padding-inline:clamp(20px,4.7vw,64px)}
h1{font-weight:900;font-stretch:66%;line-height:.88;letter-spacing:-.01em}
h2{font-size:clamp(44px,11vw,56px);line-height:.98;font-weight:850;font-stretch:72%;text-wrap:balance}
.top{background:${TOKENS.yellow}}
.bar{display:flex;flex-wrap:wrap;gap:4px 28px;align-items:center;justify-content:space-between;padding-block:18px 10px}
.brand{font-size:24px;font-weight:850;font-stretch:72%;text-decoration:none;line-height:44px}
.bar nav,.foot nav{display:flex;flex-wrap:wrap;gap:0 24px;font-size:16px;font-weight:600;line-height:44px}
/* covers a hairline between the two yellow blocks on high-density screens */
main>.top{margin-top:-1px}
.cmd{min-height:44px;padding:0 16px;border:0;border-radius:3px;background:${TOKENS.ink};color:#fff;font:400 15px 'JetBrains Mono',Consolas,monospace;cursor:pointer;text-align:left}
.cmd:hover{background:${TOKENS.red}}
.copied{min-height:24px;font-size:16px;font-weight:700}
.tape{overflow-x:auto;overflow-y:hidden}
.tape-in{min-width:940px;padding-right:28px}
.pins{position:relative;height:200px;margin:0;padding:0;list-style:none}
.pins li{position:absolute;bottom:0;border-right:2px solid ${TOKENS.ink};padding-right:9px;pointer-events:none}
.pins a{pointer-events:auto;background:${TOKENS.yellow};font-size:15px;line-height:24px;display:block;font-weight:650;text-decoration:none;white-space:nowrap}
.pins a:hover{background:${TOKENS.ink};color:${TOKENS.yellow}}
.scale{position:relative;border-top:3px solid ${TOKENS.ink}}
.scale svg{display:block;width:100%;height:110px}
.scale path{stroke:${TOKENS.ink};stroke-width:1.7;vector-effect:non-scaling-stroke;fill:none}
.months{display:flex}
.months div{flex:1 1 0;min-width:0;border-left:2px solid ${TOKENS.ink};padding-left:8px}
.months b{display:block;font-size:34px;line-height:1;font-weight:800;font-stretch:75%;color:${TOKENS.red}}
.months span{font-size:13px;line-height:1.5;font-weight:600}
.stop{position:absolute;left:100%;top:-3px;width:28px;height:128px}
.stop::before{content:'';display:block;width:12px;height:100%;background:${TOKENS.red};transition:width .15s ease-out}
.stop:hover::before,.stop:focus-visible::before{width:26px}
@media (max-width:720px){.tape{direction:rtl}.tape-in{direction:ltr}}
::selection{background:${TOKENS.ink};color:${TOKENS.yellow}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.stop::before{transition:none}}
`;

export interface PageMeta {
  title: string;
  description: string;
  path: string;
  css: string;
  /** Path of the link preview, 1200x630. Defaults to the year ruler. */
  image?: { path: string; alt: string };
}

const ORIGIN = 'https://viberuler.dev';

/** The icon is cached as immutable, so a new drawing needs a new number. */
const FAVICON = 3;

export function pageHtml(meta: PageMeta, body: string): string {
  const t = escapeHtml(meta.title);
  const d = escapeHtml(meta.description);
  const image = meta.image ?? {
    path: '/img/og.png',
    alt: `A yellow ruler of ${year.year} with one tick per day and ${PROJECTS.length} projects pinned to their release dates`,
  };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t}</title>
<meta name="description" content="${d}">
<meta name="theme-color" content="${TOKENS.yellow}">
<link rel="canonical" href="${ORIGIN}${meta.path}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="viberuler.dev">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${ORIGIN}${meta.path}">
<meta property="og:image" content="${ORIGIN}${escapeHtml(image.path)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escapeHtml(image.alt)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="/favicon.svg?v=${FAVICON}">
<link rel="preload" href="/fonts/archivo.woff2" as="font" type="font/woff2" crossorigin>
<style>${BASE_CSS}${meta.css}</style>
<script src="/site.js" defer></script>
</head>
<body>
${body}
</body>
</html>`;
}

// These pages load nothing from other hosts, and the policy keeps it that way.
// style-src needs 'unsafe-inline': the pins and months are placed with style attributes.
const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'unsafe-inline'", "font-src 'self'", "img-src 'self'",
  "connect-src 'self'", "form-action 'self'", "base-uri 'none'", "frame-ancestors 'none'",
].join('; ');

export function htmlResponse(html: string, cacheControl: string, status = 200): Response {
  return new Response(html, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      // no-transform: otherwise Cloudflare adds its analytics script, a third-party request.
      'cache-control': `${cacheControl}, no-transform`,
      'content-security-policy': CSP,
    },
  });
}

