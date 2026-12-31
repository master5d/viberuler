# viberuler

**The benchmark for vibe coders.**

```bash
npx viberuler
```

Scans your rig locally (Claude Code/Codex logs + git repos), computes your VIBE SCORE — LoC shipped, tokens burned, and the headline stat: **tokens per dollar** — and prints a scorecard built for screenshots.

- The scan is local. After the scorecard the CLI shows fourteen aggregate fields and asks whether to publish them on the public board at [viberuler.dev](https://viberuler.dev) under your GitHub name. Enter means yes. No request is made before your answer.
- `--no-submit` skips the question. `--json`, CI and runs without a terminal never ask, and send nothing unless you pass `--submit --yes`.
- Full docs, methodology, and the animated glory: [github.com/master5d/viberuler](https://github.com/master5d/viberuler)
