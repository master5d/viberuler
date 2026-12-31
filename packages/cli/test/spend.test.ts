import { describe, it, expect, vi } from 'vitest';
import { statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runAudit } from '../src/audit.js';
import { renderAudit } from '../src/render-audit.js';
import { createProjectResolver } from '../src/project.js';
import { CommitReader } from '../src/commit-type.js';
import { makeTmpDir } from './helpers/tmp.js';

vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>();
  return { ...fs, statSync: vi.fn(fs.statSync) };
});

let n = 0;
const at = (min: number) => new Date(Date.UTC(2026, 5, 1, 0, min)).toISOString();
const base = (min: number, o: { cwd?: string; session?: string; agent?: string }) => ({
  timestamp: at(min), cwd: o.cwd ?? '/gone/app', sessionId: o.session ?? 's1',
  isSidechain: o.agent !== undefined, agentId: o.agent,
});
type Opts = { cwd?: string; session?: string; agent?: string };
/** One paid turn: 1M output tokens. */
const turn = (min: number, o: Opts = {}, content?: unknown[]) =>
  JSON.stringify({
    ...base(min, o), type: 'assistant', requestId: `r${++n}`,
    message: { id: `m${n}`, model: 'claude-sonnet-4-5', usage: { input_tokens: 0, output_tokens: 1_000_000 }, content },
  });
/** A shell call and its result, no usage of its own. */
const shell = (min: number, command: string, output: string, o: Opts & { failed?: boolean } = {}) => {
  const id = `t${++n}`;
  return [
    JSON.stringify({ ...base(min, o), type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } }),
    JSON.stringify({ ...base(min, o), type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: output, is_error: o.failed }] } }),
  ].join('\n');
};
const commit = (min: number, subject: string, o: Opts = {}) =>
  shell(min, 'git commit -F msg.txt', `[main ${(0xa000000 + ++n).toString(16)}] ${subject}\n 1 file changed`, o);

async function audit(files: string[][], opts: { since?: Date; until?: Date; home?: string } = {}) {
  const home = opts.home ?? (await makeTmpDir('spend-'));
  const dir = join(home, '.claude', 'projects', 'p');
  await mkdir(dir, { recursive: true });
  for (const [i, lines] of files.entries()) await writeFile(join(dir, `${i}.jsonl`), lines.join('\n'));
  const r = await runAudit({ home, scanDirs: [], env: {}, since: opts.since, until: opts.until } as any);
  const s = r.spend!;
  const sum = (rows: { costUsd: number }[]) => rows.reduce((a, x) => a + x.costUsd, 0);
  // Both tables always add up to the total: checked in every test.
  expect(sum(s.projects)).toBeCloseTo(r.costUsd, 6);
  expect(sum([...s.kinds, ...Object.values(s.unattributed)])).toBeCloseTo(r.costUsd, 6);
  const m = (rows: { name: string; tokens: number }[]) => Object.fromEntries(rows.map((x) => [x.name, x.tokens / 1e6]));
  return {
    r, projects: m(s.projects), kinds: m(s.kinds),
    none: s.unattributed.noCommit.tokens / 1e6,
    tail: s.unattributed.afterLastCommit.tokens / 1e6,
    untyped: s.unattributed.untypedCommit.tokens / 1e6,
  };
}

