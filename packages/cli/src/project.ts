import { readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export interface Project {
  /** Identity: the repository root, or the folder itself when there is none. Never printed. */
  key: string;
  name: string;
}

/** Worktree homes used by agents. A removed worktree still names its project this way. */
const WORKTREE_DIR = /[\\/](?:\.worktrees|\.claude[\\/]worktrees)(?:[\\/]|$)/;

/** Any user's home folder, on any system: its name is a person's name and is never shown. */
const SOME_HOME = /^(?:[A-Za-z]:|[\\/]mnt[\\/][a-z]|[\\/][a-z]|[\\/]var|[\\/]{2}[^\\/]+[\\/][^\\/]+)?[\\/](?:(?:Users|home)[\\/][^\\/]+|root)[\\/]?$/i;

const baseName = (p: string): string => p.split(/[\\/]+/).filter(Boolean).pop() ?? '';

const isDir = (p: string): boolean => {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
};

/** `.git` in this folder → the repository root it belongs to; a linked worktree → its main repository. */
function repoAt(dir: string): string | null {
  const marker = join(dir, '.git');
  try {
    if (statSync(marker).isDirectory()) return dir;
    const target = /^gitdir:\s*(.+?)\s*$/m.exec(readFileSync(marker, 'utf8'))?.[1];
    if (!target) return null;
    // Relative targets exist too (`worktree.useRelativePaths`); foreign absolute ones stay as they are.
    const full = /^(?:[A-Za-z]:)?[\\/]/.test(target) ? target : resolve(dir, target);
    const linked = /^(.+?)([\\/]\.git)?[\\/]worktrees[\\/][^\\/]+[\\/]?$/.exec(full);
    if (!linked) return dir; // a submodule is a project of its own
    // `app/.bare/worktrees/x`: the hidden bare repository belongs to the folder around it.
    return !linked[2] && baseName(linked[1]!).startsWith('.') ? dirname(linked[1]!) : linked[1]!;
  } catch {
    return null;
  }
}

/**
 * Folder of a transcript record → project. Reads only `.git` markers on the
 * local disk. A folder that is gone keeps its own name: joining it to whatever
 * parent still exists could name the wrong project.
 */
export function createProjectResolver(home: string): (cwd: unknown) => Project {
  const cache = new Map<string, Project>();
  const norm = (p: string): string => {
    const s = p.replace(/[\\/]+/g, '/').replace(/\/$/, '');
    return process.platform === 'win32' ? s.toLowerCase() : s;
  };
  const homeKey = norm(home);

  const locate = (cwd: string): string => {
    const cut = WORKTREE_DIR.exec(cwd);
    const main = cut ? cwd.slice(0, cut.index) : cwd;
    // A UNC path would be a network call, and `audit` makes none.
    if (/^[\\/]{2}/.test(cwd)) return main;
    const start = isDir(cwd) ? cwd : main;
    if (!isDir(start)) return main;
    for (let dir = start; ; dir = dirname(dir)) {
      // A dotfiles repo in the home folder does not own every folder below it.
      if (norm(dir) === homeKey && dir !== start) break;
      const repo = repoAt(dir);
      if (repo) return repo;
      if (dirname(dir) === dir) break;
    }
    return main;
  };

  return (cwd) => {
    if (typeof cwd !== 'string' || !cwd.trim()) return { key: '', name: 'unknown' };
    let p = cache.get(cwd);
    if (!p) {
      const root = locate(cwd);
      const key = norm(root);
      p = { key, name: key === homeKey || SOME_HOME.test(root) ? '~' : baseName(root).replace(/(.)\.git$/, '$1') || root };
      cache.set(cwd, p);
    }
    return p;
  };
}
