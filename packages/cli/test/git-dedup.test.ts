import { describe, it, expect, beforeEach } from 'vitest';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { gitCollector } from '../src/collectors/git.js';
import { makeTmpDir } from './helpers/tmp.js';

const EMAIL = 'vibe@test.local';
let root: string;

const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', `user.email=${EMAIL}`, '-c', 'user.name=t', '-c', 'commit.gpgsign=false', ...args], {
    cwd,
    stdio: ['ignore', 'pipe', 'ignore'],
  });

async function commit(repo: string, file: string, lines: number, subject: string): Promise<void> {
  await writeFile(join(repo, file), 'x\n'.repeat(lines));
  git(repo, 'add', file);
  git(repo, 'commit', '-q', '-m', subject);
}

async function newRepo(name: string): Promise<string> {
  const dir = join(root, name);
  await mkdir(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  return dir;
}

const collect = (...scanDirs: string[]) =>
  gitCollector.collect({ home: root, scanDirs: scanDirs.length ? scanDirs : [root], authorEmail: EMAIL } as any);

beforeEach(async () => {
  root = await makeTmpDir('vibe-dedup-');
});

describe('two copies of one repository', () => {
  it('count as one project and one set of commits', async () => {
    const a = await newRepo('a');
    await commit(a, 'one.ts', 10, 'feat: one');
    await commit(a, 'two.ts', 5, 'fix: two (#7)');
    const alone = await collect();
    git(root, 'clone', '-q', a, join(root, 'b'));
    const both = await collect();
    for (const k of ['projects', 'commits', 'featsShipped', 'prsMerged', 'locTotal', 'maxRepoLoc', 'busiestDayCount'] as const)
      expect(both[k], k).toBe(alone[k]);
    expect(both.projects).toBe(1);
    expect(both.locTotal).toBe(15);
    expect(both.featsShipped).toBe(1);
  });

  it('add the work that exists in one copy only, to the same project', async () => {
    const a = await newRepo('a');
    await commit(a, 'one.ts', 10, 'feat: one');
    const b = join(root, 'b');
    git(root, 'clone', '-q', a, b);
    await commit(a, 'a.ts', 3, 'feat: only in a');
    await commit(b, 'b.ts', 4, 'feat: only in b');
    const r = await collect();
    expect(r).toMatchObject({ projects: 1, commits: 3, featsShipped: 3, locTotal: 17, maxRepoLoc: 17 });
  });

  it('a shallow copy adds nothing, whatever the folder order', async () => {
    const a = await newRepo('m');
    await commit(a, 'one.ts', 10, 'feat: one');
    await commit(a, 'two.ts', 5, 'feat: two');
    for (const name of ['a-shallow', 'z-shallow'])
      git(root, 'clone', '-q', '--depth', '1', pathToFileURL(a).href, join(root, name));
    expect(await collect()).toMatchObject({ projects: 1, commits: 2, locTotal: 15 });
  });

  it.each([['a-deep', 'b-thin'], ['b-deep', 'a-thin']])('shallow copies %s and %s: one project, no tree credited', async (deep, thin) => {
    const origin = await makeTmpDir('vibe-origin-');
    git(origin, 'init', '-q', '-b', 'main');
    await commit(origin, 'one.ts', 100, 'feat: one');
    await commit(origin, 'two.ts', 5, 'feat: two');
    await commit(origin, 'three.ts', 3, 'feat: three');
    git(root, 'clone', '-q', '--depth', '2', pathToFileURL(origin).href, join(root, deep));
    git(root, 'clone', '-q', '--depth', '1', pathToFileURL(origin).href, join(root, thin));
    await commit(join(root, thin), 'new.ts', 2, 'feat: new');
    // two.ts is behind the cut of the deeper copy: missing, not wrong.
    expect(await collect()).toMatchObject({ projects: 1, commits: 3, locTotal: 5 });
  });

  it.each([['a', 'b'], ['b', 'a']])('damaged copy %s does not take the lines of healthy copy %s', async (bad, good) => {
    const g = await newRepo(good);
    await commit(g, 'one.ts', 10, 'feat: one');
    git(root, 'clone', '-q', '--no-hardlinks', g, join(root, bad));
    const blob = String(git(g, 'rev-parse', 'HEAD:one.ts')).trim();
    const objects = join(root, bad, '.git', 'objects');
    await rm(join(objects, blob.slice(0, 2), blob.slice(2)), { force: true });
    expect((await readdir(objects)).length).toBeGreaterThan(0);
    const r = await collect();
    expect(r.warnings).toHaveLength(1);
    expect(r).toMatchObject({ projects: 1, commits: 1, locTotal: 10 });
  });

  it('overlapping --scan-dir roots count a repo once', async () => {
    const a = await newRepo('work/a');
    await commit(a, 'one.ts', 10, 'feat: one');
    git(a, 'reset', '-q', '--hard', 'HEAD');
    await commit(a, 'two.ts', 1, 'feat: two');
    git(a, 'reset', '-q', '--hard', 'HEAD~1');
    const once = await collect(root);
    expect(once.historyRewrites).toBeGreaterThan(0);
    expect(await collect(root, join(root, 'work'))).toEqual(once);
  });
});

describe('different repositories', () => {
  it.each([['a-lib', 'b-mono'], ['b-lib', 'a-mono']])('%s absorbed by %s stays its own project', async (libName, monoName) => {
    const lib = await newRepo(libName);
    await commit(lib, 'lib.ts', 7, 'feat: lib');
    const mono = await newRepo(monoName);
    await commit(mono, 'app.ts', 9, 'feat: app');
    git(root, 'clone', '-q', mono, join(root, 'c-mono-before')); // needs --first-parent to match
    git(mono, 'fetch', '-q', lib, 'main');
    git(mono, 'merge', '-q', '--allow-unrelated-histories', '-m', 'absorb lib', 'FETCH_HEAD');
    // The monorepo holds both, whichever folder is read first.
    expect(await collect()).toMatchObject({ projects: 2, commits: 3, locTotal: 16, maxRepoLoc: 16 });
  });

  it('--since counts only the window, once', async () => {
    const a = await newRepo('a');
    process.env.GIT_COMMITTER_DATE = '2020-01-01T12:00:00Z';
    try { await commit(a, 'old.ts', 10, 'feat: old'); } finally { delete process.env.GIT_COMMITTER_DATE; }
    await commit(a, 'new.ts', 4, 'feat: new');
    git(root, 'clone', '-q', a, join(root, 'b'));
    const r = await gitCollector.collect({ home: root, scanDirs: [root], authorEmail: EMAIL, since: new Date('2021-01-01') } as any);
    expect(r).toMatchObject({ projects: 1, commits: 1, locTotal: 4 });
  });
});
