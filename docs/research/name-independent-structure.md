# Research: finding tabs, columns and fixed values without their names

Ticket: #36, for map #34 (Sheet format v2). Question: how can the Apps Script (and the Sheets API if needed) find a tab, a
column and a fixed value without relying on its displayed name or column letter, so tab names, headers and values like
Активна, Еднократен and вид can be shown in any language?

This note gathers facts; it makes no decision. The author decides in a grilling ticket.

## Sources and how far to trust them

The session's network blocked `developers.google.com`, `developers.google.cn` and `support.google.com`, so the Apps
Script reference, the Sheets API guides and the Sheets help pages could not be opened. What was used instead:

| Tag | Source | Trust |
|---|---|---|
| **[D]** | The Sheets API v4 discovery document, revision 20261215, fetched from `https://sheets.googleapis.com/$discovery/rest?version=v4`. It is Google's own machine-readable API reference: the field descriptions in the REST reference pages are generated from it. | primary, read in full for the parts quoted |
| **[T]** | `@types/google-apps-script` 2.0.19 (npm), `google-apps-script.spreadsheet.d.ts`. Community-maintained type definitions that mirror the Apps Script reference. Used only to show that a method exists and its signature. | secondary, signatures only |
| **[W]** | Search-engine excerpts of Google pages that could not be opened: Apps Script `Class Spreadsheet` (getSheetById), Apps Script *Quotas for Google Services*, Sheets help *Insert checkboxes* (answer 7684717), *Create & use named functions* (12504534), *Use table references* (15637642). | primary page, but seen only as an excerpt; re-check |
| **[R]** | This repository's code: `apps-script/web-app.js`, `apps-script/report-email.js`, `backend.js`, `docs/specs/one-file-all-years.md`. | primary for how things work today |

