import { describe, it, expect, beforeEach } from 'vitest';
import { env, exports } from 'cloudflare:workers';
import { upsertUser, insertScore } from '../src/db.js';
import worker, { type Env } from '../src/index.js';
import { LAB } from '../src/data/lab.js';
import { PROJECTS } from '../src/data/projects.js';

beforeEach(async () => {
  await env.DB.prepare('DELETE FROM scores').run();
  await env.DB.prepare('DELETE FROM users').run();
});

async function seed(login: string, ghId: number, vibe: number, sus = false): Promise<void> {
  const id = await upsertUser(env.DB, { gh_id: ghId, gh_login: login, avatar_url: null, gh_created_at: null });
  await insertScore(env.DB, id, {
    vibe_score: vibe, loc: 1000, projects: 3, tokens: 5_000_000, cost_usd: 10,
    tok_per_usd: 500_000, achievements: ['token-billionaire'], breakdown: {}, client_version: '0.2.0',
  }, sus);
}

const get = (path: string): Promise<Response> => exports.default.fetch(`https://viberuler.dev${path}`);
const page = async (path = '/'): Promise<string> => (await get(path)).text();

describe('GET /', () => {
  it('shows every project once in its section and once on the ruler', async () => {
    const res = await get('/');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    for (const p of PROJECTS) {
      expect(html.split(`id="${p.id}"`), p.name).toHaveLength(2);
      expect(html, p.name).toContain(`href="#${p.id}"`);
      expect(html, p.name).toContain(`href="${p.url}"`);
    }
    expect(html).toContain(`These are the ${PROJECTS.length} projects`);
  });

  it('is a complete document: language, landmarks, one h1, share card', async () => {
    const html = await page();
    expect(html).toContain('<html lang="en">');
    expect(html.match(/<main>/g)).toHaveLength(1);
    expect(html.match(/<h1>/g)).toHaveLength(1);
    expect(html).toContain('<link rel="canonical" href="https://viberuler.dev/">');
    expect(html).toContain('property="og:image" content="https://viberuler.dev/img/og.png"');
    expect(html).toContain('href="/favicon.svg?v=3"');
    expect(html).not.toMatch(/undefined|NaN|\[object/);
  });

  it('carries the lab record: one tick per judged hypothesis, and a link to the author', async () => {
    const html = await page();
    const lab = html.slice(html.indexOf('id="lab"'), html.indexOf('id="board"'));
    expect(lab.match(/<i( class="kept")?><\/i>/g)).toHaveLength(LAB.hypotheses.judged);
    expect(lab.match(/<i class="kept">/g)).toHaveLength(LAB.hypotheses.kept);
    for (const r of LAB.rules) expect(lab).toContain(r.title);
    expect(html).toContain('<a href="#lab">Lab</a>');
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]!);
    expect(ld).toMatchObject({ '@type': 'Person', url: 'https://mamaev.coach/' });
    expect(html.match(/<a rel="me" href="https:\/\/mamaev\.coach\/">/g)).toHaveLength(2);
  });

  it('loads nothing from another host and runs no inline script', async () => {
    const res = await get('/');
    const csp = res.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers.get('cache-control')).toContain('no-transform'); // stops the edge from injecting a script
    const html = await res.text();
    expect(html).not.toMatch(/(src|srcset)="https?:/);
    expect(html).not.toMatch(/url\(["']?https?:/);
    expect(html).not.toMatch(/ on[a-z]+="/);
    expect(html.match(/<script(?! type="application\/ld\+json")/g)).toHaveLength(1);
  });

  it('ranks the board and links each coder to the certificate', async () => {
    await seed('master5d', 1, 6065);
    await seed('runnerup', 2, 3000);
    const html = await page();
    expect(html).toContain('6,065');
    expect(html).toContain('500K');
    expect(html).toContain('href="/u/master5d"');
    expect(html.indexOf('@master5d')).toBeLessThan(html.indexOf('@runnerup'));
    expect(html).toContain('2 coders are on it so far.');
    expect(html).toContain('data-cmd="npx viberuler --submit"');
  });

  it('says the board has only its author, and only while that is true', async () => {
    await seed('master5d', 1, 6065);
    expect(await page()).toContain('the one who built it');
    await seed('runnerup', 2, 3000);
    expect(await page()).not.toContain('the one who built it');
  });

  it('keeps sus scores off the board', async () => {
    await seed('honest', 1, 2000);
    await seed('cheater', 2, 999999, true);
    const html = await page();
    expect(html).toContain('@honest');
    expect(html).not.toContain('@cheater');
    expect(html).not.toContain('999,999');
  });

  it('invites the first coder on an empty board', async () => {
    expect(await page()).toContain('Be the first');
  });

  it('keeps the contact form, folded, with its honeypot and the direct address', async () => {
    const html = await page();
    expect(html).toContain('<details class="contact" id="contact">');
    expect(html).toContain('id="contact-form" method="post"'); // without site.js a GET would put the message in the URL
    expect(html).toContain('name="fax"');
    expect(html).toContain('mailto:hello@viberuler.dev');
  });

  it('serves /leaderboard as an alias', async () => {
    const res = await get('/leaderboard');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('id="board"');
  });

  it('hides the year report behind the end stop and nowhere else', async () => {
    const html = await page();
    expect(html.match(/href="\/2026"/g)).toHaveLength(1);
    expect(html).toContain('class="stop" href="/2026"');
  });
});

describe('GET /2026', () => {
  it('reports the measured year', async () => {
    const res = await get('/2026');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    const html = await res.text();
    for (const s of ['20,940', '43 repositories', '4,789', '228', '107 days', 'September 22', '353', 'December 17', '2.69M',
      '6,728', '6,265', '60B+', '23.8B', '36.7B', '3,022 commits between midnight', '3 pm', 'Seven of the 13']) {
      expect(html, s).toContain(s);
    }
    expect(html).not.toMatch(/undefined|NaN|\[object/);
    expect(html).toContain('href="/"');
  });
});

describe('every response', () => {
  it.each(['/', '/2026', '/api/health', '/u/nobody', '/no-such-page'])('%s forbids content sniffing', async (path) => {
    const res = await get(path);
    await res.arrayBuffer();
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('referrer-policy')).toBeTruthy();
  });

  it('answers HEAD like GET, without a body', async () => {
    const res = await exports.default.fetch('https://viberuler.dev/', { method: 'HEAD' });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toBe('');
  });

  it('turns a failing handler into a JSON 500', async () => {
    const broken = { ...env, DB: { prepare() { throw new Error('no database'); } } } as unknown as Env;
    for (const path of ['/', '/u/someone', '/api/leaderboard']) {
      const res = await worker.fetch!(new Request(`https://viberuler.dev${path}`) as never, broken);
      expect(res.status, path).toBe(500);
      expect(await res.json()).toEqual({ error: 'internal error' });
    }
  });

  it('serves the brand favicon at both addresses', async () => {
    for (const path of ['/favicon.svg', '/favicon.ico']) {
      const res = await get(path);
      expect(res.headers.get('content-type')).toBe('image/svg+xml');
      expect(await res.text()).toContain('<svg');
    }
  });

  it('links the favicon from share pages', async () => {
    await seed('master5d', 1, 6065);
    expect(await page('/u/master5d')).toContain('href="/favicon.svg?v=3"');
  });
});
