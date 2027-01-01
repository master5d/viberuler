import { fmtInt } from '../format.js';
import type { Env } from '../index.js';
import { box, command, headline, plain, pngResponse, rulerRow, sheet } from '../raster.js';
import { TOKENS } from '../ruler.js';
import { shareCardSchema, SANITY_CAPS, type ShareCardPayload } from '../validation.js';

export function sanitizeLabel(s: string): string {
  if (typeof s !== 'string') return '';
  return s
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
}

/** 1200x630 from the numbers in the link itself. Nobody checked them, and it says so. */
export function cardHtml(data: ShareCardPayload): string {
  const agents = data.agents ?? [];
  const facts = [
    data.loc > 0 ? `${fmtInt(data.loc)} lines of code` : '',
    data.tpu ? `${fmtInt(data.tpu)} tokens per dollar` : '',
    data.tpl ? `${fmtInt(data.tpl)} tokens per line` : '',
    data.streak > 0 ? `${fmtInt(data.streak)}-day streak` : '',
    data.hours ? `${data.hours.toFixed(1)}h of your attention` : '',
  ].filter(Boolean);
  const line = (items: string[]): string => (items.length ? box('font-size:27px;margin-top:8px', items.join(', ')) : '');
  return sheet(
    1200, 630, 64,
    box(
      'flex-direction:column;align-items:flex-start',
      box(`font-size:26px;background:${TOKENS.red};color:#fff;padding:8px 18px;margin-bottom:18px`, 'SELF-REPORTED · UNVERIFIED') +
        headline([`This rig measures ${fmtInt(data.s)}`], 1072, 124),
    ) +
      rulerRow(data.s, 1058) +
      box(
        'justify-content:space-between;align-items:flex-end',
        box('flex-direction:column;width:830px;overflow:hidden;white-space:nowrap', line(facts.slice(0, 2)) + line(facts.slice(2)) + line(agents.length ? [agents.map(plain).join(', ')] : [])) +
          command(24),
      ),
  );
}

function base64urlDecode(str: string): string {
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export async function handleCard(_request: Request, _env: Env, url: URL): Promise<Response> {
  const d = url.searchParams.get('d');
  if (!d) {
    return new Response('missing d', {
      status: 400,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }

  if (d.length > 2400) {
    return new Response('payload too large', {
      status: 400,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }

  let parsedJson: unknown;
  try {
    const decoded = base64urlDecode(d);
    parsedJson = JSON.parse(decoded);
  } catch {
    return new Response('invalid card data', {
      status: 400,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }

  const parseResult = shareCardSchema.safeParse(parsedJson);
  if (!parseResult.success) {
    return new Response('invalid card data', {
      status: 400,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }

  const raw = parseResult.data;
  const sanitizedAgents = raw.agents
    ? raw.agents
        .map(sanitizeLabel)
        .filter((s) => s.length > 0)
        .slice(0, 3)
    : undefined;

  const clampedData: ShareCardPayload = {
    v: raw.v,
    s: Math.min(raw.s, SANITY_CAPS.vibe_score),
    tpu: raw.tpu !== null ? Math.min(raw.tpu, SANITY_CAPS.tok_per_usd) : null,
    tpl: raw.tpl !== null ? Math.min(raw.tpl, SANITY_CAPS.tok_per_loc) : null,
    loc: Math.min(raw.loc, SANITY_CAPS.loc),
    streak: Math.min(raw.streak, SANITY_CAPS.streak),
    ...(raw.hours !== undefined ? { hours: Math.min(raw.hours, 100_000) } : {}),
    ...(sanitizedAgents && sanitizedAgents.length > 0 ? { agents: sanitizedAgents } : {}),
  };

  return pngResponse(cardHtml(clampedData), 1200, 630, 'public, max-age=300');
}
