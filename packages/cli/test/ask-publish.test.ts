import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdir, copyFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { main } from '../src/cli.js';
import { askLine, boardHost, isInteractive, isYes } from '../src/ask.js';
import { makeTmpDir } from './helpers/tmp.js';

const fixture = fileURLToPath(new URL('./fixtures/claude/session-a.jsonl', import.meta.url));
const saved = { ...process.env };
let home: string;

beforeEach(async () => {
  home = await makeTmpDir('vibe-ask-');
  const proj = join(home, '.claude', 'projects', 'p1');
  await mkdir(proj, { recursive: true });
  await copyFile(fixture, join(proj, 's.jsonl'));
  process.env.VIBERULER_HOME = home;
  process.env.VIBERULER_API = 'https://api.test';
  delete process.env.CI;
});

afterEach(() => {
  process.env = { ...saved };
});

/** Records requests and questions in one list, so their order can be checked. */
function rig(answer: string | null) {
  const events: string[] = [];
  const sent: Record<string, unknown>[] = [];
  const lines: string[] = [];
  const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const u = String(url);
    events.push(u);
    if (u.includes('/api/percentile')) return new Response(JSON.stringify({ percentile: 0.99 }));
    if (u.includes('login/device/code'))
      return new Response(JSON.stringify({ device_code: 'd', user_code: 'AB-12', verification_uri: 'https://gh/dev', interval: 0 }));
    if (u.includes('login/oauth/access_token')) return new Response(JSON.stringify({ access_token: 'tok' }));
    if (u.includes('/api/submit')) {
      sent.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ ok: true, url: 'https://api.test/u/me', rank: 2 }));
    }
    throw new Error(`unexpected fetch ${u}`);
  }) as typeof fetch;
  const ask = async (q: string) => {
    events.push(`ASK ${q}`);
    return answer;
  };
  const run = (...args: string[]) => main([...args, '--scan-dir', home], (l) => lines.push(l), { fetchImpl, ask });
  return { events, sent, run, text: () => lines.join('\n') };
}

describe('default run asks to publish', () => {
  it('Enter publishes, and the first request comes after the question', async () => {
    const r = rig('');
    expect(await r.run()).toBe(0);
    expect(r.events[0]).toContain('ASK Publish this on the public board at api.test');
    expect(r.events.slice(1).some((e) => e.includes('/api/submit'))).toBe(true);
    expect(r.text()).toContain('https://api.test/u/me');
  });

  it('names the two recalculated numbers it sends', async () => {
    const r = rig('y');
    await r.run();
    const sent = r.sent[0] as any;
    expect(r.text()).toContain(`with vibe_score ${sent.vibe_score} and breakdown.efficiency ${sent.breakdown.efficiency}.`);
  });

  it('before the question shows the same fields; only the score may move', async () => {
    const r = rig('');
    await r.run();
    const shown = JSON.parse(r.text().match(/only if you say yes:\n(\{[\s\S]*?\n\})/)![1]!);
    const sent = r.sent[0] as any;
    expect(Object.keys(shown)).toEqual(Object.keys(sent));
    const { vibe_score: _a, breakdown: b1, ...rest1 } = shown;
    const { vibe_score: _b, breakdown: b2, ...rest2 } = sent;
    expect(rest1).toEqual(rest2);
    expect({ ...b1, efficiency: 0 }).toEqual({ ...b2, efficiency: 0 });
  });

  it.each([['n'], ['no'], ['nope'], ['q'], [null]])('answer %j sends nothing and still succeeds', async (answer) => {
    const r = rig(answer);
    expect(await r.run()).toBe(0);
    expect(r.events).toHaveLength(1);
    expect(r.text()).toContain('Nothing was sent.');
  });

  it.each([
    [['--json']],
    [['payload']],
    [['--no-submit']],
    [['--no-submit', '--submit', '--yes']],
    [['--share']],
    [['--since', '2020-01-01']],
  ])('%j neither asks nor sends', async (args) => {
    const r = rig('');
    expect(await r.run(...args)).toBe(0);
    expect(r.events).toEqual([]);
  });

  it('does not ask in CI', async () => {
    process.env.CI = 'true';
    const r = rig('');
    expect(await r.run()).toBe(0);
    expect(r.events).toEqual([]);
  });

  it('does not ask when the scan found nothing', async () => {
    home = await makeTmpDir('vibe-ask-empty-');
    process.env.VIBERULER_HOME = home;
    const r = rig('');
    expect(await r.run()).toBe(0);
    expect(r.events).toEqual([]);
  });

  it('--yes without --submit does not publish by itself', async () => {
    const r = rig('n');
    expect(await r.run('--yes')).toBe(0);
    expect(r.events).toHaveLength(1);
    expect(r.sent).toEqual([]);
  });

  it('a saved login does not skip the question', async () => {
    await mkdir(join(home, '.viberuler'), { recursive: true });
    await writeFile(join(home, '.viberuler', 'token.json'), JSON.stringify({ token: 'tok' }));
    const r = rig('n');
    expect(await r.run()).toBe(0);
    expect(r.sent).toEqual([]);
  });
});

