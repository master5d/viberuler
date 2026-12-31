import { ESC, GREEN, RESET, VIOLET, palette, supportsTruecolor, wrapRow } from './style.js';
import type { ScoreReport } from './score.js';
import type { TimeReport } from './time-collect.js';
import type { CodexLimits, LimitWindow } from './types.js';
import { totalTokens } from './merge.js';
import { fmtCompact, fmtInt, fmtUsd } from './format.js';

function fmtDuration(ms: number): string {
  if (ms >= 3600000) {
    return `${(ms / 3600000).toFixed(1)}h`;
  }
  const mins = Math.round(ms / 60000);
  if (mins === 0 && ms > 0) {
    return '<1m';
  }
  return `${mins}m`;
}

const BAR_CELLS = 16;
const ANSI_RE = new RegExp(`${ESC}\\[[0-9;]*m`, 'g');
export function stripAnsi(s: string): string {
  return s.replace(ANSI_RE, '');
}

function code(a: [number, number, number], b: [number, number, number], t: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `${ESC}[38;2;${r};${g};${bl}m`;
}

// violet→green gradient across the characters; null when the terminal can't do
// 24-bit color (caller falls back to a flat color).
export function gradient(text: string, colors: boolean): string | null {
  if (!colors || !supportsTruecolor) return null;
  const chars = [...text];
  const n = chars.length;
  return chars.map((ch, i) => code(VIOLET, GREEN, n <= 1 ? 0 : i / (n - 1)) + ch).join('') + RESET;
}

export function bar(vibe: number, colors: boolean, c: ReturnType<typeof palette>): string {
  const filled = Math.max(0, Math.min(BAR_CELLS, Math.round((vibe / 8000) * BAR_CELLS)));
  const empty = BAR_CELLS - filled;
  if (colors && supportsTruecolor) {
    let out = '';
    for (let i = 0; i < filled; i++) out += code(VIOLET, GREEN, filled <= 1 ? 0 : i / (BAR_CELLS - 1)) + '▓';
    return out + RESET + c.dim('░'.repeat(empty));
  }
  return c.magenta('▓'.repeat(filled)) + c.dim('░'.repeat(empty));
}

// Distinct color per agent for the token-distribution strip: truecolor RGBs
// with a picocolors named-color fallback (paired index-for-index).
const AGENT_COLORS: Array<{ rgb: [number, number, number]; name: keyof ReturnType<typeof palette> }> = [
  { rgb: [179, 136, 255], name: 'magenta' }, // violet
  { rgb: [105, 240, 174], name: 'green' },
  { rgb: [255, 213, 79], name: 'yellow' }, // amber
  { rgb: [77, 208, 225], name: 'cyan' },
  { rgb: [255, 82, 82], name: 'red' }, // stamp
  { rgb: [201, 194, 173], name: 'white' }, // ivory
];

function paint(
  text: string,
  idx: number,
  colors: boolean,
  c: ReturnType<typeof palette>,
): string {
  if (!colors) return text;
  const col = AGENT_COLORS[idx % AGENT_COLORS.length]!;
  if (supportsTruecolor) return `${ESC}[38;2;${col.rgb[0]};${col.rgb[1]};${col.rgb[2]}m${text}${RESET}`;
  return (c[col.name] as (s: string) => string)(text);
}

// Builds the "TOKENS BY AGENT" rows: a 16-cell strip segmented by each agent's
// token share, plus a color-keyed legend. Returns [] when fewer than two
// agents burned tokens (a single-agent strip carries no information).
function tokenStrip(
  tokensByAgent: Record<string, number>,
  costByAgent: Record<string, number>,
  colors: boolean,
  c: ReturnType<typeof palette>,
): string[] {
  const entries = Object.entries(tokensByAgent)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  if (entries.length < 2) return [];
  const total = entries.reduce((s, [, n]) => s + n, 0);

  // Assign each of the 16 cells to an agent by cumulative share (largest first).
  const cells: string[] = [];
  let cursor = 0; // agent index
  let acc = entries[0]![1];
  for (let i = 0; i < BAR_CELLS; i++) {
    const boundary = ((i + 1) / BAR_CELLS) * total;
    while (cursor < entries.length - 1 && boundary > acc) {
      cursor++;
      acc += entries[cursor]![1];
    }
    cells.push(paint('▓', cursor, colors, c));
  }

  const legend = entries
    .map(([name, n], i) => {
      const pct = (n / total) * 100;
      const label = pct < 1 ? '<1%' : `${Math.round(pct)}%`;
      // Per-platform API-equivalent value: on a multi-subscription rig this is
      // each subscription's share of the burn, not just its token share.
      const cost = costByAgent[name];
      const costLabel = cost !== undefined && cost > 0 ? ` ${fmtUsd(cost)}` : '';
      return `${paint('▓', i, colors, c)} ${name} ${label}${costLabel}`;
    })
    .join('  ');

  return [c.dim('TOKENS BY AGENT'), cells.join(''), legend];
}

