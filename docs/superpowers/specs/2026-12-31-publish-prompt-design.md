# Publish prompt after every scan

Status: APPROVED [owner 2026-12-31 «go на вариант 1»]. Ships in CLI 0.10.0.

**Why.** The board has one coder. Publishing was hidden behind a flag. The owner wants publishing to be the default.

**Approaches.** (1) Ask after every scan, Enter = yes: picked. (2) Ask once, then publish by itself: people forget they
agreed. (3) Publish without a question: exposes spend without consent.

**Behaviour.** A plain scan in a terminal prints the card, then the payload, then the question. Yes: live percentile,
GitHub device flow, submit. Anything else: nothing is sent, exit code 0. The payload keeps its fourteen fields.

**Non-goals.** No remembered consent. No new payload fields. No server change.

## Rulings

- `--since` and an empty scan do not ask. A window is not the whole rig and would replace the full result. Cost if
  wrong: one flag away, `--submit` still works.
- `--no-submit` added, and it wins over `--submit`. People who never publish need a way out of the question.
- The live percentile moved behind the answer, also for `--submit`. Before, `tok_per_usd` was sent before the y/N,
  against PRIVACY.md. So the shown `vibe_score` can move after the yes; the CLI prints the final value.
- `--submit` prompt changed from y/N to Y/n, the same question everywhere.
- A narrow `--scan-dir` still asks, because many rigs need that flag for a full scan. The CLI names the scanned folders
  and says that a yes replaces the current entry.
- `payload --submit` is now an error. Before, it published although `payload` promises to send nothing.
- Input typed during the scan is dropped, and a closed terminal is a no. Otherwise a stray Enter could publish.
