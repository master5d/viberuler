<p align="center">
  <img src="assets/viberuler-terminal.svg" width="760" alt="npx viberuler demo">
</p>

<h1 align="center">viberuler</h1>
<p align="center"><b>The benchmark for vibe coders.</b><br>How hard do you actually vibe? There's only one way to find out:</p>

```bash
npx viberuler
```

<p align="center">
  <a href="https://www.npmjs.com/package/viberuler"><img src="https://img.shields.io/npm/v/viberuler?color=blueviolet" alt="npm"></a>
  <a href="https://github.com/master5d/viberuler/actions"><img src="https://img.shields.io/github/actions/workflow/status/master5d/viberuler/ci.yml" alt="ci"></a>
  <img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fviberuler.dev%2Fapi%2Fstats-badge" alt="tokens benchmarked">
  <img src="https://img.shields.io/badge/network-only%20after%20you%20say%20yes-69f0ae" alt="network only after you say yes">
</p>

---

## What it does

`viberuler` scans your machine — locally, in seconds — and computes your **VIBE SCORE**:

| Signal | Source | Flex |
|---|---|---|
| 🧠 tokens burned | Claude Code + Codex session logs (+ your LiteLLM gateway, opt-in) | `1.2B tokens` |
| 💸 **tokens per dollar** | tokens ÷ spend (bundled price table) | `6.5M tok/$ — TOP 3%` |
| ⚡ LoC shipped | lines **you** added, in **your** commits, minus generated output | `312K LoC` |
| ⚙️ machine noise | generated lines you committed, and their share of your diff | `163K · 33% of diff` |
| 📦 projects | repos where *you* authored commits | `47 projects` |
| 🔥 streak · cadence | consecutive commit days, and commits per **active** day | `212-day streak · 8.4/day` |
| 🏆 achievements | see below | `Token Billionaire` |
| 🤖 agents in the stable | marker dirs of known coding agents in your home | `4 agents · Claude Code · Codex · Antigravity` |
| ⏳ Codex plan headroom | the `rate_limits` records Codex already writes to its session logs — not scored, not sent | `5h 12% used · resets in 45m · week 2% used` |

Then it prints a scorecard you'll screenshot before you can stop yourself.

**`tokens per dollar` is the headline stat.** Anyone can burn tokens. Burning them *efficiently* is the game.

**Tokens are casino chips.** They're denominated the way they are so spending them
doesn't feel like spending money — and every new way of working (vibe it, ramble it,
let the agent figure it out) lowers the effort and raises the burn. viberuler is the
cashier's window: it converts the chips back into dollars — API-equivalent, total and
per platform — *before* you sit back down at the table.

