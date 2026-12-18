# Roadmap

Ideas for the app, and what's already done. To add an idea, put it under **Ideas** with a line on what it does and what it needs. When one is built, tick it and move it to **Done** with the date.

## Ideas

Ideas marked **(server)** need a backend, which reverses the app's "no server of its own" rule; **(sheet)** changes the sheet's layout. Both start with a spec.

### Foundation

- [ ] **Local database and sync by changes (sheet).** The phone keeps everything in IndexedDB and syncs with the sheet in batches, sending and fetching only what changed, behind one clean data layer: faster to open and refresh, easier to extend. Needs a stable id (and probably a "changed at" stamp) on every row, so it ties into sheet format v2. Notes and open questions: [docs/ideas/local-database-sync.md](docs/ideas/local-database-sync.md).

- [ ] **Cloud function backend (server).** A small cloud function (for example Cloudflare Workers) instead of or next to Apps Script: faster, and needed for push notifications and outside APIs. Means keeping Google refresh tokens and financial data on a server the author maintains.

### Faster entry

- [ ] **Repeat an entry.** Long-press an entry in Последни to add it again with today's date (fuel, the usual groceries).
- [ ] **Monthly bills checklist.** Mark some categories as monthly (ток, вода, интернет, телефон, абонаменти), for example with a new column in Категории. In a new month the app shows "Bills not entered yet" and pre-fills last month's amount, so you only adjust and save.
- [ ] **Adding up on the keypad.** A `+` key, so "12,40+3,20+8" saves as 23,60. Handy when adding up a receipt.
- [ ] **Note suggestions.** While typing a note, suggest earlier notes from the same category.
- [ ] **Salary pre-filled.** On the usual day of the month, Приход opens with last month's source and amount.
- [ ] **Recurring entries added by themselves (server).** Rent, subscriptions and insurance written on their day by a timed job, marked so they can be checked.
- [ ] **Receipt photo → entry (server).** A photo goes to an AI model, which reads the total, date, shop and a suggested category (maybe the items). You confirm before saving; a small cost per receipt.

### Seeing where the money goes

- [ ] **Monthly limits per group.** A limit per group (for example Храна 400 €) in a new column in Категории. Месец shows "320 of 400 €", and saving warns when an entry pushes a group over its limit.
- [ ] **Cost per car.** ML vs Тойота this year: fuel, repairs, insurance, and cost per month. The car is already saved with every car expense.
- [ ] **Tap a group in Месец to see its entries.** Opens Последни filtered to that group.
- [ ] **Tap a source in Месец to see its income.** Tapping a source in Приходи по източници opens Последни on Приходи, filtered to that source and month.
- [ ] **Biggest expenses this month.** The top 5, to see what made the month expensive.
- [ ] **Investments over the year.** Deposits per month and the yearly total, read from Инвестиции.
- [ ] **Net worth view.** Read-only, from the Имущество tab.
- [ ] **Ask your budget (server).** "How much did the Toyota cost this year?" or "Why was March expensive?", answered from the sheet by an AI model.

### Reminders and reports

- [ ] **Monday summary.** On the first open of a week: "Last week: 312 €, mostly Храна."
- [ ] **Reminders (server).** Push notifications: "Ток not entered yet this month", "3 entries waiting on the phone", "nothing entered for 3 days".
- [ ] **Monthly report by email (server).** On the 1st: last month's statement compared with the average and with last year. Apps Script can send it.
  *Spec agreed (2026-12-12):* [docs/specs/apps-script-email-report.md](docs/specs/apps-script-email-report.md), with a weekly email and settings in Настройки.
- [ ] **Income by source in the email report (server).** Add the month's income per source to the monthly email, as Отчет shows it.
- [ ] **Unusual spending alert (server).** A daily check: "Храна is 40% above usual this month."

### Catching mistakes

- [ ] **Unusual amount warning.** "1 240 € for Храна? That's 20× the usual." Catches a missing comma before it reaches the sheet.
- [ ] **Sheet layout check.** Before writing, check the columns are where the app expects; if someone moved one in the sheet, stop with a clear message instead of writing to the wrong place.

### Using it together

- [ ] **Who entered it (sheet).** A "Кой" column filled in automatically from the Google account, with a small initial on each entry in Последни, and filters per person in Последни and Месец ("who spent what").
- [ ] **Waiting entries in detail.** A tap on "2 waiting" lists what's waiting and why: offline, signed out, or a Google error.
- [ ] **Easy setup for the second phone.** A link or QR code from Настройки that opens the app already pointing at the right sheet.

### Considered, not planned

- **Daily reminder notifications without a server.** Reliable notifications on Android need a server to send them. Planned instead as **Reminders (server)**, once there is a backend.
- **Reading amounts from receipt photos with plain text recognition.** It makes too many mistakes. Planned instead as **Receipt photo → entry (server)**, with an AI model.

## Done

