# The sheet's Apps Script: the email report and the web app

A small Google Apps Script attached to **"budget all years"** does two jobs:

- **The email report** ([below](#the-email-report)). The design is in
  [docs/specs/apps-script-email-report.md](../docs/specs/apps-script-email-report.md).
- **The web app** the phones talk to ([further down](#the-web-app-for-the-phones)): it reads and writes the sheet
  for them, so a phone never signs in to Google. The design is in
  [docs/specs/apps-script-web-app.md](../docs/specs/apps-script-web-app.md).

| File | Where it goes in the script editor |
|---|---|
| `../report-calc.js` (the repo's root) | a script file named `report-calc` |
| `report-email.js` | a script file named `report-email` |
| `web-app.js` | a script file named `web-app` |
| `appsscript.json` | the project's manifest (time zone, permissions, web app) |
| `*.test.js` | nowhere: the tests, run by `tools/check.sh` |

## The email report

Every hour it reads the sheet's **Имейл** tab and, when
one is due, sends you an email report: the **monthly** one on the day set in Имейл (the 2nd at the start), and the
**weekly** one on Mondays when it's switched on. Both go out in the 8:00 hour, Sofia time, only to your own Google
account.

### Setting it up (once)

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

### Changing it later

The code lives here in the repo. After a change is merged, paste the changed file(s) into the editor again and save.
Run `setup` again only if the manifest's permissions changed (it replaces its old timer, so running it twice is fine).

- Paste `report-calc.js` **unchanged**: it's the same file the app uses for Отчет, so the email and Отчет count the
  same way.
- Don't use `ReportCalc` at the top level of another script file, only inside functions. Apps Script loads the files
  in an order of its own, so at the top level it may not exist yet.
- The emails are Bulgarian only; their texts are in `report-email.js`.

### Good to know

- **Имейл tab.** Rows 2–5 are yours: Месечен отчет (B2), Ден от месеца 1–28 (B3), Седмичен отчет (B4), Изпрати сега
  (B5). Rows 6–7 are the script's: the month and the week (its Monday) it last sent. Clear B6 to have this month's
  scheduled report sent again on its day. An empty or unreadable value counts as its start value.
- **Missed hour.** Google runs the hourly timer at some minute within each hour. If it skips the 8:00 hour, that
  email isn't sent; tick B5 for the monthly one.
- **Failures.** If a run fails, Google emails you its own "script failure" summary. The script adds nothing of its
  own. **Executions** (left in the editor) lists every run.
- **Entries waiting on a phone** aren't in the email until the phone sends them.
- **Turning it off.** Untick B2 and B4, or delete the trigger under ⏰ **Triggers**.

## The web app for the phones

The same script, published as a **web app**: a link that runs the script **as you** and that **anyone with the link
can call**. That is what lets a phone write to the sheet without signing in to Google. It is not open to anyone,
though: every call must carry a **key**, and the script only answers keys it made, one per phone, from the sheet's
**Разходи** menu. The keys are kept in the script's own settings (Script Properties), only as a hash; no tab in the
sheet changes.

The app starts using it with its next version; until then nothing calls it.

### Setting it up (once)

On a computer, in "budget all years" → **Extensions → Apps Script**, with the email report already there:

1. Open `appsscript.json` and replace everything in it with this folder's `appsscript.json` (it adds the web app and
   the permission for the Разходи menu).
2. **+** → **Script**, name it `web-app`, and paste **`web-app.js`** into it. **Save** (Ctrl+S).
3. Open the file **`report-email`** (left): the toolbar's function list shows only the open file's functions, and
   `setup` is in `report-email`, not in `web-app`. Choose **`setup`** and press **Run**. Google asks for permission
   again, as in step 6 of the email report, now with one more box: *Display and run third-party web content in
   prompts and sidebars inside Google applications*, which is the **Разходи** menu's windows. **Select all** →
   **Continue**. If it finishes without asking, `appsscript.json` wasn't saved with the new contents: paste it
   again, Ctrl+S, and run `setup` again.
4. **Deploy → New deployment.** ⚙ next to **Select type** → **Web app**.
   - **Description:** `Разходи`.
   - **Execute as:** **Me**. The script reads and writes the sheet as you.
   - **Who has access:** **Anyone**. The phone has no Google account to show; the key is its proof.

   **Deploy.** Google shows the **Web app URL**, ending in `/exec`. That's the script's link (**Адрес на скрипта**
   in the app). It stays under **Deploy → Manage deployments**.
5. Reload the sheet. A **Разходи** menu appears next to **Help** (it can take a few seconds).

### A phone

**Настройки → Връзка** comes with the app's next version, the one that talks to the script. Until then the app has no
place for the link and the key: add the phone, keep its link and key, and paste them in once the app has Връзка.

- **Разходи → Нов телефон.** Type a name you'll recognise, for example "iPhone на Светлин". A window shows the
  script's link and the phone's **key**, once: tap a box to select it, copy it to the phone (by mail to yourself,
  or a note) and paste it in the app's **Настройки → Връзка**. Close the window and the key isn't shown again; if
  it's lost, add the phone again and remove the old one. If the window shows no link, take it from
  **Deploy → Manage deployments** (Web app URL).
- **Разходи → Премахни телефон.** Lists the phones with the day each was last used. Type the number of the one to
  remove: its key stops working at once. Its entries already in the sheet stay; ones still waiting on it aren't sent
  until it gets a new key.

### Changing it later

After a change to `web-app.js` (or `report-calc.js`) is merged, paste it into the editor and save, then
**Deploy → Manage deployments → ✎ Edit → Version: New version → Deploy**. The link stays the same, so the phones need
nothing. Without the new version the link keeps running the old code. Run `setup` again only if `appsscript.json`'s
permissions changed.

### Good to know

- **What it does.** It reads Записи, Приходи, Инвестиции, Категории and Баланс as the app used to, and writes the
  same rows: a save inserts its own row; an edit or a delete first checks that the row still holds that entry (another
  phone may have changed it). Writes go one at a time, so two phones never write at the same moment.
- **Twice?** Each change from a phone carries an id. The script remembers the ids it has done for 6 hours and answers
  a repeat with the earlier result, so a change whose answer was lost on the way isn't written twice.
- **Speed.** A call takes about 1–2 s, more when the script has been idle for a while.
- **Executions** (left in the editor) lists every call. A failed one shows its error there.
- **Turning it off.** **Deploy → Manage deployments → Archive.** Every phone stops at once, with its entries kept on
  the phone.
