import { describe, it, expect } from 'vitest';
import { priceFor, costForUsage, hasKnownPrice, isUnlistedClaude, PRICES, PRICES_SNAPSHOT_DATE } from '../src/pricing.js';

describe('priceFor', () => {
  it('matches model ids by longest prefix', () => {
    expect(priceFor('claude-sonnet-4-6').input).toBe(3);
    expect(priceFor('claude-opus-4-8').output).toBe(25);
    expect(priceFor('claude-haiku-4-5-20251001').input).toBe(1);
  });
  it('prices Fable/Mythos 5 at 2x Opus (June-2026 rates)', () => {
    expect(priceFor('claude-fable-5')).toEqual({ input: 10, output: 50, cacheWrite: 12.5, cacheRead: 1 });
    expect(priceFor('claude-mythos-5')).toEqual(priceFor('claude-fable-5'));
    expect(priceFor('claude-opus-4-8')).toEqual({ input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 });
  });
  it('falls back to sonnet tier for unknown models', () => {
    expect(priceFor('mystery-model-9000')).toEqual(priceFor('claude-sonnet-4-6'));
  });
});

describe('costForUsage', () => {
  it('computes USD across all four buckets', () => {
    // sonnet: in 3, out 15, cacheWrite 3.75, cacheRead 0.30 per MTok
    const cost = costForUsage('claude-sonnet-4-6', {
      input: 1_000_000, output: 1_000_000, cacheWrite: 1_000_000, cacheRead: 1_000_000,
    });
    expect(cost).toBeCloseTo(3 + 15 + 3.75 + 0.3, 5);
  });
  it('is zero for zero usage', () => {
    expect(costForUsage('claude-opus-4-8', { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 })).toBe(0);
  });
});

describe('costForUsage cache-write tiers', () => {
  const u = { input: 100, output: 200, cacheWrite: 1000, cacheRead: 5000 };

  it('bills the 1h portion at 2x input and the rest at the table 5m rate', () => {
    // sonnet 4.x: in 3, out 15, cacheWrite(5m) 3.75, cacheRead 0.3; 1h = 3*2 = 6 per MTok
    // (100*3 + 200*15 + 400*3.75 + 600*6 + 5000*0.3) / 1e6 = 0.0099
    expect(costForUsage('claude-sonnet-4-6', u, { cacheWrite1h: 600 })).toBeCloseTo(0.0099, 12);
  });

  it('defaults to the 5m rate when no breakdown is passed (old logs)', () => {
    // (100*3 + 200*15 + 1000*3.75 + 5000*0.3) / 1e6 = 0.00855
    expect(costForUsage('claude-sonnet-4-6', u)).toBeCloseTo(0.00855, 12);
  });

  it('clamps cacheWrite1h to the cacheWrite total (defensive against bad logs)', () => {
    expect(costForUsage('claude-sonnet-4-6', u, { cacheWrite1h: 9999 })).toBeCloseTo(
      (100 * 3 + 200 * 15 + 1000 * 6 + 5000 * 0.3) / 1e6, 12,
    );
  });
});

describe('sonnet-5 launch pricing and provider-path normalization', () => {
  it('claude-sonnet-5 undercuts the 4.x row via the longer prefix', () => {
    expect(priceFor('claude-sonnet-5')).toEqual({ input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.2 });
    expect(priceFor('claude-sonnet-4-6').input).toBe(3);
  });

  it('prices gateway-style ids through the last path segment', () => {
    expect(priceFor('openrouter/moonshotai/kimi-k3').input).toBe(3);
    expect(priceFor('deepseek/deepseek-v4-flash').input).toBeCloseTo(0.09, 6);
    expect(hasKnownPrice('openrouter/moonshotai/kimi-k3')).toBe(true);
    expect(hasKnownPrice('groq/totally-unknown-model')).toBe(false);
  });
});

describe('market rows of 2026-12-31', () => {
  it.each([
    ['gemini-3-flash-preview', 0.5, 3],
    ['gemini-3.1-pro-preview', 2, 12],
    ['gemini-3-pro-preview', 2, 12],
    ['gemini-3.5-flash-lite', 0.3, 2.5],
    ['gemini-3.8-flash', 1.5, 7.5],
    ['gemini-4-carbon', 4, 20],
    ['moonshotai/kimi-k3', 3, 15],
    ['moonshotai/kimi-k3.1-pro', 2, 10],
    ['deepseek/deepseek-v4.1-flash-1214', 0.15, 0.6],
    ['deepseek/deepseek-v4-pro-0813', 0.66, 1.98],
    ['z-ai/glm-5.4', 1.4, 4.4],
    ['z-ai/glm-5.3-flash', 0.15, 0.5],
    ['z-ai/glm-4.7', 0.4, 1.75],
    ['qwen/qwen3.8-max-0902', 2, 6],
    ['x-ai/grok-4.7', 2, 6],
    ['x-ai/grok-4.20', 1.25, 2.5],
  ])('%s costs %d in and %d out', (model, input, output) => {
    expect(priceFor(model)).toMatchObject({ input, output });
  });

  it('no row reads cache above its input rate', () => {
    for (const [k, p] of Object.entries(PRICES)) expect(p.cacheRead, k).toBeLessThanOrEqual(p.input);
  });
});

