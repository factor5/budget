# Spec: One file for all years

Status: agreed, 2026-12-07. Roadmap item: **The year boundary → One file for all years**.
Step 2 of 2; it builds on [Отчет calculated from the entries](report-from-entries.md), which comes first.

## Why

Every year is its own file today: a new copy of the template in January, re-picked on the phone, last year's file
picked separately for Година, start-of-year values typed in again, and entries for December can't be added once the
new year's file is in use. The years 2016–2025 are already converted to the new format (one file per year, the same
layout), so they can be merged. One file makes comparing and searching across years possible and removes the
January step.

Only the author uses the app and the sheets, so the switch needs no handling for several people.

## Sheet

One file holds all years. Tabs and columns as today, except:

### Записи, Приходи, Инвестиции

- Rows of every year, in the same columns as today. The helper column with the month number becomes year and month,
  so formulas can tell January 2025 from January 2026.
- Инвестиции **G:H** (brokerage account value: Дата, Стойност) stays a dated list, now across years.

### Категории

- **One list for all years.** Categories in **A:B** (category, group), rows 2–**101** (was 2–41).
- **Column C: active mark.** Empty = active; **не** = retired. Retired categories stay listed so old entries keep
  their category; the app hides them when adding an entry.
- **Cars in D, with the same mark in column E** (А3, А4 retired). Income sources (F) and investment types (H) get no
  mark for now.
- **A category name is fixed once used.** To rename, add the new name and mark the old one **не**. (Moving old
  entries to the new name is a possible later feature.)
- Groups for Баланс in **J2:J11** (was J2:J8): 10 rows.

### Баланс and Разходи

- **A year cell** at the top of Баланс picks which year it shows; the author changes it in Sheets. It's kept on the
  current year so the app's self-check compares the right year. The app never writes it.
- Every formula matches by **year and month** (today they match the month number only, which would add up all
  Januaries).
- 10 group rows. The rest as today: plain sums, and Разходи's "План на месец" column stays.
- Баланс is for reading in Sheets and for the self-check; Отчет is calculated by the app (step 1).

### Имущество

- **A dated list of checks** on the left: **Дата | Актив | Стойност (€) | Бележка**, one row per check. A new asset
  is just a row with its name.
- **A summary** on the right, one row per asset: the start of the year in Баланс's year cell (the last check before
  1 January), the latest value, and the change.
- Брокерска сметка keeps coming from Инвестиции G:H.

## Behaviour in the app

- **Any past date** can be entered. For a date before this year, saving asks first:
  **Това е за 2025. Да запиша ли?** with **Запиши** and **Отказ** (EN **This is for 2025. Save it?**, **Save**,
  **Cancel**). No dates after today, as now.
- **Loading:** a refresh loads **this year and last year** (all Месец and Година need), by reading the date column
  first and then only those rows. **Older years** load when a search needs them (online), and are kept after that.
- **Година** compares this year with last year, as today, from the same file.
- **Gone:** Настройки → **Нова година от шаблона** and **Избери файл за миналата година**, and the year limits on the
  date. The heading **Отчет 2026** follows the current year.
- The app works only with the one-file layout. Picking a yearly file says it's the old layout.

## The merge

- A **one-off script in the repo** builds a **new file** from the converted yearly files ("budget YYYY (new format)",
  2016–2025) and the current year's file. **Every old file stays untouched**, as an archive.
- It copies every row of Записи, Приходи and Инвестиции (G:H too).
- **Категории:** the union of all years' categories and cars. Anything not in the current year's list is marked
  **не**. A category with different groups in different years stops the script and asks the author.
- **Имущество:** each year's "Начало на годината" values become checks dated 1 January of that year; the current
  file's "Сега" values become checks dated the merge day.
- **Checks before finishing:** for every year and month, Приходи, Разходи, еднократни and Вложено in the new file
  equal that year's own Баланс (leaving aside entries the old Баланс dropped for an unlisted category, which are
  listed for the author). Any other difference stops the script.
- It can be run again from scratch, for example after entries were added to the old file meanwhile.

## The switch

- The step-2 app version is merged **when the author migrates**, not before, since it only works with the new file.
- On the day: send any waiting entries, run the merge, merge the app version, then **Настройки → Избери таблица** and
  pick the new file.

## Offline and other phones

Offline works as today, with this year and last year kept on the phone (older years once searched). One person, one
phone during the switch.

## Texts (bg / en)

| Key | bg | en |
|---|---|---|
| older year question | Това е за {year}. Да запиша ли? | This is for {year}. Save it? |
| save / cancel | Запиши / Отказ | Save / Cancel |
| old layout picked | Това е годишен файл (старият формат). Избери общия файл. | This is a yearly file (the old layout). Pick the file for all years. |

## Tests

- `tests/support/budget.js` mirrors the new layout (all years, active marks, year cell); `support/fake-google` serves
  a file with several years.
- Adding an entry for an older year asks and saves; Cancel keeps the form.
- Retired categories and cars aren't offered on Нов but old entries keep them; unknown-category counting still works.
- Refresh loads only this year and last year; a search for an older note loads the older year online.
- Година compares with last year from the same file; the removed Настройки buttons are gone.
- Picking an old yearly file shows the old-layout message.
- The merge script's checks have their own tests on small sample files.

## Out of scope

- New views across years (any year in Година, several years, cost since 2016).
- Moving old entries to a renamed category.
- An Apps Script backend (parked; see the roadmap's Foundation).

## Changes

| File | Change |
|---|---|
| `backend.js` | The one-file layout: loading by year, Категории marks, no year files or template copy. |
| `app.js` | Any past date with the older-year question, retired categories hidden, Настройки without the year buttons. |
| `i18n.js` | The texts above. |
| `tools/` | The merge script and its checks. |
| `README.md` | The sheet layout, New year section removed, Good to know. |
