import { printedBy, scanShell, type Cmd } from './shell-scan.js';

/**
 * Conventional-commit types of the commits a transcript shows. Git often prints
 * nothing (`git commit -q -F msg.txt`), so the subject is looked up in every
 * place the transcript itself holds it. No git, no disk: text only.
 */
const TYPES = new Set([
  'feat', 'fix', 'docs', 'test', 'refactor', 'perf', 'chore', 'build', 'ci', 'style', 'revert',
]);

/** Longer commands are not read: whatever they committed has no type. */
const MAX_COMMAND = 400_000;

// `[main 1a2b3c4] feat: subject`, printed by the commit itself.
const PRINTED = /^\[[^\]\n]{1,300} ([0-9a-f]{7,40})\] (.+)$/gm;
// The same line with git's own statistics under it: a commit made by a script or in the background.
const WITH_STATS = /^\[[^\]\n]{1,300} ([0-9a-f]{7,40})\] (.+)\r?\n(?: (?:Author|Date|Committer):.*\r?\n){0,3} \d+ files? changed/gm;
// `1a2b3c4 feat: subject`, printed by a `git log` after it.
const LOGGED = /^(?:\* )?[0-9a-f]{7,40} (?:\([^)\n]*\) )?(.+)$/m;

export function typeOf(subject: string): string | null {
  const t = /^\s{0,40}([a-z]{2,8})(?:\([^)\n]{0,200}\))?!?:/i.exec(subject)?.[1]?.toLowerCase();
  return t && TYPES.has(t) ? t : null;
}

const typeOfText = (text: string): string | null => typeOf(/\S.*/.exec(text)?.[0] ?? '');
const oneType = (types: (string | null)[]): string | null =>
  new Set(types).size === 1 ? types[0]! : null;

const fileName = (p: string): string => p.split(/[\\/]/).pop() ?? '';
const fullPath = (p: string): string | null => {
  if (/[$%~*?]/.test(p)) return null; // goes through a variable: only the name can be compared
  const s = p.replace(/\\/g, '/').replace(/^\/([a-z])\//i, '$1:/').toLowerCase();
  return /^(?:[a-z]:)?\//.test(s) ? s : null;
};

const PREFIX = new Set([
  'try', 'if', 'then', 'elif', 'else', 'do', 'while', 'until', '!', '{', 'time', 'env', 'nohup', 'command', 'exec', 'sudo',
]);
const SHELLS = /^(?:ba|z|da)?sh$|^pwsh$|^powershell$|^cmd$/i;
const program = (w: string): string => fileName(w).replace(/\.exe$/i, '');

/** Drops what may stand before a program: `if`, `X=1`, `timeout 60`. */
function bare(words: string[]): string[] {
  let i = 0;
  for (; i < words.length; i++) {
    const w = words[i]!;
    if (PREFIX.has(w) || /^\w+=/.test(w)) continue;
    if (/^\$[\w:]+$/.test(w) && words[i + 1] === '=') {
      i++; // PowerShell: `$out = git …`
    } else if (w === 'timeout') {
      while (words[i + 1]?.startsWith('-')) i += /^-[sk]$/.test(words[i + 1]!) ? 2 : 1;
      i++;
    } else break;
  }
  const rest = words.slice(i);
  if (/^\{./.test(rest[0] ?? '')) rest[0] = rest[0]!.slice(1); // `{git commit …}`
  return rest;
}

/** Simple commands, with `bash -c "…"` and `bash <<EOF` opened. */
function commandsOf(command: string, powershell: boolean, depth = 0): Cmd[] {
  return scanShell(command, powershell).flatMap((c) => {
    const words = bare(c.words);
    if (depth < 3 && SHELLS.test(program(words[0] ?? ''))) {
      const ps = /^(?:pwsh|powershell)$/i.test(program(words[0]!));
      const at = words.findIndex((w, i) => i > 0 && /^(?:-[a-z]*c|-command|\/c)$/i.test(w));
      const isBash = !ps && !/^cmd$/i.test(program(words[0]!));
      const script = at > 0 ? words.slice(at + 1, isBash ? at + 2 : undefined).join(' ') : c.heredoc;
      if (script !== undefined) {
        const inner = commandsOf(script, ps, depth + 1);
        if (inner.length > 0) inner[inner.length - 1]!.sep = c.sep;
        return inner;
      }
    }
    return [{ ...c, words }];
  });
}

const WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--config-env']);

function gitCall(words: string[]): { sub: string; args: string[]; dir: string } | null {
  if (program(words[0] ?? '') !== 'git') return null;
  let i = 1;
  let dir = '';
  while (words[i]?.startsWith('-')) {
    if (words[i] === '-C' || words[i] === '--git-dir') dir += `\n${words[i + 1]}`;
    i += WITH_VALUE.has(words[i]!) ? 2 : 1;
  }
  return words[i] === undefined ? null : { sub: words[i]!, args: words.slice(i + 1), dir };
}

/** The first `-m` text or the `-F` file of a `git commit`. */
function messageOf(args: string[]): { text?: string; file?: string } {
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '--') break;
    const long = /^--(message|file)(?:=([\s\S]*))?$/.exec(a);
    if (long) {
      const value = long[2] ?? args[i + 1] ?? '';
      return long[1] === 'file' ? { file: value } : { text: value };
    }
    // Clusters such as `-qm`, `-am`; letters that take a value of their own end the search.
    const short = /^-([a-zA-Z]*?)([mFCctSu])([\s\S]*)$/.exec(a);
    if (!short) continue;
    const takesNext = short[3] === '' && !'Su'.includes(short[2]!);
    const value = short[3] !== '' ? short[3]! : (args[i + 1] ?? '');
    if (short[2] === 'm') return { text: value };
    if (short[2] === 'F') return { file: value };
    if (takesNext) i++;
  }
  return {};
}

