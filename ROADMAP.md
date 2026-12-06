# Roadmap

Ideas for the app, and what's already done. To add an idea, put it under **Ideas** with a line on what it does and what it needs. When one is built, tick it and move it to **Done** with the date.

## Ideas

### Faster entry

- [ ] **Repeat an entry.** Long-press an entry in Последни to add it again with today's date (fuel, the usual groceries).
- [ ] **Monthly bills checklist.** Mark some categories as monthly (ток, вода, интернет, телефон, абонаменти), for example with a new column in Категории. In a new month the app shows "Bills not entered yet" and pre-fills last month's amount, so you only adjust and save.
- [ ] **Home-screen shortcuts.** Long-press the app icon on Android to open "Гориво", "Храна" or "Приход" with the category already chosen (`shortcuts` in the manifest plus a URL parameter).
- [ ] **Voice entry.** Say "гориво 54 тойота" and the app fills in amount, category and car. Uses the browser's speech recognition; no extra service, but it can mishear.

### Seeing where the money goes

- [ ] **Monthly limits per group.** A limit per group (for example Храна 400 €) in a new column in Категории. Месец shows "320 of 400 €", and saving warns when an entry pushes a group over its limit.
- [ ] **Cost per car.** ML vs Тойота this year: fuel, repairs, insurance, and cost per month. The car is already saved with every car expense.

### Using it together

- [ ] **Who entered it.** A "Кой" column filled in automatically from the Google account, with a small initial on each entry in Последни.

### Considered, not planned

- **Daily reminder notifications.** Reliable notifications on Android need a server to send them, and the app deliberately has none. The bills checklist and home-screen shortcuts cover most of the need.
- **Reading amounts from receipt photos.** Needs an outside text-recognition service and makes mistakes.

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
