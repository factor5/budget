---
name: research
description: Investigate a question against high-trust primary sources and capture the findings as a Markdown file in the repo. Use when the user wants a topic researched, docs or API facts gathered, or reading legwork delegated to a background agent.
---

Adapted from Matt Pocock's `research` skill (https://github.com/mattpocock/skills, `skills/engineering/research`), MIT License, Copyright (c) 2026 Matt Pocock.

Spin up a **background agent** to do the research, so you keep working while it reads. Start it with a fresh context window.

Its job:

1. Investigate the question against **primary sources** (official docs, source code, specs, first-party APIs), not a secondary write-up of them. Follow every claim back to the source that owns it.
2. Write the findings to a single Markdown file, citing each claim's source.
3. Save it as `docs/research/<slug>.md` on a throwaway `research/<slug>` branch started from `origin/main`, commit it as `docs: research <topic>`, and push that branch. Open no PR: it is never merged. Findings that a decision rests on reach `main` through the spec (`docs/specs/`) that cites them, not through the note.
4. Report back the branch, the file and a few-line summary.

In this repo the usual sources are Google's own docs for the Sheets API, Apps Script and Google sign-in, MDN and the browser vendors' docs for PWA, service worker and offline behaviour, and this repo's own code and tests. Facts about the author's real sheet are read from it (the Google Sheets connector, if the session has one), not guessed from `tests/support/budget.js`. Some hosts may be blocked by the session's network; say which, rather than falling back to a secondary write-up.
