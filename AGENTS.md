# Nanoscope — Agent Instructions

## Skills (required)

This repo vendors **Superpowers** process skills under `.cursor/skills/superpowers/` and software-engineering skills under `.cursor/skills/software-engineering/`.

Before acting on a task, check and **read the matching `SKILL.md`**, then follow it:

| Situation | Skill |
|-----------|--------|
| Starting work / unclear request | `superpowers/using-superpowers`, then `superpowers/brainstorming` |
| New feature or behavior change | `brainstorming` → design → `writing-plans` → implement |
| Bug / unexpected behavior | `systematic-debugging` (root cause before fix) |
| Implementation | `test-driven-development` |
| About to claim done / PR | `verification-before-completion` |
| Multi-step plan execution | `executing-plans` or `subagent-driven-development` |
| Review before merge | `requesting-code-review` |
| Nanoscope domain (scope/LA/USB) | `software-engineering/nanoscope-instrument` |
| General engineering quality bar | `software-engineering/engineering-standards` |

Announce briefly: `Using [skill] to [purpose]`.

User instructions in this file override skill defaults when they conflict.

## Project map

- `agent/` — Python FastAPI host agent (USB BitScope Nano BS10 + simulator)
- `web/` — React/Vite instrument UI
- `docs/superpowers/` — designs and implementation plans
- `scripts/` — bootstrap, run-app, build-ui

## Engineering defaults

- Prefer TDD for agent protocol and capture logic; Vitest for display math/UI units.
- Do not commit unless the user asks.
- Do not claim hardware stream/`T` mode or real trigger until implemented — be honest about soft `D` dumps and gaps.
- Prefer small, reviewable changes; fix Critical/Important review findings before continuing.
