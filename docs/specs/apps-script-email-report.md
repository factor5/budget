# Spec: Apps Script and the email report

Status: agreed, 2026-12-12. Roadmap items: **Foundation → Apps Script backend** (un-parked) and
**Reminders and reports → Monthly report by email**.

## Why

Some things should happen without opening the app: a report at the start of the month, later reminders, alerts and
recurring entries. They need something that runs on a timer. A Google Apps Script attached to the sheet does that for
free, inside the author's own Google account, so nothing new holds the budget data.

The author's choices, from the comparison with a cloud function (2026-12-12):

- Wanted in the coming months: recurring entries, the monthly email report, reminders and alerts, AI features.
- Reminders and alerts **by email are fine**; phone notifications aren't needed.
- Signing in "every few days" is tolerable, so staying signed in doesn't justify a server on its own.
- A server of their own holding Google access and budget data: **not sure yet**. Apps Script needs none, so it goes
  first. The cloud function waits until a feature needs it.

This spec covers the Apps Script setup and its first job, the email report. The next jobs use the same setup and get
their own specs: reminders and alerts by email, recurring entries, asking the budget with an AI model.

## The script

- **Attached to "budget all years"** (Extensions → Apps Script), running as the author.
- **The code lives in the repo** under `apps-script/`, and is pasted into the script editor by hand. A Claude session
  can't reach the script editor. `apps-script/README.md` has the steps.
- **It runs every hour** from a timer that its `setup()` function installs, run once in the editor. Each run reads only
  the **Имейл** tab. It reads the entries only when an email is due.
- Reports go out in the **8:00 hour, Sofia time**. The script's time zone is Europe/Sofia.
- It sends only to **the author**: the Google account the script runs as. No other recipients.
- **Permissions it asks for:**
  - reading this spreadsheet only (`spreadsheets.currentonly`);
  - sending email as the author (`script.send_mail`);
  - managing its own timer (`script.scriptapp`);
  - knowing the author's address to send to (`userinfo.email`). Added in the build: Apps Script needs it to read the
    account's email address.
- If a run fails, Google's own "script failure" email reaches the author. The script adds nothing of its own.

## Counting: one shared file

- The counting by year and month that Отчет does (`calcYear` in `app.js`) moves to its own file, `report-calc.js`.
- The app loads that file, and the same file is pasted into the script. One place, so the email and Отчет can't drift
  apart.
- It holds plain functions only: no screen, no texts, no `window`.
- The app's Отчет behaves exactly as before. The move is checked by the existing Отчет tests.

## The monthly email

