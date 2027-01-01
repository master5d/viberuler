import { describe, it, expect, beforeEach } from 'vitest';
import { env, exports } from 'cloudflare:workers';
import { upsertUser, insertScore, type ScoreInput } from '../src/db.js';
import { escapeHtml } from '../src/format.js';
import { PARTS } from './helpers.js';

const CLEAN: ScoreInput = {
  vibe_score: 7772, loc: 2_805_937, projects: 48, tokens: 38_437_923_081, cost_usd: 12_302.17,
  tok_per_usd: 3_124_488, tok_per_loc: 13_699, streak_days: 207, feats_shipped: 6963, prs_merged: 260,
  agents: ['Claude Code', 'Codex', 'Gemini CLI'],
  achievements: ['token-billionaire', 'polyglot'], breakdown: PARTS, client_version: '0.13.0',
};

async function add(id: number, login: string, over: Partial<ScoreInput> = {}, sus = false): Promise<void> {
  const u = await upsertUser(env.DB, { gh_id: id, gh_login: login, avatar_url: null, gh_created_at: null });
  await insertScore(env.DB, u, { ...CLEAN, ...over }, sus);
}
const get = (login: string): Promise<Response> => exports.default.fetch(`https://viberuler.dev/u/${login}`);
const page = async (login: string): Promise<string> => (await get(login)).text();

beforeEach(async () => {
  await env.DB.prepare('DELETE FROM scores').run();
  await env.DB.prepare('DELETE FROM users').run();
  await add(1, 'master5d');
});

