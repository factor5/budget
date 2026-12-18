# Разходи: expense app for your budget sheets

A small web app you install on your Android phone. It writes each expense, income or investment deposit straight into your budget Google Sheet: one file that holds every year ("budget all years", made from "budget template all years").

- No server of its own: the app runs in the phone's browser and talks to a small script inside your own sheet (Google Apps Script), which reads and writes the sheet for it. The phone never signs in to Google.
- The script works only on that one file, and only for phones with a key you made for them in the sheet.
- Without internet, entries are kept on the phone and sent when you're back online.

Try it first, without any setup: open `index.html?demo=1` once it's hosted (step 1). The demo uses sample data and never touches Google.

Setup takes about 15 minutes, once. You need a GitHub account (free), your Google account and a computer for step 2.

---

## Step 1. Put the app online (GitHub Pages)

1. Sign in at https://github.com and create a new repository: **New** → name it `razhodi` → **Public** → **Create repository**.
   (The code has no personal data in it; your expenses stay in your Google Sheet.)
2. On the new repository page click **uploading an existing file**, drag in **all files and the `icons` folder** from this zip, and click **Commit changes**.
3. Open **Settings → Pages**. Under **Build and deployment** choose **Deploy from a branch**, branch **main**, folder **/ (root)**, and **Save**.
4. After a minute the page shows your app's address, for example:
   `https://YOUR-GITHUB-NAME.github.io/razhodi/`
   Keep it; you need it in step 3.

Open `https://YOUR-GITHUB-NAME.github.io/razhodi/?demo=1` to check it works.

## Step 2. Set up the sheet's script (on a computer)

Follow [`apps-script/README.md`](apps-script/README.md): first **The email report** (it puts the script in "budget all years"), then **The web app for the phones** (it publishes the script as a link the phones can call). At the end:

1. In the sheet, **Разходи → Нов телефон**. Type a name for the phone, for example "iPhone на Светлин".
2. A window shows the script's link (**Адрес на скрипта**) and the phone's **key** (**Ключ**), once. Send both to the phone, for example by mail to yourself or in a note.

Each phone gets its own key. A key can't be shown again; if it's lost, add the phone again and remove the old one.

## Step 3. Connect the phone and install the app

1. On the phone, open `https://YOUR-GITHUB-NAME.github.io/razhodi/` in **Chrome**.
2. Paste the link into **Адрес на скрипта** and the key into **Ключ**, and tap **Свържи**. The app says **Свързано с „budget all years“.** and loads the categories from its Категории tab. A yearly file from before (the old layout, with no year in Баланс!B1) shows a message instead of the screens.
3. Install: Chrome menu **⋮ → Install app** (or **Add to Home screen**), or **Настройки → Инсталирай на телефона** in the app. The app now has its own icon and opens full screen.

Done. Add an expense: type the amount, tap a category, tap **Запиши**.

---

## How it uses your sheet

| In the app | In the sheet |
|---|---|
| Разход (expense) | new row in **Записи**: Дата, Сума, Категория, Кола, Еднократен, Бележка |
| Приход (income) | new row in **Приходи**: Дата, Сума, Източник, Бележка |
| Вноска (investment deposit) | new row in **Инвестиции**: Дата, Сума, Тип, Бележка |
| Category buttons and lists | read from **Категории**: categories with their group, вид and an Активна mark (**не** = retired), cars (also with a mark), income sources, investment types |
| Отчет screen (Месец and Година) | calculated on the phone from **Записи**, **Приходи**, **Инвестиции** and the groups in **Категории**, by year and month. **Баланс** is only read to check it agrees, for the year in its cell **B1** |
| Последни screen: edit / delete | changes or deletes that row in **Записи**, **Приходи** or **Инвестиции** (after checking it still holds that entry) |

The app reaches the sheet only through the script (**Настройки → Връзка**); the script reads and writes exactly these tabs and columns, one phone at a time.

Change a category, car or income source in the **Категории** tab, then tap **Настройки → Обнови**. The app follows the sheet. A category or car you no longer use gets **не** in its Активна column: it's no longer offered on **Нов**, but old entries keep it, also when edited, and Последни's filter still finds it.

The file holds every year, so there's nothing to do on 1 January in the app. In the sheet, pick the year in **Баланс!B1** to see that year's Баланс, Разходи and Инвестиции summary.

## Good to know

