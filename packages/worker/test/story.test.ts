import { describe, it, expect, beforeEach } from 'vitest';
import { env, exports } from 'cloudflare:workers';
import { upsertUser, insertScore } from '../src/db.js';
import { storyHtml } from '../src/routes/story.js';
import { row } from './helpers.js';

beforeEach(async () => {
  await env.DB.prepare('DELETE FROM scores').run();
  await env.DB.prepare('DELETE FROM users').run();
  const a = await upsertUser(env.DB, { gh_id: 1, gh_login: 'master5d', avatar_url: null, gh_created_at: null });
  await insertScore(env.DB, a, {
    vibe_score: 4123, loc: 19979, projects: 47, tokens: 10_900_000_000, cost_usd: 24, streak_days: 125,
    tok_per_usd: 450300, achievements: [], breakdown: {}, client_version: '0.3.0',
  }, false);
});

describe('GET /story/:login.png', () => {
  it('renders a vertical PNG for a known login', async () => {
    const res = await exports.default.fetch('https://viberuler.dev/story/master5d.png');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/png');
    const buf = new Uint8Array(await res.arrayBuffer());
    expect([...buf.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it('renders for the path-versioned URL (version segment ignored)', async () => {
    const res = await exports.default.fetch('https://viberuler.dev/story/master5d/20260709171746.png');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/png');
  });

  it('404 for unknown login', async () => {
    expect((await exports.default.fetch('https://viberuler.dev/story/ghost.png')).status).toBe(404);
  });
});

describe('storyHtml', () => {
  it('stacks the parts of the score with their points', () => {
    const html = storyHtml(row());
    for (const s of ['@master5d', 'measures 7,772', 'number 4 on the board', '3,448', '2,805,937 lines of code', '38.4B tokens', '450', 'npx viberuler']) {
      expect(html).toContain(s);
    }
  });

  it('keeps every label on the ruler when small parts pile up at the top', () => {
    const b = { volume: 6400, leverage: 1000, efficiency: 400, breadth: 300, streak: 199, achievements: 200 };
    const html = storyHtml(row({ vibe_score: 8499, breakdown: JSON.stringify(b) }));
    const tops = [...html.matchAll(/left:290px;top:(-?[\d.]+)px/g)].map((m) => Number(m[1]));
    expect(tops).toHaveLength(6);
    expect(Math.min(...tops)).toBeGreaterThanOrEqual(0);
    tops.slice(1).forEach((t, i) => expect(tops[i]! - t).toBeGreaterThanOrEqual(77.9));
  });

  it('shows plain facts when the breakdown is missing', () => {
    const html = storyHtml(row({ breakdown: '{}' }));
    expect(html).toContain('2,805,937 lines of code');
    expect(html).not.toContain('3,448');
  });

  it('hides every number of a row under review', () => {
    const html = storyHtml(row({ sus: 1, vibe_score: 9999 }));
    expect(html).toContain('is under review');
    expect(html).not.toMatch(/9,999|3,448|lines of code|on the board/);
  });
});
