import { parseArgs } from 'node:util';
import { homedir } from 'node:os';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Collector, ScanContext, RawStats } from './types.js';
import { emptyStats, mergeStats, totalTokens } from './merge.js';
import { claudeCodeCollector } from './collectors/claude-code.js';
import { codexCollector } from './collectors/codex.js';
import { clineCollector } from './collectors/cline.js';
import { geminiCollector } from './collectors/gemini.js';
import { antigravityCollector } from './collectors/antigravity.js';
import { cursorCollector } from './collectors/cursor.js';
import { litellmCollector } from './collectors/litellm.js';
import { agentsCollector } from './collectors/agents.js';
import { gitCollector } from './collectors/git.js';
import { githubCollector } from './collectors/github.js';
import { computeScore } from './score.js';
import { renderCard } from './render.js';
import { renderWrapped } from './wrapped.js';
import { palette } from './style.js';
import { renderPayloadCard, renderPublished } from './render-publish.js';
import { runAudit, runAuditCompare } from './audit.js';
import { loadMarketRates } from './market.js';
import { renderAudit } from './render-audit.js';
import { buildPayload } from './payload.js';
import { askLine, boardHost, isInteractive, isYes } from './ask.js';
import {
  DEFAULT_API,
  DEFAULT_CLIENT_ID,
  githubDeviceFlow,
  fetchPercentile,
  submitScore,
  shareLinks,
  readCachedToken,
  saveCachedToken,
  clearCachedToken,
  type SubmitResult,
} from './submit.js';
import { parseHomeList, isInsideGitRepo } from './roots.js';
import { shareCardUrl, type ShareCardData } from './share-card.js';
import { collectTime, type TimeReport } from './time-collect.js';

const COLLECTORS: Collector[] = [claudeCodeCollector, codexCollector, clineCollector, geminiCollector, antigravityCollector, cursorCollector, litellmCollector, agentsCollector, gitCollector, githubCollector];

/**
 * Colour by TTY, but honour the two env conventions everyone else honours:
 * NO_COLOR to force it off, FORCE_COLOR to force it on. Without FORCE_COLOR a
 * piped run is always grey — which silently ruins captured output (demo
 * recordings, CI logs, anything reading us through a pipe).
 */
export function shouldColor(noColorFlag: boolean, env: NodeJS.ProcessEnv = process.env): boolean {
  if (noColorFlag || env.NO_COLOR) return false;
  if (env.FORCE_COLOR !== undefined) return env.FORCE_COLOR !== '0';
  return Boolean(process.stdout.isTTY);
}