| Date | What |
|---|---|
| 2026-11-20 | **First version.** Add expenses, income and investment deposits straight into the year's sheet; categories, cars and sources come from Категории. Works offline and sends later. Installable on Android. |
| 2026-11-20 | **Date button** opens the calendar from anywhere on it, also on desktop. |
| 2026-11-20 | **Последни: any month and category filter,** with a count and total for the selection. |
| 2026-11-20 | **Месец as a statement:** income, minus spending (regular / one-off), what's left, share kept and amount invested. Chart titled "Разходи по групи". |
| 2026-11-20 | **English and Bulgarian** (Настройки → Език). All texts in `i18n.js`. |
| 2026-11-20 | **Several phones on one sheet.** Saving inserts its own row in one step, so two phones never overwrite each other; edits and deletes check the row still holds that entry. |
| 2026-11-20 | **Dark mode** (Настройки → Тема: automatic, light, dark). |
| 2026-11-20 | **Behaviour tests** for every feature (`npm test`, also on every push), with a fake Google so no account is needed. |
| 2026-11-20 | **Fixes found by the tests:** Месец no longer retries in a tight loop after a Google error (shows "Try again"), the badge switches to "Sign in" when access has ended, and coming back to the app redraws an open Последни list. |
| 2026-11-24 | **Undo after saving.** The message after each save has an "Отмени" button for about 6 seconds: it removes the entry (expense, income or deposit, also while it's still waiting offline) and puts it back into the form to fix. Spec: [docs/specs/undo-after-saving.md](docs/specs/undo-after-saving.md). |
| 2026-11-26 | **Vibrate on tap:** a short buzz on every button (Android; iPhone with iOS 18 or later gets a light tick). Can be turned off in Настройки. |
| 2026-11-28 | **Search** on Последни: find expenses by note or car across the whole year, live as you type, with count and total; month and category narrow it. Month and category filters now share one row, without the month arrows. Spec: [docs/specs/search.md](docs/specs/search.md). |
| 2026-11-28 | **Catching up on old expenses.** The date sits under the amount with ‹ › to step a day, turns amber when it isn't today, is named in the Save button, and stays after saving until the New screen is unused for 10 minutes (or the app is reopened). Dates stay within the sheet's year. **Keep** holds the category for the next amount, and Save asks first when the same date, amount and category is already there. Spec: [docs/specs/catch-up-entry.md](docs/specs/catch-up-entry.md). |
| 2026-12-02 | **Месец no longer stays on "Зареждане…".** When Google's one-hour sign-in has run out it says at once to tap Влез, and when Google doesn't answer (Wi-Fi without internet, weak signal) it gives up after 15 seconds with "Няма интернет." and **Опитай пак**. |
| 2026-12-02 | **Year view.** The Месец tab is now **Отчет** ("Отчет 2026") with a **Месец \| Година** switch; months are picked from a menu instead of the arrows. Година shows a bar per month (regular, one-off on top), the average of finished months, and last year's same month as a mark, with the same months compared. Last year's file is set at Нова година от шаблона or picked in Настройки. Without internet Отчет shows the last numbers it loaded, with a note. Spec: [docs/specs/year-view.md](docs/specs/year-view.md). |
| 2026-12-06 | **Renewing the sign-in on the first tap.** When Google's hour has run out or has under 10 minutes left, the first tap after opening or coming back to the app opens Google's short window, and the tap still works. [Spec](docs/specs/renew-sign-in.md). |
| 2026-12-07 | **Отчет calculated from the entries.** Месец and Година worked out on the phone from Записи, Приходи and Инвестиции: offline, waiting entries included, unknown categories counted and flagged, the average of finished months, a self-check against Баланс. [Spec](docs/specs/report-from-entries.md). |
| 2026-12-11 | **One file for all years.** Every year in one Google Sheet: the app loads all of them, so Година compares with last year and Последни searches every year from the same file, offline too. Any past date can be entered (it asks first for an earlier year). Retired categories and cars (**не** in Категории) aren't offered on Нов but old entries keep them. Баланс shows the year in its cell B1, which the self-check follows; a yearly file is refused, and a phone left on one keeps its waiting entries until the new file is picked. Настройки no longer has the new-year and last-year buttons. The merge tool in `tools/merge/` builds the file from the yearly ones. Spec: [docs/specs/one-file-all-years.md](docs/specs/one-file-all-years.md). |
| 2026-12-18 | **Apps Script backend, and no more signing in.** Every read and write goes through the web app in the sheet's own Apps Script, with a key per phone made in the sheet (**Разходи → Нов телефон**) and pasted once into **Настройки → Връзка**. Google's one-hour sign-in, its file picker and the Google Cloud setup are gone. Saves, edits and deletes show at once and are sent behind through the waiting queue; a key removed in the sheet shows **Няма достъп** and keeps everything on the phone. Covers *Apps Script backend* and *Staying signed in for months*. Spec: [docs/specs/apps-script-web-app.md](docs/specs/apps-script-web-app.md). |
| 2026-12-18 | **Income in Отчет.** Месец has **Приходи по източници** under Разходи по групи: each source's income for the month with its average, so a missing salary shows at 0. Година has a **Разходи \| Приходи** switch: income per month, the average of finished months, last year's marks (more income is green), and **По източници** with each source's total against last year's same months. Spec: [docs/specs/income-report.md](docs/specs/income-report.md). |
| 2026-12-18 | **Editing income and deposits on the phone.** Последни has a **Разходи \| Приходи \| Инвестиции** switch, remembered and set by each save on Нов. Income (green, with a plus) and deposits are listed by day, filtered by source or type, searched by note, and changed or deleted like expenses (amount, date, source or type, note; the kind stays). The line under the title shows the side's total for the month. Spec: [docs/specs/edit-income-deposits.md](docs/specs/edit-income-deposits.md). |