- **Connection.** **Настройки → Връзка** shows the file the phone writes to. **Прекъсни връзката** forgets the link and the key on the phone; with changes still waiting it asks first, and they stay for the next connection. If a phone's key is removed in the sheet (**Разходи → Премахни телефон**), the badge at the top right says **Няма достъп** and everything stays on the phone until a new key is entered there.
- **Instant, sent behind.** Saving, and changing or deleting on **Последни**, shows at once. The change waits in the phone's queue and goes to the script behind it; the badge keeps the waiting count until the script has confirmed it. A call takes about 1–2 seconds, more when the script has been idle. If another phone changed or deleted the same entry meanwhile, the app says so and shows the list as the sheet has it.
- **Entering old expenses.** Under the amount, tap the date (or ‹ ›) to pick the day. Any past date works; for a date in an earlier year the app asks first (**Това е за 2025. Да запиша ли?**), once per chosen date. It turns amber and stays for the next entries until you leave the Нов screen alone for 10 minutes. **Задръж** next to Категория keeps the category too, so you only type amounts. If the same amount and category is already on that day, the app asks before saving it again.
- **Отчет.** **Месец** shows one month's statement; pick the month in the menu. **Година** shows a bar per month (one-off spending in amber on top), the average of finished months, and last year's same month as a line on each bar. Tap a bar to open that month. **Приходи по източници** under Разходи по групи shows the month's income per source with its average, so a missing salary shows at 0; Година's **Разходи | Приходи** switch shows income per month the same way, with each source's total for the year against last year's same months. Every expense counts: one whose category is empty or not in Категории shows under **Непозната категория**, with a note. If the sheet's Баланс shows different numbers for a month of the year in B1, a quiet note says where. Last year comes from the same file.
- **Последни** has a **Разходи | Приходи | Инвестиции** switch: tap an entry of any kind to change or delete it (its kind stays). It opens on the side last used, or on the kind you just saved on **Нов**; the line under the title shows that side's total for the month.
- **Search** on **Последни** looks through every year's notes and cars, also offline.
- **Offline.** Отчет works fully offline from the entries kept on the phone, waiting entries included; entries from another phone appear after the next refresh. Entries saved, changed or deleted without internet show as waiting (top right and on **Последни**). They are sent automatically, in order, when the phone is back online, or when you tap the waiting badge. When the script takes longer than 20 seconds to answer a read, the app treats it as no internet.
- **Phones from before the script.** A phone that signed in with Google opens with the **Връзка** fields; its waiting entries stay and are sent once it is connected. The Google Cloud project and the values in `config.js` from that setup are no longer used.
- **Email report.** A small Apps Script attached to the sheet can email you a report on the month just ended (on the 2nd, at 8:00) and, if you switch it on, a short one every Monday. You set it up once from a computer; the steps are in [`apps-script/README.md`](apps-script/README.md). Its settings are on the sheet's **Имейл** tab.
- **Language.** **Настройки → Език** switches the app between Bulgarian and English. Category names stay as they are in the sheet.
- **Changing the app later.** On a new branch from the latest `main`, edit the files, run `node tools/bump.js` (it raises the app version in `sw.js` and `version.js`), run `tools/check.sh`, and open a pull request. `main` is linear and merges by rebase only. The phone picks up the new version the next time the app opens with internet; the version it runs shows at the bottom of **Настройки** ("Версия 16").
- **Working with AI agents.** The rules are in [`CLAUDE.md`](CLAUDE.md) (also `AGENTS.md`), enforced by the hooks in `.claude/settings.json` and by the checks in `tools/`, which CI runs too.
- **Removing a phone.** In the sheet, **Разходи → Премахни телефон**: its key stops working at once. To stop every phone, archive the web app (see [`apps-script/README.md`](apps-script/README.md)).

## Ideas and progress

Planned features and what's already done are in [ROADMAP.md](ROADMAP.md). Agreed designs for features are in [docs/specs](docs/specs).

## Files

| File | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | the screens and their behaviour |
| `backend.js` | talking to the sheet's script (and the demo data) |
| `report-calc.js` | the counting behind Отчет, shared with the email report's Apps Script |
| `config.js` | the Google values from the old sign-in setup; no longer read |
| `manifest.webmanifest`, `sw.js`, `icons/` | what makes it installable and work offline |
| `theme.js`, `i18n.js` | light/dark theme, and the Bulgarian and English texts |
| `tests/`, `package.json`, `playwright.config.js` | automated tests, for when you change the app (not needed on the phone) |
| `apps-script/` | the sheet's Apps Script (the email report, and the web app the app talks to), pasted into the sheet's script editor ([setup](apps-script/README.md)) |
| `tools/` | `check.sh` (every check and test), `bump.js` (raise the app version) |
| `CLAUDE.md`, `AGENTS.md`, `.claude/` | rules, hooks and skills for AI agents |

## Tests

To check everything still works after changing the app, run `npm install` once and then `tools/check.sh` (`npm test` runs only the behaviour tests).
The tests use the real app, and the real script code over a fake Google, so they need no account. They also run on GitHub on every push.
See [tests/README.md](tests/README.md).
