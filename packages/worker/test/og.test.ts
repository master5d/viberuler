import { describe, it, expect, beforeEach } from 'vitest';
import { env, exports } from 'cloudflare:workers';
import { upsertUser, insertScore } from '../src/db.js';
import { ogHtml } from '../src/routes/og.js';
import { row } from './helpers.js';

beforeEach(async () => {
  await env.DB.prepare('DELETE FROM scores').run();
  await env.DB.prepare('DELETE FROM users').run();
  const a = await upsertUser(env.DB, { gh_id: 1, gh_login: 'master5d', avatar_url: null, gh_created_at: null });
  await insertScore(env.DB, a, {
    vibe_score: 3101, loc: 1, projects: 1, tokens: 1000, cost_usd: 1,
    tok_per_usd: 1000, achievements: [], breakdown: {}, client_version: '0.1.0',
  }, false);
});

describe('GET /og/:login.png', () => {
  it('renders a PNG for a known login', async () => {
    const res = await exports.default.fetch('https://viberuler.dev/og/master5d.png');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/png');
    const buf = new Uint8Array(await res.arrayBuffer());
    // PNG magic bytes
    expect([...buf.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it('renders a PNG for the path-versioned URL (version segment is ignored)', async () => {
    const res = await exports.default.fetch('https://viberuler.dev/og/master5d/20260709171746.png');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/png');
  });

  it('404 for unknown login', async () => {
    expect((await exports.default.fetch('https://viberuler.dev/og/ghost.png')).status).toBe(404);
  });
});

describe('ogHtml', () => {
  it('says the score, the rank and three facts', () => {
    const html = ogHtml(row());
    for (const s of ['@master5d', 'measures 7,772', 'GIGACHAD SHIPPER, number 4 on the board', '2.8M lines of code', '3.1M tokens per dollar', '207-day streak', 'npx viberuler']) {
      expect(html).toContain(s);
    }
    expect(html).toContain('#A1120D');
  });

  it('hides every number of a row under review', () => {
    const html = ogHtml(row({ sus: 1, vibe_score: 9999 }));
    expect(html).toContain('is under review');
    expect(html).not.toMatch(/9,999|2\.8M|3\.1M|207-day|on the board/);
  });

  it('shrinks the longest GitHub login instead of cutting it', () => {
    const html = ogHtml(row({ gh_login: 'a'.repeat(39) }));
    expect(Number(html.match(/font-size:(\d+)px/)![1])).toBeLessThan(60);
  });
});
