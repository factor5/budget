# Spec: One file for all years

Status: agreed, 2026-12-07; reviewed with the author 2026-12-08 against the code after step 1 and the real files.
Roadmap item: **The year boundary → One file for all years**.
Step 2 of 2; it builds on [Отчет calculated from the entries](report-from-entries.md), which is built.
Built in the order under [Build order](#build-order).

## Why

Every year is its own file today: a new copy of the template in January, re-picked on the phone, last year's file
picked separately for Година, start-of-year values typed in again, and entries for December can't be added once the
new year's file is in use. The years 2016–2025 are already converted to the new format (one file per year, the same
layout), so they can be merged. One file makes comparing and searching across years possible and removes the
January step.

Only the author uses the app and the sheets, so the switch needs no handling for several people.

## Sheet

One file holds all years. Tabs and columns as today, except:

### Template

- A **template for all years** is built first, from a copy of "budget template 2027", in a Claude session through
  the Google Sheets connector. The author reviews it in Sheets, empty and with a few sample rows across two years.
- The merge always fills **a fresh copy of this template**, never a file built by hand.
- `tests/support/budget.js` mirrors this template.

### Записи, Приходи, Инвестиции

- Rows of every year, in the same columns as today. The helper column with the month number
  (`={"Месец";ARRAYFORMULA(MONTH(…))}`) becomes year and month, so formulas can tell January 2025 from January 2026.
- Rows are **oldest first**. The app keeps adding at the bottom, so the order holds.
- Rows the app adds get the **date format set by the app**. Today `insertRow` copies the format of the row below,
  which at the end of the list is empty, so added dates show as plain numbers ("46353"). This is a bug fix to the
  current app, built first in its own pull request.
- Инвестиции **G:H** (brokerage account value: Дата, Стойност) stays a dated list, now across years.

### Категории

- **One list for all years.** Columns, left to right: **A category · B group · C вид** (Променлив / Постоянен, as
  today) **· D active mark**. Empty = active; **не** = retired. Rows 2–**101** (was 2–41).
- Then, moved right: **cars with the same mark beside them** (А3, А4 retired), income sources, investment types, and
  the groups for Баланс (**10 rows**, was 7). The exact letters are fixed when the template is built; the app's
  ranges and `tests/support/budget.js` follow them.
- Retired categories stay listed so old entries keep their category.
- **Income sources and investment types: the current year's list only**, with no mark. Old entries keep their names;
  a source that isn't listed changes no number (Отчет doesn't group income by source).
- **A category name is fixed once used.** To rename, add the new name and mark the old one **не**. (Moving old
  entries to the new name is a possible later feature.)

### Баланс and Разходи

- **The year cell is Баланс!B1**, next to the title. It picks which year Баланс shows; the author changes it in
  Sheets, and the app never writes it.
- B1 is a strict dropdown of the years that have data (added at the author's review of the template, 2026-12-09):
  the list is worked out on Категории from the three "Година и месец" columns, newest first, and always includes the
  current year.
- A year in Баланс!B1 is also how the app tells the one-file layout from a yearly file (which has nothing there).
- Every formula matches by **year and month** (today they match the month number in row 3 only, which would add up
  all Januaries).
- 10 group rows. The rest as today: plain sums, and Разходи's "План на месец" column stays.
- Баланс is for reading in Sheets and for the self-check; Отчет is calculated by the app (step 1).

### Имущество

- **A dated list of checks** on the left: **Дата | Актив | Стойност (€) | Бележка**, one row per check. A new asset
  is just a row with its name.
- **A summary** on the right, one row per asset: the start of the year in Баланс's year cell (the last check before
  1 January), the latest value, and the change.
- Брокерска сметка keeps coming from Инвестиции G:H.

## Behaviour in the app

### The current year

- The current year is the **calendar year** everywhere: the Отчет heading (**Отчет 2026**), the date picker,
  Последни's month choices, Месец and Година. Today `sheetYear()` takes it from the first entry, which in one file
  would be 2016; that goes.
- Отчет counts **by year and month**. This replaces step 1's rule that an entry counts in the month of its date
  whatever year the date says, which was there for yearly files.
- **Година** compares this year with last year, as today, both from the same file.

### Loading

- **A refresh loads all years** of Записи, Приходи and Инвестиции, and the phone keeps all of them. About 6–7 thousand
  rows for ten years: ~0.5 MB per read before Google compresses it, ~1 MB kept on the phone.
- Search in Последни covers every year, offline too.
- Edit, delete (checking the row first), reading the entries again after sending, and the waiting queue work as today.
- Revisit only if a refresh feels slow on the phone (the author judges that).