describe('spend by kind of work', () => {
  it('gives spend to the next commit and leaves the rest unattributed', async () => {
    const a = await audit([
      [turn(1), turn(2), commit(3, 'feat(cli): x'), turn(4), commit(5, 'fix!: y'), turn(6)],
      [turn(1, { session: 's2' })],
    ]);
    expect(a.kinds).toEqual({ feat: 2, fix: 1 });
    expect([a.tail, a.none, a.untyped]).toEqual([1, 1, 0]);
  });

  it('does not hand the spend of an untyped or invisible commit to a later one', async () => {
    const a = await audit([[
      turn(1), commit(2, 'Merge branch x'),
      turn(3), commit(4, 'video: cut'),
      turn(5), shell(6, 'git commit -q -F msg.txt', ''),
      turn(7), commit(8, 'feat: z'),
    ]]);
    expect(a.kinds).toEqual({ feat: 1 });
    expect(a.untyped).toBe(3);
  });

  it('reads the subject of a quiet commit from the command', async () => {
    const a = await audit([[
      turn(1), shell(2, 'git -C "/a b" -c user.name=x commit -qm "docs: a"', ''),
      turn(3), shell(4, `git commit -q -m "$(cat <<'EOF'\ntest(x): b\n\nbody\nEOF\n)"`, ''),
      turn(5), shell(6, "git commit -q -m @'\nperf: c\n'@", ''),
    ]]);
    expect(a.kinds).toEqual({ docs: 1, test: 1, perf: 1 });
  });

  it('finds the subject of a quiet -F commit: heredoc, editor tool, or the log after it', async () => {
    const write = JSON.stringify({
      ...base(5, {}), type: 'assistant',
      message: { content: [{ type: 'tool_use', id: 'w1', name: 'Write', input: { file_path: 'C:\\tmp\\b.txt', content: 'fix: b\n' } }] },
    });
    const a = await audit([[
      turn(1), shell(2, `cat > "$S/a.txt" <<'EOF'\nfeat: a\n\ntext says git commit here\nEOF\ngit commit -q -F "$S/a.txt"`, ''),
      turn(4), write, shell(6, 'git commit -qF "$S/b.txt"', ''),
      turn(7), shell(8, 'git commit -q -F c.txt && git log --oneline -2', '1a2b3c4 (HEAD -> main) docs: c\n1a2b3c3 feat: older'),
      turn(9), shell(10, "git commit -q -F - <<'EOF'\ntest: d\nEOF", ''),
    ]]);
    expect(a.kinds).toEqual({ feat: 1, fix: 1, docs: 1, test: 1 });
  });

  it('never reuses a message file, nor trusts a log printed before the commit', async () => {
    const a = await audit([[
      turn(1), shell(2, "cat > m.txt <<'EOF'\nfeat: a\nEOF", ''), shell(3, 'git commit -q -F m.txt', ''),
      turn(4), shell(5, 'git commit -q -F m.txt', ''),
      turn(6), shell(7, "cat > m.txt <<'EOF'\nfeat: a\nEOF", ''), shell(8, 'python gen.py > m.txt', ''),
      shell(9, 'git commit -q -F m.txt', ''),
      turn(10), shell(11, 'git log --oneline -1; git commit -q -F x.txt; git log --oneline -1', '1a2b3c3 feat: older\n1a2b3c4 docs: new'),
    ]]);
    expect(a.kinds).toEqual({ feat: 1 });
    expect(a.untyped).toBe(3);
  });

  it('does not take text about commits for a commit', async () => {
    const a = await audit([[
      turn(1),
      shell(2, 'grep -rn "git commit" src', 'src/a.ts:1'),
      shell(3, "cat > brief.md <<'E'\nnever run\ngit commit -m 'feat: x'\nE", ''),
      shell(4, 'git commit -q -m "fix(cli): real\n\nwhy: git commit was wrong"', ''),
    ]]);
    expect(a.kinds).toEqual({ fix: 1 });
  });

  it('ignores failed commits, empty commits and commands that only mention one', async () => {
    const a = await audit([[
      turn(1),
      shell(2, 'git commit -m "feat: a"', 'hook failed', { failed: true }),
      shell(3, 'git commit -m "feat: a" | cat', 'nothing to commit, working tree clean'),
      shell(4, 'git log --grep commit', '[main 1a2b3c4] feat: quoted'),
      shell(5, 'git commit-graph write', ''),
      commit(6, 'fix: real'),
    ]]);
    expect(a.kinds).toEqual({ fix: 1 });
  });

  it('refuses a label when one command made commits of two types', async () => {
    const out = '[main 1a2b3c4] feat: a\n[main 1a2b3c5] docs: b';
    const a = await audit([[turn(1), shell(2, 'git commit -F a && git commit -F b', out)]]);
    expect(a.untyped).toBe(1);
  });

  it('labels a subagent by its own next commit, then by the session', async () => {
    const a = await audit([
      [turn(1), commit(10, 'feat: main')],
      [turn(2, { agent: 'a' })],
      [turn(2, { agent: 'b' }), commit(4, 'test: own', { agent: 'b' })],
    ]);
    expect(a.kinds).toEqual({ feat: 2, test: 1 });
  });

  it('counts only spend inside the window but still sees the commit after it', async () => {
    const a = await audit([[turn(1), turn(5), commit(20, 'feat: x')]], {
      since: new Date(at(3)), until: new Date(at(10)),
    });
    expect(a.kinds).toEqual({ feat: 1 });
  });
});

