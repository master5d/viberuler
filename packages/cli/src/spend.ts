import type { Project } from './project.js';
import { CommitReader } from './commit-type.js';

export interface SpendRow {
  name: string;
  costUsd: number;
  tokens: number;
}

export interface SpendReport {
  /** Every project, biggest spend first. Adds up to the report's total. */
  projects: SpendRow[];
  /** Conventional-commit types, biggest spend first. Together with `unattributed` they add up to the total. */
  kinds: SpendRow[];
  /** Spend without a clear sign, by reason. */
  unattributed: {
    /** No commit is visible anywhere in the session. */
    noCommit: SpendRow;
    /** The session committed, but not after this spend. */
    afterLastCommit: SpendRow;
    /** The next commit has no single conventional type, or its subject is not visible. */
    untypedCommit: SpendRow;
  };
}

export interface SpendLedger {
  /** Look for commits in one transcript record. Safe to call for records outside the report window. */
  observe(record: any): void;
  /** Book one already-deduplicated usage record. */
  charge(record: any, costUsd: number, tokens: number): void;
  report(): SpendReport;
}

function resultText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.map((c) => (typeof c?.text === 'string' ? c.text : '')).join('\n');
}

const row = (name: string): SpendRow => ({ name, costUsd: 0, tokens: 0 });
const add = (r: SpendRow, costUsd: number, tokens: number): void => {
  r.costUsd += costUsd;
  r.tokens += tokens;
};
const bySpend = (a: SpendRow, b: SpendRow): number =>
  b.costUsd - a.costUsd || b.tokens - a.tokens || a.name.localeCompare(b.name);

/**
 * Where the money went. Project = the repository of the record's folder. Kind
 * of work = the type of the next commit in the same session: spend leads up to
 * a commit. A label is taken or refused, never guessed.
 */
export function createSpendLedger(projectOf: (cwd: unknown) => Project): SpendLedger {
  interface Commit { ts: number; chain: string; type: string | null }
  const commands = new Map<string, { text: string; powershell: boolean }>();
  const readers = new Map<string, CommitReader>();
  const commits = new Map<string, Commit[]>();
  const charges: { session: string; chain: string; ts: number; costUsd: number; tokens: number }[] = [];
  const projects = new Map<string, SpendRow>();
  const sessionOf = (r: any): string => String(r?.sessionId ?? '');
  const chainOf = (r: any): string => (r?.isSidechain === true ? String(r.agentId ?? 'side') : '');

  return {
    observe(record) {
      const blocks = record?.message?.content;
      if (!Array.isArray(blocks)) return;
      const session = sessionOf(record);
      const chain = chainOf(record);
      const readerKey = `${session}\n${chain}`;
      let reader = readers.get(readerKey);
      if (!reader) readers.set(readerKey, (reader = new CommitReader()));
      for (const b of blocks) {
        if (b?.type === 'tool_use' && typeof b.input?.command === 'string') {
          commands.set(String(b.id), { text: b.input.command, powershell: /powershell|pwsh/i.test(String(b.name)) });
        } else if (b?.type === 'tool_use' && typeof b.input?.content === 'string' && b.input.file_path) {
          reader.wrote(String(b.input.file_path), b.input.content);
        } else if (b?.type === 'tool_use' && (b.name === 'Edit' || b.name === 'MultiEdit') && b.input?.file_path) {
          reader.touched(String(b.input.file_path));
        } else if (b?.type === 'tool_result') {
          const command = commands.get(String(b.tool_use_id));
          if (command === undefined) continue;
          commands.delete(String(b.tool_use_id));
          const ts = Date.parse(record.timestamp);
          const type = reader.ran(command.text, resultText(b.content), b.is_error === true, command.powershell);
          if (type === undefined || Number.isNaN(ts)) continue;
          const list = commits.get(session);
          const commit = { ts, chain, type };
          if (list) list.push(commit);
          else commits.set(session, [commit]);
        }
      }
    },

    charge(record, costUsd, tokens) {
      const p = projectOf(record?.cwd);
      let r = projects.get(p.key);
      if (!r) projects.set(p.key, (r = row(p.name)));
      add(r, costUsd, tokens);
      charges.push({
        session: sessionOf(record), chain: chainOf(record), ts: Date.parse(record?.timestamp), costUsd, tokens,
      });
    },

    report() {
      const kinds = new Map<string, SpendRow>();
      const unattributed = {
        noCommit: row('no commit in the session'),
        afterLastCommit: row('after the last commit'),
        untypedCommit: row('commit without a type'),
      };
      for (const list of commits.values()) list.sort((a, b) => a.ts - b.ts);
      for (const c of charges) {
        const list = commits.get(c.session);
        const next =
          // Own chain, then the main thread, then a parallel subagent — the weakest link comes last.
          list?.find((k) => k.chain === c.chain && k.ts >= c.ts) ??
          list?.find((k) => k.chain === '' && k.ts >= c.ts) ??
          list?.find((k) => k.ts >= c.ts);
        let target: SpendRow;
        if (!list || Number.isNaN(c.ts)) target = unattributed.noCommit;
        else if (!next) target = unattributed.afterLastCommit;
        else if (next.type === null) target = unattributed.untypedCommit;
        else {
          target = kinds.get(next.type) ?? row(next.type);
          kinds.set(next.type, target);
        }
        add(target, c.costUsd, c.tokens);
      }

      // Two repositories can share a folder name. They get numbers: a parent folder can be a user name.
      const count = new Map<string, number>();
      const rows = [...projects.values()].sort(bySpend).map((r) => {
        const nth = (count.get(r.name) ?? 0) + 1;
        count.set(r.name, nth);
        return nth > 1 ? { ...r, name: `${r.name} (${nth})` } : { ...r };
      });
      return { projects: rows, kinds: [...kinds.values()].sort(bySpend), unattributed };
    },
  };
}
