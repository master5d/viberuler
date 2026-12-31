# `audit`: spend by project and by kind of work

Date: 2026-12-31. Approved: [owner 2026-12-31 «1 да и сразу делай»]. Source: intake NAUTILUS#631 (pattern only, no code taken).

## Why

`audit` shows what the rig spent, not what the spend went into. The transcripts already hold the answer: the folder of
every record, and the commits made in the session.

## Goals and limits

- Two tables: spend per project, spend per kind of work. Each adds up to the total spend of the report.
- Spend without a clear sign is shown as unattributed, with the reason. It is never guessed.
- Local only: no model, no network, no change to the 14 submit fields.
- Not built: success or complexity scores, cloud labels, a project × kind table.

## Approaches

1. **Next commit in the transcript (chosen).** Spend goes to the first commit that follows it in the session.
2. Match transcripts to `git log` by time. Needs every repo on disk; parallel sessions in one repo would swap spend.
3. Ask a model to label sessions. Breaks "local, no model".

## Rulings

- What: the kind comes from the conventional-commit type of the next commit. Why: it is the only label written by the
  author. Cost if wrong: long planning before a small `fix` lands on `fix`; METHODOLOGY says so.
- What: a subagent's spend looks for its own next commit first, then for the main thread's, then for any in the session. Why: most
  subagents never commit. Cost if wrong: parallel subagents can share one label.
- What: a commit whose subject is not visible, not conventional, or mixed with another type in one command is a commit
  without a type; spend before it is unattributed. Why: skipping it would hand its spend to a later commit.
- What: a project is the git repository of the record's folder; worktrees join their main repository. A folder that no
  longer exists keeps its own name. Why: joining it to an existing parent can name the wrong project.
- What: a subject comes from git's own output, the `-m` text, the message file written before, or the log after; when
  two of them disagree there is no type. Why: agents commit with `-q -F file`, and git then prints nothing (81% of the
  spend on the owner's rig had no label without this). Cost if wrong: a missing label, not a wrong one.
- What: commands are read by a small linear shell scanner, not by regular expressions. Why: review found text about
  commits taken for commits and quadratic time on large commands. Cost if wrong: one more file to maintain.
- What: same-named repositories are numbered, home folders are `~`. Why: a parent folder can be a user name.
- What: network paths (`\\server\…`) are named without touching them. Why: `audit` promises zero network calls.
- What: `--json` carries project names, never full paths.
- What: the time-by-project line of `audit` uses the same project names, so the two lists do not disagree.
