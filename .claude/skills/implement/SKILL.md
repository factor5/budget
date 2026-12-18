---
name: implement
description: "Build work the author has already decided (a feature spec in docs/specs, or an idea from ROADMAP.md), test-first where a test belongs, then review and ship it."
disable-model-invocation: true
---

Implement the work the author points at: a spec in `docs/specs/<feature>.md` written by `/feature-spec`, or a part of one.

1. **Decisions first.** Read the spec and state its title and date before starting. If something the build needs is not decided, stop and ask, or run `/feature-spec`; never decide it yourself (CLAUDE.md: no code before decisions). If the author passed a spec or part that's ambiguous, ask.
2. **Branch.** Start on a fresh branch from `origin/main` (`/new-task`). One change per PR: if the spec says the build takes several PRs, do only the next one.
3. **Read the area.** `README.md`, `tests/README.md`, the spec, and the file table in CLAUDE.md (screens in `app.js`, the sheet in `backend.js`, the counting in `report-calc.js`, texts in `i18n.js`).
4. **Build in vertical slices.** Call the Skill tool with "tdd" for wiring and logic that could break silently, at seams agreed with the author.
5. **Check as you go.** There is no build or typecheck step. Run the tests you touch often (`npx playwright test <file> -g "<name>"`, or `npx playwright test <file>` for a whole area) and `tools/check.sh` once at the end.
6. **Commit** in house style (`<Screen>: <what changed>`) to the task branch. Update the docs the change affects (tick it in `ROADMAP.md` and move it to Done with the date and a link to the spec; the README's user-facing text) in the same PR.
7. **Review.** Call the Skill tool with "spec-review" (fixed point `origin/main`). Fix what it finds and commit the fixes on top.
8. **Ship.** Finish with `/ship` (version bump, checks, push). Say what changed and that the author tries it on the phone to decide how it feels; never claim it feels better.
