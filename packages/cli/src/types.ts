export interface TokenUsage {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
}

export interface RawStats {
  projects: number;
  commits: number;
  featsShipped: number;       // commits with a conventional `feat:` subject (outcomes, not volume)
  prsMerged: number;          // merge commits + squash-merged PRs (`… (#123)`)
  streakDays: number;
  lateNightCommits: number;   // commits at 00:00-04:59 local
  historyRewrites: number;    // reflog rebase/reset entries
  locTotal: number;
  locByLang: Record<string, number>;
  maxRepoLoc: number;
  /**
   * Lines of machine output you committed (generated types, bundles, lockfiles).
   * Deliberately NOT part of locTotal — it isn't code you wrote. Reported so you
   * can see, and shrink, the share of your diff no human ever read.
   */
  locGenerated: number;
  /** Distinct days you committed on — the union across repos, never a sum. */
  activeDays: number;
  /** Calendar days from your first commit to your last, inclusive. */
  spanDays: number;
  tokens: TokenUsage;
  tokensByAgent: Record<string, number>; // total tokens attributed per agent (distribution strip)
  /**
   * API-equivalent USD attributed per agent, same keys as tokensByAgent. This is
   * what makes a multi-subscription rig legible: each platform's line (Claude
   * Code, Codex, Cursor, ...) is the value THAT subscription's traffic was worth.
   * Two accounts of the same agent (e.g. two Claude subscriptions via
   * --agent-home) still merge into one line — attribution is per platform,
   * not per account; METHODOLOGY documents the limitation.
   */
  costByAgent: Record<string, number>;
  costUsd: number;
  ghStars: number;
  agents: string[];           // coding agents detected on this rig (display names)
  sources: string[];
  warnings: string[];
  busiestDay: string | null;   // YYYY-MM-DD with the most commits (windowed)
  busiestDayCount: number;
  /**
   * Plan-limit headroom as Codex itself logged it — one entry per Codex home
   * (several homes = several accounts). Local only: never part of the submit
   * payload. Absent when no session carries a `rate_limits` record.
   */
  codexLimits?: CodexLimits[];
}

export interface LimitWindow {
  usedPercent: number;
  windowMinutes: number;
  /** When this window resets, ISO 8601. */
  resetsAt: string;
}

export interface CodexLimits {
  /** The Codex sessions root the record came from. */
  root: string;
  plan: string | null;
  /** The short window (5h on current plans). */
  primary: LimitWindow | null;
  /** The long window (weekly on current plans). */
  secondary: LimitWindow | null;
  /** When Codex logged the record, ISO 8601 — the snapshot is only as fresh as this. */
  observedAt: string;
}

export interface ScanContext {
  home: string;
  /**
   * Extra agent homes (--agent-home, repeatable). Multi-agent rigs relocate
   * their agents out of the OS home entirely; collectors must look in these too.
   * Resolve them through `resolveRoots` rather than joining ctx.home by hand.
   */
  agentHomes?: string[];
  scanDirs: string[];
  since?: Date;
  until?: Date; // exclusive upper bound for time-windowed recaps (wrapped)
  githubHandle?: string;
  /** Replaces `git config user.email`; may be a comma-separated list. Set by VIBERULER_AUTHOR_EMAIL. */
  authorEmail?: string;
  /** Counted in addition to the address above (--author-email, repeatable). Never leaves the machine. */
  authorEmails?: string[];
  env?: Record<string, string | undefined>; // test seam — real runs pass process.env
  why?: boolean; // audit --why: compute the root-cause attribution section
}

export interface Collector {
  id: string;
  detect(ctx: ScanContext): Promise<boolean>;
  collect(ctx: ScanContext): Promise<Partial<RawStats>>;
}
