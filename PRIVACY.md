# Privacy

Short version: **the scanner reads your machine so that nothing else has to.**

## What never leaves your machine

- File paths, directory names, repo names
- Your prompts, your conversations, your code — any content of any file
- Your language mix, per-repo stats, commit messages, email address
- Anything at all, until you say yes: `npx viberuler` scans locally, shows the payload and asks whether to publish it. It makes **zero network calls before your answer**, and none after a no. You can verify with any traffic monitor, or by reading the code — every network call in the CLI lives behind that question, the `--github`, `--submit` and `audit --market` flags, or the `LITELLM_BASE_URL` variable if you set it.

## `viberuler audit` reads your transcripts — and keeps them

`audit` is the most invasive thing this tool does: it reads your Claude Code
transcripts (`~/.claude/projects/**/*.jsonl`) and your MCP config. Those files
contain your actual conversations. To name your projects it also looks for a `.git`
marker in the folders those sessions ran in, on local disks only.

It reads them **entirely locally**, prints aggregates, and sends **nothing** —
`audit` makes zero network calls (`audit --market` downloads a public price list and sends nothing about you) and has no `--submit` path. Your tool names,
project names, session contents, and MCP setup are a fingerprint of how you work; none of it is
part of the submit payload and none of it ever will be. The audit exists to show
*you* what your rig costs *you*. Project names do appear on the card and in `--json`
(names only, never paths): check them before you paste an audit somewhere.

## `--agent-home` widens what is *read*, never what is *sent*

`--agent-home <path>` (and `VIBERULER_AGENT_HOMES`) tells the scanner to look for
agent logs outside your OS home — for rigs that keep their agents elsewhere. It
only ever adds directories to the **local** scan. `CODEX_HOME` and
`CLAUDE_CONFIG_DIR` are honoured the same way. The payload below does not change:
no path you point at is ever transmitted, named, or counted separately.
`--author-email` works the same way: the addresses are used to read your local git
history and are never sent.

## When the CLI asks, and when it does not

After a plain scan in a terminal the CLI asks: "Publish this on the public board?" **Enter means yes.** `n`, any other
answer, Ctrl+C and Ctrl+D mean no. An Enter pressed while the scan was still running is thrown away.

It asks on every scan, also when your GitHub login is saved from last time. It never publishes silently.

It does not ask, and sends nothing, with `--no-submit`, `--json`, `--share`, `--since`, `payload`, `wrapped` or `audit`,
in CI, without a terminal, or when the scan found no data. The exception is `--submit`,
your explicit instruction to publish: it asks in a terminal, and with `--yes` it publishes without a question, for
scripts. `payload` refuses `--submit`.

## What publishing sends

Exactly fourteen fields — aggregates only. This is the complete, real shape (built in [`packages/cli/src/payload.ts`](packages/cli/src/payload.ts), ~30 lines):

```json
{
  "client_version": "0.6.0",
  "vibe_score": 3101,
  "loc": 312441,
  "projects": 47,
  "tokens": 1200000000,
  "cost_usd": 184.2,
  "tok_per_usd": 6500000,
  "tok_per_loc": 8400,
  "streak_days": 32,
  "feats_shipped": 57,
  "prs_merged": 12,
  "agents": ["Claude Code", "Codex", "Gemini CLI"],
  "achievements": ["token-billionaire", "cache-whisperer"],
  "breakdown": { "volume": 1000, "leverage": 1500, "efficiency": 300, "breadth": 101, "streak": 100, "achievements": 100 }
}
```

`streak_days` is your current daily-commit streak (an integer). `feats_shipped`
and `prs_merged` are counts derived from `git log` across all your scanned repos
(conventional `feat:` commits, and merge / squash-merged PRs) — aggregate
integers, no messages or repo names. `agents` is the list of coding-agent
**names** detected on your machine (e.g. `Claude Code`, `Codex`, `Cline`,
`Gemini CLI`, `Cursor`) — a display-only toolchain flex shown on your
profile page. No file paths, repo names, code, or prompts are ever sent.

Your public page `/u/<login>` and its share images show these fields, including your
token total, number of projects, achievements and the `breakdown` of the score. The page
does not print `cost_usd`, but it is not a secret: your tokens divided by your tokens per
dollar give it.
Older clients omit the newer fields; the server stores them as null.

The server validates this shape **strictly** ([`packages/worker/src/validation.ts`](packages/worker/src/validation.ts)) — a payload with any extra key is rejected, so even a modified client can't smuggle more data into our database.

Identity comes from GitHub device-flow OAuth: we store your GitHub login, numeric id, avatar URL, and account-creation date — the things your public GitHub profile already shows.

## How to verify, not trust

1. `npx viberuler payload` — prints the JSON that publishing *would* send. Nothing is sent.
2. Before the question, the CLI prints every one of those fields and values (as a card in a color terminal, as that same JSON elsewhere) under the banner **"This is EVERYTHING that leaves your machine"**. No request is made before your yes (or `--submit --yes`). After it, two numbers are recalculated against the live board, `vibe_score` and `breakdown.efficiency`, and printed before sending.
3. Read the two files that do all the talking: [`packages/cli/src/payload.ts`](packages/cli/src/payload.ts) and [`packages/cli/src/submit.ts`](packages/cli/src/submit.ts). The whole backend is open source in [`packages/worker`](packages/worker).

## The only network paths

| Flag | Endpoint(s) | Purpose |
|---|---|---|
| `--github <handle>` | `api.github.com/users/<handle>/repos` | Public star counts (opt-in) |
| `LITELLM_BASE_URL` (environment variable) | `<your gateway>/spend/logs` | Reads the spend log of your own gateway (opt-in) |
| `audit --market` | `openrouter.ai/api/v1/models` | Current list prices: one anonymous GET, cached for a day |
| A yes to the question, or `--submit --yes` | `viberuler.dev/api/percentile` · `github.com/login/device/code` + `github.com/login/oauth/access_token` · `viberuler.dev/api/submit` | Live percentile · device-flow login · the fourteen-field payload |

No telemetry, no analytics, no "anonymous usage statistics", no phone-home version check.

## Data deletion

Open an issue at [github.com/master5d/viberuler/issues](https://github.com/master5d/viberuler/issues) with your GitHub handle and we'll delete your rows. A self-serve `DELETE /api/me` endpoint is on the roadmap.
