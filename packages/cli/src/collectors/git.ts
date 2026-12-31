import { readdir, readFile, realpath } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { extname, join } from 'node:path';
import type { Collector, ScanContext } from '../types.js';
import { longestStreak } from '../streak.js';

const exec = promisify(execFile);
const MAX_DEPTH = 5;
// Dotted dirs are skipped by the walker already (.cache, .cargo, .rustup...).
// These are the ones that are NOT dotted and still hold nothing a human wrote:
// on Windows every home has AppData\Local\Temp stuffed with half-finished clones,
// which produced a screenful of "failed to scan" and drowned the real repos.
const SKIP_DIRS = new Set([
  'node_modules', '.venv', 'venv', 'dist', 'build', 'target', 'out', 'vendor',
  'AppData', 'Application Data', // Windows
  'Library',                     // macOS
  'Temp', 'tmp',
]);

const LANG_BY_EXT: Record<string, string> = {
  '.ts': 'TypeScript', '.tsx': 'TypeScript', '.mts': 'TypeScript',
  '.js': 'JavaScript', '.jsx': 'JavaScript', '.mjs': 'JavaScript', '.cjs': 'JavaScript',
  '.py': 'Python', '.rs': 'Rust', '.go': 'Go', '.java': 'Java', '.rb': 'Ruby',
  '.cs': 'C#', '.cpp': 'C++', '.cc': 'C++', '.h': 'C/C++', '.hpp': 'C++', '.c': 'C',
  '.swift': 'Swift', '.kt': 'Kotlin', '.php': 'PHP', '.sh': 'Shell', '.ps1': 'PowerShell',
  '.html': 'HTML', '.css': 'CSS', '.scss': 'CSS', '.sql': 'SQL', '.vue': 'Vue', '.svelte': 'Svelte',
};

// `git log --author` takes a POSIX *basic* regex, where a bare `+ ? | ( ) { }` is
// already literal and the backslash is what turns it INTO an operator. Escaping
// them the JavaScript way made `12345+login@users.noreply.github.com`, GitHub's
// own private address, match nothing: every such user scored zero commits.
function escapeGitAuthorPattern(value: string): string {
  return value.replace(/[.*^$[\]\\]/g, '\\$&');
}

export function classifyExt(filePath: string): string | null {
  return LANG_BY_EXT[extname(filePath).toLowerCase()] ?? null;
}

// Each log line is "<YYYY-MM-DD> <HH>\t<subject>" (pretty=%ad\t%s). We derive
// commit dates + late-night count, plus outcome signals from the subject:
// conventional `feat:` commits (features shipped) and PR merges (merge commits
// or GitHub squash-merges ending in `(#123)`).
const FEAT_RE = /^feat(\([^)]*\))?!?:/i;
const PR_RE = /^merge pull request #\d+|\(#\d+\)\s*$/i;

export function parseGitLog(out: string): { dates: string[]; lateNight: number; feats: number; prs: number } {
  const dates: string[] = [];
  let lateNight = 0, feats = 0, prs = 0;
  for (const line of out.split('\n')) {
    const tab = line.indexOf('\t');
    const head = (tab === -1 ? line : line.slice(0, tab)).trim();
    const subject = tab === -1 ? '' : line.slice(tab + 1);
    const m = head.match(/^(\d{4}-\d{2}-\d{2}) (\d{2})$/);
    if (!m) continue;
    dates.push(m[1]!);
    if (Number(m[2]) < 5) lateNight++;
    if (FEAT_RE.test(subject)) feats++;
    if (PR_RE.test(subject)) prs++;
  }
  return { dates, lateNight, feats, prs };
}

// Repositories under these names INSIDE another repository are test data: often
// broken on purpose, never something you shipped.
const FIXTURE_DIRS = new Set(['fixtures', '__fixtures__', 'testdata', 'test-data']);

