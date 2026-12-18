---
name: prototype
description: Build a throwaway prototype to answer a design question. Use when the user wants to sanity-check whether a state model or logic feels right, or explore what a UI should look like.
---

# Prototype

Adapted from Matt Pocock's `prototype` skill (https://github.com/mattpocock/skills, `skills/engineering/prototype`), MIT License, Copyright (c) 2026 Matt Pocock. Changed for this repo: plain HTML/JS with no build, the `?demo=1` data, and hand-over to the author's phone.

A prototype is **throwaway code that answers a question**. The question decides the shape.

## Pick a branch

Identify which question is being answered, using the author's prompt, the surrounding code, or by asking if the author is around:

- **"Does this logic / state model feel right?"** → read [LOGIC.md](LOGIC.md).
- **"What should this look like?"** → read [UI.md](UI.md).

The two branches produce very different artifacts, so getting this wrong wastes the whole prototype. If the question is genuinely ambiguous and the author isn't reachable, default to whichever branch better matches the surrounding code (`backend.js`, `report-calc.js`, `apps-script/` → logic; a screen in `index.html` / `app.js` → UI) and state the assumption at the top of the prototype.

## Rules that apply to both

1. **Throwaway from day one, and clearly marked as such.** Locate the prototype code close to where it will actually be used (next to the module or page it's prototyping for) so context is obvious, but name it so a casual reader can see it's a prototype, not production. The app has no routes: a UI prototype lives on an existing screen behind a URL parameter (see [UI.md](UI.md)).
2. **Trivial to see on the phone.** The author judges from the phone, and GitHub Pages serves only `main`, so a prototype never reaches Pages. A logic demo is a single HTML file: publish it as a private Artifact so it opens on the phone, and keep the file. A UI prototype runs locally with `node tests/support/serve.js 4173` and `?demo=1`; hand it over as phone-sized screenshots of every variant (Playwright, a phone device profile), in light and dark theme.
3. **No persistence by default.** State lives in memory, and a UI prototype runs on `?demo=1`, which never touches Google. Never point a prototype at the author's real sheet; if the question is about the sheet itself, use a copy named "PROTOTYPE, wipe me".
4. **Skip the polish.** No tests, no `i18n.js` keys, no version bump, no `tools/check.sh`: the prototype never merges. No error handling beyond what makes it _runnable_, no abstractions. The point is to learn something fast.
5. **Surface the state.** After every action (logic) or on every variant switch (UI), print or render the full relevant state so the user can see what changed.
6. **Capture it when done.** Fold any validated decision into the real code, then capture the prototype itself as a **primary source**: commit it to a throwaway `prototype/<name>` branch from `origin/main`, push it without a PR, and leave a context pointer to that branch on the ticket (or the spec). Capture the answer too (the verdict and the question it settled) in the issue or a commit. The main branch keeps only the validated decision.
