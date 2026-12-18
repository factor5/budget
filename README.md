# Разходи: expense app for your budget sheets

A small web app you install on your Android phone. It writes each expense, income or investment deposit straight into your budget Google Sheet: one file that holds every year ("budget all years", made from "budget template all years").

- No server of its own: the app runs in the phone's browser and talks to Google directly with your account.
- It only sees the files you pick inside the app, not the rest of your Drive.
- Without internet, entries are kept on the phone and sent when you're back online.

Try it first, without any setup: open `index.html?demo=1` once it's hosted (step 1). The demo uses sample data and never touches Google.

Setup takes about 15 minutes, once. You need a GitHub account (free) and your Google account.

---

## Step 1. Put the app online (GitHub Pages)

1. Sign in at https://github.com and create a new repository: **New** → name it `razhodi` → **Public** → **Create repository**.
   (The code has no personal data in it; your expenses stay in your Google Sheet.)
2. On the new repository page click **uploading an existing file**, drag in **all files and the `icons` folder** from this zip, and click **Commit changes**.
3. Open **Settings → Pages**. Under **Build and deployment** choose **Deploy from a branch**, branch **main**, folder **/ (root)**, and **Save**.
4. After a minute the page shows your app's address, for example:
   `https://YOUR-GITHUB-NAME.github.io/razhodi/`
   Keep it; you need it in step 2.

Open `https://YOUR-GITHUB-NAME.github.io/razhodi/?demo=1` to check it works.

## Step 2. Let the app sign in with Google (Google Cloud)

All of this is free. Use the same Google account as your budget sheets.

1. Go to https://console.cloud.google.com, click the project picker at the top → **New project** → name `Razhodi` → **Create**. Make sure the new project is selected.
2. **Turn on the APIs**: menu ☰ → **APIs & Services → Library**. Search and **Enable** each of:
   - **Google Sheets API**
   - **Google Drive API**
   - **Google Picker API**
3. **Consent screen**: **APIs & Services → OAuth consent screen** (may be called **Google Auth Platform → Branding**).
   - App name `Разходи`, your email as support and developer contact. User type **External**.
   - **Audience / Test users**: add your own Gmail address.
   - **Data access / Scopes**: add `.../auth/drive.file` ("See, edit, create and delete only the specific Google Drive files you use with this app"). This is the only permission the app asks for.
4. **Sign-in key (OAuth client ID)**: **APIs & Services → Credentials → Create credentials → OAuth client ID**.
   - Application type **Web application**, name `Razhodi web`.
   - **Authorized JavaScript origins** → **Add URI**: `https://YOUR-GITHUB-NAME.github.io` (only the start of the address, no `/razhodi/` and no slash at the end).
   - **Create**, then copy the **Client ID** (ends in `.apps.googleusercontent.com`).
5. **API key (for the file picker)**: **Credentials → Create credentials → API key**. Copy it, then click **Edit API key**:
   - **Application restrictions → Websites**: add `https://YOUR-GITHUB-NAME.github.io/*`
   - **API restrictions → Restrict key**: tick **Google Picker API** only. **Save**.
6. **Project number**: open the project **Dashboard** (☰ → **Cloud overview**). Copy the **Project number** (digits only).

## Step 3. Put the three values in `config.js`

In your GitHub repository open `config.js` → pencil icon (**Edit**), replace the three `PASTE_…` texts with your values, and **Commit changes**:

```js
window.APP_CONFIG = {
  CLIENT_ID: '1234567890-abc123.apps.googleusercontent.com',
  API_KEY: 'AIzaSy...',
  APP_ID: '1234567890',
};
```

These values are not secret. Google only accepts them from your own web address, and every user still has to sign in with their own Google account.

## Step 4. Connect the sheet and install on the phone

1. On the phone, open `https://YOUR-GITHUB-NAME.github.io/razhodi/` in **Chrome**.
2. Tap **Влез и избери таблица**. Sign in with Google and allow access.
   Google may say the app isn't verified: tap **Continue**. That's expected for a personal app that only you use.
3. In the file picker choose **budget all years**. The categories load from its Категории tab. A yearly file from before (the old layout, with no year in Баланс!B1) is refused.
4. Install: Chrome menu **⋮ → Install app** (or **Add to Home screen**), or **Настройки → Инсталирай на телефона** in the app. The app now has its own icon and opens full screen.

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
| Последни screen: edit / delete | changes or deletes that row in **Записи** |

