import type { TokenUsage } from './types.js';

export interface ModelPrice {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
  /** Rates for a single request whose whole input is larger than `above` tokens. */
  long?: ModelPrice & { above: number };
}

// USD per million tokens. Sources: public Anthropic/OpenAI pricing pages.
// SNAPSHOT POLICY: this table is a point-in-time snapshot (see PRICES_SNAPSHOT_DATE);
// refresh the numbers AND the date together, each release. Historical usage is priced
// at the snapshot rates — we do not track per-date price history (documented in METHODOLOGY).
// The cacheWrite column is the 5-MINUTE (1.25x input) rate; 1-hour writes bill at 2x input
// via CostOptions.cacheWrite1h.
// The Anthropic and OpenAI rows carry this date. The Gemini and open-weight rows were
// last read on MARKET_PRICES_SNAPSHOT_DATE.
export const PRICES_SNAPSHOT_DATE = '2026-12-31';
export const MARKET_PRICES_SNAPSHOT_DATE = '2026-12-31';

export interface CostOptions {
  /** Portion of u.cacheWrite written with a 1-hour TTL (Claude Code:
   *  usage.cache_creation.ephemeral_1h_input_tokens). Billed at 2x input. */
  cacheWrite1h?: number;
  /** `u` is one request, not a sum, so its size may select the long-prompt rate. */
  singleRequest?: boolean;
}