describe('GET /u/:login', () => {
  it('says the score, the rank, the next rank and the place', async () => {
    const html = await page('master5d');
    expect(html).toContain('<h1><span>@master5d</span> <span>measures 7,772</span></h1>');
    expect(html).toContain('Certified GIGACHAD SHIPPER, 228 points short of Singularity Adjacent. First on a board of one.');
    await add(2, 'faster', { vibe_score: 8100 });
    expect(await page('master5d')).toContain('Number 2 of 2 on the board.');
    expect(await page('faster')).toContain('Certified Singularity Adjacent, the top of the scale.');
  });

  it('lays the parts end to end and the last one ends at the red stop', async () => {
    const html = await page('master5d');
    const bars = [...html.matchAll(/--s:([\d.]+)%;--w:([\d.]+)%/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
    expect(bars).toHaveLength(6);
    bars.slice(1).forEach(([s], i) => expect(s).toBeCloseTo(bars[i]![0] + bars[i]![1], 1));
    const stop = Number(html.match(/--x:([\d.]+)%/)![1]);
    expect(bars[5]![0] + bars[5]![1]).toBeCloseTo(stop, 1);
    expect(html).toContain('<b>3,448</b> 2,805,937 lines of code');
    expect(html).toContain('<b>570</b> 3,124,488 tokens per dollar');
  });

  it('falls back to plain numbers when the breakdown does not add up', async () => {
    await add(2, 'old', { breakdown: {} });
    const html = await page('old');
    expect(html).not.toContain('class="parts"');
    expect(html).toContain('<dt>Lines of code</dt><dd>2,805,937</dd>');
    expect(html).toContain('<dt>Days in a row</dt><dd>207</dd>');
  });

  it('shows what shipped, the agents and the achievements with their rules', async () => {
    const html = await page('master5d');
    expect(html).toContain('<dt>Features</dt><dd>6,963</dd>');
    expect(html).toContain('<dt>Pull requests merged</dt><dd>260</dd>');
    expect(html).toContain('<dt>Tokens for each line of code</dt><dd>13,699</dd>');
    expect(html).toContain('Claude Code, Codex, Gemini CLI');
    expect(html).toContain('<h2>Two achievements</h2>');
    expect(html).toContain('<dt>Polyglot</dt><dd>five languages or more</dd>');
  });

  it('rounds once: the number shown and the rank agree', async () => {
    await add(2, 'edge', { vibe_score: 7999.6, breakdown: {} });
    const html = await page('edge');
    expect(html).toContain('measures 8,000');
    expect(html).toContain('Certified Singularity Adjacent');
  });

  it('finds a login in any letter case, as GitHub does', async () => {
    const res = await get('MASTER5D');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('@master5d');
  });

  it('never shows the cost in dollars', async () => {
    expect(await page('master5d')).not.toMatch(/12,302|12302/);
  });

  it('leaves out what is not known', async () => {
    await add(2, 'bare', {
      vibe_score: 900, loc: 0, tok_per_usd: null, tok_per_loc: null, streak_days: null, feats_shipped: null,
      prs_merged: null, agents: null, achievements: [], breakdown: {},
    });
    const html = await page('bare');
    expect(html).not.toMatch(/Lines of code|lines of code|Features|achievement|Agents on the rig|undefined|NaN|null/);
  });

  it('carries its own link preview and a story card, both versioned by submission', async () => {
    const html = await page('master5d');
    // The version is a path segment, not a ?query, so LinkedIn treats it as an image.
    expect(html).toMatch(/property="og:image" content="https:\/\/viberuler\.dev\/og\/master5d\/\d+-\d+\.png"/);
    expect(html).toMatch(/data-img="\/story\/master5d\/\d+-\d+\.png"/);
    expect(html).toContain('summary_large_image');
    expect(html).toMatch(/og:description" content="VIBE 7,772[^"]*2,805,937 lines of code/);
    expect(html).toContain('rel="canonical" href="https://viberuler.dev/u/master5d"');
    expect(html).toContain('https://wa.me/?text=');
    expect(html).toContain('data-cmd="npx viberuler"');
  });

  it('keeps the strict policy of the home page: no inline script, no other host', async () => {
    const res = await get('master5d');
    expect(res.headers.get('content-security-policy')).toContain("script-src 'self'");
    const html = await res.text();
    expect(html).not.toMatch(/ on[a-z]+="/);
    expect(html.match(/<script/g)).toHaveLength(1);
    expect(html).not.toMatch(/(src|srcset)="https?:/);
  });

  it('escapes agent names', async () => {
    await add(2, 'xss', { agents: ['<img src=x>'] });
    const html = await page('xss');
    expect(html).toContain('&lt;img src=x&gt;');
    expect(html).not.toContain('<img src=x>');
  });

  it('renders the highest accepted score on a stretched ruler', async () => {
    await add(2, 'huge', { vibe_score: 50_000, breakdown: {} });
    const html = await page('huge');
    expect(html).toContain('measures 50,000');
    expect(Number(html.match(/--x:([\d.]+)%/)![1])).toBeLessThan(100);
    expect(html).not.toContain('Token Burner');
  });

  it('404 for an unknown login still offers the command, and repeats only a real login', async () => {
    const res = await get('ghost');
    expect(res.status).toBe(404);
    const html = await res.text();
    expect(html).toContain('@ghost');
    expect(html).toContain('is not measured yet');
    expect(html).toContain('npx viberuler');
    const odd = await page('%3Cscript%3Ealert(1)%3C%2Fscript%3E');
    expect(odd).toContain('This coder');
    expect(odd).not.toContain('alert(1)');
    expect((await get('%E0%A4%A')).status).toBe(404);
  });

  it('a row under review shows no number, no rank and nothing to share', async () => {
    await add(2, 'cheater', { vibe_score: 999_999 }, true);
    const html = await page('cheater');
    expect(html).toContain('is under review');
    expect(html).not.toMatch(/999,999|2,805,937|13,699|6,963|Certified|class="at|class="parts"|achievements|id="story"|wa\.me/);
  });
});

describe('escapeHtml', () => {
  it('escapes the dangerous five', () => {
    expect(escapeHtml(`<img src=x onerror="a&'b">`)).toBe('&lt;img src=x onerror=&quot;a&amp;&#39;b&quot;&gt;');
  });
});

describe('GET /api/stats-badge', () => {
  it('returns shields endpoint schema', async () => {
    const body = (await (await exports.default.fetch('https://viberuler.dev/api/stats-badge')).json()) as any;
    expect(body).toMatchObject({ schemaVersion: 1, label: 'tokens benchmarked', message: '38.4B' });
  });
});