describe('spend ledger details', () => {
  it('falls back to a parallel subagent, orders commits by time, reads block-shaped results', async () => {
    const a = await audit([
      [turn(1)],
      [commit(8, 'fix: late', { agent: 'b' }), commit(4, 'test: early', { agent: 'b' })],
    ]);
    expect(a.kinds).toEqual({ test: 1 });
    const id = 'blocks';
    const b = await audit([[
      turn(1),
      JSON.stringify({ ...base(2, {}), type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command: 'git commit -F x' } }] } }),
      JSON.stringify({ ...base(2, {}), type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: [{ type: 'text', text: '[main 1a2b3c4] perf: x' }] }] } }),
    ]]);
    expect(b.kinds).toEqual({ perf: 1 });
  });

  it('books all four token kinds', async () => {
    const usage = { input_tokens: 1, output_tokens: 2, cache_creation_input_tokens: 4, cache_read_input_tokens: 8 };
    const a = await audit([[JSON.stringify({ ...base(1, {}), type: 'assistant', requestId: 'q', message: { id: 'q', model: 'claude-sonnet-4-5', usage } })]]);
    expect(a.r.spend!.projects[0]!.tokens).toBe(15);
  });

  it('keeps the usage of a file with malformed records', async () => {
    const a = await audit([['null', '7', JSON.stringify({ ...base(1, {}), message: { content: [null, 5, { type: 'tool_use', input: null }] } }), turn(2)]]);
    expect(a.none).toBe(1);
  });
});

describe('spend by project', () => {
  it('joins subfolders and worktrees to their repository, live or removed', async () => {
    const root = await makeTmpDir('spend-');
    const app = join(root, 'app');
    const tree = join(root, 'elsewhere', 'wt');
    await mkdir(join(app, '.git', 'worktrees', 'wt'), { recursive: true });
    await mkdir(join(app, 'src'), { recursive: true });
    await mkdir(tree, { recursive: true });
    await writeFile(join(tree, '.git'), `gitdir: ${join(app, '.git', 'worktrees', 'wt')}\n`);
    const a = await audit([[
      turn(1, { cwd: app }), turn(2, { cwd: join(app, 'src') }), turn(3, { cwd: tree }),
      turn(4, { cwd: join(app, '.worktrees', 'removed', 'src') }),
      turn(5, { cwd: join(app, '.claude', 'worktrees', 'removed') }),
    ]]);
    expect(a.projects).toEqual({ app: 5 });
    expect(a.r.time!.projects.map((p) => p.name)).toEqual(['app']);
    expect(JSON.stringify(a.r)).not.toContain('elsewhere'); // names only, no paths
  });

  it('keeps the name of a folder that is gone instead of naming its parent', async () => {
    const root = await makeTmpDir('spend-');
    await mkdir(join(root, '.git'));
    const a = await audit([[turn(1, { cwd: join(root, 'old') }), turn(2, { cwd: 'D:\\x\\win' }), turn(3, { cwd: '' })]]);
    expect(a.projects).toEqual({ old: 1, win: 1, unknown: 1 });
  });

  it('tells two repositories with one folder name apart', async () => {
    const a = await audit([[turn(1, { cwd: '/gone/one/api' }), turn(2, { cwd: '/gone/two/api' })]]);
    expect(a.projects).toEqual({ api: 1, 'api (2)': 1 });
  });

  it('keeps a submodule apart, never lets a dotfiles repo in the home folder own the rest', async () => {
    const home = await makeTmpDir('spend-');
    await mkdir(join(home, '.git'));
    await mkdir(join(home, 'notes'));
    await mkdir(join(home, 'lib'));
    await writeFile(join(home, 'lib', '.git'), 'gitdir: ../.git/modules/lib\n');
    const of = createProjectResolver(home);
    expect([of(home).name, of(join(home, 'notes')).name, of(join(home, 'lib')).name]).toEqual(['~', 'notes', 'lib']);
  });

  it('names a network path without touching it', () => {
    const of = createProjectResolver('/home/x');
    vi.mocked(statSync).mockClear();
    expect(of('\\\\no-such-host.invalid\\share\\proj').name).toBe('proj');
    expect(statSync).not.toHaveBeenCalled();
  });
});