describe('--submit', () => {
  it('asks before the first request', async () => {
    const r = rig('');
    expect(await r.run('--submit')).toBe(0);
    expect(r.events[0]).toMatch(/^ASK /);
    expect(r.sent).toHaveLength(1);
  });

  it('a no is exit code 1 and no request', async () => {
    const r = rig('n');
    expect(await r.run('--submit')).toBe(1);
    expect(r.events).toHaveLength(1);
  });

  it('--yes does not ask', async () => {
    const r = rig(null);
    expect(await r.run('--submit', '--yes')).toBe(0);
    expect(r.events.some((e) => e.startsWith('ASK'))).toBe(false);
    expect(r.sent).toHaveLength(1);
    expect(r.text()).toContain(`leaves your machine:\n${JSON.stringify(r.sent[0], null, 2)}`);
  });
});

describe('where the question may appear', () => {
  const tty = { isTTY: true };
  const pipe = {};
  it.each([
    [tty, tty, true],
    [pipe, tty, false],
    [tty, pipe, false],
    [pipe, pipe, false],
  ])('stdin %j, stdout %j -> %s', (i, o, expected) => {
    expect(isInteractive(i, o)).toBe(expected);
  });

  it('writes the question to stdout, never to a stderr the user may have redirected', async () => {
    const seen: string[] = [];
    const real = process.stdout.write;
    process.stdout.write = ((s: any) => { seen.push(String(s)); return true; }) as typeof process.stdout.write;
    try {
      const input = new PassThrough();
      setTimeout(() => input.write('n\n'), 150);
      await askLine('publish? ', input);
    } finally {
      process.stdout.write = real;
    }
    expect(seen.join('')).toContain('publish? ');
  });

  it.each([
    ['https://viberuler.dev', 'viberuler.dev'],
    ['http://127.0.0.1:8787', '127.0.0.1:8787'],
    ['viberuler.dev', null],
    ['localhost:8787', null],
    ['', null],
  ])('board host of %j is %j', (base, expected) => {
    expect(boardHost(base)).toBe(expected);
  });

  it('an unusable --api: a plain scan still succeeds without asking, --submit fails, nothing is sent', async () => {
    const r = rig('');
    expect(await r.run('--api', 'localhost:8787')).toBe(0);
    expect(await r.run('--api', 'localhost:8787', '--submit', '--yes')).toBe(1);
    expect(r.events).toEqual([]);
  });

  it('payload --submit is refused and sends nothing', async () => {
    const r = rig('');
    expect(await r.run('payload', '--submit', '--yes')).toBe(1);
    expect(r.events).toEqual([]);
  });

  it('says that a yes replaces the current entry', async () => {
    const r = rig('n');
    await r.run();
    expect(r.text()).toContain('this replaces your entry');
  });
});

describe('askLine', () => {
  it('an input that ended during the scan is a no, not a hang', async () => {
    const input = new PassThrough();
    input.end();
    expect(await askLine('ok? ', input, new PassThrough())).toBeNull();
  });

  it('ignores an Enter pressed before the question appeared', async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    input.write('\n');
    const answer = askLine('ok? ', input, output);
    setTimeout(() => input.write('n\n'), 150);
    expect(await answer).toBe('n');
  });

  it('a closed input is not a yes', async () => {
    const input = new PassThrough();
    const answer = askLine('ok? ', input, new PassThrough());
    setTimeout(() => input.end(), 150);
    expect(isYes(await answer)).toBe(false);
  });
});
