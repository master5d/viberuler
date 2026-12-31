import { describe, it, expect, vi } from 'vitest';
import { renderPayloadCard, renderPublished } from '../src/render-publish.js';
import { railCard, stripAnsi } from '../src/render.js';
import { hasTruecolor, hyperlink, wrapRow } from '../src/style.js';

const payload = {
  client_version: '1.2.3', vibe_score: 7519, loc: 1586797, projects: 47, tokens: 36792105059, cost_usd: 11630.62,
  tok_per_usd: 3163382, tok_per_loc: null, streak_days: 83, feats_shipped: 2579, prs_merged: 254,
  agents: ['Claude Code', 'Codex'], achievements: ['polyglot'], breakdown: { volume: 3201, efficiency: 800 },
};

describe('payload card', () => {
  it('shows the name and the exact value of every field, also of one it does not know', () => {
    const text = stripAnsi(renderPayloadCard({ ...payload, surprise: 'x9' } as any, { colors: true, title: 'T' }));
    for (const k of [...Object.keys(payload), 'surprise', 'x9', ...Object.keys(payload.breakdown)]) expect(text).toContain(k);
    for (const v of ['7,519', '1,586,797', '36,792,105,059', '11630.62', '3,163,382', '3,201', '800', '1.2.3', 'Claude Code · Codex', 'polyglot']) {
      expect(text).toContain(v);
    }
    expect(text).toMatch(/tok_per_loc +none/);
  });
});

describe('published card', () => {
  const r = { url: 'https://b.test/u/me', rank: 1, vibe: 7519, title: 'Gigachad Shipper', links: { X: 'https://x.test/a', Bluesky: 'https://b.test/b' } };

  it('hides addresses behind names only where names can be clicked', () => {
    const wt = renderPublished(r, { colors: true, env: { WT_SESSION: '1' } });
    expect(wt).toContain('\u001b]8;;https://x.test/a\u001b\\');
    const plain = renderPublished(r, { colors: true, env: {} });
    expect(plain).not.toContain('\u001b]8;;');
    expect(plain).toMatch(/X: +https:\/\/x\.test\/a$/m);
    expect(renderPublished(r, { colors: false, env: { WT_SESSION: '1' } })).not.toContain('\u001b');
  });

  it('names the rank and the review state', () => {
    const text = stripAnsi(renderPublished({ ...r, sus: true }, { colors: true, env: {} }));
    expect(text).toMatch(/YOU ARE LIVE · GLOBAL RANK #1 {2}\(under review\)/);
    expect(stripAnsi(renderPublished({ ...r, rank: null }, { colors: true, env: {} }))).not.toMatch(/RANK #/);
  });

  it('knows the terminals', () => {
    expect([hasTruecolor({}), hasTruecolor({ WT_SESSION: 'x' }), hasTruecolor({ COLORTERM: 'truecolor' })]).toEqual([false, true, true]);
    expect(hyperlink('a', 'u', { TERM_PROGRAM: 'vscode', TMUX: '1' })).toBeNull();
  });
});

describe('24-bit color', () => {
  it('prints real escape sequences, never their text', async () => {
    vi.resetModules();
    vi.stubEnv('COLORTERM', 'truecolor');
    const { renderPublished: render } = await import('../src/render-publish.js');
    const { stripAnsi: strip } = await import('../src/render.js');
    const out = render({ url: 'https://b.test', vibe: 7000, title: 't', links: { X: 'u' } }, { colors: true, env: {} });
    vi.unstubAllEnvs();
    expect(out).toContain('\u001b[38;2;');
    expect(out).not.toMatch(/(?<!\u001b)\[\d+(?:;\d+)*m/);
    expect(strip(out)).not.toMatch(/\u001b|38;2/);
  });
});

describe('wrapRow', () => {
  it('leaves a row that fits, breaks a long one between items, keeps every word', () => {
    expect(wrapRow('short', 20)).toEqual(['short']);
    const row = '💰 Token Billionaire · 🗄️ Cache Whisperer · 🌐 Polyglot · 🌙 3AM Committer';
    const lines = wrapRow(row, 45);
    expect(lines).toEqual(['💰 Token Billionaire · 🗄️ Cache Whisperer ·', '🌐 Polyglot · 🌙 3AM Committer']);
  });

  it('carries the indent and an open color over the break', () => {
    const lines = wrapRow('  \u001b[2mone two three four five\u001b[22m', 12);
    expect(lines.map(stripAnsi)).toEqual(['  one two', '  three four', '  five']);
    for (const l of lines) expect(l).toMatch(/\u001b\[2m.*\u001b\[(?:0|22)m$/);
  });

  it('never loops or cuts on a word longer than the line', () => {
    expect(wrapRow('a'.repeat(50), 20)).toEqual(['a'.repeat(50)]);
    expect(wrapRow(`${'a'.repeat(50)} b`, 20).join(' ')).toBe(`${'a'.repeat(50)} b`);
  });

  it('gives every line of a card its rail', () => {
    const card = railCard(['word '.repeat(40).trim()], false, 40).split('\n');
    expect(card.length).toBeGreaterThan(5);
    for (const l of card.slice(1, -1)) { expect(l.startsWith('│ ')).toBe(true); expect(l.length).toBeLessThanOrEqual(40); }
  });
});
