---
name: ship
description: Finish a change in the budget (Разходи) repo - version bump if needed, docs, full checks, commits in house style, push to the task branch. Use when the work for a task is done.
---

1. Confirm you are on the task's own branch, not `main` or a fixed `ccr-…` branch (otherwise run `/new-task` and move your changes).
2. If the change touches anything the app serves (`sw.js`, its `SHELL` files, `icons/`), run `node tools/bump.js` once for the pull request. Don't bump again for later commits on the same branch unless main moved past your version.
3. Update in the same PR: texts in both languages in `i18n.js`; scenarios in `tests/*.spec.js` for every behaviour change (through `support/phone.js`, no fixed waits); `ROADMAP.md` (tick, move to Done with date and spec link) when a feature is finished; the README's user-facing text if the behaviour is visible.
4. Run `tools/check.sh` (or `tools/check.sh fast` for docs only). Fix failures; never skip, disable or weaken a test or check. If one cannot pass, stop and report it with the output.
5. Commit with house-style subjects (CLAUDE.md, "Git and pull requests"): docs-only parts as `docs: …`, test-only fixes as `tests: …`.
6. `git push -u origin <branch>`. If the push is rejected, stop and ask; never force-push or merge.
7. Open a PR only if the author asked. Fill in `.github/pull_request_template.md`. Say what to try on the phone: you can't judge how it feels.
