# The merge into one file for all years

Build step 4 of [One file for all years](../../docs/specs/one-file-all-years.md#the-merge). It merges the yearly
files ("budget 2016 (new format)" … "budget 2026 (new format)") into a fresh copy of "budget template all years".
The old files are only read.

| File | What it does |
|---|---|
| `merge.js` | The logic: every row sorted oldest first (the date's year wins), Категории as the union of every year with retired marks, Инвестиции G:H and Имущество as dated checks, and the checks against each year's own Баланс. Throws `MergeStop` with every problem the author has to decide. |
| `sheet.js` | `readYear`: one yearly file's cells into the data `merge` takes. `toSheet`: the result into the ranges of the template, and the note with the row counts for the way back. |
| `cli.js` | Runs both on a JSON file of cells and writes `merged.json`. |
| `merge.test.js` | The tests on small sample files: `node --test tools/merge/*.test.js` (`tools/check.sh` runs them). |

## How a Claude session runs it

1. Read each yearly file's tabs **unformatted** (numbers, dates as serial numbers; not "4 736 €"), in the yearly
   layout `readYear` describes: Записи A2:F, Приходи A2:D, Инвестиции A3:H, Категории A2:J, Баланс A5:M11,
   Имущество A4:E. Put them in one JSON file, outside the repository:
   `{ "today": "YYYY-MM-DD", "files": [{ "year": 2016, "tabs": { "Записи": [[…]], … } }, …] }`.
2. `node tools/merge/cli.js years.json [decisions.json]`.
   - Exit 2: the merge stopped. Show the author every problem; their answers go into `decisions.json`
     (`names`, `groups`, `values`, `totals`, described at the top of `merge.js`), then run it again from scratch.
   - Exit 0: show the author the report (dates moved between years and how much, entries left out of the check as the
     old Баланс left them out, Вид differences).
3. Copy "budget template all years", write the ranges from `merged.json` into the copy, and put its `note` on the
   file (Баланс!A1), for the way back.
4. Check the new Баланс for a few years against the old files with the author.

The dry run (step 5) does exactly this into a test copy; on the day of the switch it runs again from scratch.