async function findRepos(root: string, depth = 0, acc: string[] = [], insideRepo = false): Promise<string[]> {
  if (depth > MAX_DEPTH) return acc;
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return acc;
  }
  // A repo here does NOT end the walk: people keep project repos inside an outer
  // repo (a workspace root that is itself versioned), and stopping at the first
  // .git silently collapsed all of them into one project. Descending is safe
  // because every figure comes from that repo's own `git log` — a nested repo has
  // its own history, invisible to its parent. Two clones of one repo are both
  // returned here; the collector counts their shared commits once.
  const isRepo = entries.some((e) => e.name === '.git' && e.isDirectory());
  if (isRepo) acc.push(root);
  const nested = insideRepo || isRepo;

  for (const e of entries) {
    if (!e.isDirectory()) continue;
    if (e.name.startsWith('.') || SKIP_DIRS.has(e.name)) continue;
    if (nested && FIXTURE_DIRS.has(e.name)) continue;
    await findRepos(join(root, e.name), depth + 1, acc, nested);
  }
  return acc;
}

/**
 * Every address whose commits are yours. One address is rarely the whole story:
 * people change jobs, or switch to GitHub's private address, and counting only the
 * current one silently drops all the work before the change.
 */
async function authorEmails(ctx: ScanContext): Promise<string[]> {
  let base = ctx.authorEmail ?? '';
  if (!base) {
    try {
      base = (await exec('git', ['config', '--get', 'user.email'])).stdout;
    } catch { /* not configured */ }
  }
  const all = [base, ...(ctx.authorEmails ?? [])].flatMap((s) => s.split(',')).map((e) => e.trim()).filter(Boolean);
  return [...new Map(all.map((e) => [e.toLowerCase(), e])).values()];
}

// Several --author flags are an OR, and git prints a matching commit once.
const authorArgs = (emails: string[]): string[] => emails.map((e) => `--author=${escapeGitAuthorPattern(e)}`);

/**
 * Files a machine wrote. Counting these as "code you shipped" is how a benchmark
 * lies to the person holding it: regenerating one types file can be worth more
 * than a month of real work.
 */
const GENERATED = [
  /(^|\/)(dist|build|out|target|vendor|third_party|generated|__generated__)\//i,
  /(^|\/)node_modules\//,
  /\.min\.(js|css)$/i,
  /\.d\.ts$/i, // overwhelmingly emitted by a compiler or `wrangler types`
  /\.(pb|generated)\.(ts|js|go|py|cs)$/i,
  /_pb2(_grpc)?\.py$/i,
  /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|composer\.lock|go\.sum|Gemfile\.lock)$/i,
  /\.(snap|lock)$/i,
];

export function isGenerated(path: string): boolean {
  const p = path.replace(/\\/g, '/');
  return GENERATED.some((re) => re.test(p));
}

/**
 * Lines the author actually committed, per language.
 *
 * The old measure was the size of the repo's tree: every tracked file with a code
 * extension, whoever wrote it. Clone a big project, commit a typo, and it credited
 * you with the whole thing — and it counted generated output as authorship. So it
 * measured "how large are the repos you have on disk", while calling itself "lines
 * of code shipped".
 *
 * This counts additions in commits BY YOU (`git log --numstat`), skipping merges so
 * a merge commit cannot re-count the branch it absorbs. Rewriting the same file
 * repeatedly does add up — that is churn, and it is real work you committed; what
 * it is not is other people's code.
 */
export interface AuthoredLoc {
  byLang: Record<string, number>;
  /**
   * Lines you committed that a machine wrote. Not counted as yours — but worth
   * knowing: it is the share of your diff that no human reviewed line by line,
   * and the baseline you'd optimise against (commit generated output less often,
   * or stop committing it at all).
   */
  generated: number;
}

