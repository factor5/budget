# Spec: Отчет calculated from the entries

Status: agreed, 2026-12-07. Roadmap item: **Seeing where the money goes → Отчет calculated from the entries**.
Step 1 of 2; step 2 is [one file for all years](one-file-all-years.md), which builds on this.
Step 2 replaces two of the rules below: an entry now counts **by year and month** (not in the month of its date
whatever year it says), and last year comes from the **same file**, not from last year's file. The current year is
the calendar year, and the self-check compares the year in Баланс!B1.

## Why

Месец and Година read their numbers from the sheet's Баланс tab, so Отчет needs the internet, lags behind entries
still waiting on the phone, and depends on Баланс's exact cell positions. Баланс's formulas are plain sums and
averages (checked in "budget template 2027" on 2026-12-07), so the app can calculate the same statement from the
entries it already has. It also removes a dependency that one file for all years would otherwise have to rewrite.

## Behaviour

### Where the numbers come from

- Месец and Година are calculated on the phone from **Записи**, **Приходи** and **Инвестиции**, and the groups from
  **Категории** (category → group). They no longer read Баланс for their numbers.
- The figures and their meaning stay as in Баланс today:
  - **Приходи**: the month's income. **Разходи**: the month's expenses. **в т.ч. еднократни**: expenses marked one-off.
  - **Регулярни** = Разходи − еднократни. **Остават** = Приходи − Разходи. **Задържан дял** = Остават ÷ Приходи
    (nothing when there's no income). **Вложено**: the month's investment deposits.
  - **Разходи по групи**: expenses per group, every group in Категории, with no limit of 7.
- **Last year** for Година is calculated the same way from last year's file (its Записи, Приходи, Инвестиции and
  Категории), so both years follow the same rules.

### Every entry counts

- An expense whose category is **empty or not in Категории** still counts in Разходи and Остават (Баланс today
  silently leaves out an unlisted category).
- An entry counts in the month of its date whatever year the date says, as Баланс counts by month (an entry
  dated 30 December in this year's file counts in December).
- Such entries with an unknown category are grouped as **Непозната категория** (EN **Unknown category**) in Разходи по групи, and Отчет shows a
  note: **3 записа с непозната категория.** (EN **3 entries with an unknown category.**)

### Average

- One rule everywhere: **the average of finished months**. A past year divides by 12; the current year by the months
  already over. In January of the current year there's no average yet.
- Месец's group averages follow the same rule (Баланс divides by the months that have any spending).

### Offline and waiting entries

- Отчет works fully offline from the entries kept on the phone, and includes entries still **waiting** to be sent.
- The note "numbers from today, 10:00" goes away for the current year's file: the numbers are always the phone's own.
  Last year's file is loaded once and kept, and read again after a day (so receipts added to it later arrive); while
  it can't be loaded and nothing is kept, Година shows this year without the comparison, as today.

### Self-check against Баланс

- When online, the app compares its numbers for the **current year** with the sheet's Баланс: per month, Приходи,
  Разходи, еднократни and Вложено.
- A difference over 0,01 € shows a quiet note in Отчет under the statement:
  **Баланс в таблицата показва различно за март: 1 240 € там, 1 180 € тук.**
  (EN **The sheet's Баланс differs for March: 1 240 € there, 1 180 € here.**)
- Entries still waiting on the phone are left out of the comparison (the sheet doesn't have them yet).
- Expected causes of a difference: entries with an unknown category, more groups than Баланс has rows, or a mistake
  in the app or the sheet. The note is there so a drift gets noticed.

## Sheet

Nothing changes in the sheet. The app now also reads **Приходи** and **Инвестиции** (columns A–D) and keeps them on
the phone, as it does Записи.

## Offline and other phones

Отчет no longer needs the internet. Entries from another phone appear after the next refresh, as in Последни.

## Texts (bg / en)

| Key | bg | en |
|---|---|---|
| unknown category group | Непозната категория | Unknown category |
| unknown entries note | {n} записа с непозната категория. (1: 1 запис с непозната категория.) | {n} entries with an unknown category. (1: 1 entry with an unknown category.) |
| self-check note | Баланс в таблицата показва различно за {month}: {there} там, {here} тук. | The sheet's Баланс differs for {month}: {there} there, {here} here. |

## Tests

In `month.spec.js` and `year-view.spec.js`, with the sheet filled through entries (`budget.addExpense`,
`addIncome`, `addDeposit`) instead of Баланс values:

- The statement and groups match the entries; one-off, regular, left and kept share follow the rules above.
- An entry with an unknown or empty category counts in Разходи, appears under Непозната категория, and the note shows.
- More than 7 groups all appear.
- The average divides by finished months (January: none; March: by 2; last year: by 12).
- Offline, Отчет shows the kept numbers including a waiting entry.
- The self-check note appears when Баланс differs (`budget.setMonth` with other numbers) and not when it matches;
  waiting entries don't trigger it.
- Last year is calculated from last year's file entries.

## Out of scope

- The one-file layout (step 2).
- Changing Баланс in the sheet.
- New views in Година (comparing with any year, several years).

## Changes

| File | Change |
|---|---|
| `app.js` | Отчет calculated from the entries, the unknown-category note, the self-check note, waiting entries included. |
| `backend.js` | Loading Приходи, Инвестиции and Категории groups (also from last year's file); reading Баланс only for the self-check. |
| `i18n.js` | The three texts above. |
| `tests/support/budget.js` | Helpers to fill entries for a month; `setMonth` kept for the self-check. |
