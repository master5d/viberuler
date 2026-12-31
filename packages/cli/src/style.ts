import { createColors } from 'picocolors';

type Rgb = [number, number, number];
/** Written as an escape on purpose: the raw character was once lost from the source, and colors printed as text. */
export const ESC = '\u001b';
export const RESET = `${ESC}[0m`;
export const VIOLET: Rgb = [179, 136, 255];
export const GREEN: Rgb = [105, 240, 174];
const AMBER: Rgb = [255, 213, 79];
const MUTED: Rgb = [164, 156, 190];

/** Terminals that draw 24-bit color. Windows Terminal does, but never says so in COLORTERM. */
export function hasTruecolor(env: NodeJS.ProcessEnv = process.env): boolean {
  return /truecolor|24bit/i.test(env.COLORTERM ?? '') || Boolean(env.WT_SESSION);
}
export const supportsTruecolor = hasTruecolor();

export const rgb = (c: Rgb, text: string): string => `${ESC}[38;2;${c[0]};${c[1]};${c[2]}m${text}${RESET}`;

/**
 * The card's colors. `dim` is a readable lavender where the terminal allows it:
 * the standard "faint" attribute is close to invisible on a black background.
 */
export function palette(colors: boolean) {
  const c = createColors(colors);
  const on = (color: Rgb, flat: (s: string) => string) => (s: string): string =>
    !colors ? s : supportsTruecolor ? rgb(color, s) : flat(s);
  return { ...c, dim: on(MUTED, c.dim), key: on(VIOLET, c.magenta), good: on(GREEN, c.green), warm: on(AMBER, c.yellow) };
}

/** Clickable text (OSC 8) where the terminal is known to support it, else null. */
export function hyperlink(label: string, url: string, env: NodeJS.ProcessEnv = process.env): string | null {
  const ok =
    env.WT_SESSION || env.KITTY_WINDOW_ID || Number(env.VTE_VERSION ?? 0) >= 5000 ||
    /^(?:iTerm\.app|WezTerm|vscode|ghostty)$/i.test(env.TERM_PROGRAM ?? '');
  // tmux and screen may swallow the sequence, and the address with it.
  return ok && !env.TMUX && !env.STY ? `${ESC}]8;;${url}${ESC}\\${label}${ESC}]8;;${ESC}\\` : null;
}

const TOKEN = /\u001b\[[0-9;]*m|\u001b\]8;;[^\u001b]*\u001b\\|[\s\S]/gu;
const cells = (ch: string): number =>
  ch.startsWith(ESC) || ch === '\ufe0f' || ch === '\u200d' ? 0 : /\p{Emoji_Presentation}/u.test(ch) ? 2 : 1;

/**
 * Break one styled row so that the terminal never does: its own wrap ignores the
 * rail. Prefers a ` · ` between items, then a space. A word longer than the
 * width stays whole. Open styles are closed at a break and opened again after it.
 */
export function wrapRow(row: string, width: number): string[] {
  const parts = row.match(TOKEN) ?? [];
  if (parts.reduce((n, p) => n + cells(p), 0) <= width) return [row];
  const indent = /^ */.exec(row)![0].slice(0, 8);
  const lines: string[] = [];
  let line: string[] = [];
  let used = 0;
  let body = 0; // where this line's text starts
  let dot = -1;
  let space = -1;
  const styleAt = (list: string[]): string => {
    let s = '';
    for (const p of list) if (p.startsWith(`${ESC}[`)) s = p === RESET || /\[(?:39|22|0)m$/.test(p) ? '' : s + p;
    return s;
  };
  for (const p of parts) {
    line.push(p);
    used += cells(p);
    if (p === ' ' && line.length - 1 > body) {
      if (line[line.length - 2] === '·') dot = line.length - 1;
      else space = line.length - 1;
    }
    if (used <= width || p === ' ') continue;
    const at = dot > line.length / 2 ? dot : Math.max(dot, space);
    if (at < 0) continue;
    const head = line.slice(0, at);
    const style = styleAt(head);
    lines.push(head.join('').trimEnd() + (style ? RESET : ''));
    const tail = line.slice(at + 1);
    line = [...indent, ...(style ? [style] : []), ...tail];
    body = indent.length + (style ? 1 : 0);
    used = line.reduce((n, q) => n + cells(q), 0);
    dot = space = -1;
    for (let i = body + 1; i < line.length; i++) if (line[i] === ' ') space = i;
  }
  if (line.length > body) lines.push(line.join(''));
  return lines;
}