/** A plain `git log` / `git show` of the current branch, newest first. */
const showsHead = (g: { sub: string; args: string[] }): boolean =>
  (g.sub === 'log' || g.sub === 'show') &&
  g.args.every((a, i) => a === 'HEAD' || /^\d+$/.test(a) && g.args[i - 1] === '-n' ||
    (a.startsWith('-') && a !== '--' && !/^--(?:reverse|all|grep|author|committer|skip|since|until|before|after|branches|remotes|merges|no-merges|graph|topo)/.test(a)));

const READS_ONLY = new Set(['cat', 'head', 'tail', 'less', 'wc', 'ls', 'grep', 'rg', 'type', 'test', '[', 'echo', 'printf', 'file', 'stat']);

/** One conversation chain: message files it wrote and has not committed yet. */
export class CommitReader {
  /** File name → where it was written and the type its first line gives. Never the text. */
  private files = new Map<string, { path: string; type: string | null }>();
  private seen = new Set<string>();

  /** The agent wrote a whole file with an editor tool. */
  wrote(path: string, content: string): void {
    this.files.set(fileName(path), { path, type: typeOfText(content) });
  }

  /** The agent changed a file in a way that does not show its first line. */
  touched(path: string): void {
    this.files.delete(fileName(path));
  }

  /**
   * One finished shell command. `undefined` = it made no commit, `null` = it
   * committed (or may have) but not with one clear type.
   */
  ran(command: string, output: string, failed: boolean, powershell = false): string | null | undefined {
    let cmds: Cmd[] | null = null;
    if (command.length <= MAX_COMMAND) {
      try {
        cmds = commandsOf(command, powershell);
      } catch {
        // Unreadable: handled below, together with commands that are too long.
      }
    }
    if (!cmds) {
      this.files.clear();
      return /\bgit\b[^\n]{0,300}\bcommit\b/.test(command.slice(0, MAX_COMMAND)) ? null : undefined;
    }

    const types: (string | null | undefined)[] = []; // one per `git commit`; undefined = subject not visible
    const used: string[] = [];
    let last = -1;
    let logBefore = false;
    let logAfter = false;
    let statusAfter = false;
    let dir = '';
    let moved = false; // another folder or branch since the commit: a log there says nothing
    let picks = 0;
    let mayPrint = false; // cherry-pick, revert and merge commit too, but only sometimes
    for (const [i, c] of cmds.entries()) {
      const git = gitCall(c.words);
      if (git?.sub === 'commit' && !git.args.some((a) => a === '--dry-run' || a === '--help' || a === '-h')) {
        const { text, file } = messageOf(git.args);
        if (file !== undefined && file !== '-') used.push(fileName(file));
        types.push(
          text !== undefined ? typeOfText(text)
          : file === undefined ? undefined
          : file === '-' ? this.stdin(c, cmds[i - 1])
          : this.typeOfFile(file),
        );
        last = i;
        dir = git.dir;
        logAfter = statusAfter = moved = false;
      } else if (git) {
        if (git.sub === 'cherry-pick' || git.sub === 'revert' || git.sub === 'merge') mayPrint = true;
        if (git.sub === 'cherry-pick' || git.sub === 'revert') picks++;
        if (/^(?:checkout|switch|reset|rebase|pull|merge|cherry-pick|revert)$/.test(git.sub)) moved = true;
        if (git.sub === 'status') statusAfter = true;
        if (git.sub === 'log' || git.sub === 'show' || git.sub === 'reflog') {
          if (last === -1) logBefore = true;
          else logAfter ||= !moved && git.dir === dir && showsHead(git);
        }
      } else if (/^(?:cd|pushd|popd|chdir|set-location|push-location|pop-location)$/i.test(c.words[0] ?? '')) {
        moved = true;
      }
      this.track(c, git !== null);
    }

    const fresh = (re: RegExp): string[] =>
      [...output.matchAll(re)].filter((m) => !this.seen.has(m[1]!.slice(0, 7))).map((m) => {
        this.seen.add(m[1]!.slice(0, 7));
        return m[2]!;
      });
    const made = last !== -1;
    const printed = fresh(made || mayPrint ? PRINTED : WITH_STATS);
    if (printed.length > 0) {
      for (const f of used) this.files.delete(f);
      // Fewer lines than commits: a quiet one is among them, so its message counts too.
      const quiet = printed.length < types.length + picks ? types.map((t) => t ?? null) : [];
      return oneType([...printed.map(typeOf), ...quiet]);
    }
    if (!made) return mayPrint && /^Merge made by /m.test(output) ? null : undefined;

    // Nobody but the commit itself could have failed or said so → there was no commit.
    let end = last;
    while (cmds[end]!.sep === '|' && end + 1 < cmds.length) end++;
    const isLast = end === cmds.length - 1;
    const empty = /nothing (?:added )?to commit|no changes added to commit/.test(output);
    if (types.length === 1 && ((failed && isLast) || (empty && !statusAfter))) return undefined;
    for (const f of used) this.files.delete(f);
    if (failed || empty) return null;

    const subject = types.length === 1 && logAfter && !logBefore ? LOGGED.exec(output)?.[1] : undefined;
    const logged = subject === undefined ? null : typeOf(subject);
    if (types.length === 1 && types[0] === undefined) return logged;
    // The log names another type than the message: the commit was probably refused by a hook.
    if (logged !== null && logged !== types[0]) return null;
    return oneType(types.map((t) => t ?? null));
  }

  private typeOfFile(path: string): string | null | undefined {
    const known = this.files.get(fileName(path));
    if (!known) return undefined;
    const a = fullPath(path);
    const b = fullPath(known.path);
    return a !== null && b !== null && a !== b ? undefined : known.type;
  }

  private stdin(c: Cmd, before: Cmd | undefined): string | null | undefined {
    const text = c.heredoc ?? (before?.sep === '|' ? printedBy(before) : undefined);
    return text === undefined ? undefined : typeOfText(text);
  }

  /** Follow what one command does to files that may hold a commit message. */
  private track(c: Cmd, isGit: boolean): void {
    if (this.files.size > 0 && !isGit && !READS_ONLY.has(program(c.words[0] ?? ''))) {
      for (const w of c.words) this.files.delete(fileName(w));
    }
    for (const { path, append } of c.writes) {
      const name = fileName(path);
      if (append && this.files.has(name)) continue; // the first line stays
      const text = append ? undefined : printedBy(c);
      if (text === undefined) this.files.delete(name);
      else this.files.set(name, { path, type: typeOfText(text) });
    }
  }
}