**LoC counts what you wrote, not what you have.** It used to be the size of your repo trees — which credited you with vendored code you never touched and with every line a compiler emitted. Now it's the lines you added in your own commits, generated output excluded. That cut the author's own headline number by 17%, and we shipped the smaller true one. [Why, in detail →](METHODOLOGY.md#loc-is-what-you-wrote)

**The excluded lines are still shown.** A third of the author's diff turned out to be machine output — regenerated types, bundles, lockfiles. It isn't scored and never leaves your machine; it's a baseline to shrink. A number you can't see is a number you can't reduce.

**It's a mirror, not a performance review.** Every number here is scoped to one machine and one person: yours. Score a junior on tokens burned and you'll get a junior who burns tokens — Goodhart shows up inside a week, and you paid for the tokens. Screenshot it, flex it, compare it with people who opted in; the moment it lands in someone's perf review it stops measuring anything at all.

<p align="center">
  <img src="assets/demo.gif" width="700" alt="viberuler scanning locally and printing the scorecard: projects, LoC, tokens, tokens-per-dollar, streak, rank">
</p>

## The ranks

`Prompt Peasant` → `Vibe Apprentice` → `Token Burner` → `Context Goblin` → `Ship Machine` → `GIGACHAD SHIPPER` → `Singularity Adjacent`

(No data? You get `NPC (no vibes detected)`. We're sorry. We're not sorry.)

## Achievements

| | | |
|---|---|---|
| 💰 **Token Billionaire** — ≥1B tokens | 🪦 **Free Tier Martyr** — ≥1M tokens under $1 | 🗄️ **Cache Whisperer** — >90% cache reads |
| 🌐 **Polyglot** — 5+ languages | 🐘 **Monorepo Menace** — 100K+ lines authored in one repo | 🔥 **Streak Freak** — 100-day streak |
| 🌙 **3AM Committer** — 10+ night commits | 💥 **YOLO Force Pusher** — 20+ history rewrites | 🎰 **High Roller** — $1,000+ API-equivalent burned |
| 🎲 **Table Hopper** — $1+ of burn on 3+ platforms | | |

## The leaderboard

```bash
npx viberuler
```

After the scorecard the CLI shows the exact JSON and asks whether to publish it. Enter means yes, `n` means no. Use `--no-submit` to skip the question, or `--submit` to publish from a script (add `--yes`).

Say yes: GitHub device-flow login → your score goes live at `viberuler.dev/u/<you>` as a **Certificate of Vibe Measurement** (LoC · tok/$ · streak · agents · rank · title), built for flexing. Global rank. Efficiency percentile. Prefilled share links — X · LinkedIn · Facebook · Bluesky.

**Share to Stories** — the certificate page also renders a vertical 9:16 **story card** (Spotify-Wrapped-style stat reveal) and a *Share to Stories* button. On mobile it hands the card straight to your phone's native share sheet — Instagram, WhatsApp, Facebook, Messenger; on desktop it downloads the card to post. (Stories are app-only, so this is the only way in — same mechanism Wrapped uses.)

## Privacy (read this, HN)

- The scan is local. The default run makes **zero network calls until you say yes** to the publish question. `n`, Ctrl+C, `--json`, CI and any run without a terminal send nothing, unless you pass `--submit --yes`.
- Publishing sends **aggregates only** — fourteen fields: aggregate stats, achievement ids, your coding-agent names, commit streak, and ship outcomes (features shipped / PRs merged). No paths, no repo names, no prompts, no code. Ever.
- Before anything is sent, the CLI prints the **JSON payload** and asks. After your yes it recalculates two numbers against the live board, `vibe_score` and `breakdown.efficiency`, and prints them.
- `--share` also sends nothing: it *prints* a URL carrying your display numbers. Opening or posting that link is your choice, and the card it renders is marked unverified.
- Time metrics come from timestamps already inside your transcripts. Nothing watches your screen, and no window titles, paths, or filenames are read, stored, or sent.
- Don't trust us — read the ~140 lines: [`packages/cli/src/payload.ts`](packages/cli/src/payload.ts) and [`packages/cli/src/submit.ts`](packages/cli/src/submit.ts). Details: [PRIVACY.md](PRIVACY.md).

## The math

Full formula, price table, normalization and honest disclaimers in [METHODOLOGY.md](METHODOLOGY.md). Short version:

```
VIBE = 1000·log₁₀(1 + LoC/1000)          # shipping volume
     +  500·log₁₀(1 + tokens/1M)         # AI leverage
     +  800·efficiency_percentile        # tokens/$ vs the world
     +  300·log₁₀(1 + projects·10)       # breadth
     +  min(streak, 365) + 50·achievements
```

Logarithms everywhere — whales get compressed, newcomers have room to climb.

## Monthly recap

```bash
npx viberuler wrapped --month 2026-06
```

Your **Vibe Wrapped** for the month — commits, busiest day, streak, top language, and Claude Code tokens/cost for that window. 100% local; screenshot and flex.

## Flags

```
npx viberuler                # scan + scorecard, then asks whether to publish
npx viberuler --no-submit    # scan + scorecard only, no question
npx viberuler audit          # audit your rig — see below
npx viberuler --submit --yes # publish without a question, for scripts
npx viberuler payload        # show what publishing WOULD send
npx viberuler --json         # machine-readable
npx viberuler --scan-dir ~/code --since 2026-01-01
npx viberuler --scan-dir ~/work --scan-dir ~/oss   # repeatable — scans ALL repos under each root
npx viberuler --author-email old@example.com       # repeatable — also count commits under an older email
npx viberuler --github <handle>   # add your stars (one network call)
npx viberuler --share        # print a shareable card URL (nothing is sent)
npx viberuler audit --idle-gap 5             # pause (minutes) that stops counting as attention
npx viberuler audit --compare 2026-06-01..2026-07-01   # that window vs the equally long one after it
npx viberuler audit --market   # reprice your mix at live market rates (one catalog GET, opt-in)
```

A bare run scans every git repo under your **home dir**. If your code lives elsewhere (or in several places), point `--scan-dir` at each root — it's repeatable, and every metric (LoC, commits, features, PRs) is summed across all repos found, so your certificate reflects your whole body of work, not one project.

Only commits under your current git `user.email` count by default. If you changed address, or switched to GitHub's private one, name the older ones with `--author-email`. They are used locally and never sent.

## Rig audit

```bash
npx viberuler audit
```

Your **tokens per dollar** score says how efficiently you burn tokens. `audit` says how efficiently your *rig* is set up. 100% local, reads your Claude Code transcripts:

<p align="center">
  <img src="assets/demo-audit.gif" width="700" alt="viberuler audit: cache economy, context amplification, subagent compression, cold context, ghost tokens, and dead MCP weight">
</p>


- **Token economy** — cache-hit rate, and what prompt caching actually saved you in API-equivalent dollars.
- **Context amplification** — how many times the average token you admit gets re-read on later turns. Measured on the **main thread alone**: pooling in short-lived subagent contexts halves the number and understates what a token really costs in the thread you live in. (On a real rig: **1088×**.)
- **Subagents** — how hard they compress: work pulled in *inside* a subagent vs the summary handed back. They aren't free (they cost real overhead), but at 1000× amplification, keeping tokens out of the main thread is the whole game.
- **🧊 Cold context** — what a session costs *before you type a word*: system prompt, tool names, agent and skill descriptions, memory. Every subagent spawn re-pays it. (On a real rig: **50.2K tokens** at session start, **33.1K** re-paid on each of 3,234 spawns.)
- **👻 Ghost tokens** — the tokens an output-rewriting plugin promises to save you, measured instead of promised. Oversized results (>4KB) were **54%** of everything admitted; the famous "dedupe repeat reads" trick was worth **2%**.
- **Top tools** — which tools are actually filling your context, ranked by calls and by tokens.
- **☠️ Dead weight** — MCP servers and plugins that load on every session, spawn a process, inject their tool schemas… and get **called zero times**.

That last one is the point. On the author's rig it found two MCP servers burning **1.5 GB of RAM across 76 processes** for **0 calls in 10,700+ sessions**. Removing them dropped the median cold context from 49.9K to 41.1K tokens — a **17.5%** discount on every session since, and proof that deferred tool schemas do *not* make an unused server free.

Measuring beats guessing, which is an awkward conclusion for a tool that scores you on vibes.

### Spend by project and by kind of work

What the money went into, from your own transcripts. No model reads them, nothing is sent:

```
SPEND BY PROJECT
  api                  $412.30   58.9%
  web                  $201.75   28.8%
  +3 more               $85.95   12.3%

SPEND BY KIND OF WORK (type of the next commit in the session)
  feat                 $298.10   42.6%
  fix                  $154.00   22.0%
  docs                  $62.90    9.0%
  unattributed         $185.00   26.4%
    no commit in the session: $71.20
    after the last commit: $58.80
    commit without a type: $55.00
```

(Example figures.) A project is the git repository a session worked in; worktrees count
towards their main repository. The kind comes from your [conventional commits](https://www.conventionalcommits.org):
spend belongs to the commit it led up to. Spend without a clear sign stays *unattributed*,
with the reason. Both tables add up to the total. How it is read:
[METHODOLOGY](METHODOLOGY.md#rig-audit-audit).

### Context waste — sizes and levers, never a savings claim

A crowded genre of tools promises to cut your tokens "by up to 90%". They're real
projects; none of them publishes a methodology behind the number. `audit` takes the
other side: it names where context went, on your own transcripts.

```
CONTEXT WASTE
  5.7M tok · 2,555 calls   oversized single results          → slice / grep before read
  2.2M tok · 4,068 calls   subagent-returned tokens          → tighter subagent contracts
  1.9M tok · 3,394 calls   whole-file reads never edited     → outline-first / symbol reads
```

Three rules hold this honest, and they are enforced in the output, not just in docs:

- **No "you would save N%".** The counterfactual is unknowable — a read that changed
  nothing may be the read that told you *not* to change something.
- **No total.** The classes overlap by construction (an oversized read can also be
  exploratory), so summing them would double-count and manufacture a headline.
- **`audit --compare A..B`** puts two windows side by side — install an optimizer,
  compare before and after — and labels the delta an *observation, not causation*,
  because workload differs between windows. A window with no sessions says "not enough
  data" instead of printing a flattering zero.

### Your mix at market rates (`audit --market`)

The chips-to-dollars view, extended to the whole exchange: your measured token mix,
repriced at the list rates of a curated set of current models — open-weight flagships
(Kimi K3, DeepSeek, GLM, Qwen, Llama, MiniMax) and the closed tiers. Rates come from
**one anonymous GET** to the OpenRouter public catalog (this flag is opt-in network,
like `--github`), cached locally for a day, with an offline fallback to a bundled
snapshot — the output labels which source answered. Arithmetic, not advice: tokenizers,
quality, and cache mechanics differ, so the table says what your volume costs per
counter, never what you would save.

The same table answers **maximum AI performance per dollar**: where the catalog carries
an Artificial Analysis intelligence index, each counter shows what **one index point
costs** on *your* mix (`$/pt`), the ranking is by that, and the cheapest wears 🏆 —
points-per-dollar was the first cut, but it reads `0.00` on every row once a mix gets
into the billions of tokens, while `$12.77/pt vs $688.51/pt` stays legible at any
scale (same ordering, upside down). Models without a published
score say so and trail the list — an unknown is not a zero. The index is a third-party
benchmark of the model, not of your workload; the crown marks the cheapest intelligence,
not the most of it.

Self-hosted models get the same honesty: set `VIBERULER_LOCAL_RATE=<USD/Mtok>` (and
optionally `VIBERULER_LOCAL_MODELS=local,mlx` prefixes) to price your gateway's local
models at your own electricity + hardware rate instead of $0. You compute the rate;
viberuler applies it and marks it self-reported.

### Share without signing in

```bash
npx viberuler --share
```

Prints a card URL you can post anywhere. The image renders from the data in the link —
no account, no submit, nothing written to the database — and is branded
**SELF-REPORTED · UNVERIFIED** with no rank on it. The GitHub-verified certificate at
`/u/:login` stays the only ranked surface.

### Your own hours

The card and `audit` also report time derived from transcript timestamps — attention
time (gaps longer than `--idle-gap` don't count) against wall-clock. No daemon, no
window tracking, nothing watching your screen.

## Statusline

Put your score where your ego lives — ready-to-paste snippets for **Claude Code**, **Starship**, **oh-my-posh**, **tmux**, and raw shell prompts in [`integrations/statusline/`](integrations/statusline/). One cache file, sub-millisecond reads:

```
Fable 5 · ⚡3982 Context Goblin · 481.5K tok/$
```

## Roadmap — PRs welcome

- [x] Claude Code collector (tokens, cost, cache-hit dedup)
- [x] Codex collector
- [x] Cursor collector (input-side lower bound, estimated)
- [x] Gemini CLI collector
- [x] Antigravity CLI collector
- [x] Cline / Roo Code / KiloCode collectors (one parser, three forks)
- [x] Multi-agent rigs — repeatable `--agent-home`, plus `CODEX_HOME` / `CLAUDE_CONFIG_DIR`
- [ ] **[Windsurf](https://github.com/master5d/viberuler/issues/3)** / **[Aider](https://github.com/master5d/viberuler/issues/4)** collectors — `good first issue`
- [x] Vibe Wrapped — monthly recap card
- [x] Time metrics — session wall-clock & attention time from transcripts ([#21](https://github.com/master5d/viberuler/issues/21))
- [x] `--share` — a self-reported card URL you can post without signing in (unverified by design)
- [x] Context-waste classes in `audit` + `--compare A..B` — sizes and levers, never savings claims
- [x] Codex plan headroom — 5h / weekly used share and time to reset, read from the `rate_limits` Codex already logs (no network), one line per Codex home
- [x] `--author-email` — count your work under older git addresses too
- [ ] Team leaderboards

**Want your agent on the board?** A collector is ~70 lines and a test: two methods,
*is this agent here* and *what did it burn*. [CONTRIBUTING.md](CONTRIBUTING.md) walks
through it, including the two parsing traps that already bit us. Draft PRs are fine —
you don't have to finish it before asking.

### Multi-agent rigs

If your agents don't live in your home directory, point at them — every extra root
is searched, and mounting the same logs twice never double-counts:

```bash
npx viberuler --agent-home C:\agents\Claude --agent-home C:\agents\codex
```

`CODEX_HOME` and `CLAUDE_CONFIG_DIR` are honoured automatically, so if you already
relocate your agents the normal way, there is nothing to pass.

**Several subscriptions?** Normal. A Claude plan plus a ChatGPT/Codex one plus
Cursor all land on the same card: each platform is its own collector, and the
per-agent legend prices each platform's traffic separately — that dollar figure
is what *that* subscription was worth in API-equivalent terms. Two accounts of
the same platform (work + personal Claude) merge into one line; to split them,
run once per account with `VIBERULER_AGENT_HOMES` pointing at a single home
(details in [METHODOLOGY](METHODOLOGY.md#2-cost-model)).

## Stack

TypeScript CLI (one runtime dep: `picocolors`). Backend: Cloudflare Worker + D1, OG images rendered in-worker by satori — [`packages/worker`](packages/worker). Font: JetBrains Mono (OFL). MIT.

---

<p align="center"><i>Your prompts never leave your machine. Your score never leaves the group chat.</i></p>
