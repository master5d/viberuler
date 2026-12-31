import { describe, it, expect } from 'vitest';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { antigravityCollector, parseGeneration } from '../src/collectors/antigravity.js';
import { collectAll } from '../src/cli.js';
import { costForUsage } from '../src/pricing.js';
import { makeTmpDir } from './helpers/tmp.js';

const varint = (n: number): number[] => (n < 128 ? [n] : [(n % 128) + 128, ...varint(Math.floor(n / 128))]);
const int = (f: number, n: number): number[] => [...varint(f * 8), ...varint(n)];
const bytes = (f: number, b: number[]): number[] => [...varint(f * 8 + 2), ...varint(b.length), ...b];
const str = (f: number, s: string): number[] => bytes(f, [...new TextEncoder().encode(s)]);
/** Same layout as a real row: ChatModel(1) → usage(4), model name(19). */
const call = (id: string, model: string, input: number, thinking: number, reply: number, cached: number) =>
  Uint8Array.from(
    bytes(1, [
      ...bytes(4, [...int(1, 1528), ...int(2, input), ...int(3, thinking + reply), ...int(5, cached), ...int(6, 24), ...int(9, thinking), ...int(10, reply), ...str(11, id)]),
      ...str(19, model),
    ]),
  );

const sqliteName = 'node:sqlite';
const sqlite: any = await import(/* @vite-ignore */ sqliteName).catch(() => null);

async function rig(convs: Record<string, Uint8Array[]>) {
  const home = await makeTmpDir('agy-');
  const dir = join(home, '.gemini', 'antigravity-cli', 'conversations');
  await mkdir(dir, { recursive: true });
  for (const [name, rows] of Object.entries(convs)) {
    const db = new sqlite.DatabaseSync(join(dir, `${name}.db`));
    db.exec('CREATE TABLE gen_metadata (idx integer PRIMARY KEY, data blob, size integer)');
    rows.forEach((r, i) => db.prepare('INSERT INTO gen_metadata VALUES (?, ?, 0)').run(i, r));
    db.close();
  }
  return { dir, ctx: { home, scanDirs: [], env: {} } as any };
}

describe('parseGeneration', () => {
  it('reads usage without the model enum and without counting thinking twice', () => {
    expect(parseGeneration(call('a', 'gemini-4-hydrogen', 36497, 291, 492, 5_000_000_000))).toEqual({
      id: 'a', model: 'gemini-4-hydrogen',
      tokens: { input: 36497, output: 783, cacheWrite: 0, cacheRead: 5_000_000_000 },
    });
  });

  it('skips a call without usage and rejects bytes that are not a message', () => {
    expect(parseGeneration(Uint8Array.from(bytes(1, bytes(4, int(1, 1532)))))).toBeNull();
    expect(parseGeneration(Uint8Array.from([]))).toBeNull();
    expect(() => parseGeneration(Uint8Array.from([10, 200, 1, 3]))).toThrow();
  });
});

describe.skipIf(!sqlite)('antigravityCollector', () => {
  it('adds up all conversations, prices each call by its model, counts a copied call once', async () => {
    const { ctx } = await rig({
      one: [call('a', 'gemini-4-neon', 1000, 10, 20, 5000), call('b', 'gemini-4-helium', 100, 0, 5, 0)],
      fork: [call('a', 'gemini-4-neon', 1000, 10, 20, 5000)],
    });
    expect(await antigravityCollector.detect(ctx)).toBe(true);
    const r = await antigravityCollector.collect(ctx);
    expect(r.tokens).toEqual({ input: 1100, output: 35, cacheWrite: 0, cacheRead: 5000 });
    expect(r.costUsd).toBeCloseTo((1000 * 3 + 30 * 15 + 5000 * 0.15 + 100 * 1.5 + 5 * 7.5) / 1e6, 12);
    expect(costForUsage('gemini-4-helium', r.tokens!)).toBe(costForUsage('gemini-helium', r.tokens!));
    expect(r.warnings).toEqual([]);
    const { tokensByAgent } = await collectAll(ctx, () => {}, [antigravityCollector]);
    expect(tokensByAgent).toEqual({ Antigravity: 6135 });
  });

  it('says what it could not count', async () => {
    const { ctx, dir } = await rig({ one: [call('a', 'gemini-9-new', 10, 1, 1, 0), Uint8Array.from([255])] });
    await writeFile(join(dir, 'broken.db'), 'not a database');
    await writeFile(join(dir, 'old.pb'), 'x');
    const w = (await antigravityCollector.collect(ctx)).warnings!.join('\n');
    expect(w).toMatch(/1 old conversation/);
    expect(w).toMatch(/1 conversation\(s\) could not be read/);
    expect(w).toMatch(/1 model call/);
    expect(w).toMatch(/"gemini-9-new" is not in the price table/);
  });

  it('is absent on a rig without Antigravity', async () => {
    expect(await antigravityCollector.detect({ home: await makeTmpDir('agy-'), scanDirs: [], env: {} } as any)).toBe(false);
  });
});