describe('project names', () => {
  it('never shows a user name, whoever the home folder belongs to', async () => {
    const of = createProjectResolver('/home/me');
    for (const p of ['/home/me', '/home/alice', '/Users/alice/', 'C:\\Users\\alice', '/mnt/c/Users/alice', '/c/Users/alice', '/var/home/alice', '/root', '\\\\wsl$\\Ubuntu\\home\\alice']) {
      expect(of(p).name).toBe('~');
    }
    expect(of('/work/app/home/page').name).toBe('page');
    const a = await audit([[turn(1, { cwd: '/Users/alice/api' }), turn(2, { cwd: '/work/api' })]]);
    expect(JSON.stringify(a.r.spend)).not.toMatch(/alice/);
  });

  it('resolves relative worktree links and bare repositories', async () => {
    const root = await makeTmpDir('spend-');
    for (const d of ['app/.git/worktrees/w', 'w', 'bare/.bare/worktrees/f', 'bare/f']) await mkdir(join(root, d), { recursive: true });
    await writeFile(join(root, 'w', '.git'), 'gitdir: ../app/.git/worktrees/w\n');
    await writeFile(join(root, 'bare', 'f', '.git'), `gitdir: ${join(root, 'bare', '.bare', 'worktrees', 'f')}\n`);
    const of = createProjectResolver('/home/me');
    expect(of(join(root, 'w'))).toEqual(of(join(root, 'app')));
    expect(of(join(root, 'bare', 'f'))).toEqual(of(join(root, 'bare')));
    expect(of('/gone/tool.git').name).toBe('tool');
    await mkdir(join(root, '.github', '.git', 'worktrees', 'g'), { recursive: true });
    await mkdir(join(root, 'g'));
    await writeFile(join(root, 'g', '.git'), `gitdir: ${join(root, '.github', '.git', 'worktrees', 'g')}\n`);
    expect(of(join(root, 'g')).name).toBe('.github');
  });
});