### Older dates

- **Any past date** can be entered. For a date before this year, saving asks first:
  **Това е за 2025. Да запиша ли?** with **Запиши** and **Отказ** (EN **This is for 2025. Save it?**, **Save**,
  **Cancel**). **Отказ** keeps the form. No dates after today, as now.
- It's asked **once per chosen date**: with the date kept after saving, the next saves on the same date don't ask
  again until the date changes or goes back to today.
- The question is on the phone, so it works offline; the entry goes to the queue as usual.
- Changing an entry's date to an older year in the edit sheet asks the same way.
- The edit sheet also takes no date after today, like Нов: a later date typed there is saved as today.

### Retired categories and cars

- **Нов** (the chips, "more" and the quick choices): active ones only, so a retired one used last year doesn't come
  back through the quick choices.
- **The edit sheet**: active ones plus the entry's own, even if retired, so opening and saving an old entry never
  changes its category or car.
- **Последни's category filter**: every category that appears in the entries ("ипотека" in 2019 can still be found).
- An entry whose category isn't in Категории at all still counts as **Непозната категория**, as in step 1.

### Self-check against Баланс

- The app reads Баланс!B1 with the statement and compares **whichever year it shows** with its own numbers for that
  year (all years are loaded). Forgetting to change B1 in January causes no note.
- The rest as in step 1: per month, Приходи, Разходи, еднократни and Вложено; waiting entries left out.

### The old layout

- Checked **when a file is picked** and **on every refresh** (Баланс is read anyway): no year in Баланс!B1 means a
  yearly file.
- Picking one says it's the old layout and isn't used.
- If the phone is still on a yearly file after the update, the app **doesn't send the waiting queue**, so nothing is
  written into the archive. It shows the old-layout message with a button to **Смени таблицата** (the existing
  `changeSheet` text). Waiting entries stay on the phone and go to the new file once it's picked (the queue doesn't
  belong to a file).

### Gone

- Настройки → **Нова година от шаблона** and **Избери файл за миналата година**, with their texts.
- Last year's file: the kept `g.lastYear`, the kept last-year entries and the read-again-after-a-day rule. The app
  deletes the kept values on start.
- The year limits on the date.

## The merge

- **Where it runs:** the pure logic is in **`tools/merge/`**: it takes each year's tabs as data and returns the
  merged rows and a check report. It's tested on small sample files in CI. A **Claude session** reads the yearly
  files and writes the new one through the Google Sheets connector, as the conversions were done.
- It builds a **new file** (a fresh copy of the template) from the converted yearly files
  ("budget YYYY (new format)", 2016–2025) and the current year's file ("budget 2026 (new format)").
  **Every old file stays untouched**, as an archive.
- It copies every row of Записи, Приходи and Инвестиции (G:H too), sorted oldest first.
- **Dates win.** An entry in one year's file dated another year (e.g. 30.12.2025 in the 2026 file) goes to the year
  of its date. The report lists every such entry.
- **Категории:** the union of all years' categories and cars. Anything not in the current year's list is marked
  **не**. Then:
  - A category with **different groups** in different years **stops** the script and asks the author.
  - A different **Вид** takes the current year's value and is only listed in the report.
  - Names that differ **only in spaces or capital letters** stop the script, so the author picks one.
  - Income sources and investment types: the current year's list only.
- **Инвестиции G:H and Имущество:**
  - Each year's "Начало на годината" values become checks dated 1 January of that year. The current file's "Сега"
    values become checks dated the merge day.
  - Rows with the same date and the same value (e.g. a year-end value repeated in the next file) are kept once.
    Rows with the same date and different values are listed for the author to pick.
- **Checks before finishing:** for every year and month, Приходи, Разходи, еднократни and Вложено, counted **by the
  file each entry came from**, equal that year's own Баланс. Entries the old Баланс dropped for an unlisted category
  are left aside and listed for the author. Any other difference stops the script. Then the report shows how much
  moved between years because of dates.
- It writes the **row count of each tab at merge time** in a note on the new file, for the way back.
- It can be run again from scratch, for example after entries were added to the old file meanwhile.

## The switch

- The step-2 app version is merged **when the author migrates**, not before, since it only works with the new file.
  GitHub Pages serves only `main`, so there's no trying it on the phone before then: the tests, the demo and the dry
  run stand in.
- **Dry run first:** a Claude session merges into a test copy of the template and gives the check report. The author
  looks at the file in Sheets. The phone stays on the 2026 file.
