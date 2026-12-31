import type { SubmitPayload } from './payload.js';
import { bar, gradient, railCard } from './render.js';
import { fmtInt } from './format.js';
import { hyperlink, palette } from './style.js';

const GROUPS: [string, (keyof SubmitPayload)[]][] = [
  ['SCORE', ['vibe_score', 'breakdown', 'achievements']],
  ['BURN', ['tokens', 'cost_usd', 'tok_per_usd', 'tok_per_loc']],
  ['SHIPPED', ['loc', 'projects', 'feats_shipped', 'prs_merged', 'streak_days']],
  ['RIG', ['agents', 'client_version']],
];

/**
 * The payload as a card. It walks the payload itself: a field that no group
 * names still gets a row, so the card can never hide something that is sent.
 */
export function renderPayloadCard(p: SubmitPayload, opts: { colors: boolean; width?: number; title: string }): string {
  const c = palette(opts.colors);
  const keys = Object.keys(p) as (keyof SubmitPayload)[];
  const grouped = new Set(GROUPS.flatMap(([, k]) => k));
  const other = keys.filter((k) => !grouped.has(k));
  const pad = Math.max(...keys.map((k) => k.length)) + 2;
  const show = (v: unknown): string =>
    typeof v === 'number' ? c.bold(c.good(Number.isInteger(v) ? fmtInt(v) : String(v)))
    : Array.isArray(v) ? (v.length > 0 ? v.join(' · ') : c.dim('none'))
    : v === null ? c.dim('none')
    : String(v);

  const rows = [gradient(opts.title, opts.colors) ?? c.bold(c.key(opts.title))];
  for (const [name, fields] of [...GROUPS, ['OTHER', other] as [string, (keyof SubmitPayload)[]]]) {
    const present = fields.filter((k) => keys.includes(k));
    if (present.length === 0) continue;
    rows.push('', c.bold(c.warm(name)));
    for (const k of present) {
      const v = p[k];
      if (v === null || typeof v !== 'object' || Array.isArray(v)) {
        rows.push(`  ${c.key(k.padEnd(pad))}${show(v)}`);
        continue;
      }
      const entries = Object.entries(v);
      const top = Math.max(1, ...entries.map(([, n]) => n));
      const inner = Math.max(...entries.map(([n]) => n.length));
      rows.push(`  ${c.key(k)}`);
      for (const [n, x] of entries) {
        rows.push(`    ${c.dim(n.padEnd(inner))}  ${c.good('▓'.repeat(Math.max(x > 0 ? 1 : 0, Math.round((x / top) * 16))).padEnd(16))}  ${c.bold(fmtInt(x))}`);
      }
    }
  }
  return railCard(rows, opts.colors, opts.width);
}

export function renderPublished(
  r: { url: string; rank?: number | null; sus?: boolean; vibe: number; title: string; links: Record<string, string> },
  opts: { colors: boolean; width?: number; env?: NodeJS.ProcessEnv },
): string {
  const c = palette(opts.colors);
  const head = `YOU ARE LIVE${r.rank ? ` · GLOBAL RANK #${r.rank}` : ''}`;
  const rows = [
    `🏆 ${gradient(head, opts.colors) ?? c.bold(c.good(head))}${r.sus ? c.warm('  (under review)') : ''}`,
    '',
    `VIBE SCORE  ${bar(r.vibe, opts.colors, c)}  ${c.bold(fmtInt(r.vibe))}`,
    `THE BUREAU CERTIFIES: ${c.bold(c.cyan(r.title.toUpperCase()))}`,
    '',
    `🔗 ${c.bold(c.cyan(r.url))}`,
    `📲 ${c.dim('open it on your phone for "Share to Stories" (Instagram · WhatsApp · Facebook)')}`,
  ];
  const names = Object.entries(r.links);
  const clickable = opts.colors ? names.map(([n, url]) => hyperlink(c.underline(c.cyan(n)), url, opts.env)) : [];
  const linked = clickable.length > 0 && clickable.every((l) => l !== null);
  if (linked) rows.push(`📣 Flex it: ${clickable.join('  ·  ')}  ${c.dim('(Ctrl+click)')}`);
  const card = railCard(rows, opts.colors, opts.width);
  if (linked) return card;
  // Addresses stay outside the card: a terminal finds a long link only when it is unbroken.
  const pad = Math.max(...names.map(([n]) => n.length)) + 1;
  return [card, '', c.bold('Flex it:'), ...names.map(([n, url]) => `  ${`${n}:`.padEnd(pad)} ${url}`)].join('\n');
}
