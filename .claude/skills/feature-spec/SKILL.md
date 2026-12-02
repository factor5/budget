---
name: feature-spec
description: Run the spec Q&A with the author before building a new feature or a behaviour change in the budget (Разходи) app, and commit the agreed spec to docs/specs. Use before writing app code for something not yet decided, e.g. a ROADMAP idea.
---

Nothing gets built until the author has decided. Steps:

1. Read the ROADMAP item, the README sections it touches ("How it uses your sheet", "Good to know"), and an existing spec as a model (`docs/specs/catch-up-entry.md`).
2. List the open decisions as short questions, each with 2 to 4 concrete options and your recommendation first. Typical ones: what exactly happens on screen and where (which tab: Нов, Последни, Месец, Настройки), the Bulgarian and English wording, what goes into the sheet (tab and column, or nothing), offline and several-phones behaviour, the demo, edge cases (year boundary, empty lists, sign-in expired), what the tests cover, how many PRs.
3. Ask the author (AskUserQuestion, up to 4 questions per round). Don't decide for them; keep the author's own words where they gave reasons.
4. Write `docs/specs/<feature>.md` as current-state reference text: `# Spec: <Feature>`, `Status: agreed, <date>. Roadmap item: **<section> → <item>**.`, then Why, Behaviour or Screen, Sheet, Offline and other phones, Texts (bg / en), Tests, Out of scope.
5. Commit on its own as `docs: <feature> spec from the author's Q&A (<one-line summary>)`. The build follows in a separate commit or PR, finished with `/ship`.
