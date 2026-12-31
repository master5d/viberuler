# Methodology

The meme is the interface. The math is real. This document is the full, honest account of how your VIBE SCORE is computed — every weight, every price, every cap. If a number on your card can't be traced to this page and the source files it cites, that's a bug.

## 1. Data sources

Everything is read **locally**. The scanner never uploads raw data (see [PRIVACY.md](PRIVACY.md)).

| Source | What we read | Notes |
|---|---|---|
| **Claude Code** | `~/.claude/projects/**/*.jsonl` — per-message `usage` records (input / output / cache-write / cache-read tokens, model id) | Deduplicated by `message.id + requestId`, so replayed or resumed sessions are never double-counted. Malformed lines are skipped and counted, never crash the scan. Source: [`packages/cli/src/collectors/claude-code.ts`](packages/cli/src/collectors/claude-code.ts) |
| **Codex** | `~/.codex/sessions/**/*.jsonl` — `token_count` events, plus `turn_context` for the model | These are **cumulative** per session, so the session total is the *last* record per file, not the sum; each model is charged the delta between consecutive records under the `turn_context` model that was active. `cached_input_tokens` is **part of** `input_tokens` (`total_tokens` = input + output), so fresh input = input − cached. Before 0.8.0 the two were added, which counted every cached token twice, once at the full input rate. Source: [`packages/cli/src/collectors/codex.ts`](packages/cli/src/collectors/codex.ts) |
| **Cline family** | `…/globalStorage/<ext-id>/tasks/<taskId>/ui_messages.json` for Cline (`saoudrizwan.claude-dev`, `cline.cline`), Roo Code (`rooveterinaryinc.roo-cline`), KiloCode (`kilocode.kilo-code`), across VS Code / Insiders / VSCodium and `~/.cline/data` | Token counts come from `say:"api_req_started"` messages (a JSON object encoded inside the `text` string). Cost uses Cline's own logged `cost` when present, else the sonnet-tier table. Tasks synced across installs are de-duplicated by task id. Override the search roots with `VIBERULER_CLINE_STORAGE`. Source: [`packages/cli/src/collectors/cline.ts`](packages/cli/src/collectors/cline.ts) |
| **Gemini CLI** | `${GEMINI_DATA_DIR:-~/.gemini}/tmp/<project>/chats/**/*.jsonl` — assistant-message `tokens` objects | Session logs replay the full message array, so tokens are de-duplicated by message id. Buckets map input→input, output+thoughts+tool→output, cached→cache-read. Priced at API-equivalent Gemini rates (flash/2.5-pro). Antigravity keeps its own conversations elsewhere (next row); but because it reuses the `~/.gemini` home, when it is present these `tmp/chats` sessions are attributed to **Antigravity** rather than Gemini CLI. Source: [`packages/cli/src/collectors/gemini.ts`](packages/cli/src/collectors/gemini.ts) |
| **Antigravity** (CLI) | `~/.gemini/antigravity-cli/conversations/*.db` (SQLite) — the `gen_metadata` table, one row per model call; under `GEMINI_DATA_DIR` if set | Only the numbers, the model name and the response id are read, never the conversation. The row format has no public schema, so it was checked on 12,738 real calls: output = thinking + response in every one, and cached input is counted apart from fresh input. A call copied into another conversation counts once, by its response id. Each call is priced by its own model. Old `.pb` conversations and calls in an unknown format are not counted, and the scan says how many. The desktop app is not read. Needs Node 22.5+ (`node:sqlite`). Before 0.13.0 these tokens were missing. Source: [`packages/cli/src/collectors/antigravity.ts`](packages/cli/src/collectors/antigravity.ts) |
| **Cursor** (estimated) | `state.vscdb` (SQLite) in Cursor's globalStorage — `cursorDiskKV` rows keyed `composerData:*`, input tokens at `promptTokenBreakdown` | **Input-side lower bound only**: output and cache tokens aren't stored locally, so Cursor contributes input tokens (priced API-equivalent at the sonnet tier) with an `estimated` warning. Override the search dir with `VIBERULER_CURSOR_STORAGE`; needs Node 22.5+ (`node:sqlite`). Source: [`packages/cli/src/collectors/cursor.ts`](packages/cli/src/collectors/cursor.ts) |
| **git** | Repos discovered under `--scan-dir` (default: your home dir, depth ≤ 5, `node_modules`/`.venv`/`dist`-style dirs skipped) | **LoC = lines you added in your own commits** — `git log --author=<your email> --no-merges --numstat`, summed over files with a recognized code extension, minus [generated output](#loc-is-what-you-wrote). Merges are excluded so a merge commit cannot re-count the branch it absorbs. Your email is git `user.email`, plus every `--author-email` you add. **A commit counts once, by its hash, however many copies of the repo are on the disk**; clones that share their first commit are one project, and so are two products cloned from one starter repo. The commit where a shallow clone was cut off adds no lines: git shows the whole tree there. A rebased copy has new hashes and still counts again. Inside a repository, folders named `fixtures`, `__fixtures__`, `testdata` or `test-data` are not searched for more repositories. Commits/streaks come from the same log — only repos where **you** authored commits count, **aggregated across every repo** under the scan root(s). Ship outcomes too: `feats_shipped` = commits with a conventional `feat:` subject, `prs_merged` = merge commits + squash-merged PRs (`… (#123)`). `--since` now filters LoC as well, since LoC became a flow metric. Source: [`packages/cli/src/collectors/git.ts`](packages/cli/src/collectors/git.ts) |
| **GitHub** (opt-in) | Public repos of `--github <handle>` — star counts only | Opt-in network call. Paginated up to 5 pages (500 repos). Source: [`packages/cli/src/collectors/github.ts`](packages/cli/src/collectors/github.ts) |
| **LiteLLM gateway** (opt-in) | Spend logs of your self-hosted gateway — tokens your *self-built* agents burned | Activates only when you set `LITELLM_SPEND_DB` (SQLite path, needs Node 22.5+) or `LITELLM_BASE_URL` + `LITELLM_API_KEY` (`GET /spend/logs`). Cost: logged `spend` when present, else the price table below for known model prefixes, else **$0 with a printed warning** — free-tier tokens are honestly free, and yes, that inflates your tok/$. Source: [`packages/cli/src/collectors/litellm.ts`](packages/cli/src/collectors/litellm.ts) |
| **Agents roster** | Marker dirs/files in your home (`.claude/projects`, `.codex/sessions`, `.cursor`, `.gemini/antigravity-cli`, …) | Pure local `stat` probes → the `🤖 N agents in the stable` card line. Antigravity reuses the `~/.gemini` home, so when it is present it **supersedes** a leftover `Gemini CLI` marker. Your agent **names**, commit streak, and ship outcomes (features shipped / PRs merged) are part of the submit payload (they render on your certificate) — that's the only roster detail sent; no paths or per-agent data. Source: [`packages/cli/src/collectors/agents.ts`](packages/cli/src/collectors/agents.ts) |

Collectors are plugins behind a 2-method interface (`detect` / `collect`). Windsurf, Aider: PRs welcome — see the README roadmap.

## 2. Cost model

Costs are computed from a **bundled static price table** (USD per million tokens), snapshotted **2026-12-31** for the Claude and OpenAI rows (`PRICES_SNAPSHOT_DATE`) and **2026-12-31** for the Gemini and open-weight rows (`MARKET_PRICES_SNAPSHOT_DATE`). Rows and their date are refreshed together. Historical usage is priced at the snapshot rates — we do not model per-date price history, so month-old tokens are valued at today's prices (same tradeoff as ccusage; keeps the scan dependency-free and offline). Source: [`packages/cli/src/pricing.ts`](packages/cli/src/pricing.ts).

| Model family (prefix match) | Input | Output | Cache write | Cache read |
|---|---|---|---|---|
| `claude-opus`, `claude-opus-5` | 5 | 25 | 6.25 | 0.50 |
| `claude-opus-4-1`, Opus 4 (`claude-opus-4-2025…`) | 15 | 75 | 18.75 | 1.50 |
| `claude-sonnet` | 3 | 15 | 3.75 | 0.30 |
| `claude-sonnet-5` | 2 | 10 | 2.50 | 0.20 |
| `claude-sonnet-5-5` / `claude-sonnet-5-6` | 2 | 10 | 2.50 | 0.10 |
| `claude-haiku` | 1 | 5 | 1.25 | 0.10 |
| `claude-haiku-5-5`, input up to 100,000 tokens | 0.10 | 0.50 | 0.125 | 0.01 |
| `claude-haiku-5-5`, input over 100,000 tokens | 0.50 | 2.50 | 0.625 | 0.05 |
| `claude-fable` / `claude-mythos` | 10 | 50 | 12.50 | 1.00 |
| `claude-opus-5-5` / `claude-opus-5-6` | 4 | 20 | 5 | 0.20 |
| `claude-fable-5-1` / `claude-mythos-5-1` | 10 | 50 | 12.50 | 0.25 |
| `claude-fable-5-2` / `claude-mythos-5-2` | 8 | 40 | 10 | 0.20 |
| `codex-default` (unknown Codex model) | 1.25 | 10 | 1.25 | 0.125 |
| `gpt-6.3-astra` / `gpt-6.2-astra` | 8 | 40 | 10 | 0.40 |
| `gpt-6-astra` | 10 | 50 | 12.50 | 1.00 |
| `gpt-6.2-sol` / `gpt-6.1-sol` | 2 | 10 | 2.50 | 0.10 |
| `gpt-6-sol` | 2 | 10 | 2.50 | 0.20 |
| `gpt-6.1-terra` | 1 | 5 | 1.25 | 0.05 |
| `gpt-6-luna` | 0.10 | 0.50 | 0.125 | 0.01 |
| `gpt-5.6-sol` | 5 | 30 | 6.25 | 0.50 |
| `gpt-5.6-terra` | 2 | 12 | 2.50 | 0.20 |
| `gpt-5.6-luna` | 0.20 | 1.20 | 0.25 | 0.02 |
| `gpt-5.5` | 5 | 30 | = input | 0.50 |
| `gpt-5.3-codex` | 1.75 | 14 | = input | 0.175 |
| `gemini-4-carbon` | 4.00 | 20.00 | = input | 0.20 |
| `gemini-4-argon` | 4.00 | 20.00 | = input | 0.20 |
| `gemini-4-neon` | 3.00 | 15.00 | = input | 0.15 |
| `gemini-4-hydrogen` | 1.50 | 7.50 | = input | 0.075 |
| `gemini-helium` | 1.50 | 7.50 | = input | 0.075 |
| `gemini-3.8-flash` | 1.50 | 7.50 | = input | 0.15 |
| `gemini-3.7-flash` | 0.75 | 3.75 | = input | 0.075 |
| `gemini-3.6-flash` | 1.50 | 7.50 | = input | 0.15 |
| `gemini-3.5-flash` | 1.50 | 9.00 | = input | 0.15 |
| `gemini-3.5-flash-lite` | 0.30 | 2.50 | = input | 0.03 |
| `gemini-3-pro` (retired, billed as 3.1 Pro) | 2.00 | 12.00 | = input | 0.20 |
| `gemini-3.1-pro` | 2.00 | 12.00 | = input | 0.20 |
| `gemini-3.1-flash-lite` | 0.25 | 1.50 | = input | 0.025 |
| `gemini-3-flash` | 0.50 | 3.00 | = input | 0.05 |
| `gemini-2.5-flash-lite` | 0.10 | 0.40 | = input | 0.01 |
| `gemini-2.5-pro` | 1.25 | 10.00 | = input | 0.31 |
| `gemini` | 0.30 | 2.50 | = input | 0.075 |
| `kimi-k3` | 3.00 | 15.00 | = input | 0.30 |
| `kimi-k3.1-pro` | 2.00 | 10.00 | = input | 0.20 |
| `kimi-k3.2-flash` | 0.30 | 1.20 | = input | 0.006 |
| `kimi-k2` | 0.95 | 4.00 | = input | 0.16 |
| `kimi-k2.7-code` | 0.95 | 4.00 | = input | 0.19 |
| `deepseek-v4-pro` | 0.66 | 1.98 | = input | 0.022 |
| `deepseek-v4-flash` | 0.09 | 0.18 | = input | 0.018 |
| `deepseek` | 0.15 | 0.60 | = input | 0.003 |
| `glm` | 1.40 | 4.40 | = input | 0.26 |
| `glm-5.3-flash` | 0.15 | 0.50 | = input | 0.03 |
| `glm-5.3-flashx` | 0.37 | 1.25 | = input | 0.075 |
| `glm-4` | 0.40 | 1.75 | = input | 0.08 |
| `qwen4-max` | 1.50 | 4.50 | 1.875 | 0.075 |
| `qwen4-35b` | 0.06 | 0.36 | 0.075 | 0.003 |
| `qwen3.8-max` | 2.00 | 6.00 | 2.50 | 0.25 |
| `qwen3.8-max-prime` | 4.00 | 12.00 | = input | 0.50 |
| `qwen3.8-flash` | 0.15 | 0.47 | 0.20 | 0.016 |
| `qwen` | 0.32 | 1.28 | 0.40 | 0.064 |
| `llama-4` | 0.35 | 1.00 | = input | 0.17 |
| `llama-4-scout` | 0.10 | 0.30 | = input | 0.10 |
| `minimax-m4` | 0.80 | 3.10 | = input | 0.05 |
| `minimax-m3.1-flash` | 0.075 | 0.30 | = input | 0.0075 |
| `minimax-m3` | 0.30 | 1.20 | = input | 0.06 |
| `grok` | 2.00 | 6.00 | = input | 0.50 |
| `grok-4.5` | 2.00 | 6.00 | = input | 0.30 |
| `grok-4.3` | 1.25 | 2.50 | = input | 0.20 |
| `grok-4.2` | 1.25 | 2.50 | = input | 0.20 |

The open-weight rows exist for the LiteLLM-gateway lane: a self-hosted rig routing
Kimi/DeepSeek/GLM/Qwen used to count those tokens at $0 ("no known price"), which
inflated tok/$. Each row is the rate of the **model's own maker** in the OpenRouter public
catalog on the snapshot date, not the cheapest host of the day. Llama 4, DeepSeek V4 Flash and
GLM 4 are not served there by their makers, so they use the catalog's headline rate. DeepSeek
and MiniMax M3.1 Flash cost double at peak hours, and Grok above 200,000 input tokens; we bill the
base rate. Where no separate cache rate is published, reads and writes bill as plain input. Model ids are matched on their **last path segment**, so
`openrouter/moonshotai/kimi-k3` and `kimi-k3` price identically.

- **Cache writes are tiered.** The Claude rows' cache-write column is the 5-minute (1.25× input) rate. When Claude Code logs carry the `usage.cache_creation` breakdown, the 1-hour portion is billed at **2× input** (`ephemeral_1h_input_tokens`). Legacy logs without the breakdown fall back to the 5-minute rate, which **undercounts** 1h-heavy sessions — a documented, conservative-for-your-wallet simplification.
- Unknown Claude models are priced at the nearest older row of their family, or at the **sonnet** tier. Since 0.9.0 the scan **names a Claude 5 or later model that has no row of its own**, with its token count.
- **Some models break the 0.1× cache-read rule** (Anthropic pricing page, 2026-12-31): Opus and Sonnet 5.5 and 5.6 read cache at 0.05× input, Fable and Mythos 5.1 and 5.2 at 0.025×. Cache reads are most of a heavy rig's tokens, so a generic row overstates these models several times over. Each has its own row.
- **Gemini.** Rows are Google's standard-tier rates. Gemini 3.6 and 3.8 Flash double on 2027-01-01, and the table already holds the new rate, so late-2026 usage of these two is overstated. Gemini 3.5 and 3.7 Flash and 4 Argon are no longer on Google's page: catalog rate. The `gemini-2.5-pro` and `gemini` rows are older, last read on 2026-09-27. Gemini 3.1 Pro costs more above 200,000 input tokens; we bill the short rate.
- **Long prompts.** Haiku 5.5 costs five times more when one request has over 100,000 input tokens, and we bill each request by its size. OpenAI also charges more above 272,000 input tokens. We read Codex sessions as running totals, so those requests are billed at the short rate: a known undercount. The same holds for a gateway database, which we sum per model.
- Codex sessions are priced by the model their `turn_context` names. A model the table does not know is priced at `codex-default` (the gpt-5 rate), and the scan **names it in a warning** with its token count — it never silently falls to the sonnet tier. Gateway pool aliases (`codex-pool` and the like) land here: the table cannot know what a self-hosted pool routed to.
- Claude rates reflect the **June-2026 Anthropic repricing**: Opus 4.5 and later cost 5/25 (Opus 4 and 4.1 stayed at 15/75), and the Fable/Mythos 5 tier bills at 2× Opus. Usage recorded before the repricing is still valued at these snapshot rates (see the snapshot policy above).
- **If you're on a subscription**, this is *API-equivalent value*, not what you actually paid. That's deliberate — "I extracted $18,000 of API value from a $200 subscription" **is** the flex, and tokens-per-dollar rewards exactly that.
- **Self-hosted models aren't free either** — they cost watts and iron. Opt-in
  `VIBERULER_LOCAL_RATE=<USD per Mtok>` prices gateway models matching
  `VIBERULER_LOCAL_MODELS` prefixes (default `local`) at *your own* blended
  electricity + amortization rate. You compute the number, we only apply it — and the
  scan says so out loud (`priced at your own $/Mtok, self-reported`). Without the env
  var those tokens stay an honest $0.
- **`audit --market` (opt-in network call)** reprices your measured token mix at current
  market list rates: one anonymous GET to the OpenRouter public catalog, cached locally
  for a day, degrading to the cache and then to a bundled snapshot when offline — the
  output labels which one answered. It is arithmetic, not advice: the same token counts
  at each list price. Another model would tokenize the same work differently, answer
  differently, and cache differently, so the table deliberately says "what your volume
  costs per counter", never "what you would save". The default run still makes zero
  network calls.
- **AI performance per dollar** rides the same catalog: where OpenRouter republishes an
  Artificial Analysis intelligence index for a model, the market table adds
  the price of one index point on your mix (`cost-of-your-mix ÷ index`), ranks by it
  ascending, and crowns the cheapest. Points-per-dollar is the same ratio inverted, but
  it degenerates to `0.00` once the mix reaches billions of tokens, so the printed unit
  is dollars-per-point. The index
  is a third-party benchmark (source + date = the catalog fetch), never our measurement;
  models without one are labelled "no published score" and sorted after the scored ones
  rather than treated as zero.
- **Multiple subscriptions** are the normal case on a serious rig — a Claude plan *and* a ChatGPT/Codex one, maybe Cursor on top. Each platform is its own collector, so the card's per-agent legend shows the API-equivalent value **per platform**: that's what each subscription's traffic was worth. Two accounts of the *same* platform (say, a work and a personal Claude plan) merge into one line — transcripts carry no account identity, so attribution stops at the platform. To split them, run once per account with `VIBERULER_AGENT_HOMES` pointing at a single home. The headline `$ burned` stays the sum across everything, and the flex denominator is *all* your subscriptions together, not the biggest one.

## 3. The formula

Source of truth: [`packages/cli/src/score.ts`](packages/cli/src/score.ts).

```
volume       = 1000 · log₁₀(1 + LoC / 1000)
leverage     =  500 · log₁₀(1 + tokens / 1,000,000)
efficiency   =  800 · efficiency_percentile          (0 if total cost is $0)
breadth      =  300 · log₁₀(1 + projects · 10)
streak       =  min(streak_days, 365)
achievements =  50 · achievements_earned

VIBE = round(volume + leverage + efficiency + breadth + streak + achievements)
```

Why logarithms: a 10M-LoC whale should not be untouchable, and a newcomer's first 10K lines should feel like progress. Log compression keeps the ladder climbable at both ends.

**Efficiency percentile.** `tokens_per_dollar = total_tokens / total_cost`. When you publish, the percentile is computed **live** against the actual leaderboard, once it holds at least **20 coders**. On a smaller board a live rank is noise (with one entry it is 0% or 100%, often against your own previous submit), so your score keeps the reference curve. Offline we always use that fixed curve, linearly interpolated over log₁₀(tok/$):

| log₁₀(tok/$) | 4 | 5 | 6 | 6.7 | 7.3 | 8 |
|---|---|---|---|---|---|---|
| percentile | 5% | 20% | 50% | 80% | 95% | 99% |

Offline scores are labeled `(est.)` on the card for exactly this reason.

### LoC is what you wrote

This is the number a benchmark is most tempted to lie about, so here is exactly what it is.

**LoC = lines you added, in commits authored by you, in files a human wrote.**

It used to be the size of your repos' trees (`git ls-files`), and that was wrong in two ways that both flattered you:

- **It credited you with other people's code.** Clone a large project, fix a typo, and the whole tree counted as yours. A fork of something famous would have out-scored a career.
- **It counted machine output as authorship.** Regenerating one types file can add more "lines" than a month of real work. On the author's own machine a single `wrangler types` run writes a 548 KB `.d.ts`.

So we now read `git log --author=<you> --no-merges --numstat` and sum the **additions**, skipping paths that are plainly generated: `dist/`, `build/`, `vendor/`, `node_modules/`, `*.min.js`, `*.d.ts`, `*.pb.go`, `_pb2.py`, lockfiles, snapshots. Merges are excluded so a merge commit cannot re-count the branch it absorbs. On the author's rig this took LoC from 393,750 to **328,419** — the tool's own headline number was inflated by 17%, and we would rather publish the smaller true one.

**What it still is not, stated plainly:** it counts churn. Rewrite the same file five times and all five rewrites count, because you did commit them. It is not "surviving lines" — that would need `git blame` over every file in every repo, which is minutes of work per scan. And a `feat:` that deletes 500 lines of cruft scores zero here, which is why **ship outcomes** (`features shipped`, `PRs merged`) exist alongside it: deletion is work that LoC structurally cannot see.

### Machine noise (the baseline you optimise against)

The generated lines LoC refuses to count are **not thrown away** — they are reported:

```
⚙️  163K generated lines committed · 33% of your diff was machine noise
```

A number you cannot see is a number you cannot reduce. A third of the author's diff was output no human read line by line — regenerated types, bundles, lockfiles. That is not automatically bad (a lockfile belongs in git), but it *is* the cheapest thing to examine: it tells you how much of your review surface, your diffs, and your agent's context is spent on text nobody wrote.

It is **local only**. It is not scored, not ranked, and not in the submit payload — a leaderboard would immediately turn it into a target to game, and it is far more useful as a private baseline than as a public rank.

### Commit cadence (how you work, not how long you've worked)

```
🔥 36-day streak · 3,786 commits · 57.4/day over 66 active days
   you shipped on 59% of the days since your first commit (111 days)
```

- **Active days** = distinct calendar days you committed on, taken as the **union across repos**. Committing to three repos on one Tuesday is one day, not three — summing per-repo day counts is the obvious bug here, and it would inflate cadence by however many repos you juggle.
- **Commits per active day** = commits ÷ active days. Deliberately *not* commits ÷ calendar span: that would just measure how long ago you started, and quietly punish anyone who took a holiday.
- **Span** = first commit to last, inclusive. The ratio `active / span` is the honest "how often do I actually ship" figure.

Cadence is descriptive, not a score. Fifty commits a day is not virtue and one is not sloth — but you cannot tune what you never measured.

### Shipped efficiency (tokens per line)

Your card also shows **`tok / line shipped`** = total tokens ÷ your LoC (§1). It's the "did the tokens actually produce code?" axis: lower is leaner. It is **display-only** — it does **not** feed the VIBE score in this version (we're collecting a release of real data before deciding its weight). It's `—`/omitted when you have no scanned LoC. Both numerator and denominator now honour `--since`, so a bounded window no longer distorts the ratio. Source: [`packages/cli/src/score.ts`](packages/cli/src/score.ts).

