// Shared pieces of the share images. satori renders these: every element needs
// display:flex, sizes in px, and there are no classes.
import { ImageResponse } from 'workers-og';
import { RANK_TABLE } from './brand.js';
import { fmtInt } from './format.js';
import { TOKENS } from './ruler.js';
import { scaleFor } from './scale.js';
// wrangler Data rule (wrangler.jsonc "rules") imports .ttf as ArrayBuffer.
// The Archivo files are static cuts of public/fonts/archivo.woff2: satori reads
// neither woff2 nor variable fonts.
import display from './assets/Archivo-Display.ttf';
import text from './assets/Archivo-Text.ttf';
import mono from './assets/JetBrainsMono-Regular.ttf';

/** Raise after a visual change: networks cache the image by its URL. */
export const LOOK = 2;

/** Path segment that changes with every submission and every redesign. */
export function imageVersion(row: { submitted_at: string | null; vibe_score: number }): string {
  return `${String(row.submitted_at ?? '').replace(/[^0-9]/g, '') || Math.round(row.vibe_score)}-${LOOK}`;
}

export const box = (style: string, inner = ''): string => `<div style="display:flex;${style}">${inner}</div>`;

const abs = (left: number, top: number, w: number, h: number, bg: string): string =>
  box(`position:absolute;left:${left.toFixed(1)}px;top:${top.toFixed(1)}px;width:${w}px;height:${h}px;background:${bg}`);

/** Submitted text for an image. satori prints entities as they are, so markup characters go. */
export const plain = (s: string): string => s.replace(/[<>&"]/g, '');

/** The largest size up to `max` at which one line of `chars` fits `width`. */
export const fit = (chars: number, width: number, max: number): number =>
  Math.min(max, Math.floor(width / (chars * 0.5)));

export const headline = (lines: string[], width: number, max: number): string =>
  box(
    'flex-direction:column',
    lines
      .map((l) => box(`font-family:Display;font-size:${fit(l.length, width, max)}px;line-height:0.98`, plain(l)))
      .join(''),
  );

export const command = (size: number): string =>
  box(`font-family:'JetBrains Mono';font-size:${size}px;background:${TOKENS.ink};color:${TOKENS.yellow};padding:12px 22px;flex-shrink:0`, 'npx viberuler');

/** A horizontal ruler. Without a score it carries no red stop. */
export function rulerRow(score: number | null, width: number): string {
  const { max, step } = scaleFor(score ?? 0);
  const x = (n: number): number => (n / max) * width;
  let out = abs(0, 40, width + 3, 4, TOKENS.ink);
  for (const [min] of RANK_TABLE) out += abs(x(min), 12, 3, 28, TOKENS.ink);
  for (let i = 0; i <= (max / step) * 10; i++) {
    out += abs(x((i * step) / 10), 44, 3, i % 10 === 0 ? 56 : i % 5 === 0 ? 36 : 20, TOKENS.ink);
  }
  for (let n = step; n < max; n += step) {
    if (score !== null && Math.abs(n - score) < max * 0.045) continue;
    out += box(
      `position:absolute;left:${(x(n) - 50).toFixed(1)}px;top:102px;width:100px;justify-content:center;font-family:Display;font-size:34px;color:${TOKENS.red}`,
      fmtInt(n),
    );
  }
  if (score !== null) out += abs(x(score), 0, 14, 146, TOKENS.red);
  return box(`position:relative;width:${width + 14}px;height:146px`, out);
}

export function pngResponse(html: string, width: number, height: number, cacheControl: string): Response {
  const font = (name: string, data: unknown) => ({ name, data: data as ArrayBuffer, weight: 400 as const, style: 'normal' as const });
  const img = new ImageResponse(html, {
    width,
    height,
    // JetBrains Mono is also the fallback for letters Archivo's Latin cut lacks.
    fonts: [font('Text', text), font('Display', display), font('JetBrains Mono', mono)],
  });
  const headers = new Headers(img.headers);
  headers.set('content-type', 'image/png');
  headers.set('cache-control', cacheControl);
  return new Response(img.body, { status: img.status, headers });
}

/** /og/<login>.png and /og/<login>/<version>.png; the version only busts caches. */
export function loginFromImagePath(pathname: string, kind: 'og' | 'story'): string | null {
  const m = pathname.match(/^\/(og|story)\/([^/]+)(?:\/[^/]+)?\.png$/);
  if (!m || m[1] !== kind) return null;
  try {
    return decodeURIComponent(m[2]!);
  } catch {
    return null;
  }
}

/** The yellow sheet every image is printed on. */
export const sheet = (w: number, h: number, pad: number, inner: string): string =>
  box(
    `flex-direction:column;justify-content:space-between;width:${w}px;height:${h}px;padding:${pad}px;background:${TOKENS.yellow};color:${TOKENS.ink};font-family:Text`,
    inner,
  );