export const PRICES: Record<string, ModelPrice> = {
  // June-2026 Anthropic repricing: Opus 4.5 and later cost 5/25; Fable/Mythos 5
  // (Anthropic's top tier) bills at 2x Opus. Mythos shares Fable's rates.
  'claude-opus':   { input: 5,    output: 25, cacheWrite: 6.25,  cacheRead: 0.5 },
  'claude-sonnet': { input: 3,    output: 15, cacheWrite: 3.75,  cacheRead: 0.3 },
  'claude-haiku':  { input: 1,    output: 5,  cacheWrite: 1.25,  cacheRead: 0.1 },
  'claude-fable':  { input: 10,   output: 50, cacheWrite: 12.5,  cacheRead: 1 },
  'claude-mythos': { input: 10,   output: 50, cacheWrite: 12.5,  cacheRead: 1 },
  // Sonnet 5 launched below the 4.x price (2/10 vs 3/15) — the longer prefix
  // wins over the generic 'claude-sonnet' row above.
  // Opus 4 and 4.1 never got that cut.
  'claude-opus-4-2025': { input: 15, output: 75, cacheWrite: 18.75, cacheRead: 1.5 },
  'claude-opus-4-1':    { input: 15, output: 75, cacheWrite: 18.75, cacheRead: 1.5 },
  'claude-opus-5':   { input: 5,  output: 25, cacheWrite: 6.25, cacheRead: 0.5 },
  'claude-fable-5':  { input: 10, output: 50, cacheWrite: 12.5, cacheRead: 1 },
  'claude-mythos-5': { input: 10, output: 50, cacheWrite: 12.5, cacheRead: 1 },
  'claude-sonnet-5': { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.2 },
  // Models whose cache reads break the 0.1x rule (Anthropic pricing page,
  // 2026-12-31): Opus and Sonnet 5.5/5.6 read at 0.05x input, Fable/Mythos 5.1/5.2
  // at 0.025x. Cache reads are most of a heavy rig's tokens, so the generic
  // 'claude-opus' / 'claude-fable' rows overstated these two several times over.
  'claude-opus-5-5':   { input: 4,  output: 20, cacheWrite: 5,    cacheRead: 0.2 },
  'claude-fable-5-1':  { input: 10, output: 50, cacheWrite: 12.5, cacheRead: 0.25 },
  'claude-mythos-5-1': { input: 10, output: 50, cacheWrite: 12.5, cacheRead: 0.25 },
  'claude-opus-5-6':   { input: 4,  output: 20, cacheWrite: 5,    cacheRead: 0.2 },
  'claude-sonnet-5-5': { input: 2,  output: 10, cacheWrite: 2.5,  cacheRead: 0.1 },
  'claude-sonnet-5-6': { input: 2,  output: 10, cacheWrite: 2.5,  cacheRead: 0.1 },
  'claude-fable-5-2':  { input: 8,  output: 40, cacheWrite: 10,   cacheRead: 0.2 },
  'claude-mythos-5-2': { input: 8,  output: 40, cacheWrite: 10,   cacheRead: 0.2 },
  // Haiku 5.5 is the one Claude model with a dearer rate for long prompts.
  'claude-haiku-5-5':  {
    input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01,
    long: { above: 100_000, input: 0.5, output: 2.5, cacheWrite: 0.625, cacheRead: 0.05 },
  },
  // OpenAI standard-tier list rates (developers.openai.com pricing, 2026-12-31). The Codex
  // collector prices each session by the model named in its turn_context; a model
  // missing here falls back to 'codex-default' (the gpt-5 rate) and says so.
  // Requests above 272,000 input tokens cost more; the Codex collector sums a whole
  // session and cannot see single requests, so it stays on the short rate.
  // cacheWrite is the 30-minute rate, or = input where none is published.
  'codex-default': { input: 1.25, output: 10, cacheWrite: 1.25,  cacheRead: 0.125 },
  'gpt-6.3-astra': { input: 8,    output: 40, cacheWrite: 10,    cacheRead: 0.4 },
  'gpt-6.2-astra': { input: 8,    output: 40, cacheWrite: 10,    cacheRead: 0.4 },
  'gpt-6-astra':   { input: 10,   output: 50, cacheWrite: 12.5,  cacheRead: 1 },
  'gpt-6.2-sol':   { input: 2,    output: 10, cacheWrite: 2.5,   cacheRead: 0.1 },
  'gpt-6.1-sol':   { input: 2,    output: 10, cacheWrite: 2.5,   cacheRead: 0.1 },
  'gpt-6-sol':     { input: 2,    output: 10, cacheWrite: 2.5,   cacheRead: 0.2 },
  'gpt-6.1-terra': { input: 1,    output: 5,  cacheWrite: 1.25,  cacheRead: 0.05 },
  'gpt-6-luna':    { input: 0.1,  output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 },
  'gpt-5.6-sol':   { input: 5,    output: 30, cacheWrite: 6.25,  cacheRead: 0.5 },
  'gpt-5.6-terra': { input: 2,    output: 12, cacheWrite: 2.5,   cacheRead: 0.2 },
  'gpt-5.6-luna':  { input: 0.2,  output: 1.2, cacheWrite: 0.25, cacheRead: 0.02 },
  'gpt-5.5':       { input: 5,    output: 30, cacheWrite: 5,     cacheRead: 0.5 },
  'gpt-5.3-codex': { input: 1.75, output: 14, cacheWrite: 1.75,  cacheRead: 0.175 },
  // Google standard-tier list rates (ai.google.dev pricing, 2026-12-31). 3.6 and 3.8
  // Flash double on 2027-01-01; the rows hold the rate from that day on. 3.5 and
  // 3.7 Flash and 4 Argon are not on that page: catalog rate. 3.1 Pro costs more
  // above 200,000 input tokens; we bill the short rate.
  'gemini-4-carbon': { input: 4, output: 20, cacheWrite: 4, cacheRead: 0.2 },
  'gemini-4-argon': { input: 4, output: 20, cacheWrite: 4, cacheRead: 0.2 },
  'gemini-4-neon': { input: 3, output: 15, cacheWrite: 3, cacheRead: 0.15 },
  'gemini-4-hydrogen': { input: 1.5, output: 7.5, cacheWrite: 1.5, cacheRead: 0.075 },
  'gemini-4-helium': { input: 1.5, output: 7.5, cacheWrite: 1.5, cacheRead: 0.075 }, // Antigravity's name for it
  'gemini-helium': { input: 1.5, output: 7.5, cacheWrite: 1.5, cacheRead: 0.075 },
  'gemini-3.8-flash': { input: 1.5, output: 7.5, cacheWrite: 1.5, cacheRead: 0.15 },
  'gemini-3.7-flash': { input: 0.75, output: 3.75, cacheWrite: 0.75, cacheRead: 0.075 },
  'gemini-3.6-flash': { input: 1.5, output: 7.5, cacheWrite: 1.5, cacheRead: 0.15 },
  'gemini-3.5-flash': { input: 1.5, output: 9, cacheWrite: 1.5, cacheRead: 0.15 },
  'gemini-3.5-flash-lite': { input: 0.3, output: 2.5, cacheWrite: 0.3, cacheRead: 0.03 },
  'gemini-3.1-pro': { input: 2, output: 12, cacheWrite: 2, cacheRead: 0.2 },
  'gemini-3-pro': { input: 2, output: 12, cacheWrite: 2, cacheRead: 0.2 }, // retired; same tier as 3.1 Pro
  'gemini-3.1-flash-lite': { input: 0.25, output: 1.5, cacheWrite: 0.25, cacheRead: 0.025 },
  'gemini-3-flash': { input: 0.5, output: 3, cacheWrite: 0.5, cacheRead: 0.05 },
  'gemini-2.5-flash-lite': { input: 0.1, output: 0.4, cacheWrite: 0.1, cacheRead: 0.01 },
  // Not listed by Google any more; last read on 2026-09-27.
  'gemini-2.5-pro': { input: 1.25, output: 10, cacheWrite: 1.25, cacheRead: 0.31 },
  'gemini': { input: 0.3, output: 2.5, cacheWrite: 0.3, cacheRead: 0.075 },
  // Open-weight and market models a self-hosted gateway (LiteLLM collector) is likely
  // to route: the rate of the model's OWN maker in the OpenRouter catalog. The
  // catalog's headline number is a passing cheapest host (Kimi K3: 0.19 in, 15.9 out).
  // Models their maker does not serve there (Llama, DeepSeek V4 Flash, GLM 4) use the
  // headline. DeepSeek and MiniMax M3.1 Flash charge double at peak hours: base rate
  // here. cacheWrite = input, and cacheRead = input, where none is published.
  'kimi-k3': { input: 3, output: 15, cacheWrite: 3, cacheRead: 0.3 },
  'kimi-k3.1-pro': { input: 2, output: 10, cacheWrite: 2, cacheRead: 0.2 },
  'kimi-k3.2-flash': { input: 0.3, output: 1.2, cacheWrite: 0.3, cacheRead: 0.006 },
  'kimi-k2': { input: 0.95, output: 4, cacheWrite: 0.95, cacheRead: 0.16 },
  'kimi-k2.7-code': { input: 0.95, output: 4, cacheWrite: 0.95, cacheRead: 0.19 },
  'deepseek-v4-pro': { input: 0.66, output: 1.98, cacheWrite: 0.66, cacheRead: 0.022 },
  'deepseek-v4-flash': { input: 0.09, output: 0.18, cacheWrite: 0.09, cacheRead: 0.018 },
  'deepseek': { input: 0.15, output: 0.6, cacheWrite: 0.15, cacheRead: 0.003 },
  'glm': { input: 1.4, output: 4.4, cacheWrite: 1.4, cacheRead: 0.26 },
  'glm-5.3-flash': { input: 0.15, output: 0.5, cacheWrite: 0.15, cacheRead: 0.03 },
  'glm-5.3-flashx': { input: 0.37, output: 1.25, cacheWrite: 0.37, cacheRead: 0.075 },
  'glm-4': { input: 0.4, output: 1.75, cacheWrite: 0.4, cacheRead: 0.08 },
  'qwen4-max': { input: 1.5, output: 4.5, cacheWrite: 1.875, cacheRead: 0.075 },
  'qwen4-35b': { input: 0.06, output: 0.36, cacheWrite: 0.075, cacheRead: 0.003 },
  'qwen3.8-max': { input: 2, output: 6, cacheWrite: 2.5, cacheRead: 0.25 },
  'qwen3.8-max-prime': { input: 4, output: 12, cacheWrite: 4, cacheRead: 0.5 },
  'qwen3.8-flash': { input: 0.15, output: 0.47, cacheWrite: 0.2, cacheRead: 0.016 },
  'qwen': { input: 0.32, output: 1.28, cacheWrite: 0.4, cacheRead: 0.064 },
  'llama-4': { input: 0.35, output: 1, cacheWrite: 0.35, cacheRead: 0.17 },
  'llama-4-scout': { input: 0.1, output: 0.3, cacheWrite: 0.1, cacheRead: 0.1 },
  'minimax-m4': { input: 0.8, output: 3.1, cacheWrite: 0.8, cacheRead: 0.05 },
  'minimax-m3.1-flash': { input: 0.075, output: 0.3, cacheWrite: 0.075, cacheRead: 0.0075 },
  'minimax-m3': { input: 0.3, output: 1.2, cacheWrite: 0.3, cacheRead: 0.06 },
  'grok': { input: 2, output: 6, cacheWrite: 2, cacheRead: 0.5 },
  'grok-4.5': { input: 2, output: 6, cacheWrite: 2, cacheRead: 0.3 },
  'grok-4.3': { input: 1.25, output: 2.5, cacheWrite: 1.25, cacheRead: 0.2 },
  'grok-4.2': { input: 1.25, output: 2.5, cacheWrite: 1.25, cacheRead: 0.2 },
};