Anything not backed by one of these is marked **unconfirmed**. The usual way to settle those is a five-minute test on
a throwaway copy of the template (not the author's file); the list is at the end.

## How the code finds things today [R]

- **Tabs by name.** `web-app.js` keeps `TABS.expense.name = 'Записи'`, `'Приходи'`, `'Инвестиции'`, and
  `LISTS = 'Категории'`, `BALANCE = 'Баланс'`; every read goes through `book.getSheetByName(name)` and throws
  `No tab …` if the name is missing. `report-email.js` does the same for `Записи`, `Приходи`, `Инвестиции`,
  `Категории` and its own settings tab `Имейл` (`B2:B7`).
- **Columns by position.** Data tabs are read as `A:F` (Записи) and `A:D` (Приходи, Инвестиции) from row 2; Категории
  by fixed blocks `LIST_RANGES` (`A2:D101` categories, `F2:G21` cars, `I2:I15` sources, `K2:K12` types); Баланс by
  `A4:O21` and the year in `B1`. Header text is never read.
- **Fixed values by Bulgarian word.** Retired = the text `не` in Категории D or G (`backend.js`, `retired()`).
  Еднократен is a checkbox and is read as `true` or the text `'TRUE'`. вид is the text Променлив / Постоянен
  (read but not interpreted by the app).
- **People tabs** (Баланс, Разходи, …) use ordinary cell references to these tabs, written by hand in the template.

So today a renamed tab breaks every call, and an inserted column silently shifts data. Translating anything means
renaming, which is exactly what breaks.

## The candidates

For each: what it is, what survives (rename, column insert or move, Make a copy of the file, Copy to / Duplicate of a
tab, a person editing by hand), cost per web-app call, whether people-tab formulas can use it, limits.

### 1. Sheet id (the tab's `gid`)

Each tab has a numeric id. [D] `SheetProperties.sheetId`: "The ID of the sheet. Must be non-negative. This field
cannot be changed once set." Apps Script has `Sheet.getSheetId()` and `Spreadsheet.getSheetById(id)` [T]; the
reference describes the latter as "Gets the sheet with the given ID", returning `Sheet|null` [W].

- **Rename / move the tab:** the id stays (it cannot change once set) [D].
- **Duplicate a tab:** the copy gets a new id unless one is asked for: `DuplicateSheetRequest.newSheetId` "If set, the ID
  of the new sheet. If not set, an ID is chosen" [D]. **Copy to another spreadsheet** returns "the properties of the
  newly created sheet" [D]; whether its id equals the source's is **unconfirmed** (assume not).
- **Make a copy of the file:** whether tab ids are kept is **unconfirmed** (commonly observed to be kept; not found in
  a Google source). A setup step that records the ids after copying removes the question.
- **Hand edits:** a person deleting a tab and making a new one with the same name gets a new id; the script then
  can't find it. Renaming by hand is harmless.
- **Cost:** `getSheetById` is one call, the same as `getSheetByName` today. Where the id lives is the real question:
  hard-coded (only safe if copies keep ids), Script Properties (written by a setup step; whether a bound script's
  properties travel with Make a copy is **unconfirmed**), or a registry tab (candidate 6).
- **Formulas:** no Sheets function takes a sheet id (as far as I know). Formulas don't need one: ordinary references
  like `Записи!B:B` follow a tab rename (standard Sheets behaviour; no Google page was reachable to cite it,
  **unconfirmed** here). Only `INDIRECT("Записи!B:B")` text breaks on rename.
- **Covers:** tabs only. Not columns, not values.

### 2. Developer metadata

Key/value pairs that a script attaches to the whole file, a tab, or one whole row or column, invisible in the Sheets
UI. [D]:

- "Developer metadata may be used to associate arbitrary data with various parts of a spreadsheet and it will remain
  associated at those locations as they move around and the spreadsheet is edited. For example, if developer metadata
  is associated with row 5 and another row is then subsequently inserted above row 5, that original metadata is still
  associated with the row it was first associated with (what is now row 6). If the associated object is deleted then
  its metadata is deleted too."
- Locations: `SPREADSHEET`, `SHEET`, `ROW`, `COLUMN`. A dimension location "must represent a single row or column. It
  cannot be unbounded or span multiple rows or columns." So a cell or a block like `I2:I15` cannot carry it; the column
  `I` can.
- Keys need not be unique ("There may be multiple metadata in a spreadsheet with the same key"); `metadataId` is unique
  per spreadsheet and may be chosen by the creator.
- Visibility: `DOCUMENT` ("accessible from any developer project with access to the document") or `PROJECT` ("only
  visible to and accessible by the developer project that created the metadata"). A bound script that is later moved
  to another Cloud project would lose sight of `PROJECT` metadata; `DOCUMENT` avoids that.
- Search: `developerMetadata.search` with a `DeveloperMetadataLookup` by key, value, location type, id; or
  `values.batchGetByDataFilter` to read the cells of the column a key sits on in one API call [D].

Apps Script reaches the same thing without the API: `Sheet.addDeveloperMetadata(key, value)`,
`Range.addDeveloperMetadata(key, value)` on a whole column, and `createDeveloperMetadataFinder()` on the spreadsheet,
a sheet or a range, with `withKey(key)`, `onIntersectingLocations()`, `find()`; a found item's `getLocation()` gives
`getSheet()` / `getColumn()` [T].

- **Rename tab or header:** survives (metadata is not tied to text).
- **Insert, delete or move other columns:** survives; it moves with its column [D]. **Cut and paste a column's cells
  elsewhere**, or **copy a column's contents into a new column**: whether the metadata follows is **unconfirmed**
  (likely not: it is tied to the column, not the values).
- **Delete the column or tab:** the metadata is deleted too [D].
- **Make a copy of the file; Duplicate / Copy to of a tab:** whether metadata is copied is **unconfirmed** (no Google
  source reached says). A setup step that stamps the keys after copying removes the question.
- **Hand edits:** a person cannot see or edit it, so cannot break it by typing; they also cannot see it to know it is
  there.
- **Cost:** one `find()` returns all matches, then one or two calls per match to read its location. With about 15
  keys that is tens of service calls per web-app call; the actual time is **unconfirmed** (measure). The usual remedy
  is to resolve once and keep the map (tab id + column number per key) in the script cache, checking it cheaply.
- **Formulas:** no Sheets function reads developer metadata (as far as I know). People-tab formulas keep using plain
  references.
- **Limits:** a size limit on metadata per spreadsheet and per sheet exists in the API guide (often quoted as 30,000
  characters each); **unconfirmed** here, the page was blocked. A schema of ~20 short keys is far below any such limit.

### 3. Named ranges

A name such as `entries_amount` pointing at `Записи!B2:B`. [D] `NamedRange`: `namedRangeId`, `name`, `range`.
Apps Script: `Spreadsheet.getRangeByName(name)` → `Range|null`, `setNamedRange(name, range)`, `getNamedRanges()` [T].

- **Rename tab:** the name keeps pointing at the same cells (a range is a reference, like any formula reference;
  **unconfirmed** from a source here).
- **Insert or move columns:** the range shifts with its cells (same caveat). Inserting a column *inside* a multi-column
  range widens it; one name per column avoids that.
- **Make a copy of the file:** kept; **Copy to another spreadsheet** of one tab: not carried over (third-party sources
  only; **unconfirmed**).
- **Hand edits:** visible and editable in Data → Named ranges; a person can repoint or delete one. Deleting the tab
  leaves a broken `#REF!` name.
- **Cost:** one `getRangeByName` per column, or one `getNamedRanges()` then a loop. Comparable to today's calls.
- **Formulas:** yes, directly: `=SUMIFS(entries_amount, entries_date, ">="&…)`. This is the only candidate (with the
  key row, below) that people-tab formulas and the script can share. The name itself is language-neutral text the
  author never needs to translate.
- **Covers:** columns and blocks (e.g. the Категории lists, Баланс's statement, the year cell, the email settings).
  Not tabs as such (a whole-tab range works, but it is a range, not the tab).
- **Limits:** naming rules (letters, digits, underscore; not like a cell address) from the help page, **unconfirmed**
  here; no count limit found.

### 4. Header row read by its text

Read row 1 and find a column by its header. Language-bound by nature: to work in several languages the script must
know every language's header for each key (the same label table the sheet would use), and a typo or a person's
reword breaks it. Survives column insert and move and every copy (it is plain cells). One `getValues` of row 1,
which can be folded into the data read. Formulas can do the same with `MATCH("Сума", Записи!1:1, 0)`.

Sheets **tables** (Format → Convert to table) are a variant: formulas use `Table1[Column 1]` structured references,
built from the table name and the header text [W, *Use table references*]. The column names are the visible headers,
so they are labels, not keys. Tables are in the API (`Table`, `TableColumnProperties.columnName`, a table `name`
"unique to all tables in the same spreadsheet") [D]; whether `SpreadsheetApp` exposes them, and how they behave with
the app's `insertCells` writes, is **unconfirmed**.

### 5. A hidden key row

Row 1 holds fixed keys (`date`, `amount`, `category`, `car`, `oneOff`, `note`), hidden or narrow; row 2 holds the
displayed headers, which can be formulas showing the label for the key above in the chosen language (see "Labels"
below). Data starts at row 3.

- Survives rename of tab and header, column insert or move (the key moves with its column, being a cell), Make a copy,
  Duplicate and Copy to (plain cells copy everywhere).
- **Hand edits:** a person can type over or delete the key, or insert a new column with no key. Protecting the row
  (warning-only or locked to the owner) is possible: `ProtectedRange` with `warningOnly` [D]; Apps Script `protect()`
  on a range [T].
- **Cost:** none extra if the read starts at row 1 (one `getValues` already done). The script finds columns by key,
  then reads data.
- **Formulas:** yes: `INDEX(Записи!A:Z, 0, MATCH("amount", Записи!1:1, 0))`, or a named function wrapping that [W,
  *named functions*]. Heavier formulas than a named range; they also need the tab, so tab identity still comes from
  elsewhere.
- **Covers:** columns. Not tabs. A block like Категории's four lists needs one key row per list or one key above each
  block.
- **Changes the layout:** data moves down a row (or two), which touches `web-app.js`, `report-email.js`,
  `tests/support/budget.js` and every people-tab formula. Fine for a v2 template built fresh; noted because the map
  says migration is a copy into a fresh template.

### 6. A registry or settings tab

One tab (e.g. a never-translated technical name, or found by sheet id or by a `SHEET` metadata key) lists
`key → where`. "Where" can be:

- typed text (`Записи`, `B`): then it breaks like today's code, just in one place;
- **a formula that follows the target**: `=COLUMN(Записи!B1)` stays right when columns move or the tab is renamed,
  because it is a reference. For the tab, `=CELL("address", Записи!A1)` returns text that includes the current tab
  name (behaviour in Sheets **unconfirmed**; Sheets has no function returning a sheet id).

Survives copies (plain cells and formulas). Hand edits: visible and editable; can be protected. Cost: one `getValues`
of the registry, then `getSheetByName` with the name it computed, so still name-based underneath, but the name is
never typed in code. Formulas: people tabs can read the registry too, though they'd rather use plain references or
named ranges. This is also the natural home for the minimal settings the map mentions (language, currency) and for
the label table.

## Fixed values: checkboxes and dropdowns

**Checkbox.** [D] `BooleanCondition` type `BOOLEAN`: "Renders as a cell checkbox. Supports zero, one or two
ConditionValues. No values indicates the cell must be TRUE or FALSE, where TRUE renders as checked and FALSE renders
as unchecked. One value indicates the cell will render as checked when it contains that value and unchecked when it
is blank. Two values … for example, ["Yes","No"]." The help page confirms the "Use custom cell values" option [W].
So a plain checkbox stores the boolean `TRUE`/`FALSE`: language-neutral, and shown as a box in every language. Apps
Script gives it as a JavaScript `true`/`false` (today's code already accepts `true`, plus the text `'TRUE'` [R]);
`DataValidationBuilder.requireCheckbox()` with 0, 1 or 2 values sets one up [T]. Custom values would bring the
language back into the cell. Formulas test it as `=IF(D2, …)`, `COUNTIF(D:D, TRUE)`.

Today's Активна is a text column where `не` means retired [R]. As a checkbox ("Активна", checked = active) it becomes
language-neutral, with one wrinkle: an empty cell reads as unchecked/FALSE, so "empty = active" (today's rule) turns
into "empty = retired" unless the meaning is flipped ("Неактивна", checked = retired) or every row is filled.

**Dropdown.** [D] `ONE_OF_LIST`: "The cell's value must be in the list of condition values… Formulas are not supported
in the values." `ONE_OF_RANGE`: "The cell's value must be listed in the grid in condition value's range." Either way
**the cell stores the chosen text itself**: a вид cell holds `Постоянен`. Switching language then means rewriting
every stored value, or accepting stored text in one language. Ways around it:

1. **Store a key, show a label elsewhere.** The dropdown offers keys (`fixed`, `variable`), and a formula column
   next to it shows the label. Language-neutral, but the person chooses from keys.
2. **Dropdown from a range of labels for the current language** (`ONE_OF_RANGE` on the label table's column for the
   chosen language). The cell stores the label; the script maps label → key through the same table, knowing every
   language's labels. A language switch leaves old cells in the old language unless a script rewrites them.
3. **A two-value field as a checkbox.** вид has two values; "Постоянен" as a checkbox stores `TRUE`/`FALSE` and is
   neutral. Works for any yes/no field; not for three or more values.
4. **Numbers with a custom number format** that prints a word per value (conditional sections like
   `[=1]"Постоянен";[=2]"Променлив"`). Whether Sheets supports that format and how the dropdown then shows its
   items is **unconfirmed**; it also bakes the language into the format.

**Showing a translated label for a stored key** in formulas: a label table (`key`, then one column per language)
plus a language cell, and `=XLOOKUP(key, Labels!A:A, INDEX(Labels!B:Z, 0, MATCH(lang, Labels!B1:Z1, 0)))`, or the
same wrapped in a named function such as `LABEL(key)` (named functions exist, can be imported into other files via
Data → Named functions → Import [W]). Headers in the people tabs and the data tabs' header row can all be
`=LABEL("amount")`, so changing the language cell relabels them at once. **Tab names can't be formulas**; renaming
tabs to the chosen language needs a script (`Sheet.setName`), run when the language changes. Menu texts in the script
(`Разходи`, `Нов телефон`, …) are script strings, not sheet content.

## Cost and limits of the web app

- Apps Script quotas: 6 minutes per execution, 30 simultaneous executions per user [W, *Quotas*]. The phones' calls
  are short; any of the candidates adds at most a few service calls each.
- What dominates is the number of separate `SpreadsheetApp` calls per request. Today `loadAll` makes roughly one
  `getSheetByName` plus one `getValues` per block (about a dozen). Sheet id, key row, registry and named ranges keep
  that count about the same; developer metadata adds a lookup per key unless the resolved map is cached
  (`CacheService`, already used for op ids [R]). Actual timings are **unconfirmed**; measure in the build.
- The Sheets API (advanced service) could read all columns tagged with metadata in one `batchGetByDataFilter` [D],
  at the price of enabling the advanced service in the bound script.

## Comparison

| | Tab | Column | Survives rename | Survives column insert/move | Make a copy | Tab Copy to / Duplicate | Hand edits | Extra cost per call | People-tab formulas |
|---|---|---|---|---|---|---|---|---|---|
| **Sheet id** | yes | no | yes [D] | n/a | unconfirmed | new id [D] | delete + recreate loses it | none | no (they use references) |
| **Developer metadata** | yes | yes (whole column) | yes | yes [D] | unconfirmed | unconfirmed | invisible; gone if column/tab deleted [D] | a lookup per key, unless cached; measure | no |
| **Named range** | (via range) | yes, and blocks | yes (unconfirmed) | yes (unconfirmed) | yes (unconfirmed) | not carried (unconfirmed) | visible, can be repointed or deleted | ~none | **yes, directly** |
| **Header text** | no | yes | **no** (unless every language known) | yes | yes | yes | typo breaks it | none | yes (`MATCH`) |
| **Hidden key row** | no | yes | yes | yes | yes | yes | can be typed over; protectable [D] | none | yes (`MATCH` on keys) |
| **Registry tab** | yes, via formulas | yes, via formulas | yes, if cells are references | yes, if references | yes | n/a | visible; protectable | one read | yes |

For **fixed values**: a plain checkbox stores `TRUE`/`FALSE` and is neutral [D]; a dropdown stores the chosen text
[D], so a neutral dropdown needs keys in the cell, a checkbox instead, or a script that maps and rewrites labels.
Labels in any language come from a label table and a language cell through `XLOOKUP` or a named function; tab names
need a script.

## Summary (no decision)

- **Tabs**: the sheet id is the one identifier Google guarantees not to change [D]; it needs a place to be recorded
  (Script Properties, a registry tab, or a `SHEET` developer-metadata key), and a duplicated or re-made tab gets a
  new one. Developer metadata on the tab and a registry tab found by a fixed technical name are the alternatives.
- **Columns**: three mechanisms move with their column: developer metadata [D], named ranges, and a key row (plain
  cells). Only named ranges and a key row are also usable by the people-tab formulas; only developer metadata is
  invisible to the person editing.
- **Fixed values**: checkboxes are already neutral; text values (`не`, Променлив / Постоянен) are not, and a dropdown
  cannot store a key while showing a label in the same cell (option 4 aside, unconfirmed).
- **Labels**: a label table plus a language cell can relabel every header and people-tab text by formula; tab names
  need a script rename.
- Mechanisms can be combined (e.g. sheet ids for tabs, named ranges or a key row for columns, checkboxes for flags,
  a settings tab for language and labels). Any of them can be (re)stamped by a setup step after the template is
  copied, which sidesteps the copy questions left unconfirmed.

## To confirm on a throwaway copy of the template

1. File → Make a copy: are tab ids, named ranges, developer metadata and the bound script's Script Properties kept?
2. Tab Duplicate and Copy to: is developer metadata on the tab and its columns copied? (Ids are new.)
3. Cut a column and paste it elsewhere; drag a column: does its developer metadata and its named range follow?
4. Time `createDeveloperMetadataFinder().withKey(k).find()` and `getLocation()` for ~15 keys inside the web app.
5. Does `CELL("address", Tab!A1)` return the tab's current name in Sheets?
6. Do custom number formats with conditions (`[=1]"…"`) work in Sheets, and how does a dropdown show such values?
7. The developer metadata size limit on the guide page (`developers.google.com/sheets/api/guides/metadata`).

The blocked hosts (`developers.google.com`, `support.google.com`) have to be allowed in the session's network to
re-check the [W] items against the full pages.