export function parseCompareRange(rangeStr: string): {
  windowA: { since: Date; until: Date };
  windowB: { since: Date; until: Date };
} | null {
  if (typeof rangeStr !== 'string') return null;
  const parts = rangeStr.split('..');
  if (parts.length !== 2) return null;
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(parts[0]!) || !dateRegex.test(parts[1]!)) return null;

  const start = new Date(`${parts[0]}T00:00:00Z`);
  const end = new Date(`${parts[1]}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  if (!start.toISOString().startsWith(parts[0]!) || !end.toISOString().startsWith(parts[1]!)) return null;
  if (start.getTime() >= end.getTime()) return null;

  const duration = end.getTime() - start.getTime();
  const bUntil = new Date(end.getTime() + duration);

  return {
    windowA: { since: start, until: end },
    windowB: { since: end, until: bUntil },
  };
}

const USAGE = `viberuler — the benchmark for vibe coders

Usage: viberuler [payload] [options]

Commands:
  (default)            scan + render your scorecard, then ask whether to publish it
                       (nothing is sent before you say yes)
  payload              print the exact JSON that --submit WOULD send (nothing is sent)
  wrapped              monthly recap card — needs --month YYYY-MM (Claude Code + git)
  audit                audit your rig: cache economy, context amplification,
                       and MCP tools that are loaded but never called (dead weight),
                       spend by project and by kind of work
                       (add --why for root-cause attribution)

Options:
  --scan-dir <path>    git scan root, repeatable        (default: your home dir)
  --agent-home <path>  extra agent home, repeatable — for rigs that keep their
                       agents outside the OS home (C:\\agents\\Claude, ...).
                       CODEX_HOME / CLAUDE_CONFIG_DIR are honoured automatically.
  --author-email <e>   also count commits made with this email, repeatable
                       (your current git user.email is always counted)
  --since <date>       only count activity since YYYY-MM-DD
  --compare A..B       two windows: the range, then the equally long span after it
  --market             (audit) reprice your mix at current market rates — one
                       anonymous catalog GET, cached a day, offline fallback
  --month <YYYY-MM>    the month for \`wrapped\`
  --idle-gap <min>     max pause before idle, in minutes (default: 3)
  --github <handle>    also pull public GitHub stars    (one network call)
  --api <url>          custom API base URL              (default: https://viberuler.dev)
  --json               machine-readable full report
  --no-color           plain output
  --share              print a shareable card URL (nothing is sent)
  --submit             publish on the public board (GitHub device flow); fails if
                       it cannot, so scripts can rely on it
  --yes                with --submit: skip the question
  --no-submit          only the scorecard, no question
  --version            print version
  --help               this help

Env (opt-in): LITELLM_SPEND_DB=<sqlite path> or LITELLM_BASE_URL(+LITELLM_API_KEY)
  count tokens your self-built agents burned through a LiteLLM gateway
Env: VIBERULER_LOCAL_RATE=<usd per Mtok>  price self-hosted models at your own
  electricity+hardware rate (VIBERULER_LOCAL_MODELS=<prefix,...> narrows which,
  default "local") instead of an honest but silly $0
Env: VIBERULER_AGENT_HOMES=<path list>  same as repeating --agent-home
Env: VIBERULER_AUTHOR_EMAIL=<a@x,b@y>  use these emails instead of git user.email
`;

function version(): string {
  const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'));
  return pkg.version as string;
}

export async function collectAll(
  ctx: ScanContext,
  warn: (s: string) => void,
  collectors: Collector[] = COLLECTORS,
): Promise<RawStats> {
  let stats = emptyStats();
  for (const collector of collectors) {
    try {
      if (!(await collector.detect(ctx))) continue;
      const res = await collector.collect(ctx);
      stats = mergeStats(stats, res);
      // Per-agent token attribution for the distribution strip. Token-bearing
      // collectors report either a single agent name or just a source; map the
      // source to a friendly label when no agent name is emitted.
      const tt = res.tokens ? totalTokens(res.tokens) : 0;
      if (tt > 0) {
        const label =
          res.agents && res.agents.length === 1
            ? res.agents[0]!
            : (res.sources && res.sources[0] && SOURCE_LABELS[res.sources[0]]) || res.sources?.[0] || 'other';
        stats.tokensByAgent[label] = (stats.tokensByAgent[label] ?? 0) + tt;
        // Same attribution for API-equivalent value: on a multi-subscription rig
        // (a Claude plan + a Codex/Cursor one) each platform's dollar line is
        // what that subscription's traffic was worth.
        if ((res.costUsd ?? 0) > 0) {
          stats.costByAgent[label] = (stats.costByAgent[label] ?? 0) + (res.costUsd ?? 0);
        }
      }
    } catch (err) {
      warn(`[viberuler] ${collector.id} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return stats;
}

// Friendly labels for the token collectors that report only a source (no agent
// display name). cline/gemini emit their own agent name, so they skip this.
const SOURCE_LABELS: Record<string, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  cursor: 'Cursor',
  cline: 'Cline',
  gemini: 'Gemini CLI',
  antigravity: 'Antigravity',
  litellm: 'LiteLLM gateway',
};

export async function main(
  argv: string[],
  out: (line: string) => void = console.log,
  deps: {
    fetchImpl?: typeof fetch;
    /** Test seam. Without it the question needs a real terminal on both ends. */
    ask?: (question: string) => Promise<string | null>;
  } = {},
): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        'scan-dir': { type: 'string', multiple: true },
        'agent-home': { type: 'string', multiple: true },
        'author-email': { type: 'string', multiple: true },
        since: { type: 'string' },
        compare: { type: 'string' },
        month: { type: 'string' },
        'idle-gap': { type: 'string', default: '3' },
        github: { type: 'string' },
        json: { type: 'boolean' },
        'no-color': { type: 'boolean' },
        submit: { type: 'boolean' },
        'no-submit': { type: 'boolean' },
        share: { type: 'boolean' },
        api: { type: 'string' },
        yes: { type: 'boolean' },
        why: { type: 'boolean' },
        market: { type: 'boolean' },
        version: { type: 'boolean' },
        help: { type: 'boolean' },
      },
    });
  } catch {
    process.stderr.write(USAGE);
    return 1;
  }
  const { values, positionals } = parsed;

  if (values.version) { out(version()); return 0; }
  if (values.help) { out(USAGE); return 0; }

  const command = positionals[0] ?? 'card';
  if (command !== 'card' && command !== 'payload' && command !== 'wrapped' && command !== 'audit') {
    process.stderr.write(`Unknown command: ${command}\n${USAGE}`);
    return 1;
  }

  if (command === 'payload' && values.submit) {
    process.stderr.write('payload never sends anything: use --submit without it\n');
    return 1;
  }

  if (values.compare !== undefined && command !== 'audit') {
    process.stderr.write('--compare is only used by audit\n');
  }

  const home = process.env.VIBERULER_HOME ?? homedir();
  // Multi-agent rigs relocate agents out of the OS home entirely. Extra roots
  // come from --agent-home (repeatable) or VIBERULER_AGENT_HOMES (a path list).
  const agentHomes = [
    ...(values['agent-home'] ?? []),
    ...parseHomeList(process.env.VIBERULER_AGENT_HOMES),
  ];
  const since = values.since ? new Date(`${values.since}T00:00:00Z`) : undefined;
  if (since && Number.isNaN(since.getTime())) {
    process.stderr.write('Invalid --since date, expected YYYY-MM-DD\n');
    return 1;
  }

  const idleGapStr = values['idle-gap'] ?? '3';
  const idleGapMin = Number(idleGapStr);
  if (!Number.isFinite(idleGapMin) || idleGapMin <= 0) {
    process.stderr.write('Invalid --idle-gap, expected positive number of minutes\n');
    return 1;
  }
  const gapMs = idleGapMin * 60 * 1000;

  if (command === 'audit') {
    if (values.compare !== undefined) {
      if (values.since !== undefined) {
        process.stderr.write('--since is ignored when --compare is given\n');
      }
      const range = parseCompareRange(values.compare);
      if (!range) {
        process.stderr.write('Invalid --compare range, expected YYYY-MM-DD..YYYY-MM-DD\n');
        return 1;
      }
      const actx: ScanContext = { home, agentHomes, scanDirs: [], authorEmail: undefined, env: process.env };
      const compare = await runAuditCompare(actx, range.windowA, range.windowB, gapMs);
      for (const w of compare.warnings ?? []) {
        if (!w.includes('extends past now')) {
          process.stderr.write(`[viberuler] ${w}\n`);
        }
      }
      if (values.json) { out(JSON.stringify(compare, null, 2)); return 0; }
      const colors = shouldColor(Boolean(values['no-color']));
      out(renderAudit({ compare } as any, { colors, version: version() }));
      return 0;
    }
    const actx: ScanContext = { home, agentHomes, scanDirs: [], since, authorEmail: undefined, env: process.env };
    actx.why = Boolean(values.why);
    const report = await runAudit(actx, gapMs);
    if (values.market) {
      // The one network call --market is allowed to make (anonymous catalog GET,
      // cached for a day). Degrades to cache, then to the bundled snapshot.
      report.market = await loadMarketRates({ fetchImpl: deps.fetchImpl });
    }
    for (const w of report.warnings) process.stderr.write(`[viberuler] ${w}\n`);
    if (values.json) { out(JSON.stringify(report, null, 2)); return 0; }
    const colors = shouldColor(Boolean(values['no-color']));
    out(renderAudit(report, { colors, version: version() }));
    return 0;
  }

  if (command === 'wrapped') {
    const month = values.month;
    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      process.stderr.write('wrapped requires --month YYYY-MM\n');
      return 1;
    }
    const monthStart = new Date(`${month}-01T00:00:00Z`);
    if (Number.isNaN(monthStart.getTime())) {
      process.stderr.write('invalid --month, expected YYYY-MM\n');
      return 1;
    }
    const nextMonth = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1));
    const wctx: ScanContext = {
      home,
      agentHomes,
      scanDirs: values['scan-dir'] ?? [home],
      since: monthStart,
      until: nextMonth,
      authorEmail: process.env.VIBERULER_AUTHOR_EMAIL,
      authorEmails: values['author-email'],
      env: process.env,
    };
    const wstats = await collectAll(wctx, (s) => process.stderr.write(s + '\n'), [claudeCodeCollector, gitCollector]);
    for (const w of wstats.warnings) process.stderr.write(`[viberuler] ${w}\n`);
    const colors = shouldColor(Boolean(values['no-color']));
    out(renderWrapped(computeScore(wstats), month, { colors, version: version() }));
    return 0;
  }

  const ctx: ScanContext = {
    home,
    agentHomes,
    scanDirs: values['scan-dir'] ?? [home],
    since,
    githubHandle: values.github,
    authorEmail: process.env.VIBERULER_AUTHOR_EMAIL,
    authorEmails: values['author-email'],
    env: process.env,
  };

  const stats = await collectAll(ctx, (s) => process.stderr.write(s + '\n'));
  for (const w of stats.warnings) process.stderr.write(`[viberuler] ${w}\n`);
  let report = computeScore(stats);

  let timeReportPromise: Promise<TimeReport | undefined> | null = null;
  const getTimeReport = (): Promise<TimeReport | undefined> => {
    if (!timeReportPromise) {
      timeReportPromise = collectTime(ctx, gapMs).catch(() => undefined);
    }
    return timeReportPromise;
  };

  const apiBase = values.api || process.env.VIBERULER_API || DEFAULT_API;
  const host = boardHost(apiBase);
  const colors = shouldColor(Boolean(values['no-color']));
  const canAsk = deps.ask !== undefined || isInteractive(process.stdin, process.stdout);
  const ask = deps.ask ?? askLine;

  // The live percentile changes the score, and asking for it is a request. It
  // runs only after consent: --yes, or an answer to the question.
  const applyLivePercentile = async (): Promise<void> => {
    if (report.tokPerUsd === null) return;
    const live = await fetchPercentile(apiBase, report.tokPerUsd, deps.fetchImpl);
    if (live !== null) report = computeScore(stats, live);
  };

  const askToPublish = async (): Promise<boolean> => {
    out('');
    const payload = buildPayload(report, version());
    const banner = 'This is EVERYTHING that leaves your machine, and only if you say yes';
    if (colors) {
      out(renderPayloadCard(payload, { colors, title: banner }));
    } else {
      out(`${banner}:`);
      out(JSON.stringify(payload, null, 2));
    }
    const c = palette(colors);
    if (colors) out(c.dim('The exact JSON: viberuler payload, with the same options.'));
    out(c.dim('vibe_score and breakdown.efficiency are recalculated against the live board before sending.'));
    out(c.dim(`Scanned: ${ctx.scanDirs.join(', ')}. If you are already on the board, this replaces your entry.`));
    out('');
    return isYes(
      await ask(
        `${palette(colors).bold(`Publish this on the public board at ${host}, under your GitHub name?`)} Enter = yes, n = no [Y/n] `,
      ),
    );
  };

  const publish = async (alreadyShown: boolean): Promise<number> => {
    const clientId = process.env.VIBERULER_GITHUB_CLIENT_ID ?? DEFAULT_CLIENT_ID;
    const payload = buildPayload(report, version());
    out('');
    if (alreadyShown) {
      out(palette(colors).dim(`Sending the fields above with vibe_score ${payload.vibe_score} and breakdown.efficiency ${payload.breakdown.efficiency}.`));
    } else {
      out('This is EVERYTHING that leaves your machine:');
      out(JSON.stringify(payload, null, 2));
    }

    try {
      let token = await readCachedToken(home);
      let result: SubmitResult;

      if (token) {
        out('using saved GitHub auth');
        result = await submitScore(apiBase, token, payload, deps.fetchImpl);
        if (!result.ok && (result.status === 401 || result.status === 403)) {
          await clearCachedToken(home);
          token = await githubDeviceFlow(clientId, { fetchImpl: deps.fetchImpl, out, colors });
          await saveCachedToken(token, home);
          result = await submitScore(apiBase, token, payload, deps.fetchImpl);
        }
      } else {
        token = await githubDeviceFlow(clientId, { fetchImpl: deps.fetchImpl, out, colors });
        await saveCachedToken(token, home);
        result = await submitScore(apiBase, token, payload, deps.fetchImpl);
      }

      if (!result.ok) {
        process.stderr.write(`submit failed (${result.status}): ${result.error ?? 'unknown'}\n`);
        return 1;
      }
      const url = result.url ?? apiBase;
      const links = shareLinks(url, payload);
      out('');
      out(
        renderPublished(
          {
            url, rank: result.rank, sus: result.sus, vibe: payload.vibe_score, title: report.rank,
            links: { X: links.x, LinkedIn: links.linkedin, Facebook: links.facebook, Bluesky: links.bluesky },
          },
          { colors },
        ),
      );
      return 0;
    } catch (err) {
      process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
      return 1;
    }
  };

  // --no-submit wins over --submit: when the two disagree, nothing is sent.
  if (values.submit && !values['no-submit']) {
    if (host === null) {
      process.stderr.write(`cannot submit: ${apiBase} is not an http(s) URL (--api or VIBERULER_API)\n`);
      return 1;
    }
    if (!values.yes && !canAsk) {
      process.stderr.write('refusing to submit without --yes in non-interactive mode\n');
      return 1;
    }
    if (values.yes) await applyLivePercentile();
    out(renderCard(report, { colors, version: version(), timeReport: await getTimeReport() }));
    if (!values.yes) {
      if (!(await askToPublish())) { out('Nothing was sent.'); return 1; }
      await applyLivePercentile();
    }
    return publish(!values.yes);
  }

  if (command === 'payload') {
    out(JSON.stringify(buildPayload(report, version()), null, 2));
    return 0;
  }
  if (values.json) {
    out(JSON.stringify(report, null, 2));
    return 0;
  }
  const timeReport = await getTimeReport();
  out(renderCard(report, { colors, version: version(), timeReport }));

  if (values.share) {
    const payload = buildPayload(report, version());
    const cardData: ShareCardData = {
      v: payload.client_version,
      s: payload.vibe_score,
      tpu: payload.tok_per_usd,
      tpl: payload.tok_per_loc,
      loc: payload.loc,
      streak: payload.streak_days,
      agents: payload.agents,
      ...(timeReport && timeReport.totalActiveMs > 0
        ? { hours: Number((timeReport.totalActiveMs / 3600000).toFixed(1)) }
        : {}),
    };
    const cardUrl = shareCardUrl(apiBase, cardData);
    const links = shareLinks(cardUrl, payload);
    out('');
    out('share your card:');
    out(cardUrl);
    out('');
    out('  Flex it:');
    out(`    X:        ${links.x}`);
    out(`    LinkedIn: ${links.linkedin}`);
    out(`    Facebook: ${links.facebook}`);
    out(`    Bluesky:  ${links.bluesky}`);
    out('');
    out(`  📲 Stories: open ${cardUrl} on your phone → "Share to Stories" (Instagram · WhatsApp · Facebook)`);
  }

  const c = palette(colors);
  const formattedScanDirs = ctx.scanDirs.map((d) => (/\s/.test(d) ? `"${d}"` : d)).join(' ');
  out('');
  out(c.dim('share:  viberuler --share'));
  const boardHint = c.dim(`board:  viberuler --scan-dir ${formattedScanDirs} --submit`);

  // Ask after a plain scan only. A --since window is not the whole rig and would
  // replace the full result on the board; an empty scan has nothing to publish.
  const hasResult = report.stats.locTotal > 0 || totalTokens(report.stats.tokens) > 0;
  const askNow =
    canAsk && host !== null && !process.env.CI && !values['no-submit'] && !values.share && values.since === undefined && hasResult;
  if (!askNow) out(boardHint);

  if (stats.projects === 0 && (await isInsideGitRepo(ctx.scanDirs))) {
    out(
      c.dim(
        'hint: no projects found — if your repos live under an outer repo, point --scan-dir at the folder that holds them',
      ),
    );
  }

  if (askNow) {
    if (!(await askToPublish())) {
      out('Nothing was sent.');
      out(boardHint);
      return 0;
    }
    await applyLivePercentile();
    return publish(true);
  }

  return 0;
}