describe('gemini pricing', () => {
  it('prices the flash/default tier via the generic gemini prefix', () => {
    const u = { input: 1000, output: 150, cacheWrite: 0, cacheRead: 500 };
    expect(costForUsage('gemini-unknown', u)).toBeCloseTo((1000 * 0.3 + 150 * 2.5 + 500 * 0.075) / 1e6, 12);
  });
  it('prices gemini-2.5-pro via the longer, more specific prefix', () => {
    const u = { input: 2000, output: 200, cacheWrite: 0, cacheRead: 0 };
    expect(costForUsage('gemini-2.5-pro', u)).toBeCloseTo((2000 * 1.25 + 200 * 10) / 1e6, 12);
  });
});

describe('models whose cache reads break the 0.1x rule', () => {
  it('prices Opus 5.5 on its own row, not the generic opus one', () => {
    expect(priceFor('claude-opus-5-5')).toEqual({ input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 });
    expect(priceFor('claude-opus-5-5[1m]').cacheRead).toBe(0.2);
    expect(priceFor('claude-opus-5').cacheRead).toBe(0.5);
    expect(priceFor('claude-opus-5[1m]').cacheRead).toBe(0.5);
  });
  it('prices Fable/Mythos 5.1 cache reads at 0.025x input; Fable 5 keeps 0.1x', () => {
    expect(priceFor('claude-fable-5-1')).toEqual({ input: 10, output: 50, cacheWrite: 12.5, cacheRead: 0.25 });
    expect(priceFor('claude-mythos-5-1')).toEqual(priceFor('claude-fable-5-1'));
    expect(priceFor('claude-fable-5').cacheRead).toBe(1);
  });
});

describe('Claude models of the 2026-12-31 snapshot', () => {
  it('gives each current model its own row', () => {
    expect(priceFor('claude-opus-5-6')).toEqual({ input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 });
    expect(priceFor('claude-fable-5-2')).toEqual({ input: 8, output: 40, cacheWrite: 10, cacheRead: 0.2 });
    expect(priceFor('claude-mythos-5-2')).toEqual(priceFor('claude-fable-5-2'));
    expect(priceFor('claude-sonnet-5-5').cacheRead).toBe(0.1);
    expect(priceFor('claude-sonnet-5-6').cacheRead).toBe(0.1);
    expect(priceFor('claude-opus-4-1-20250805').input).toBe(15);
    expect(priceFor('claude-opus-4-20250514').input).toBe(15);
    expect(priceFor('claude-opus-4-5-20251101').input).toBe(5);
  });

  it('bills Haiku 5.5 at the long-prompt rate above 100,000 input tokens', () => {
    const short = { input: 50_000, output: 1000, cacheWrite: 0, cacheRead: 50_000 };
    const long = { ...short, cacheRead: 50_001 };
    expect(costForUsage('claude-haiku-5-5', short, { singleRequest: true })).toBeCloseTo((50_000 * 0.1 + 1000 * 0.5 + 50_000 * 0.01) / 1e6, 12);
    expect(costForUsage('claude-haiku-5-5', long, { singleRequest: true })).toBeCloseTo((50_000 * 0.5 + 1000 * 2.5 + 50_001 * 0.05) / 1e6, 12);
    // a sum of many requests says nothing about the size of any one of them
    expect(costForUsage('claude-haiku-5-5', { input: 1_000_000, output: 0, cacheWrite: 0, cacheRead: 0 })).toBeCloseTo(0.1, 12);
  });

  it('knows which Claude models are priced by guess', () => {
    for (const m of ['claude-opus-5-7', 'claude-sonnet-6', 'claude-haiku-5-6-20270101']) {
      expect(isUnlistedClaude(m), m).toBe(true);
    }
    for (const m of ['claude-opus-5-6[1m]', 'claude-opus-5', 'claude-fable-5-2', 'claude-haiku-4-5-20251001',
      'claude-sonnet-5-20260601', 'gpt-6-astra', '<synthetic>', '']) {
      expect(isUnlistedClaude(m), m).toBe(false);
    }
  });
});

describe('OpenAI models seen in Codex sessions', () => {
  it('knows the current list rates', () => {
    expect(priceFor('gpt-6-astra')).toEqual({ input: 10, output: 50, cacheWrite: 12.5, cacheRead: 1 });
    expect(priceFor('gpt-6.3-astra')).toEqual({ input: 8, output: 40, cacheWrite: 10, cacheRead: 0.4 });
    expect(priceFor('gpt-6.2-astra')).toEqual(priceFor('gpt-6.3-astra'));
    expect(priceFor('gpt-6.2-sol')).toEqual({ input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 });
    expect(priceFor('gpt-6.1-terra').input).toBe(1);
    expect(priceFor('gpt-6-luna').cacheRead).toBeCloseTo(0.01, 10);
    expect(priceFor('gpt-5.6-sol').output).toBe(30);
    expect(priceFor('gpt-5.6-luna').cacheRead).toBeCloseTo(0.02, 10);
    expect(priceFor('gpt-5.5').output).toBe(30);
    expect(hasKnownPrice('gpt-5.1-codex-mini')).toBe(false);
  });
});

describe('PRICES_SNAPSHOT_DATE', () => {
  it('is a YYYY-MM-DD date string', () => {
    expect(PRICES_SNAPSHOT_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