describe('commit reader', () => {
  const read = (command: string, output = '', failed = false, before?: (r: CommitReader) => void, ps = false) => {
    const r = new CommitReader();
    before?.(r);
    return r.ran(command, output, failed, ps);
  };

  it.each<[string, string, string, boolean, string | null | undefined]>([
    // A real quiet commit must not vanish because of what ran after it.
    ['clean status after it', 'git commit -q -m "feat: a" && git status', 'nothing to commit, working tree clean', false, null],
    ['a later command failed', 'git commit -q -m "feat: a" && npm test', '1 failed', true, null],
    ['the commit itself failed', 'git add a && git commit -q -m "feat: a" 2>&1 | tail -3', 'hook', true, undefined],
    // A log is only a second opinion.
    ['a hook refused it', 'git commit -q -m "feat: a"; git log --oneline -1', '1a2b3c4 fix: older', false, null],
    ['log of another branch', 'git commit -q --no-edit; git log --oneline -1 origin/main', '1a2b3c4 fix: older', false, null],
    ['log format with an author', 'git commit -q -m "feat: a"; git log -1 --format="%h %an %s"', '1a2b3c4 Ann feat: a', false, 'feat'],
    // Arguments of the commands around it.
    ['stash message', 'git commit -q --amend --no-edit && git stash push -m "fix: wip"', '', false, null],
    ['flag named in the subject', 'git commit -q -m "docs: explain -F flag"', '', false, 'docs'],
    // Text about commits.
    ['echo', `echo "next: git commit -m 'feat: a'"`, '', false, undefined],
    ['comment', 'npm test # then git commit -m "feat: a"', '', false, undefined],
    ['body text', `gh pr create --body "Run git commit -m 'fix: x' first"`, '', false, undefined],
    ['dry run', 'git commit --dry-run -m "feat: a"', '', false, undefined],
    // Shapes.
    ['quoted config', 'git -c user.name="A B" commit -qm "feat: a"', '', false, 'feat'],
    ['bash -lc', `bash -lc "git commit -q -m 'feat: a'"`, '', false, 'feat'],
    ['quiet commit next to a printed one', 'git commit -q -m "feat: a"; git cherry-pick abc', '[main 1a2b3c4] fix: b', false, null],
    ['log of another repository', 'git commit -q -F x.txt && git -C ../other log --oneline -1', '1a2b3c4 fix: other', false, null],
    ['log after a checkout', 'git commit -q -F x.txt && git checkout main && git log --oneline -1', '1a2b3c4 fix: other', false, null],
    ['backticks in quotes', 'echo "now `date`"; git commit -q -m "feat: a"', '', false, 'feat'],
    ['ANSI-C quotes', `echo $'it\\'s'; git commit -q -m "feat: a"`, '', false, 'feat'],
    ['shift taken for a here-document', '((n = x<<y))\ngit commit -q -m "feat: a"', '', false, null],
    ['here-document with a hyphen tag', "cat > n.md <<'END-X'\ngit commit -m 'feat: a'\nEND-X", '', false, undefined],
    ['indented tag inside a body', "cat > n.md <<EOF\n  EOF\ngit commit -m 'feat: a'\nEOF", '', false, undefined],
    ['script on stdin', `bash <<'EOF'\ngit commit -q -m "feat: a"\nEOF`, '', false, 'feat'],
    ['timeout with a signal', 'timeout -s KILL 60 git commit -q -m "feat: a"', '', false, 'feat'],
    ['git-dir', 'git --git-dir .git commit -q -m "feat: a"', '', false, 'feat'],
    ['subshell', 'OUT=$(git commit -q -m "feat: a" 2>&1); echo "$OUT"', '', false, 'feat'],
    ['condition', 'if ! git commit -q -m "feat: a"; then exit 1; fi', '', false, 'feat'],
    ['printf message', `git commit -q -m "$(printf 'feat: a\n\nbody')"`, '', false, 'feat'],
    ['piped message', `printf '%s\n' "feat: a" "" "body" | git commit -q -F -`, '', false, 'feat'],
    ['cherry-pick', 'git cherry-pick abc', '[main 1a2b3c4] fix: b\n 1 file changed', false, 'fix'],
    ['fast-forward merge', 'git merge x', 'Fast-forward', false, undefined],
    ['merge commit', 'git merge x', "Merge made by the 'ort' strategy.", false, null],
    ['commit made by a script', './release.sh', '[main 1a2b3c4] chore: release\n 2 files changed, 1 insertion(+)', false, 'chore'],
  ])('%s', (_name, command, output, failed, expected) => {
    expect(read(command, output.replace(/\\n/g, '\n'), failed)).toBe(expected);
  });

  it.each([
    '& "C:\\Program Files\\Git\\git.exe" commit -q -m "feat: a"',
    'cd "C:\\repo\\"; git commit -q -m "feat: a"',
    'cd C:\\repo\\; git commit -q -m "feat: a"',
    'git -C "C:\\my repo\\" commit -q -m "feat: a"',
    '$out = git commit -q -m "feat: a" 2>&1',
    'try { git commit -q -m "feat: a" } catch {}',
    'if ($?) {git commit -q -m "feat: a"}',
    'Write-Host "say `"hi`""; git commit -q -m "feat: a"',
    "git commit -q -m @'\nfeat: a\n\nit's\n'@",
  ])('PowerShell: %s', (command) => {
    expect(read(command, '', false, undefined, true)).toBe('feat');
  });

  it('forgets a message file once anything else changed it', () => {
    const wrote = (r: CommitReader) => r.wrote('/a/m.txt', 'feat: a');
    expect(read('git commit -q -F /a/m.txt', '', false, wrote)).toBe('feat');
    expect(read('cat /a/m.txt && git commit -q -F "$D/m.txt"', '', false, wrote)).toBe('feat');
    expect(read('git commit -q -F /b/m.txt', '', false, wrote)).toBe(null);
    expect(read('sed -i s/feat/fix/ /a/m.txt; git commit -q -F /a/m.txt', '', false, wrote)).toBe(null);
    expect(read('Set-Content /a/m.txt "fix: b"; git commit -q -F /a/m.txt', '', false, wrote)).toBe(null);
    expect(read('git commit -q -F /a/m.txt', '', false, (r) => { wrote(r); r.touched('/a/m.txt'); })).toBe(null);
  });

  it('counts a printed commit once, however often its log is read', () => {
    const r = new CommitReader();
    const log = '[main 1a2b3c4] feat: a\n 1 file changed';
    expect([r.ran('git commit -F x', log, false), r.ran('cat c.log', log, false)]).toEqual(['feat', undefined]);
  });

  it('stays fast on large hostile input', () => {
    const big = (s: string) => s.repeat(Math.ceil(300_000 / s.length));
    const start = Date.now();
    for (const s of [
      big('x => y;\n'), big('<<A\n'), big('$('), big('"'), big('`'), big('git -c "a=b" '), big('('),
      `@'\n${big('cout << value << endl;\n')}\n'@`, `git commit -m "${big('a\n')}"`, `git ${big('-c "a=b" ')}status`,
    ]) for (const ps of [false, true]) read(s, s, false, undefined, ps);
    expect(Date.now() - start).toBeLessThan(3000);
  });
});

describe('spend in the card', () => {
  it('prints both tables, folds small projects and names the reasons', async () => {
    const lines = Array.from({ length: 10 }, (_, i) => turn(i + 1, { cwd: `/gone/p${i}` }));
    const { r } = await audit([[...lines, commit(11, 'feat: x'), turn(12, { cwd: '/gone/p0' })]]);
    const out = renderAudit(r, { colors: false, version: 't' });
    expect(out).toMatch(/SPEND BY PROJECT/);
    expect(out).toMatch(/p0 .*18\.2%/);
    expect(out).toMatch(/\+2 more .*18\.2%/);
    expect(out).toMatch(/feat .*90\.9%/);
    expect(out).toMatch(/unattributed .*9\.1%/);
    expect(out).toMatch(/after the last commit/);
    expect(out).not.toMatch(/no commit in the session/);
  });
});