function fmtIn(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60_000));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d}d ${h % 24}h` : `${d}d`;
}

function windowName(w: LimitWindow, fallback: string): string {
  if (w.windowMinutes === 300) return '5h';
  if (w.windowMinutes === 10_080) return 'week';
  return w.windowMinutes > 0 ? fmtIn(w.windowMinutes * 60_000) : fallback;
}

/**
 * One line of plan headroom per Codex home. A window whose reset time has
 * already passed says so instead of repeating a stale percentage — the log only
 * knows what was used when it was written, not what is left now.
 */
export function formatCodexLimits(l: CodexLimits, now: Date): string {
  const parts: string[] = [];
  for (const [w, fallback] of [[l.primary, 'short'], [l.secondary, 'long']] as const) {
    if (!w) continue;
    const name = windowName(w, fallback);
    const left = Date.parse(w.resetsAt) - now.getTime();
    parts.push(
      left <= 0
        ? `${name} reset since last seen`
        : `${name} ${Math.round(w.usedPercent)}% used · resets in ${fmtIn(left)}`,
    );
  }
  const plan = l.plan ? ` (${l.plan})` : '';
  return `⏳ Codex limits${plan} · ${parts.join(' · ')}`;
}

export function renderCard(
  report: ScoreReport,
  opts: { colors: boolean; version: string; timeReport?: TimeReport; now?: Date },
): string {
  const c = palette(opts.colors);
  const s = report.stats;
  const tokens = totalTokens(s.tokens);
  const isNpc = report.rank === 'NPC (no vibes detected)';
  const rows: string[] = [];

  const title = `VIBERULER v${opts.version}`;
  rows.push(gradient(title, opts.colors) ?? c.bold(c.magenta(title)));
  rows.push(c.dim('· bureau of vibe measurement'));
  rows.push('');

  if (isNpc) {
    rows.push(c.dim('No vibes detected on this rig.'));
    rows.push(c.dim('Try: viberuler --scan-dir <path-to-your-code>'));
    rows.push(c.dim('     (and make sure git user.email is set)'));
  } else {
    rows.push(`⚡ ${c.bold(fmtInt(s.projects))} projects · ${c.bold(fmtInt(s.locTotal))} LoC shipped`);
    rows.push(`🧠 ${c.bold(fmtCompact(tokens))} tokens · ${c.bold(fmtUsd(s.costUsd))} burned`);
    if (report.tokPerUsd !== null) {
      const pct = Math.round((1 - report.effPercentile) * 100);
      rows.push(`💸 ${c.bold(fmtCompact(report.tokPerUsd))} tok/$ · TOP ${c.bold(String(Math.max(1, pct)))}% (est.)`);
    }
    if (report.tokPerLoc !== null) rows.push(`🎯 ${c.bold(fmtCompact(report.tokPerLoc))} tok / line shipped`);
    if (s.commits > 0) {
      // Cadence, not just volume: commits per ACTIVE day says how you work, while
      // commits ÷ calendar span would just say how long ago you started.
      const perActive = s.activeDays > 0 ? s.commits / s.activeDays : 0;
      const cadence = s.activeDays > 0 ? ` · ${c.bold(perActive.toFixed(1))}/day over ${c.bold(fmtInt(s.activeDays))} active days` : '';
      rows.push(`🔥 ${c.bold(String(s.streakDays))}-day streak · ${c.bold(fmtInt(s.commits))} commits${cadence}`);
      if (s.spanDays > 0 && s.activeDays > 0) {
        const shipRate = Math.round((100 * s.activeDays) / s.spanDays);
        rows.push(c.dim(`   you shipped on ${shipRate}% of the days since your first commit (${fmtInt(s.spanDays)} days)`));
      }
    }
    // The machine's share of your diff. Not scored, not sent — a baseline to
    // shrink. Lines nobody read line-by-line are the cheapest thing to stop
    // committing.
    if (s.locGenerated > 0) {
      const total = s.locTotal + s.locGenerated;
      const pct = total > 0 ? Math.round((100 * s.locGenerated) / total) : 0;
      rows.push(
        `⚙️  ${c.bold(fmtCompact(s.locGenerated))} generated lines committed · ${c.bold(`${pct}%`)} of your diff was machine noise`,
      );
    }
    // Outcomes over volume (gstack's shift): features shipped + PRs merged, and
    // the cost-to-ship efficiency (tokens per feature) when both are known.
    if (s.featsShipped > 0 || s.prsMerged > 0) {
      const parts: string[] = [];
      if (s.featsShipped > 0) parts.push(`${c.bold(fmtInt(s.featsShipped))} feature${s.featsShipped === 1 ? '' : 's'} shipped`);
      if (s.prsMerged > 0) parts.push(`${c.bold(fmtInt(s.prsMerged))} PR${s.prsMerged === 1 ? '' : 's'} merged`);
      if (s.featsShipped > 0 && tokens > 0) parts.push(`${c.bold(fmtCompact(tokens / s.featsShipped))} tok/feature`);
      rows.push(`🚀 ${parts.join(' · ')}`);
    }
    if (s.ghStars > 0) rows.push(`⭐ ${c.bold(fmtInt(s.ghStars))} GitHub stars`);
    if (s.agents.length > 0) {
      const shown = s.agents.slice(0, 3).join(' · ');
      const extra = s.agents.length > 3 ? ` +${s.agents.length - 3} more` : '';
      rows.push(`🤖 ${c.bold(String(s.agents.length))} agents in the stable · ${shown}${extra}`);
    }
    for (const l of s.codexLimits ?? []) rows.push(formatCodexLimits(l, opts.now ?? new Date()));
  }

  rows.push('');
  rows.push(`VIBE SCORE  ${bar(report.vibe, opts.colors, c)}  ${c.bold(fmtInt(report.vibe))}`);
  const rankDisplay = isNpc ? report.rank : report.rank.toUpperCase();
  rows.push(isNpc ? `RANK: ${c.bold(c.cyan(rankDisplay))}` : `THE BUREAU CERTIFIES: ${c.bold(c.cyan(rankDisplay))}`);

  if (opts.timeReport && opts.timeReport.totalActiveMs > 0) {
    rows.push('');
    const attentionStr = fmtDuration(opts.timeReport.totalActiveMs);
    const wallStr = fmtDuration(opts.timeReport.totalWallMs);
    rows.push(`⏱ ${c.bold(attentionStr)} of your attention · ${c.bold(wallStr)} wall`);
  }

  if (report.achievements.length > 0) {
    rows.push('');
    rows.push(report.achievements.map((a) => `${a.emoji} ${a.title}`).join(' · '));
  }

  // Per-agent token distribution strip (skipped for <2 token-bearing agents).
  const strip = tokenStrip(s.tokensByAgent, s.costByAgent, opts.colors, c);
  if (strip.length > 0) {
    rows.push('');
    for (const r of strip) rows.push(r);
  }

  // Bureau sign-off boilerplate — same string the web certificate closes with.
  rows.push('');
  rows.push(c.dim('— The Bureau · calibrated to ±0.001 vibes'));

  return railCard(rows, opts.colors);
}

/**
 * Wraps rows in the Bureau's left gradient rail with rounded caps. There is no
 * right border on purpose: emoji cell-width varies by terminal/font, so any
 * closed frame eventually misaligns. Rows wider than the terminal are wrapped here,
 * because the terminal's own wrap would run through the rail. Shared by every card the CLI prints.
 */
export function railCard(rows: string[], colors: boolean, width = process.stdout.columns): string {
  const c = palette(colors);
  if (width) rows = rows.flatMap((r) => wrapRow(r, Math.max(20, width - 2)));
  const total = rows.length + 2;
  const rail = (i: number, ch: string): string => {
    if (!colors) return ch;
    if (supportsTruecolor) return code(VIOLET, GREEN, total <= 1 ? 0 : i / (total - 1)) + ch + RESET;
    return c.magenta(ch);
  };
  const out = [rail(0, '╭')];
  rows.forEach((text, i) => out.push(text ? `${rail(i + 1, '│')} ${text}` : rail(i + 1, '│')));
  out.push(rail(total - 1, '╰'));
  return out.join('\n');
}