- **On the day:**
  1. Send any waiting entries.
  2. Run the merge again from scratch into a fresh copy of the template, and check it.
  3. Merge the app version.
  4. **On the phone, open the app until Настройки shows the new version.** The old app on the new file would read
     the moved Категории columns as the wrong lists.
  5. **Настройки → Смени таблицата** and pick the new file.
- **The way back, for two weeks:** "budget 2026 (new format)" is left untouched meanwhile. To go back:
  1. Revert the app pull request, with a version bump.
  2. On the phone, pick the 2026 file and last year's file again.
  3. Copy the rows below the recorded counts back to the 2026 file. Since the merged file is oldest first and the app
     only adds at the bottom, those rows are exactly what was added after the switch.

  Edits or deletions of older rows during the trial don't carry back. After two weeks the old files are only an
  archive.

## Offline and other phones

Offline works as today, with every year kept on the phone. One person, one phone during the switch.

## Texts (bg / en)

| Key | bg | en |
|---|---|---|
| older year question | Това е за {year}. Да запиша ли? | This is for {year}. Save it? |
| save / cancel | Запиши / Отказ | Save / Cancel |
| old layout picked | Това е годишен файл (старият формат). Изберете общия файл. | This is a yearly file (the old layout). Pick the file for all years. |
| pick the sheet (`pickYear`, `stepPick`) | Изберете таблицата за всички години. | Pick the sheet for all years. |

## Demo

One set of entries over **three years** (this year, last year and one older year), with one **retired category**
used only in the older year. It shows Година's comparison, search across years and the hidden retired category,
without Google.

## Tests

- `tests/support/budget.js` mirrors the template (all years, Категории with вид and active marks, the year cell in
  Баланс!B1); `support/fake-google` serves a file with several years.
- Refresh loads all years; search finds an entry from an older year, also offline.
- The calendar year in every view: Отчет heading, date picker, Последни months, Месец, Година.
- Adding an entry for an older year asks and saves; Отказ keeps the form; the next save on the same date doesn't ask;
  moving an entry to an older year in the edit sheet asks.
- Retired categories and cars aren't offered on Нов (quick choices included) but old entries keep them, also when
  edited; the Последни filter lists them; unknown-category counting still works.
- Година compares with last year from the same file; the removed Настройки buttons are gone.
- The self-check compares the year in Баланс!B1.
- Picking an old yearly file shows the old-layout message; a phone left on one doesn't send its queue, and sends it
  after the new file is picked.
- The merge's checks, on small sample files: a moved year, a group conflict, near-duplicate names, G:H duplicates,
  a total that doesn't match.

## Build order

1. **PR: Fix the date format on added rows** (app change, version bump). Independent of the rest; goes in now.
2. **PR: `docs:` this spec's review changes.**
3. **Sheets:** the template for all years, built in a Claude session, reviewed by the author. No repo change.
4. **PR: `tools/merge/`**, the merge logic, its checks and their tests. No version bump; can be merged before the
   switch.
5. **Dry run** and the author's review of the merged test file.
6. **PR: the step-2 app**, in one pull request: `backend.js`, `app.js`, `i18n.js`, the demo, `tests/support/budget.js`
   and fake-google on the new layout, the tests, the specs, README and ROADMAP. It can't be split usefully, since the
   new Категории columns and the year cell don't fit the old layout. Reviewed, then kept unmerged until the switch.
7. **The switch**, as above.

## Out of scope

- New views across years (any year in Година, several years, cost since 2016).
- Moving old entries to a renamed category.
- An Apps Script backend (parked; see the roadmap's Foundation).

## Changes

| File | Change |
|---|---|
| `backend.js` | The one-file layout: loading all years, Категории's new columns and marks, the year cell and old-layout check, no year files or template copy, the date format on added rows (step 1 of the build order), the demo over three years. |
| `app.js` | The calendar year everywhere, counting by year and month, any past date with the older-year question, retired categories hidden on Нов, the queue held on the old layout, Настройки without the year buttons, kept last-year values deleted. |
| `i18n.js` | The texts above; the last-year and new-year texts removed; the old-layout message reuses `changeSheet` for its button. |
| `tools/merge/` | The merge logic, its checks and their tests. |
| `tests/support/budget.js`, `tests/support/fake-google/` | The template's layout, several years in one file. |
| `docs/specs/search.md` | Every year is searched. |
| `docs/specs/catch-up-entry.md` | Any past date, with the older-year question. |
| `docs/specs/year-view.md` | Last year from the same file; no last year's file. |
| `docs/specs/report-from-entries.md` | A note that counting by month only and last year's file are replaced by step 2. |
| `README.md` | The sheet layout, New year section removed, Good to know. |
| `ROADMAP.md` | Tick the item and move it to Done. |