async function authoredLoc(
  repo: string,
  emails: string[],
  since?: Date,
  until?: Date,
): Promise<Map<string, AuthoredLoc>> {
  const byCommit = new Map<string, AuthoredLoc>();
  const args = [
    '-C', repo, 'log',
    '--regexp-ignore-case',
    ...authorArgs(emails),
    '--no-merges',
    '--numstat',
    '--diff-filter=ACMR',
    '--pretty=format:commit %H',
  ];
  if (since) args.push(`--since=${since.toISOString()}`);
  if (until) args.push(`--until=${until.toISOString()}`);

  const { stdout } = await exec('git', args, { maxBuffer: 128 * 1024 * 1024 });
  let cur: AuthoredLoc | undefined;
  for (const line of stdout.split('\n')) {
    const head = /^commit ([0-9a-f]{40,64})$/.exec(line);
    if (head) {
      cur = { byLang: {}, generated: 0 };
      byCommit.set(head[1]!, cur);
      continue;
    }
    // "<added>\t<deleted>\t<path>"; binaries report "-\t-\t<path>"
    const m = /^(\d+)\t(\d+)\t(.+)$/.exec(line.trim());
    if (!m || !cur) continue;
    const added = Number(m[1]);
    const path = m[3]!;
    if (isGenerated(path)) {
      // Counted separately, not silently dropped: a number you cannot see is a
      // number you cannot reduce.
      cur.generated += added;
      continue;
    }
    const lang = classifyExt(path);
    if (!lang) continue;
    cur.byLang[lang] = (cur.byLang[lang] ?? 0) + added;
  }
  return byCommit;
}

/**
 * The commits where a shallow clone was cut off; empty for a full clone. Their
 * parents are missing, so git shows the whole tree as added by them.
 */
async function shallowCuts(repo: string): Promise<Set<string>> {
  try {
    return new Set((await readFile(join(repo, '.git', 'shallow'), 'utf8')).split('\n').map((l) => l.trim()).filter(Boolean));
  } catch {
    return new Set();
  }
}

/** Overlapping --scan-dir roots reach one folder twice. */
async function uniquePaths(paths: string[]): Promise<string[]> {
  const byReal = new Map<string, string>();
  for (const p of paths) {
    const real = await realpath(p).catch(() => p);
    if (!byReal.has(real)) byReal.set(real, p);
  }
  return [...byReal.values()];
}

/**
 * What makes two folders the same project: the first commit of the main line.
 * Clones share it. A monorepo that absorbed another repo keeps its own.
 */
async function rootCommit(repo: string): Promise<string> {
  const { stdout } = await exec('git', ['-C', repo, 'rev-list', '--first-parent', '--max-parents=0', 'HEAD']);
  return stdout.trim();
}

