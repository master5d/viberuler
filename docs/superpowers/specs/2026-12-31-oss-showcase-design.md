# viberuler.dev as the lab's open source showcase

Status: DRAFT, waits for the owner's `go`. Source: owner, 2026-12-31, «новый концепт витрина для всех open source project в лабе».
Design canvas (private): https://claude.ai/artifact/4ZFP1EmDMw6rtofRMRFFWL · Year data: `2026-12-31-lab-year.json`.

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

## Inventory, GitHub 2026-12-31

29 public repositories: 20 own, 9 forks. 13 go on the page.

| Project | Opened | Licence | Published | Before it goes on the page |
|---|---|---|---|---|
| claude-design-skills | 03-27 | **none** | GitHub, 47 stars | add a licence; it bundles others' skills, check their terms |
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
| 1 | High | With a GitHub noreply email (`id+login@...`) the CLI finds 0 commits and 0 lines: `+` was escaped into a regex operator. Reproduced on published 0.8.0 | Fixed in source, test added; not on npm yet |
| 2 | High | Only one git email is counted. After an email change the older history disappears | Open |
| 3 | High | Prices are of 2026-09-27. Seven Codex model names, 16.7B tokens on the lab rig, fall to a default rate. Newer Claude models (Opus 5.6, Fable 5.2) take a generic row with no warning | Open |
| 4 | High | 2,268 downloads, one coder on the board. Finding 1 may be one reason; not proven | Open |
| 5 | Medium | Two runtime-dependency advisories (moderate): satori SVG escaping, through `workers-og` | Open |
| 6 | Medium | Home page has no `og:image`, `lang` or `<main>`; `/sitemap.xml` is 404; no CSP or `nosniff` | Open |
| 7 | Medium | Git scan walks into test fixtures inside repositories and prints failures | Open |
| 8 | Low | `PRIVACY.md` says ten fields, the payload has fourteen; `CONTRIBUTING.md` says 188 tests; `DESIGN.md` says there is no web interface; `BACKLOG.md` lists Show HN as not posted, it was on 2026-10-08 | Open |
| 9 | Low | Dependabot PR #32 open since 2026-11-09 | Open |

Do not run `--submit` before 2 and 3 are done: today's score on the lab rig was 2,961, the certified one is 7,274.
