# Spec: Year view

Status: agreed, 2026-12-02. Roadmap item: **Seeing where the money goes → Year view**.

## Why

Месец shows one month at a time. To see how the year is going (which months were heavy, whether spending is
creeping up, how it compares with last year) you have to step through twelve months and remember the numbers.
A year view puts all months on one chart, with the year's average and the same month last year.

## Screen

### The tab becomes Отчет

- The **Месец** tab in the bottom bar is renamed **Отчет** (EN **Report**). Same icon, same place. Still four tabs.
- At the top of Отчет a two-way switch: **Месец | Година** (EN **Month | Year**).
  - **Месец** is today's screen, unchanged (statement, Разходи по групи, month arrows).
  - **Година** is the new chart below.
- Отчет opens on Месец when the app is opened. Within a session it stays on whichever side was last chosen.

### Година

A card for the sheet's year (the year of the file being written to):

- Heading **Разходи 2026**, and on the right **до 2 дек** (today's date) while the year is still running.
  For a finished year (an old file) the right side is empty.
- The year's spending so far in large type: **21 860 €** (all months, the current one included).
- Under it, when last year is set and at least one month is finished:
  **Миналата година за същите месеци: 21 000 € · +4%** (EN *Last year, same months: 21,000 € · +4%*).
  "Same months" means the **finished months** (January up to last month) of both years. The percentage is red when
  higher, green when lower, and left out when last year's figure is 0.
- **One bar per month**, January to December, stacked:
  - regular spending in the accent colour (green), with one-off spending on top in amber, as on the Месец statement;
  - the **current month** is drawn dimmer (it's not finished); months after it have no bar;
  - month initials under the bars (Я Ф М А М Ю Ю А С О Н Д; EN J F M A M J J A S O N D).
- **The year's average**: a dashed horizontal line across the chart, labelled **средно 1 993 €** (EN *avg 1,993 €*).
  It is the average of the **finished months** only (total spending of January to last month, divided by their count).
  The current month doesn't count. In January, with no finished month, there is no line.
  For a finished year all twelve months count.
- **Last year's same month**: a short line across each month's bar at last year's spending for that month
  (regular + one-off), like the average mark on Месец's group bars. Shown for all twelve months, the current
  and future ones too, so you can see what's coming.
- A small legend under the chart: **редовни**, **еднократни**, **2025** (the mark; only when last year is set),
  **– – средно (завършени месеци)**.
- **Tapping a month's bar** (or its initial) opens **Отчет → Месец** on that month.
- Each bar has an accessible label: *Март: 1 720 €, еднократни 0 €, 2025: 1 900 €*.
- At the bottom, as on Месец: **По данни от таб Баланс.**

### Without last year

- While no last-year file is set (as now: 2026 is the first file in the new format) the chart shows without the
  marks and the comparison line, and one small line under the legend:
  **За сравнение с миналата година избери файла ѝ в Настройки.**
  (EN *To compare with last year, pick its file in Settings.*)
- If last year's file can't be read later (removed, access lost, offline), the chart shows without it, with
  **Миналата година не можа да се зареди.** (EN *Couldn't load last year.*) No retry loop.

## Last year's file

- Stored on the phone (like the sheet itself), per phone: each phone picks it once.
- **Automatically at the new year:** when **Настройки → Нова година от шаблона** creates and switches to the new
  file, the file it was writing to until then becomes last year's file. Nothing to pick.
- **In Настройки**, in the sheet card, under the new-year button: **Миналата година: budget 2025** with a button
  **Избери файл за миналата година** (EN *Last year: budget 2025* / *Choose last year's file*), or
  **Миналата година: не е избрана** (*Last year: not chosen*). The button opens the Google file picker.
- **When picked, it's checked:** it must have a **Баланс** tab with the same layout as this year's
  (row labels Приходи, Разходи, еднократни, редовни in column A, rows 5–8). If not, the app says
  **Файлът не е в новия формат.** (EN *That file isn't in the new format.*) and keeps nothing.
  Picking the file you're writing to is refused too: **Това е файлът за тази година.** (*That's this year's file.*)
- "Change sheet" (picking a different year file to write to) does not touch last year's file.

## Sheet

- **Nothing is written.** Година reads **Баланс** of this year's file (rows 5–11, columns B–M: one read, the same
  range Месец already reads) and Баланс of last year's file (one read).
- The average is computed by the app from the monthly figures, not taken from the sheet's Средно column, so the
  current month is left out.

## Offline and other phones

- Година needs internet, like Месец: offline it shows **Годината се зарежда с интернет.**
  (EN *The year loads when you're online.*). It does not use the waiting queue (it writes nothing).
- Signed out: the same "tap Влез" message as Месец.
- Entries waiting on the phone are not in Баланс yet, so they aren't in the chart until sent (same as Месец).
- Last year's file is chosen per phone; other phones are unaffected.

## Demo

`?demo=1` shows a year of sample data (Jan–Mar with the fixed test date, one month with a one-off) and a sample
last year, so the marks and comparison show. The last-year button in Настройки is hidden in the demo, as the other
file buttons are.

## Texts (bg / en)

| Key idea | bg | en |
|---|---|---|
| tab | Отчет | Report |
| switch | Месец / Година | Month / Year |
| heading | Разходи {year} | Spending {year} |
| to date | до {date} | to {date} |
| comparison | Миналата година за същите месеци: {sum} · {pct} | Last year, same months: {sum} · {pct} |
| average | средно {sum} | avg {sum} |
| legend | редовни · еднократни · {year} · – – средно (завършени месеци) | regular · one-off · {year} · – – average (finished months) |
| bar label | {month}: {sum}, еднократни {oneOff}, {year}: {prev} | {month}: {sum}, one-off {oneOff}, {year}: {prev} |
| no last year | За сравнение с миналата година избери файла ѝ в Настройки. | To compare with last year, pick its file in Settings. |
| last year failed | Миналата година не можа да се зареди. | Couldn't load last year. |
| offline | Годината се зарежда с интернет. | The year loads when you're online. |
| settings | Миналата година: {name} / не е избрана | Last year: {name} / not chosen |
| settings button | Избери файл за миналата година | Choose last year's file |
| wrong format | Файлът не е в новия формат. | That file isn't in the new format. |
| same file | Това е файлът за тази година. | That's this year's file. |

Category names aren't involved. Month initials and the date use the app's language.

## Tests

New `tests/year-view.spec.js`, plus updates where specs name the Месец tab:

- Отчет tab with the Месец | Година switch; Месец side unchanged.
- Bars for January to the current month, current month dimmer, none after; one-off part on top.
- Average from finished months only (the current month's figure doesn't move it); no line in January.
- Without last year: no marks, the Настройки hint.
- With last year: a mark per month at last year's figure, comparison line with the right sum and percentage.
- Tapping a bar opens Месец on that month.
- New year from the template sets the old file as last year.
- Picking a file without the new Баланс layout, or this year's own file, is refused.
- Last year's file failing to load: chart still shows, with the message.
- Offline and signed-out messages; demo shows the chart with sample last year.

The fake Google needs a second spreadsheet for last year (`support/fake-google/`, `support/budget.js`).

## Out of scope

- Income, what's left, or groups by year (the bars are spending only).
- Comparing more than one past year.
- A year chart per category or per car (stays in ROADMAP as **Cost per car**).
- Reading old-format files from before 2026.

## Changes

One pull request after this spec.

| File | Change |
|---|---|
| `index.html` | Tab label Отчет. |
| `app.js` | Месец \| Година switch, Година chart, tap to month, last-year row in Настройки. |
| `backend.js` | `loadYear()` for this and last year's Баланс, last-year file stored and checked, set at new year; demo data. |
| `styles.css` | Year chart. |
| `i18n.js` | Texts above, bg and en. |
| `README.md`, `ROADMAP.md` | Отчет / Година in the user text; item moved to Done. |
