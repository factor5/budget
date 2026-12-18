# UI Prototype

Generate **several radically different UI variations** on a single screen of the app, switchable from a floating bottom bar. The author flips between variants (or their screenshots), picks one (or steals bits from each), then throws the rest away.

If the question is about logic/state rather than what something looks like, this is the wrong branch. Use [LOGIC.md](LOGIC.md).

## When this is the right shape

- "What should this page look like?"
- "I want to see a few options for this dashboard before committing."
- "Try a different layout for the settings screen."
- Any time the user would otherwise spend a day picking between three vague mockups in their head.

## Two sub-shapes: strongly prefer sub-shape A

A UI prototype is much easier to judge when it's **butting up against the rest of the app**: the real tab bar, the demo's data, the real density on a phone-sized screen. A throwaway route on its own is a vacuum: every variant looks fine in isolation. Default to sub-shape A whenever there's a plausible existing page to host the variants. Only reach for sub-shape B if the prototype genuinely has no nearby home.

### Sub-shape A: adjustment to an existing page (preferred)

The screen already exists (Нов, Последни, Отчет, Настройки). Variants are rendered **on the same screen**, gated by a `?variant=` URL parameter next to `?demo=1`. The demo data, the other screens and the sign-in all stay. Only that screen's rendering swaps. This is the default; pick it unless there's a specific reason not to.

If the prototype is for something that doesn't yet have a page but *would naturally live inside one* (a new block on Отчет → Месец, a new row in Настройки, a new step in saving an entry), it's still sub-shape A. Mount the variants inside the host page.

### Sub-shape B: a new page (last resort)

Only use this when the thing being prototyped genuinely has no existing page to live inside (e.g. an entirely new top-level surface, or a flow that can't be embedded anywhere sensible).

Create a throwaway page next to `index.html` named so it's obviously a prototype (`prototype-<name>.html`), loading the app's own `styles.css` and `theme.js`. Same `?variant=` pattern.

Before committing to sub-shape B, sanity-check: is there really no existing page this could be embedded in? An empty route hides design problems that a populated one would expose.

In both sub-shapes the floating bottom bar is identical.

## Process

### 1. State the question and pick N

Default to **3 variants**. More than 5 stops being radically different and starts being noise, so cap there.

Write down the plan in one line, in the prototype's location or a top-of-file comment:

> "Three variants of the settings page, switchable via `?variant=`, on the existing `/settings` route."

This works whether the user is here to push back or not.

### 2. Generate radically different variants

Draft each variant. Hold each one to:

- The screen's purpose and the data it has access to (the demo's entries in `backend.js`).
- The app's own plain CSS in `styles.css`, its colour tokens, and both themes.
- A clear render function per variant, e.g. `renderVariantA`, `renderVariantB`, `renderVariantC`, each with a short name.

Variants must be **structurally different**: different layout, different information hierarchy, different primary affordance, not just different colours. Three slightly-tweaked card grids isn't a UI prototype, it's wallpaper. If two drafts come out too similar, redo one with explicit "do not use a card grid" guidance.

### 3. Wire them together

Branch on the parameter where the screen renders in `app.js` (plain JS, no framework):

```js
const variant = new URLSearchParams(location.search).get('variant');
const renders = { A: renderVariantA, B: renderVariantB, C: renderVariantC };
(renders[variant] || renderCurrent)(container, data);
if (variant) showPrototypeSwitcher(Object.keys(renders), variant);
```

For sub-shape A (existing screen): keep all the existing data loading above the branch; only that screen's content changes per variant.

For sub-shape B (new page): `prototype-<name>.html` runs the same branch and switcher.

### 4. Build the floating switcher

A small fixed-position bar at the bottom-centre of the screen with three pieces:

- **Left arrow**: cycles to the previous variant (wraps around).
- **Variant label**: shows the current variant key and, if the variant exports a name, that name too. e.g. `B (Sidebar layout)`.
- **Right arrow**: cycles forward (wraps around).

Behaviour:

- Clicking an arrow updates the URL parameter (`history.replaceState`, keeping `demo=1`) and re-renders, so the variant is reload-stable.
- Keyboard: `←` and `→` arrow keys also cycle. Don't intercept arrow keys when an `<input>`, `<textarea>`, or `[contenteditable]` is focused.
- Visually distinct from the app (e.g. high-contrast pill, subtle shadow) so it's obviously not part of the design being evaluated, and clear of the app's own bottom tab bar.
- Shown only when `?variant=` is in the URL, so the app without it looks as it does on `main`.

Put the switcher in one function both sub-shapes can call.

### 5. Hand it over

Run the app with `node tests/support/serve.js 4173`, take a phone-sized screenshot of every variant at `?demo=1&variant=<key>` in light and dark theme, and send them with the branch name and the `?variant=` keys. The author will flip through whenever they get to it. The interesting feedback is usually **"I want the header from B with the sidebar from C"**, which is the actual design they want.

### 6. Capture the answer and clean up

Once a variant has won, capture the answer (which variant and why), then capture the prototype the way the [SKILL](SKILL.md) describes. The winner is built properly later, from the spec, by `/implement` (texts through `i18n.js`, tests, version bump); the prototype branch itself is never merged:

- **Sub-shape A**: the winner goes into the existing screen; the losing variants and the switcher never reach `main`.
- **Sub-shape B**: the winner becomes part of the app's real screens; `prototype-<name>.html` never reaches `main`.

The full set of variants is the primary source, so it stays on the pushed `prototype/<name>` branch, not the bin, since variant code and the switcher left in `main` rot fast and confuse the next reader.

## Anti-patterns

- **Variants that differ only in colour or copy.** That's a tweak, not a prototype. Real variants disagree about structure.
- **Sharing too much code between variants.** A shared `<Header>` is fine; a shared `<Layout>` defeats the point. Each variant should be free to throw out the layout.
- **Wiring variants to real writes.** Stay on `?demo=1`, which never touches Google: the question is "what should this look like", not "does the sheet work".
- **Promoting the prototype directly to production.** The variant code was written under prototype constraints (no tests, minimal error handling). Rewrite it properly when you fold it in.