- **When:** on the **day of the month** set in Имейл (author's pick: the **2nd**), in the 8:00 hour. It covers the
  month just ended.
- **Sent once per month.** The script writes the month it last sent to Имейл, so a second run in the same hour sends
  nothing.
- **Bulgarian, formatted**: small tables and bold totals, readable in the Gmail app. Amounts are written as in the app
  (`1 240 €`). Subject: **Разходи: ноември 2026**.
- **Contents:**
  1. **The statement**, as on Отчет → Месец: Приходи, Разходи (в т.ч. еднократни, редовни), Вложено в инвестиции,
     Остават.
  2. **Spending compared with:**
     - the **average of the last 12 months** before it. This is always available, also for January, and smooth across
       the year boundary.
     - the **same month last year**.

     Each is shown in € and in %.
  3. **Groups**: spending per group this month, next to the group's 12-month average and the difference.
     - Expenses whose category is empty or not in Категории count under **Непозната категория**, as on Отчет.
  4. **Biggest expenses**: the month's top 5, each with date, amount, category and note.
- A closing line: **Записите, които още чакат на някой телефон, не са включени.**
- **A month with no entries** gets a short email instead: **Няма записи за ноември 2026.** This shows the script
  still runs, and it points at something forgotten.

## The weekly email

- **Off by default.** It's switched on in Имейл or in the app.
- **When:** every **Monday** in the 8:00 hour, for the week Monday–Sunday just ended. It's sent once per week; the
  script writes the week it last sent.
- **Short.** Subject: **Разходи: седмица 30 ное – 6 дек**. It contains:
  - last week's spending;
  - its **top 3 groups**;
  - how it compares with an **average week of the last 12 months** (in € and %).
- A week with no entries: **Няма записи за седмицата 30 ное – 6 дек.**

## Send one now

- A tick in Имейл (or the button in the app) asks for **last month's monthly report**, whatever the day.
- The script sends it at its next hourly run, then clears the tick. It doesn't count as that month's scheduled email,
  so the one on the chosen day still goes out.

## Sheet: the Имейл tab

A new tab, **Имейл**, added to "budget template all years" and to "budget all years" by a Claude session **before the
build**. Nothing else in the sheet moves.

| Row | A (label) | B (value) | Start |
|---|---|---|---|
| 1 | Настройка | Стойност | |
| 2 | Месечен отчет | checkbox | ticked |
| 3 | Ден от месеца | 1–28, dropdown | 2 |
| 4 | Седмичен отчет (понеделник) | checkbox | not ticked |
| 5 | Изпрати месечния отчет сега | checkbox | not ticked |
| 6 | Последен месечен | written by the script, e.g. `2026-11` | empty |
| 7 | Последна седмица | written by the script: the Monday, e.g. `2026-11-30` | empty |

Row 9 holds a short note: the script reads this tab every hour, and rows 6–7 are its own.

- Days stop at 28, so every month has the chosen day.
- An empty or unreadable value counts as its start value.

## In the app: Настройки

- A section **Отчет по имейл** (EN **Email report**), shown only when the file has the Имейл tab. It contains:
  - **Месечен отчет** (Monthly report): a switch (B2);
  - **Ден от месеца** (Day of the month): a 1–28 list (B3);
  - **Седмичен отчет, в понеделник** (Weekly report, on Mondays): a switch (B4);
  - **Изпрати сега** (Send now): a button that ticks B5.
    - The message after tapping is **Ще бъде изпратен до час.** (EN **It will be sent within the hour.**)
    - While B5 is ticked, the button shows **Чака изпращане** (EN **Waiting to be sent**) and is disabled.
- A line under the section: **Изпраща се до {email} в 8 ч.** (EN **Sent to {email} at 8:00.**), with the signed-in
  Google account. Shown only when known.
- The values are read with every refresh, together with the rest of the sheet.
- **Each change writes its own cell, one at a time.**
  - With several phones the last change wins. That's fine for settings; no row check is needed.
  - Offline, a change **waits like an entry** in the queue and is written when the phone is back online. Meanwhile
    the section shows the new value.
- The app can't tell whether the script is installed. The section's last line links to the setup steps in the
  README.
- **Demo:** the section works on the phone only, with nothing written to Google.

## Offline and other phones

- The script runs in Google, so the emails don't depend on any phone.
- Entries still waiting on a phone aren't in the email; the closing line says so.
- Settings changes queue offline, as above.

## Texts (bg / en)

App texts (`i18n.js`):

| Key | bg | en |
|---|---|---|
| section | Отчет по имейл | Email report |
| monthly | Месечен отчет | Monthly report |
| day | Ден от месеца | Day of the month |
| weekly | Седмичен отчет, в понеделник | Weekly report, on Mondays |
| send now | Изпрати сега | Send now |
| sent soon | Ще бъде изпратен до час. | It will be sent within the hour. |
| waiting | Чака изпращане | Waiting to be sent |
| sent to | Изпраща се до {email} в 8 ч. | Sent to {email} at 8:00. |
| setup link | Как се включва | How to set it up |

The emails are in Bulgarian only, with their texts in the script.

## Tests

- **`report-calc.js`**: the existing Отчет and Година tests pass unchanged after the move.
- **The script** (`node --test apps-script/*.test.js`, run by `tools/check.sh`), against fake spreadsheet, mail and
  clock objects:
  - The monthly email goes out on the chosen day in the 8:00 hour, once.
  - Nothing is sent on other days, other hours, or when monthly is switched off.
  - Its numbers match `report-calc.js` for the same entries: statement, 12-month average, same month last year,
    groups with Непозната категория, top 5.
  - January compares with the 12 months of the year before.
  - The weekly email goes out on Mondays only when switched on, once per week, with the top 3 groups and the week
    average.
  - Send one now sends last month's report at the next run and clears the tick. The scheduled one still goes out.
  - An empty month or week gets the short note.
  - An empty Имейл value falls back to its start value.
- **App** (`tests/settings.spec.js`), through `support/phone.js` and `support/budget.js`:
  - The section is shown with the Имейл tab and hidden without it.
  - Each control writes its cell.
  - Send now ticks B5 and shows the waiting state.
  - A change made offline waits in the queue and is written later.
  - The demo works without Google.

## Build order

1. **Sheets:** the Имейл tab in the template and in "budget all years", added by a Claude session. No repo change.
2. **PR: `report-calc.js`.** The counting moves out of `app.js` into its own file, in `SHELL`, with a version bump.
   No visible change.
3. **PR: `apps-script/`.** The script with the monthly and weekly emails and send one now, its tests,
   `apps-script/README.md` with the setup steps, and the README's Good to know. No version bump, since the app
   doesn't change.
4. **PR: the settings in the app.** Настройки's section, the Имейл reads and writes, `tests/support/budget.js` with
   the tab, the tests and a version bump. ROADMAP: the monthly report moves to Done.

## Out of scope

- Reminders and alerts, recurring entries, asking the budget with AI: later jobs on this setup, each with its own spec.
- Phone notifications, staying signed in, the cloud function.
- Other recipients, a chosen hour, a chosen weekday.
- The app calling the script (the app and the script share only the sheet).
