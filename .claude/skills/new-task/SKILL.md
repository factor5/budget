---
name: new-task
description: Start any new task in the budget (Разходи) repo on a fresh branch from origin/main. Use at the start of every task that will change files, before the first edit.
---

1. `git status --porcelain`. If there are uncommitted changes that are not yours, stop and ask the author.
2. `git fetch origin main`.
3. Pick a short, descriptive kebab-case branch name for the task (`repeat-entry`, `month-limits`, `fix-undo-offline`). Never reuse a branch that already had a PR merged; never reuse the session's fixed `ccr-…` branch.
4. `git switch -c <name> origin/main`.
5. Read what the task touches (see CLAUDE.md): the README section, `docs/specs/<feature>.md` if there is one, and `tests/README.md` before writing tests.
6. A new feature, or a behaviour change no spec covers? Run `/feature-spec` before writing code.
