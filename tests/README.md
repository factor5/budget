# Tests

Behaviour tests for the app. Each one opens the real app in a browser sized like a phone,
taps through it like a person would, and checks what ends up in the Google Sheet.
The phone talks to the sheet's Apps Script web app: the tests run the real script code (`apps-script/web-app.js`)
over a fake spreadsheet inside the test, so they need no Google account and no internet, and they give the same
result every time.

```
npm install                          # once
npx playwright install chromium      # once, if Chromium isn't installed yet
npm test                             # all tests, about a minute
npx playwright test recent           # only tests/recent.spec.js
npx playwright test -g "one-off"     # only tests whose name contains "one-off"
npm run test:headed                  # watch them run in a visible browser
```

`tools/check.sh` runs the browser-free repository checks first and then these tests; that is what CI runs.
The merge tool for one file for all years has its own plain Node tests, without a browser
(`node --test tools/merge/*.test.js`, also run by `tools/check.sh fast`); see `tools/merge/README.md`.
So does the sheet's Apps Script (`node --test apps-script/*.test.js`, also in `tools/check.sh fast`): the email report
against fake spreadsheet, mail and clock objects in `apps-script/report-email.test.js`, and the web app against a fake
spreadsheet, Script Properties, cache and lock in `apps-script/web-app.test.js`.
They also run on GitHub on every push (`.github/workflows/tests.yml`). When one fails there,
the run's **playwright-report** download has a trace: open it with `npx playwright show-trace <trace.zip>`
to step through what the browser showed.

## What is where

| File | What it covers |
|---|---|
| `connect.spec.js` | connecting with the script's link and a key (first start, Settings → Connection), a wrong key or link, no internet, a script that doesn't answer for 20 s, disconnecting with and without waiting changes, a key removed while in use (No access), a phone from before the update |
| `setup.spec.js` | a script in a yearly file (the old layout): nothing is sent there |
| `add-entries.spec.js` | expenses, cars, one-off, dates, income, deposits, keypad, quick categories |
| `recent.spec.js` | the Recent list, month and category filters, editing and deleting (shown at once, sent behind) |
| `recent-income.spec.js` | Recent's Expenses \| Income \| Deposits switch (remembered, set by saving on New), the income and deposit lists, filters and subtitle, editing and deleting them |
| `search.spec.js` | search on Recent: note and car, several words, with the month and category filters, keyboard and focus, drawing 200 at a time |
| `month.spec.js` | Report → Month, calculated from the entries: the statement, every group, unknown categories, the average, waiting entries, the self-check against Баланс, errors, income by source |
| `year-view.spec.js` | Report → Year: bars per month, the average of finished months, last year's file (its own entries, read once and kept) and marks, offline, the Spending \| Income switch and income by source |
| `catch-up.spec.js` | catching up on old expenses: the kept date and when it goes back to today, the date line and its limits, Keep, the duplicate question |
| `undo.spec.js` | Undo after saving: each entry kind, waiting entries, finding the row, failures, a removed key, the message |
| `offline.spec.js` | saving, editing and deleting without internet, the waiting queue, sending later, an answer lost on the way (not written twice) |
| `multiple-phones.spec.js` | two phones on one sheet: no overwrites, edits land on the right row |
| `settings.spec.js` | refreshing lists, language, theme, another sheet's script, new year, disconnecting, install |
| `demo.spec.js` | `?demo=1` |

The specs never touch the app's code or the sheet's cells directly. They go through three helpers
in `support/`, so a refactoring of the app only ever means updating one of these:

| Helper | What it knows |
|---|---|
| `support/phone.js` | the app's screens: which button to tap, where to read a value. **Change this when the interface changes.** |
| `support/budget.js` | the budget file's layout: which tab and column holds what. **Change this when the sheet's format changes.** |
| `support/fake-google/` | the spreadsheets in Drive and the sheet's script on each (`script.js` runs `apps-script/web-app.js` against Apps Script-shaped fakes). Rarely needs changing. |

`support/fixtures.js` gives each test a fresh fake Google account holding "budget all years",
and a phone already connected to its script with a key of its own (named "phone 1", "phone 2", …). The phones' clock is fixed at 18 March 2026, 10:00 (Sofia),
so "today", "yesterday" and the month are always the same.

## Writing a test

```js
const { test, expect } = require('./support/fixtures');

test('a one-off expense is marked in the sheet', async ({ phone, budget }) => {
  await phone.addExpense({ amount: 1420, category: 'битови', oneOff: true });
  expect(budget.expenses()[0]).toMatchObject({ amount: 1420, oneOff: true });
});
```

- Start the sheet with data: `test.use({ budgetOptions: { expenses: [...], income: [...], deposits: [...] } })`, or call
  `budget.addExpense(...)` and then `phone.refreshCategories()` (what Settings → Refresh does).
- Something happening elsewhere: `budget.deleteExpense(...)` (another phone or the sheet itself),
  `google.failNextRequest('message')` (the script answers with an error), `google.failReadsOf(budget, 'message')` (only that file's reads; connecting still works), `google.stopAnswering()` (no answer at all), `google.loseNextAnswer()` (a write reaches the sheet, its answer doesn't reach the phone), `google.script(budget).removePhone('phone 1')` (Разходи → Премахни телефон), `phone.goOffline()`, `phone.laterBy(ms)`.
- The script's link and a new key, for connecting by hand: `const script = google.script(budget); await phone.connect(script.url, script.addPhone('iPhone'))`.
- Saving, editing and deleting show at once and are sent behind; the driver's `addExpense`, `editEntry` and `deleteEntry` return once the script has answered.
- The Баланс tab follows the entries like the real sheet's formulas (and, like them, leaves unlisted categories out of Разходи). `budget.setMonth(3, {...})` makes it show other numbers, for the self-check.
- A second phone: `const other = await newPhone();`.
- If the driver lacks a step you need, add it to `support/phone.js` rather than tapping buttons in the spec.

## Determinism

A test gives the same result on a fast laptop and a slow CI machine, every time.

- **No fixed waits.** `page.waitForTimeout(…)` passes on a fast machine and fails on a slow one. Wait for
  what you expect instead: `await expect(locator).toBeVisible()`, `await expect.poll(() => budget.expenses().length).toBe(1)`.
  `tools/checks/waits.js` lets the count of fixed waits only go down; when you remove some, lower its `BASELINE`.
- **Time comes from the fixed clock.** Move it with `phone.laterBy(ms)`, never by waiting.
- **No `test.only`, `test.skip` or `test.fixme`** (`tools/checks/repo.js`). A known bug uses `test.fail()`, below.
- Versions are pinned: `@playwright/test` exactly in `package.json` and `package-lock.json`, Node in `.nvmrc`.

## Known issues

When a test finds app behaviour that is wrong but can't be fixed right away, mark it with `test.fail()`
and a comment saying what's wrong. It passes while the problem is there; once the app is fixed it fails,
which is the reminder to remove `test.fail()` so it guards the fix. There are none at the moment.
