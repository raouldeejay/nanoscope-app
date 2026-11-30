@AGENTS.md

## Working alongside Cursor

Cursor may be editing this working tree at the same time. Before editing a file, check `git status`/`git diff` for in-progress changes and don't overwrite them; prefer a separate git worktree for larger tasks. Hand off through `docs/superpowers/` plans and specs.

Claude can delegate to Cursor's CLI (`cursor-agent`):
- **`cursor-review` skill** — independent read-only review of a diff; use before claiming a larger change done.
- **`cursor-task` skill** — dispatch self-contained, test-verifiable subtasks to Cursor in an isolated worktree, then review and integrate. Consider it when executing a plan with independent tasks; do small or context-heavy work yourself.
