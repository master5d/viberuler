# viberuler.dev as the lab's open source showcase

Status: APPROVED, option A [owner 2026-12-31 «go на вариант A»]. Built the same day. Source: owner, 2026-12-31, «новый концепт витрина для всех open source project в лабе».
Design canvas (private): https://claude.ai/artifact/4ZFP1EmDMw6rtofRMRFFWL · Year data: `packages/worker/src/data/year-2026.json`.

## Intent

The home page stops being about one CLI and shows everything the lab has released. viberuler stays as the first tool
and keeps its leaderboard. This changes the users and goals in `docs/PRD.md`; the PRD is updated in the first slice.

## Approaches

| | What | For | Against |
|---|---|---|---|
| **A. One ruler** (recommended) | The page is a yellow ruler: 365 ticks = commits per day, releases pinned to their dates | The name explains the page; real data is the picture; the year report has a natural hiding place | Drops the dark Bureau look on the home page |
| B. Bureau register | Keep the dark identity, list projects as registered instruments | Smallest change, matches certificates | The joke fits measuring tools, not a steel-shop ERP or a course; looks like many dark developer pages |

A keeps the Bureau on certificates, OG images and stories: they are already shared, and changing them is a separate job.

## Page

1. Ruler hero: 13 pins. On a phone the ruler scrolls and opens at December.
2. Five tools that check: viberuler, mnemogate, basanite, lastcopy, awesome-checkup. Install command on each.
3. Five apps: SOVRN MindMap, Bulat (pictures), Echo, Melori, videofab.
4. Shelf: claude-design-skills, inspo, synergify-platform.
5. Leaderboard and `npx viberuler --submit`.

Easter egg: the red stop after December 31 opens `/2026`, the year report. No link in the menu.

Tokens: yellow `#FFC61A`, ink `#17181C`, red `#A1120D` (5:1 on yellow), paper `#F4F6F6`. Archivo variable width,
JetBrains Mono for commands only. Fonts are self-hosted, so the page makes no third-party request.

## Slices, each with its check

1. PRD, `DESIGN.md`, `src/data/projects.ts` + year data. Check: a test fails on a project without URL, licence, date.
2. Home page and `/2026`. Check: worker tests; Lighthouse accessibility 100; no sideways scroll at 390 px.
3. OG image, `lang`, `<main>`, sitemap, security headers. Check: route tests.
4. Audit fixes below, then CLI 0.9.0. npm publish needs the owner's passkey.
5. Deploy, live check, fresh `--submit` by the owner.

Must not change: `/u/*`, `/og/*`, `/story/*`, `/card`, `/badge/*`, `/api/*`, the payload, the VIBE formula.

## Rulings made while building

- No versions, stars or download counts on the page. Why: they go stale in silence. Cost if wrong: one field per project.
- No coder avatars on the home board. Why: they load from GitHub, and the page promises no third-party request.
- The contact form stays, folded in the footer. Why: links to `#contact` and `/api/contact` already exist.
- Fonts, pictures and `site.js` are Workers static assets. Why: no Worker run per file, and no inline script under CSP.
- `no-transform` on `/` and `/2026`. Why: Cloudflare Web Analytics adds its own script to HTML, which breaks the promise
  of no third-party request. Cost: these two pages no longer appear in Web Analytics; certificates still do.
- Only the Claude and OpenAI prices were read again. The Gemini and open-weight rows keep 2026-09-27, and the code says so.

## Inventory, GitHub 2026-12-31

29 public repositories: 20 own, 9 forks. 13 go on the page.

| Project | Opened | Licence | Published | Before it goes on the page |
|---|---|---|---|---|
| claude-design-skills | 03-27 | MIT since 12-31 | GitHub, 47 stars | done: licence, authors' notices, install path |
| viberuler | 07-07 | MIT | npm 0.8.0 | set the GitHub homepage |
| synergify-platform | 08-06 | MIT | source | write the GitHub description |
| inspo | 10-02 | CC BY 4.0 | source | |
| awesome-checkup | 10-07 | MIT | npm 0.2.1 | |
| bulat | 11-10 | MIT | source | |
| echo, melori, videofab | 12-22 | MIT | source | |
| mnemogate | 12-25 | MIT | PyPI 0.4.0 | |
| basanite, lastcopy | 12-28 | MIT | PyPI 0.1.0 | |
| sovern-mindmap | 12-30 | Apache 2.0 | live demo | |

Dates are repository creation, US Central. Not one repository has a GitHub Release; seven came out in the last ten days.

Left out: claude-personal-skills (no licence, no README), tochka-sborki (personal site; its description still names the
course), ts-gitbook, library-site, liver-flush-constructor, master5d, master5d.github.io, and the forks (ARTEX,
harnessrouter, impeccable, tauri, transcribe-rs, theseus-research, speakrs, vad-rs, rodio).

Downloads: viberuler 2,268 (npm, since July), awesome-checkup 653 (npm); last month on PyPI mnemogate 623, lastcopy 146,
basanite 132. Registries count bots and mirrors, so the page does not show these as users.

## Audit of viberuler

Baseline: 405 tests green, types clean, Lighthouse mobile accessibility 93, best practices 100, SEO 100.

| # | Level | Finding | State |
|---|---|---|---|
| 1 | High | With a GitHub noreply email (`id+login@...`) the CLI finds 0 commits and 0 lines: `+` was escaped into a regex operator. Reproduced on published 0.8.0 | Fixed in source, test added; in 0.9.0 |
| 2 | High | Only one git email is counted. After an email change the older history disappears | Fixed: `--author-email`, repeatable; a warning when no commit is yours |
| 3 | High | Prices are of 2026-09-27. Seven Codex model names, 16.7B tokens on the lab rig, fall to a default rate. Newer Claude models (Opus 5.6, Fable 5.2) take a generic row with no warning | Fixed: rows read from both price pages on 2026-12-31; a Claude model without a row is named. `codex-pool` and `codex-floor` are gateway aliases and stay on the default rate, with a warning |
| 4 | High | 2,268 downloads, one coder on the board. Finding 1 may be one reason; not proven | Open |
| 5 | Medium | Two runtime-dependency advisories (moderate): satori SVG escaping, through `workers-og` | Open, waits for `workers-og`: it carries its own copy of satori, so an npm override changes nothing in the deployed code. We serve the PNG, never the SVG. `ws` and `vitest` advisories are fixed |
| 6 | Medium | Home page has no `og:image`, `lang` or `<main>`; `/sitemap.xml` is 404; no CSP or `nosniff` | Fixed. CSP on the two new pages, `nosniff` everywhere |
| 7 | Medium | Git scan walks into test fixtures inside repositories and prints failures | Fixed |
| 8 | Low | `PRIVACY.md` says ten fields, the payload has fourteen; `CONTRIBUTING.md` says 188 tests; `DESIGN.md` says there is no web interface; `BACKLOG.md` lists Show HN as not posted, it was on 2026-10-08 | Fixed |
| 9 | Low | Dependabot PR #32 open since 2026-11-09 | Fixed: the PR had conflicts, the same bump went in by hand |
| 10 | Medium | Errors in most route handlers skipped the JSON 500 answer: the promise was returned without `await` | Found while building, fixed |
| 11 | Low | `HEAD` requests got 404 on every page | Found on the live check, fixed |

Do not run `--submit` before 2 and 3 are done: today's score on the lab rig was 2,961, the certified one is 7,274.
