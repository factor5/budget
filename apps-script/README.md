# The email report (Apps Script)

A small Google Apps Script attached to **"budget all years"**. Every hour it reads the sheet's **Имейл** tab and, when
one is due, sends you an email report: the **monthly** one on the day set in Имейл (the 2nd at the start), and the
**weekly** one on Mondays when it's switched on. Both go out in the 8:00 hour, Sofia time, only to your own Google
account. The design is in [docs/specs/apps-script-email-report.md](../docs/specs/apps-script-email-report.md).

| File | Where it goes in the script editor |
|---|---|
| `../report-calc.js` (the repo's root) | a script file named `report-calc` |
| `report-email.js` | a script file named `report-email` |
| `appsscript.json` | the project's manifest (time zone and permissions) |
| `report-email.test.js` | nowhere: the tests, run by `tools/check.sh` |

## Setting it up (once)

1. Open "budget all years" in Google Sheets on a computer. **Extensions → Apps Script.** A script editor opens, with
   one file, `Code.gs`.
2. **Show the manifest:** ⚙ **Project Settings** → tick **Show "appsscript.json" manifest file in editor**. Back in
   the editor (‹›), open `appsscript.json` and replace everything in it with this folder's `appsscript.json`.
3. Rename `Code.gs` to `report-calc` and replace its contents with the repo's **`report-calc.js`, unchanged**.
4. **+** → **Script**, name it `report-email`, and paste **`report-email.js`** into it.
5. **Save** (Ctrl+S).
6. In the toolbar, choose the function **`setup`** and press **Run**. Google asks for permission in a window of
   its own:
   - **Review permissions** → choose your account.
   - **"Google hasn't verified this app"**: click **Go to … (unsafe)**, the link in the red box (on older screens
     it's under **Advanced**). The "developer" it names is your own account: the script is yours and was never sent
     to Google for review, so Google shows this for every personal script.
   - **"Select what … can access"**: tick **Select all**, so all three boxes are ticked, then **Continue**:
     - *View and manage spreadsheets that this application has been installed in*: reading this file, and
       writing its own rows 5–7 in Имейл. It reaches no other file;
     - *Send email as you*: the reports, only to you;
     - *Allow this application to run when you are not present*: the hourly timer.

     All three are needed: without email nothing is sent, and without the last one `setup` can't install the
     timer. Your email address (where the reports go) isn't on the list: Google grants it as basic account info.
   - The Execution log ends with **Execution completed**.
7. **Check the timer:** ⏰ **Triggers** (left) shows exactly one row: function `hourly`, "Time-based", every hour.
   If the list is empty, run `setup` again.
8. **Send a test email**, without waiting for the hour:
   1. In the sheet, on the **Имейл** tab, tick **B5** (Изпрати месечния отчет сега).
   2. Back in the editor, switch the toolbar's function from `setup` to **`hourly`** and press **Run**. This does
      exactly what the timer does every hour.
   3. Within a minute **Разходи: <last month>** arrives in Gmail, and B5 is unticked again. If nothing arrives,
      **Executions** (left) shows the run and its error.

   The test doesn't count as the scheduled email: the next one still comes on the day in B3 (the 2nd), around 8:00.

That's all. From then on the monthly report comes by itself; tick **B4** for the Monday report too. Any time you
want last month's report at once, tick B5: it arrives within the hour (or at once, if you run `hourly` as above).

## Changing it later

The code lives here in the repo. After a change is merged, paste the changed file(s) into the editor again and save.
Run `setup` again only if the manifest's permissions changed (it replaces its old timer, so running it twice is fine).

- Paste `report-calc.js` **unchanged**: it's the same file the app uses for Отчет, so the email and Отчет count the
  same way.
- Don't use `ReportCalc` at the top level of another script file, only inside functions. Apps Script loads the files
  in an order of its own, so at the top level it may not exist yet.
- The emails are Bulgarian only; their texts are in `report-email.js`.

## Good to know

- **Имейл tab.** Rows 2–5 are yours: Месечен отчет (B2), Ден от месеца 1–28 (B3), Седмичен отчет (B4), Изпрати сега
  (B5). Rows 6–7 are the script's: the month and the week (its Monday) it last sent. Clear B6 to have this month's
  scheduled report sent again on its day. An empty or unreadable value counts as its start value.
- **Missed hour.** Google runs the hourly timer at some minute within each hour. If it skips the 8:00 hour, that
  email isn't sent; tick B5 for the monthly one.
- **Failures.** If a run fails, Google emails you its own "script failure" summary. The script adds nothing of its
  own. **Executions** (left in the editor) lists every run.
- **Entries waiting on a phone** aren't in the email until the phone sends them.
- **Turning it off.** Untick B2 and B4, or delete the trigger under ⏰ **Triggers**.