### Vibe Wrapped (`wrapped --month`)

`viberuler wrapped --month YYYY-MM` renders a monthly recap from the two sources that can be **accurately time-windowed locally**: git activity (`git log --since/--until`) and Claude Code tokens (per-message timestamps). Cumulative or timeless sources (Codex, Cline, Cursor, Gemini, LiteLLM) are **excluded** from the monthly view — their month splits aren't reliably reconstructable on your machine. It reports flow metrics (commits, streak, busiest day, late-night, tokens, cost, tok/$). LoC is now a flow metric too (lines you added in that window) and is a candidate for the monthly card; it is left off for now rather than shipped untested. Achievements shown are only the ones the month's flow can honestly earn (token badges, `3am-committer`); the state/history-based badges (`polyglot`, `monorepo-menace`, `yolo-force-pusher`) are excluded from the monthly card because they're computed from your all-time repo composition and reflog, not the month. The one intentionally-labeled exception is **top language overall**, shown as a bit of flavor and marked *overall* precisely because it reflects your current repo mix rather than the month.

### Rig audit (`audit`)

`viberuler audit` scores your **setup**, not your output. It reads your Claude Code transcripts and MCP config locally and sends nothing (see [PRIVACY.md](PRIVACY.md)). Its numbers, and how each is derived:

**Deduplication comes first, or every figure is wrong.** Claude Code replays entries in its JSONL — on a real 10k-session corpus **more than half of all usage records are duplicates**. The audit dedups exactly like the claude-code collector (`message.id` + `requestId`), and tool blocks by their own ids. Skip this and you double every number; we did, and caught it by cross-checking against the collector.

- **Cache economy.** Actual cost is priced per message model from the bundled table (§2). The counterfactual re-prices every cached token as fresh input through the *same* table — so "caching saved $X" is a price-table subtraction, not a guess.
- **Context amplification** = a chain's input-side traffic (`input + cache_write + cache_read`) ÷ the tool-result tokens admitted into it. It answers: *how many times does a token I let into context get re-fed to the model?* It is reported for the **main thread alone**. Subagent turns (`isSidechain`) live in short contexts that die quickly; pooling them drags the average down and understates the thread you actually work in — on the author's rig, 382× pooled vs **1088× main-thread**.
- **Subagent compression** = tokens admitted *inside* subagent contexts ÷ tokens their results handed back to the parent. Subagents are **not free** — the report states their share of total spend outright (≈18% on the author's rig). The claim is not "subagents are cheaper"; it is "you pay ~18% overhead to avoid a ~1000× multiplier."
- **Cold context** = the **earliest assistant turn's** total input (`input + cache_write + cache_read`). At that instant no work has happened, so that number *is* the fixed overhead: system prompt, tool names, agent/skill descriptions, CLAUDE.md, memory. It is reported for main threads and subagent spawns separately, because every spawn re-pays it — 50.2K median at session start on the author's rig, 33.1K re-paid on each of 3,234 spawns. This is the cost that uninstalling actually fixes: removing two never-called MCP servers moved the median from 49.9K to 41.1K (**−17.5%**), even though tool schemas were already deferred — the tool *names* and server instructions load regardless.
- **Ghost tokens** = the three things an output-rewriting plugin claims to fix, measured rather than assumed. *Oversized results* (>4 KB) were **54%** of everything admitted to the author's main thread. *Repeat reads* (same path, identical result size, same session — so the file did not change) were **2%**: the marquee "dedupe your re-reads" trick is nearly worthless on a disciplined rig, which is exactly the sort of claim this section exists to check. *Exploratory reads* = whole-file reads of a path never edited anywhere in that session. That is not proof of waste — you often read to decide **not** to change something — but it is the pool an outline-first policy could shrink (2.2M tokens on the author's rig).
- **Dead weight** = MCP surfaces configured *and enabled* that were **never called**. Detection is deliberately narrow: a plugin only counts if it actually ships an MCP server (`.mcp.json` in its cache dir), so skill-only plugins are never falsely flagged. And the output says plainly that a plugin's **hooks and skills may still be working** while its MCP tools sit idle — a semgrep plugin whose hook lints every edit is not dead just because its MCP tools are.
- **Spend by project** = the cost of every usage record, booked to the git repository of the folder the record was made in. Linked worktrees and subfolders join their main repository; a submodule is its own project. A folder that no longer exists keeps its own name: joining it to whatever parent is still there could name the wrong project, so a renamed project shows up as two rows. Two repositories with one folder name are numbered (`api`, `api (2)`), and any user's home folder is shown as `~`, because its name is a person's name. The same names are used for time by project.
- **Spend by kind of work** = the [conventional-commit](https://www.conventionalcommits.org) type of the **next commit in the same session**. Spend leads up to a commit, so it takes that commit's type. A subagent looks for its own next commit first, then the main thread's, then any other in the session. The subject is taken from what git printed, or — for a quiet commit — from the `-m` text, the message file the agent wrote before it, or the `git log` right after it. If the log contradicts the message, the commit was probably refused by a hook and gets no type. A commit with no single readable type still ends the stretch before it, and that stretch is **unattributed**: skipping the commit would hand its spend to a later one. Limits: a long planning session that ends in one small `fix` counts as `fix`, and a session that switches topic before committing is not split. On the author's rig 23% stays unattributed. Of the 1,281 labels whose output names exactly one known commit, 1,228 (96%) match the type in the repository's own history.

Tool-result sizes are converted at 4 chars/token — a standard rough conversion, good enough for ratios, not exact. Source: [`packages/cli/src/audit.ts`](packages/cli/src/audit.ts), [`spend.ts`](packages/cli/src/spend.ts), [`commit-type.ts`](packages/cli/src/commit-type.ts), [`shell-scan.ts`](packages/cli/src/shell-scan.ts), [`project.ts`](packages/cli/src/project.ts).

## 4. Ranks

| VIBE | Rank |
|---|---|
| ≥ 8000 | Singularity Adjacent |
| ≥ 6500 | GIGACHAD SHIPPER |
| ≥ 5000 | Ship Machine |
| ≥ 3500 | Context Goblin |
| ≥ 2000 | Token Burner |
| ≥ 800 | Vibe Apprentice |
| < 800 | Prompt Peasant |
| no data | NPC (no vibes detected) |

## 5. Achievements

Source: [`packages/cli/src/achievements.ts`](packages/cli/src/achievements.ts). Each earned badge adds 50 points.

| Badge | Predicate |
|---|---|
| 💰 Token Billionaire | total tokens ≥ 1,000,000,000 |
| 🪦 Free Tier Martyr | ≥ 1M tokens **and** total cost < $1 |
| 🗄️ Cache Whisperer | cache-read share of all tokens > 90% |
| 🌐 Polyglot | 5+ languages in your LoC mix |
| 🐘 Monorepo Menace | a single repo > 100,000 LoC |
| 🔥 Streak Freak | commit streak ≥ 100 days |
| 🌙 3AM Committer | ≥ 10 commits between 00:00–04:59 |
| 💥 YOLO Force Pusher | ≥ 20 rebase/reset entries in your reflogs |

## 6. Anti-cheat, honestly

This is a **self-reported benchmark**. Here is exactly what we enforce and what we don't:

- **One GitHub account = one leaderboard entry.** Submits go through GitHub device-flow OAuth.
- **Sanity caps.** A submission is flagged `sus` (stored, but hidden from the board, the rank, and the public share/OG cards until reviewed) if any of these trip: LoC > 50,000,000 · tokens > 100,000,000,000 · more than 1M tokens claimed under $0.01 · tok/$ > 100,000,000 · VIBE > 50,000 · unknown achievement id. Source: [`packages/worker/src/validation.ts`](packages/worker/src/validation.ts).
- **Server-side plausibility scoring.** Beyond the static caps, each submit is checked against your GitHub account and history; tripping any of these stores the row as `sus` with a reason (hidden from the board until reviewed). Source: [`packages/worker/src/validation.ts`](packages/worker/src/validation.ts).
  - `inconsistent-breakdown` — the score components don't sum to the claimed VIBE (±max(50, 5%)).
  - `inconsistent-efficiency` — `tok_per_usd` doesn't match `tokens ÷ cost` (±10%).
  - `new-account-volume` — a GitHub account younger than 7 days claiming over 1B tokens.
  - `token-rate` — more than 2B tokens per day of account age (superhuman accumulation).
  - `velocity` — a jump of over 5B tokens versus your previous submit less than 24h earlier.
- **Rate limit:** 5 submits per hour per account.

We catch the blatant — client-side and now server-side, cross-checked against your GitHub account. We still can't catch the truly clever: a determined liar can hand-craft internally-consistent aggregates, and no benchmark can prevent that without shipping spyware, which we will not do. It's a meme benchmark: cheat and you're only lying to the group chat. Every leaderboard entry is GitHub-verified (device-flow OAuth), so at least the name attached to a lie is real.

## 7. Known limitations

- GitHub stars are capped at 500 repos (5 pages × 100).
- The price table is a snapshot; provider price changes land with the next release.
- Codex costs are per model, but only for models in the table; the rest are priced at `codex-default` and named in a warning.
- **Codex plan limits** (the `⏳` line) are the last `rate_limits` record Codex logged per home — what was used when it was written, not what is left now. A window whose reset time has passed prints "reset since last seen" instead of a stale percentage; no record means no line, never "0%". Claude Code logs carry no limit records, so there is no Claude line — getting one would need a network call, and the default run makes none.
- LoC counts lines you added, by file extension. Generated files are recognised by path and name only, so generated code under an ordinary name still counts.
- **Commits under an old email are missing until you name it** with `--author-email`. The scan warns only when it finds none of your commits at all.
- Offline percentile is a curve fit, not the real distribution. The live one replaces it when you publish, and only while the board has at least 20 coders.
- Repos nested *inside* another git repo **are** scanned (fixed 2026-07-12, [#6](https://github.com/master5d/viberuler/issues/6)): a `.git` does not end the walk, and each nested repo is counted from its own `git log`, so nothing is counted twice. Point `--scan-dir` at the umbrella root — pointing below it drops the umbrella repo's own commits.
- Cursor figures are an **estimated lower bound** — only per-conversation input tokens are stored locally (`state.vscdb`); output and server-side cache tokens are not, so a Cursor-heavy user is undercounted. The collector invents nothing (it counts only real input tokens, priced at a conservative sonnet-tier rate ≈ 333K tok/$); it can't fabricate cheap tokens. One honest nuance: since Cursor's counted ratio is ~333K tok/$, mixing it into your aggregate nudges tok/$ *toward* that value — so if your other tools already run leaner than ~333K tok/$, adding Cursor slightly lowers your displayed efficiency, and if they run richer, it slightly raises it. Either way it's a conservative real number, never a fabricated one.

## Root-cause attribution (`audit --why`)

`viberuler audit --why` partitions the audit's measured waste under the upstream **motif**
that most actionably explains it. It is **structural attribution, not proven causation** — a
motif precedes and correlates with the waste; the tool cannot replay the session to prove
counterfactually that the tokens would not have been spent. Cache economy (§"Cache economy"
above) is the one axis with a real counterfactual and is reported separately, never as a
motif.

Each waste event (a non-side Read result, or an Agent return) is attributed to **exactly
one** motif by precedence, so the totals are disjoint and sum to ≤ the measured waste (no
double-count). Source: [`packages/cli/src/root-cause.ts`](packages/cli/src/root-cause.ts).

| # | motif | detection rule | fix |
|---|---|---|---|
| 1 | `read-whole-then-reread` | a Read result of identical size to a prior read of the same path (the second+ read bought nothing) | slice large reads; trust the first read |
| 2 | `oversized-unslice` | a non-sliced Read result over 4 KB | head_limit/offset; paginate |
| 3 | `explore-wide-use-narrow` | a whole-file Read of a path never edited in the session | outline/grep first; read only what you'll touch |
| 4 | `subagent-result-bloat` | an Agent return above `SUBAGENT_RETURN_BUDGET_TOKENS` (2000); only the excess is attributed | subagents return files/summaries |

Precedence 1 > 2 > 3 (a repeat-read of an oversized whole file is owned by #1, counted once);
#4 is scored independently on Agent returns. The rendered section shows, per motif, the
attributable tokens/USD and the top offending paths, plus a total-attributed line — off by
default, shown only with `--why`.