Change a category, car or income source in the **Категории** tab, then tap **Настройки → Обнови**. The app follows the sheet. A category or car you no longer use gets **не** in its Активна column: it's no longer offered on **Нов**, but old entries keep it, also when edited, and Последни's filter still finds it.

The file holds every year, so there's nothing to do on 1 January in the app. In the sheet, pick the year in **Баланс!B1** to see that year's Баланс, Разходи and Инвестиции summary.

## Good to know

- **Signing in again.** Google's sign-in lasts an hour. When it has run out or is nearly over, your first tap after opening or coming back to the app opens a short Google window that closes by itself, and the tap still does its job. If you close that window, the "Влез" button shows at the top right: tap it, or the next save asks again.
- **Entering old expenses.** Under the amount, tap the date (or ‹ ›) to pick the day. Any past date works; for a date in an earlier year the app asks first (**Това е за 2025. Да запиша ли?**), once per chosen date. It turns amber and stays for the next entries until you leave the Нов screen alone for 10 minutes. **Задръж** next to Категория keeps the category too, so you only type amounts. If the same amount and category is already on that day, the app asks before saving it again.
- **Отчет.** **Месец** shows one month's statement; pick the month in the menu. **Година** shows a bar per month (one-off spending in amber on top), the average of finished months, and last year's same month as a line on each bar. Tap a bar to open that month. Every expense counts: one whose category is empty or not in Категории shows under **Непозната категория**, with a note. If the sheet's Баланс shows different numbers for a month of the year in B1, a quiet note says where. Last year comes from the same file.
- **Search** on **Последни** looks through every year's notes and cars, also offline.
- **Offline.** Отчет works fully offline from the entries kept on the phone, waiting entries included; entries from another phone appear after the next refresh. Entries saved without internet show as waiting (top right and on **Последни**). They are sent automatically when the phone is back online, or when you tap the waiting badge.
- **Sign-in stops working after 7 days?** Apps in Google's "Testing" mode can ask you to sign in again weekly. To avoid it: **OAuth consent screen → Publish app**. Because the app only asks for access to files you pick, Google doesn't require a review.
- **Email report.** A small Apps Script attached to the sheet can email you a report on the month just ended (on the 2nd, at 8:00) and, if you switch it on, a short one every Monday. You set it up once from a computer; the steps are in [`apps-script/README.md`](apps-script/README.md). Its settings are on the sheet's **Имейл** tab.
- **Language.** **Настройки → Език** switches the app between Bulgarian and English. Category names stay as they are in the sheet.
- **Changing the app later.** On a new branch from the latest `main`, edit the files, run `node tools/bump.js` (it raises the app version in `sw.js` and `version.js`), run `tools/check.sh`, and open a pull request. `main` is linear and merges by rebase only. The phone picks up the new version the next time the app opens with internet; the version it runs shows at the bottom of **Настройки** ("Версия 16").
- **Working with AI agents.** The rules are in [`CLAUDE.md`](CLAUDE.md) (also `AGENTS.md`), enforced by the hooks in `.claude/settings.json` and by the checks in `tools/`, which CI runs too.
- **Removing access.** https://myaccount.google.com/permissions → Разходи → **Remove access**.

## Ideas and progress

Planned features and what's already done are in [ROADMAP.md](ROADMAP.md). Agreed designs for features are in [docs/specs](docs/specs).

## Files

| File | What it is |
|---|---|
| `index.html`, `styles.css`, `app.js` | the screens and their behaviour |
| `backend.js` | reading and writing the Google Sheet (and the demo data) |
| `report-calc.js` | the counting behind Отчет, shared with the email report's Apps Script |
| `config.js` | your three Google values (step 3) |
| `manifest.webmanifest`, `sw.js`, `icons/` | what makes it installable and work offline |
| `theme.js`, `i18n.js` | light/dark theme, and the Bulgarian and English texts |
| `tests/`, `package.json`, `playwright.config.js` | automated tests, for when you change the app (not needed on the phone) |
| `apps-script/` | the sheet's Apps Script (the email report, and the web app the next version of the app talks to), pasted into the sheet's script editor ([setup](apps-script/README.md)) |
| `tools/` | `check.sh` (every check and test), `bump.js` (raise the app version) |
| `CLAUDE.md`, `AGENTS.md`, `.claude/` | rules, hooks and skills for AI agents |

## Tests

To check everything still works after changing the app, run `npm install` once and then `tools/check.sh` (`npm test` runs only the behaviour tests).
The tests use the real app with a fake Google, so they need no account. They also run on GitHub on every push.
See [tests/README.md](tests/README.md).
