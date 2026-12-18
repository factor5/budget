# Разходи: rules for agents

An installable phone web app (PWA) that writes expenses, income and investment deposits straight into the author's yearly Google Sheet. Static files served by GitHub Pages from `main`: no build step, no framework, no modules, no server of its own (the phone talks to Google directly). `AGENTS.md` is a link to this file, so every agent reads the same rules.

Read before you change an area: `README.md` (what the app does and how it maps to the sheet), `tests/README.md` (tests and their helpers), `docs/specs/<feature>.md` (agreed designs), `ROADMAP.md` (ideas and what's done). These rules are short on purpose; those files hold the detail.

| File | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | screens and their behaviour |
| `backend.js` | reading and writing the Google Sheet, the offline queue, the demo data |
| `report-calc.js` | the counting by year and month behind Отчет; plain functions only, also pasted into the Apps Script |
| `i18n.js` | every text, Bulgarian (`bg`, primary) and English (`en`) |
| `theme.js`, `sw.js`, `version.js`, `manifest.webmanifest`, `icons/` | theme, offline cache (`VERSION`, `SHELL`), the version Настройки shows (raised with `VERSION` by `tools/bump.js`), install |
| `apps-script/` | the sheet's Apps Script: the email report and the web app the phones will talk to (pasted into the sheet by hand, not served), its Node tests and setup steps |
| `config.js` | the author's real Google values (not secret). Don't edit it. |

## Git and pull requests
- **Every task starts on a new, descriptively named branch from the latest `origin/main`** (`git fetch origin main && git switch -c <name> origin/main`), even when the session names a fixed branch such as `ccr-…`: that branch may hold old, already-merged commits. Skill: `/new-task`.
- `main` is linear and merges by rebase or squash only; merged branches are deleted automatically. Never push to `main`, never force-push, never add a merge commit. **If a push is rejected, stop and ask the author.**
- One change per pull request. Open a PR only when the author asks.
- Commit subjects, in the style already in the history: `Add <feature>`, `<Screen>: <what changed>` with the screen's name as the app shows it (`Последни: drop the month arrows`, `Месец: …`, `New: …`), `Fix …`, `docs: …` for docs only, `tests: …` for tests only, `Bump app version to N (<why>)` for a bump on its own. Write the decision or reason, not "update file".

## Every app change
- Run `node tools/bump.js` once per pull request that changes anything the app serves (`sw.js`, the files in its `SHELL` list, `icons/`). Docs, tests, tools and agent config need no bump. `tools/checks/bump.js` enforces this.
- A new file the app loads goes into `SHELL` in `sw.js`, or the app breaks offline. `tools/checks/repo.js` checks every file `index.html` loads.
- **Every visible text goes through `t('key')` in `i18n.js`, in both `bg` and `en`, with the same `{placeholders}`.** A missing key shows the key's name on screen. Category, car and source names come from the sheet and are never translated. `tools/checks/repo.js` checks both.
- The sheet's layout (tabs Записи, Приходи, Инвестиции, Категории, Баланс and their columns) is the author's real budget file. Don't change what is written where without a spec. `tests/support/budget.js` mirrors it.
- Writes stay safe with several phones on one sheet: a save inserts its own row in one step; edit and delete first check that the row still holds that entry (`multiple-phones.spec.js`).
- Anything that writes also works offline through the waiting queue, and `?demo=1` keeps working without touching Google.

## Features
- **No code before decisions.** A new feature, or a behaviour change no spec covers, starts with a Q&A with the author, written to `docs/specs/<feature>.md` and committed on its own as `docs: <feature> spec from the author's Q&A`; the build follows. Skill: `/feature-spec`. Bug fixes and exact instructions from the author need no spec.
- When a feature is built: tick it in `ROADMAP.md` and move it to **Done** with the date and a link to the spec; update the README's user-facing text if the behaviour is visible.
- You cannot judge how a change feels on the phone; don't claim it "feels better". The author tries it on the phone.

## Tests
- Behaviour changes update or add the scenario in `tests/*.spec.js` in the same PR.
- Specs go through the helpers only: `support/phone.js` (screens), `support/budget.js` (sheet layout), `support/fake-google/`. A step the driver lacks goes into `phone.js`, not into the spec.
- **No fixed waits.** Wait for a condition (`await expect(...)`, `expect.poll`), and move time with `phone.laterBy(ms)`. The phones' clock is fixed at 18 March 2026, 10:00, Sofia. `tools/checks/waits.js` lets the count of `waitForTimeout` only go down.
- Known app bugs are marked `test.fail()` with a comment. Never skip, delete or weaken a test to get green.
- Tool versions are pinned: `@playwright/test` exactly in `package.json` and `package-lock.json`, Node in `.nvmrc`. Change them only in their own PR.

## Done means
`tools/check.sh` passes (`tools/check.sh fast` for docs-only changes). It runs exactly what CI runs: repository checks (texts, offline list), the fixed-wait ratchet, version bump and commit checks against `origin/main`, then every behaviour test. Report failures as they are, with the output. Skill: `/ship`.

## Enforced by `.claude/settings.json`
Hooks block force pushes, pushes to `main`, commits on `main`, merge commits and hand edits to `config.js` and `package-lock.json`. The Stop hook won't let a session finish while `tools/check.sh fast` fails. If a hook blocks something the task really needs, ask the author; don't work around it.
