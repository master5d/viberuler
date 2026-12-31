import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Collector, TokenUsage } from '../types.js';
import { costForUsage, hasKnownPrice, isGenericGemini } from '../pricing.js';
import { resolveRoots, type RootSpec } from '../roots.js';

/** Fields of one protobuf message: numbers for varints, bytes for nested data. */
function fields(buf: Uint8Array): Map<number, number | Uint8Array> {
  const out = new Map<number, number | Uint8Array>();
  let i = 0;
  const varint = (): number => {
    let value = 0;
    for (let shift = 1; ; shift *= 128) {
      const byte = buf[i++];
      if (byte === undefined || shift > 2 ** 63) throw new Error('bad varint');
      value += (byte & 127) * shift;
      if (byte < 128) return value;
    }
  };
  while (i < buf.length) {
    const tag = varint();
    const field = Math.floor(tag / 8);
    const wire = tag % 8;
    if (wire === 0) {
      out.set(field, varint());
      continue;
    }
    const size = wire === 2 ? varint() : wire === 1 ? 8 : wire === 5 ? 4 : -1;
    if (size < 0 || i + size > buf.length) throw new Error('bad field');
    // The first one wins: a repeated field is never the usage we look for.
    if (!out.has(field)) out.set(field, buf.subarray(i, i + size));
    i += size;
  }
  return out;
}

export interface Generation {
  /** Id of the response, '' when there is none. */
  id: string;
  model: string;
  tokens: TokenUsage;
}

/**
 * One `gen_metadata.data` blob = one model call. The format has no public schema;
 * the numbers below were checked on 12,738 real calls: output (3) is always
 * thinking (9) + response (10), and the next call's cache read (5) equals this
 * call's input (2) + cache read (5), so the two do not overlap.
 * Returns null for a call without usage, throws on bytes that are not a message.
 */
export function parseGeneration(data: Uint8Array): Generation | null {
  const text = (v: unknown): string => (v instanceof Uint8Array ? new TextDecoder().decode(v) : '');
  const chat = fields(data).get(1);
  if (!(chat instanceof Uint8Array)) return null;
  const call = fields(chat);
  const raw = call.get(4);
  if (!(raw instanceof Uint8Array)) return null;
  const usage = fields(raw);
  const num = (f: number): number => {
    const v = usage.get(f);
    return typeof v === 'number' && Number.isSafeInteger(v) ? v : 0;
  };
  const tokens = { input: num(2), output: num(3), cacheWrite: num(4), cacheRead: num(5) };
  if (tokens.input + tokens.output + tokens.cacheWrite + tokens.cacheRead === 0) return null;
  return { id: text(usage.get(11)), model: text(call.get(19)), tokens };
}

const CONVERSATIONS: RootSpec = {
  under: ['.gemini', 'antigravity-cli', 'conversations'],
  env: 'GEMINI_DATA_DIR',
  envUnder: ['antigravity-cli', 'conversations'],
};

export const antigravityCollector: Collector = {
  id: 'antigravity',
  async detect(ctx) {
    return (await resolveRoots(ctx, CONVERSATIONS)).length > 0;
  },
  async collect(ctx) {
    const files: string[] = [];
    let legacy = 0;
    for (const root of await resolveRoots(ctx, CONVERSATIONS)) {
      for (const name of await readdir(root).catch(() => [])) {
        if (name.endsWith('.db')) files.push(join(root, name));
        else if (name.endsWith('.pb')) legacy++;
      }
    }
    const warnings: string[] = [];
    if (legacy > 0) warnings.push(`antigravity: ${legacy} old conversation(s) in an unreadable format, not counted`);
    if (files.length === 0) return { warnings };

    const modName = 'node:sqlite'; // non-literal specifier: don't let tsup/tsc resolve a 22.5+ builtin
    let sqlite: { DatabaseSync: new (p: string, o: object) => any };
    try {
      sqlite = await import(modName);
    } catch {
      return { warnings: [...warnings, 'antigravity: conversations found but not counted (needs Node 22.5+)'] };
    }

    const tokens: TokenUsage = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 };
    let costUsd = 0;
    let badFiles = 0;
    let badCalls = 0;
    const seen = new Set<string>();
    const unpriced = new Map<string, number>();
    for (const file of files) {
      let db: any;
      try {
        db = new sqlite.DatabaseSync(file, { readOnly: true });
        for (const { data } of db.prepare('SELECT data FROM gen_metadata').iterate()) {
          let g: Generation | null;
          try {
            g = parseGeneration(data);
          } catch {
            badCalls++;
            continue;
          }
          if (!g || (g.id && seen.has(g.id))) continue;
          if (g.id) seen.add(g.id);
          tokens.input += g.tokens.input;
          tokens.output += g.tokens.output;
          tokens.cacheWrite += g.tokens.cacheWrite;
          tokens.cacheRead += g.tokens.cacheRead;
          costUsd += costForUsage(g.model, g.tokens, { singleRequest: true });
          if (!hasKnownPrice(g.model) || isGenericGemini(g.model)) {
            const n = g.tokens.input + g.tokens.output + g.tokens.cacheWrite + g.tokens.cacheRead;
            unpriced.set(g.model, (unpriced.get(g.model) ?? 0) + n);
          }
        }
      } catch {
        badFiles++; // locked, damaged, or a newer layout
      } finally {
        try { db?.close(); } catch { /* already closed */ }
      }
    }
    if (badFiles > 0) warnings.push(`antigravity: ${badFiles} conversation(s) could not be read, not counted`);
    if (badCalls > 0) warnings.push(`antigravity: ${badCalls} model call(s) in an unknown format, not counted`);
    for (const [model, n] of unpriced) {
      warnings.push(`antigravity: model "${model || 'unnamed'}" is not in the price table — ${n.toLocaleString('en-US')} tokens priced at a fallback rate`);
    }
    if (tokens.input + tokens.output + tokens.cacheWrite + tokens.cacheRead === 0) return { warnings };
    return { tokens, costUsd, sources: ['antigravity'], warnings };
  },
};
