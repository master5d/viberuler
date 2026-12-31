import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Collector, TokenUsage } from '../types.js';
import { costForUsage, isUnlistedClaude } from '../pricing.js';
import { resolveRoots, type RootSpec } from '../roots.js';

export function parseClaudeJsonl(
  content: string,
  seen: Set<string>,
  since?: Date,
  until?: Date,
  unlisted: Map<string, number> = new Map(),
): { tokens: TokenUsage; costUsd: number; skipped: number } {
  const tokens: TokenUsage = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 };
  let costUsd = 0;
  let skipped = 0;

  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let obj: any;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      skipped++;
      continue;
    }
    const usage = obj?.message?.usage;
    if (obj?.type !== 'assistant' || !usage) continue;
    if (since && obj.timestamp && Date.parse(obj.timestamp) < since.getTime()) continue;
    if (until && obj.timestamp && Date.parse(obj.timestamp) >= until.getTime()) continue;

    const key = `${obj.message.id ?? 'nomsg'}:${obj.requestId ?? 'noreq'}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const u: TokenUsage = {
      input: usage.input_tokens ?? 0,
      output: usage.output_tokens ?? 0,
      cacheWrite: usage.cache_creation_input_tokens ?? 0,
      cacheRead: usage.cache_read_input_tokens ?? 0,
    };
    tokens.input += u.input;
    tokens.output += u.output;
    tokens.cacheWrite += u.cacheWrite;
    tokens.cacheRead += u.cacheRead;
    const cacheWrite1h = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    const model: string = obj.message.model ?? '';
    if (isUnlistedClaude(model)) {
      unlisted.set(model, (unlisted.get(model) ?? 0) + u.input + u.output + u.cacheWrite + u.cacheRead);
    }
    costUsd += costForUsage(model, u, { cacheWrite1h, singleRequest: true });
  }
  return { tokens, costUsd, skipped };
}

export async function* walkJsonl(dir: string): AsyncGenerator<string> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) yield* walkJsonl(p);
    else if (e.isFile() && e.name.endsWith('.jsonl')) yield p;
  }
}

// CLAUDE_CONFIG_DIR points at the .claude dir itself, so its sub-path is just
// 'projects'. Every known agent home is searched, not only the OS one.
export const PROJECTS: RootSpec = {
  under: ['.claude', 'projects'],
  env: 'CLAUDE_CONFIG_DIR',
  envUnder: ['projects'],
};

export const claudeCodeCollector: Collector = {
  id: 'claude-code',
  async detect(ctx) {
    return (await resolveRoots(ctx, PROJECTS)).length > 0;
  },
  async collect(ctx) {
    // `seen` spans every root on purpose: mounting the same transcripts twice
    // (a repeated --agent-home, a junction) must not double-count them.
    const seen = new Set<string>();
    const tokens: TokenUsage = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 };
    let costUsd = 0;
    let skipped = 0;
    const unlisted = new Map<string, number>();

    for (const root of await resolveRoots(ctx, PROJECTS)) {
      for await (const file of walkJsonl(root)) {
        try {
          const r = parseClaudeJsonl(await readFile(file, 'utf8'), seen, ctx.since, ctx.until, unlisted);
          tokens.input += r.tokens.input;
          tokens.output += r.tokens.output;
          tokens.cacheWrite += r.tokens.cacheWrite;
          tokens.cacheRead += r.tokens.cacheRead;
          costUsd += r.costUsd;
          skipped += r.skipped;
        } catch {
          skipped++;
        }
      }
    }
    const warnings = skipped > 0 ? [`claude-code: skipped ${skipped} malformed line(s)`] : [];
    for (const [model, n] of unlisted) {
      warnings.push(
        `claude-code: model "${model}" is not in the price table — ${n.toLocaleString('en-US')} tokens priced at the nearest older rate`,
      );
    }
    return { tokens, costUsd, sources: ['claude-code'], warnings };
  },
};
