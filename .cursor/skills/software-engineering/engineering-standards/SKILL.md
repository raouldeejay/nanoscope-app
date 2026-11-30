---
name: engineering-standards
description: >-
  General software engineering bar for Nanoscope and similar repos. Use when
  implementing features, refactoring, reviewing diffs, or when quality/process
  tradeoffs appear (YAGNI, TDD, honesty about limits, small PRs).
---

# Engineering standards

## Defaults

- **Root cause before fix** — pair with `systematic-debugging` for bugs.
- **TDD for behavior** — failing test first for agent/protocol/capture and pure UI math; pair with `test-driven-development`.
- **Verify before “done”** — run the relevant tests; pair with `verification-before-completion`.
- **YAGNI / small diffs** — no speculative frameworks; match existing style.
- **No silent behavior change** — UI that looks wired must drive the agent, or be labeled stub/disabled.
- **Evidence over assertion** — don’t claim soak/hardware success without a run.

## Reviews

- After substantial work, request review (`requesting-code-review` / Bugbot).
- Fix Critical and Important findings before starting the next feature slice.

## Commits / PRs

- Commit only when the user asks.
- Prefer focused commits; message explains *why*.