const FALLBACK = PRICES['claude-sonnet']!;

/**
 * Gateway logs name models with provider path prefixes —
 * "openrouter/moonshotai/kimi-k3", "deepseek/deepseek-v4-flash" — while the
 * price table keys bare model families. Matching happens on the last path
 * segment so both spellings price identically.
 */
export function normalizeModel(model: string): string {
  const seg = model.split('/').pop() ?? model;
  return seg.toLowerCase();
}

function bestPrefixMatch(model: string): ModelPrice | undefined {
  const m = normalizeModel(model);
  let best: ModelPrice | undefined;
  let bestLen = -1;
  for (const [prefix, price] of Object.entries(PRICES)) {
    if (m.startsWith(prefix) && prefix.length > bestLen) {
      best = price;
      bestLen = prefix.length;
    }
  }
  return best;
}

/** True for a Gemini model the table does not list: only the cheap generic row matches it. */
export function isGenericGemini(model: string): boolean {
  return bestPrefixMatch(model) === PRICES.gemini;
}

/** True when the table actually knows this model (no sonnet fallback involved). */
export function hasKnownPrice(model: string): boolean {
  return bestPrefixMatch(model) !== undefined;
}

/**
 * True for a Claude model newer than the table: it still gets a price, from the
 * nearest older row, but that price is a guess and the scan has to say so.
 */
export function isUnlistedClaude(model: string): boolean {
  const m = /^claude-([a-z]+)-(\d{1,2})(?!\d)(?:-(\d{1,2})(?!\d))?/.exec(normalizeModel(model));
  if (!m || Number(m[2]) < 5) return false;
  return !(`claude-${m[1]}-${m[2]}${m[3] ? `-${m[3]}` : ''}` in PRICES);
}

export function priceFor(model: string): ModelPrice {
  return bestPrefixMatch(model) ?? FALLBACK;
}

export function costForUsage(model: string, u: TokenUsage, opts: CostOptions = {}): number {
  const row = priceFor(model);
  const p = opts.singleRequest && row.long && u.input + u.cacheWrite + u.cacheRead > row.long.above ? row.long : row;
  const oneHour = Math.min(Math.max(opts.cacheWrite1h ?? 0, 0), u.cacheWrite);
  const fiveMin = u.cacheWrite - oneHour;
  return (
    (u.input * p.input +
      u.output * p.output +
      fiveMin * p.cacheWrite +
      oneHour * p.input * 2 +
      u.cacheRead * p.cacheRead) /
    1_000_000
  );
}