export const gitCollector: Collector = {
  id: 'git',
  async detect() {
    try {
      await exec('git', ['--version']);
      return true;
    } catch {
      return false;
    }
  },
  async collect(ctx) {
    const emails = await authorEmails(ctx);
    if (emails.length === 0) return { sources: ['git'], warnings: ['git: no user.email configured — skipping repo scan'] };

    const found: string[] = [];
    for (const root of ctx.scanDirs) await findRepos(root, 0, found);
    const repos = await uniquePaths(found);

    // Collect per commit first and add up at the end: one commit counts once,
    // however many copies of its repo are on the disk and in whatever order.
    const lineByHash = new Map<string, string>();
    const locByHash = new Map<string, AuthoredLoc>();
    const mine: { repo: string; hashes: string[]; shallow: boolean; root: string }[] = [];

    let readable = 0;
    let historyRewrites = 0;
    let locTotal = 0, locGenerated = 0;
    const locByLang: Record<string, number> = {};
    const warnings: string[] = [];

    for (const repo of repos) {
      try {
        const logArgs = [
          '-C',
          repo,
          'log',
          '--regexp-ignore-case',
          ...authorArgs(emails),
          '--date=format:%Y-%m-%d %H',
          '--pretty=format:%H%x09%ad%x09%s',
        ];
        if (ctx.since) logArgs.push(`--since=${ctx.since.toISOString()}`);
        if (ctx.until) logArgs.push(`--until=${ctx.until.toISOString()}`);
        const { stdout } = await exec('git', logArgs, { maxBuffer: 64 * 1024 * 1024 });
        readable++;
        if (stdout.trim() === '') continue; // not our repo

        const hashes: string[] = [];
        for (const line of stdout.split('\n')) {
          const tab = line.indexOf('\t');
          if (tab === -1) continue;
          const hash = line.slice(0, tab);
          hashes.push(hash);
          lineByHash.set(hash, line.slice(tab + 1));
        }
        const cuts = await shallowCuts(repo);
        mine.push({ repo, hashes, shallow: cuts.size > 0, root: await rootCommit(repo).catch(() => repo) });

        try {
          const { stdout: reflog } = await exec('git', ['-C', repo, 'reflog', '--format=%gs'], { maxBuffer: 16 * 1024 * 1024 });
          historyRewrites += reflog.split('\n').filter((l) => /^(rebase|reset: moving)/.test(l)).length;
        } catch { /* fresh clone without reflog — fine */ }

        // Only now: a copy whose objects are damaged throws here, and a healthy
        // copy of the same commit still supplies the lines.
        for (const [hash, loc] of await authoredLoc(repo, emails, ctx.since, ctx.until)) {
          if (!cuts.has(hash)) locByHash.set(hash, loc);
        }
      } catch (err) {
        // The basename alone is useless: several repos share one, and it hides
        // WHY. Say which path and what git actually said — this is local stderr,
        // it is never part of the submit payload.
        // Use git's own words, not err.message: that one repeats the whole command
        // line, author emails included, and warnings are printed by --json.
        const stderr = String((err as { stderr?: unknown }).stderr ?? '').trim();
        const why = stderr.split('\n')[0] || String((err as { code?: unknown }).code ?? 'git failed');
        warnings.push(`git: failed to scan ${repo} — ${why}`);
      }
    }

    const { dates: allDates, lateNight: lateNightCommits, feats: featsShipped, prs: prsMerged } =
      parseGitLog([...lineByHash.values()].join('\n'));
    const commits = allDates.length;

    const sizeOf = (loc: AuthoredLoc | undefined): number =>
      loc ? Object.values(loc.byLang).reduce((a, b) => a + b, 0) : 0;
    for (const loc of locByHash.values()) {
      for (const [lang, n] of Object.entries(loc.byLang)) locByLang[lang] = (locByLang[lang] ?? 0) + n;
      locTotal += sizeOf(loc);
      locGenerated += loc.generated;
    }

    // Full clones name their project by its first commit. A shallow clone cannot
    // see that commit, so it joins the project it shares a commit with.
    const byProject = new Map<string, Set<string>>();
    mine.sort((a, b) => Number(a.shallow) - Number(b.shallow) || b.hashes.length - a.hashes.length);
    for (const { hashes, shallow, root } of mine) {
      const kin = shallow ? [...byProject].find(([, own]) => hashes.some((h) => own.has(h)))?.[0] : undefined;
      const key = kin ?? root;
      const own = byProject.get(key) ?? new Set<string>();
      for (const h of hashes) own.add(h);
      byProject.set(key, own);
    }
    const projects = byProject.size;
    let maxRepoLoc = 0;
    for (const own of byProject.values()) {
      let size = 0;
      for (const h of own) size += sizeOf(locByHash.get(h));
      if (size > maxRepoLoc) maxRepoLoc = size;
    }

    if (readable > 0 && projects === 0 && !ctx.since) {
      warnings.push(
        `git: read ${readable} ${readable === 1 ? 'repository' : 'repositories'}, but none has commits by the ${emails.length === 1 ? 'one email' : `${emails.length} emails`} I looked for — name your other addresses with --author-email`,
      );
    }

    let busiestDay: string | null = null;
    let busiestDayCount = 0;
    const dayCounts = new Map<string, number>();
    for (const d of allDates) {
      const n = (dayCounts.get(d) ?? 0) + 1;
      dayCounts.set(d, n);
      if (n > busiestDayCount) { busiestDayCount = n; busiestDay = d; }
    }

    // Days you committed on, and the span you committed across. `dayCounts` is
    // already the union across every repo — summing per-repo day counts would
    // triple-count a day you touched three repos, and inflate the cadence.
    const activeDays = dayCounts.size;
    const sorted = [...dayCounts.keys()].sort();
    const spanDays =
      sorted.length > 0
        ? Math.round(
            (Date.parse(`${sorted[sorted.length - 1]}T00:00:00Z`) - Date.parse(`${sorted[0]}T00:00:00Z`)) / 86_400_000,
          ) + 1
        : 0;

    return {
      projects, commits, featsShipped, prsMerged, streakDays: longestStreak(allDates), lateNightCommits, historyRewrites,
      locTotal, locByLang, maxRepoLoc, locGenerated, activeDays, spanDays, sources: ['git'], warnings,
      busiestDay, busiestDayCount,
    };
  },
};
