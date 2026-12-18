# Spec: Staying connected through the Apps Script web app

Status: agreed, 2026-12-18. Roadmap items: **Foundation → Apps Script backend** and **Foundation → Staying signed in
for months**.

## Why

The app signs in with Google's browser-only sign-in, which lasts one hour and can't be renewed in the background.
The author opens the app a few times a day, so the hour has almost always run out and they sign in "almost every
time". The email report spec judged signing in every few days tolerable; every time is not.

The sheet already has an Apps Script (the email report, [apps-script-email-report.md](apps-script-email-report.md)).
Published as a web app that **runs as the author** and that **anyone with the link can call**, it can do all the
reading and writing for the phone. The phone proves it is allowed with a secret **key per phone** instead of a Google
sign-in, so there is nothing to renew. The cost is speed: a call takes about 1–2 s (more when the script has been
idle) instead of about 0.3 s.

The 2026-12-07 note in the roadmap ("an Apps Script web app probably can't keep the phone signed in") is about a web
app that asks each visitor to sign in with Google. With access set to "Anyone" and a key, no Google login is
involved.

## Behaviour

### Everything goes through the script

- Every read and write goes to the script: saving on Нов, editing and deleting on Последни, Undo, Отчет, Обнови and
  the first load. The phone no longer talks to Google directly.
- The Google sign-in, Google's file picker, the **Влез** badge, the first-tap renewal
  ([renew-sign-in.md](renew-sign-in.md)) and **Излез от Google** are removed. `config.js` stays as it is but is no
  longer read.
- The file is the one the script is attached to ("budget all years"). There is no file to pick; the app shows the
  file's name the script reports.

### Instant on the phone, sent behind

- **Save** shows its confirmation at once. The entry joins the waiting list and is sent in the background, as an
  offline save is today. The waiting badge shows until the script confirms.
- **Edit and delete** on Последни also change the list at once and wait in the same queue, in order behind any
  waiting saves. Undo of an entry that hasn't been sent yet just takes it out of the queue.
- If the script finds that the row no longer holds the entry being edited or deleted (another phone changed it),
  the phone shows the message it shows today, drops that change from the queue and re-reads the entries, so the
  list shows what the sheet holds.
- Reads give up after **20 seconds** without an answer (the script can be slow to wake), with the existing
  **Няма интернет.** / **Опитай пак**. Writes are never cut short.
- Each waiting change carries its own id. The script remembers the ids it has done for 6 hours and answers a repeat
  with the earlier result, so a write that reached the sheet but whose answer was lost is not written twice.

### Connecting a phone (Настройки → Връзка)

- A **Връзка** section replaces **Таблица** and the Google part of **Сигурност и връзка**. Two fields: **Адрес на
  скрипта** (the web app link) and **Ключ**, and a **Свържи** button.
- **Свържи** asks the script for the file's name. On success the section shows **Свързано с „{name}“.** and a
  **Прекъсни връзката** button; on failure it says why (wrong link, wrong key, no internet) and keeps what was typed.
- The first-start screen (no connection yet) shows the same two fields instead of **Влез и избери таблица**.
- **Прекъсни връзката** forgets the link and key on this phone. With waiting changes it first asks
  (**{n} чакат да се изпратят. Да прекъсна ли връзката?**), and they stay on the phone for the next connection.
- The link and key are kept only on the phone (browser storage), never in the repository.

### A key that stops working

- If the script answers that the key is wrong or removed, the phone keeps its waiting changes and cached data, the
  badge shows **Няма достъп**, and a tap on it opens **Настройки → Връзка**. Nothing is sent until a working key is
  entered.

### The phone after the update

- A phone that was using the Google sign-in opens with the **Връзка** fields. Its waiting entries and cached data
  stay and are sent once it is connected.

### The script side

- New file next to the email report in `apps-script/`, pasted into the same script project.
- One `doPost` entry point. The phone sends a JSON body as `text/plain` (so the browser makes no CORS preflight):
  `{ key, id, op, ... }`. Ops: `hello` (file name), `loadAll` (with or without Баланс), `loadEntries`, `append`,
  `update`, `remove`. Answers are JSON: `{ ok: true, ... }` or `{ ok: false, code }` with codes `bad-key`,
  `row-changed`, `bad-request`, `error`.
- It reads and writes the same ranges and columns the app uses today (`tests/support/budget.js`), and keeps the same
  checks: a save inserts its own row in one step, edit and delete first check that the row still holds the entry.
  All writes run under the script lock (`LockService`), so two phones never write at the same moment.
- **Keys.** A **Разходи** menu in the sheet:
  - **Нов телефон** asks for a name (for example "iPhone на Светлин"), makes a random key, and shows the web app link
    and the key once, to copy into the phone.
  - **Премахни телефон** lists the phones with the day each was last used, and removes the chosen one.
  - Keys are kept in the script's own settings (Script Properties), only as a SHA-256 hash with the phone's name and
    last-used day. No tab in the sheet changes.
- Deploying: **Deploy → New deployment → Web app**, **Execute as: Me**, **Who has access: Anyone**. A later code
  change uses **Manage deployments → Edit → New version**, so the link stays the same. Steps in
  `apps-script/README.md`.

## Sheet

Nothing changes in the tabs or columns. The script stores phone keys in Script Properties, not in the sheet.

## Offline and other phones

- Without internet everything works as today from the cached data; changes wait and are sent when the phone is
  back online or the waiting badge is tapped.
- Several phones, each with its own key, write through the same script; its lock and the row checks keep their
  changes apart (`multiple-phones.spec.js`).
- The demo (`?demo=1`) is unchanged and never calls the script.

## Texts (bg / en)

| Key | bg | en |
|---|---|---|
| connection | Връзка | Connection |
| scriptUrl | Адрес на скрипта | Script link |
| scriptKey | Ключ | Key |
| connect | Свържи | Connect |
| connectedTo | Свързано с „{name}“. | Connected to “{name}”. |
| disconnect | Прекъсни връзката | Disconnect |
| disconnectAsk | {n} чакат да се изпратят. Да прекъсна ли връзката? | {n} waiting to be sent. Disconnect anyway? |
| connectHint | От таблицата: Разходи → Нов телефон. | From the sheet: Разходи → Нов телефон. |
| badUrl | Този адрес не е на скрипта. | That link isn't the script's. |
| badKey | Ключът не е верен или е премахнат. | The key is wrong or has been removed. |
| noAccess | Няма достъп | No access |
| secScript | Телефонът говори само със скрипта в таблицата ви, с ключ само за този телефон. | The phone talks only to the script in your sheet, with a key for this phone alone. |

Texts that go away: **Влез**, **Влез и избери таблица**, **Смени таблицата**, **Излез от Google**, the sign-in
cancelled and failed messages, **Докоснете „Влез“ горе вдясно.** The menu texts in the sheet (Разходи, Нов телефон,
Премахни телефон) are the script's, in Bulgarian.

## Tests

- **Script (Node, `apps-script/*.test.js`, in `tools/check.sh`):** a wrong or removed key is refused; each op reads
  and writes the right ranges; edit and delete refuse a changed row; a repeated id returns the earlier result and
  writes once; adding and removing a phone; last-used day.
- **App (Playwright):** `tests/support/fake-google/` gets a fake script endpoint over the same fake spreadsheet.
  - `sign-in.spec.js` becomes `connect.spec.js`: connecting with a right and a wrong key, disconnecting with and
    without waiting changes, a key removed while in use (Няма достъп, nothing lost, reconnect sends it), a phone
    from before the update keeps its waiting entries.
  - Save, edit and delete show at once and are sent behind; a changed row on edit or delete shows today's message
    and the list from the sheet; a lost answer doesn't write twice; a slow script gives up on reads after 20 s.
  - `multiple-phones.spec.js`, `offline.spec.js`, `undo.spec.js`, `setup.spec.js` and `settings.spec.js` run
    through the script.

## Build

Two pull requests, both after the email report (PR #25) is merged:

1. **The script's web app part:** `apps-script/` file with `doPost`, the ops, keys and the **Разходи** menu, its
   Node tests, and the deploy steps in `apps-script/README.md`.
2. **The app switching over:** `backend.js` talks to the script, the queue takes edits and deletes, Настройки →
   Връзка, the Google sign-in removed, texts, tests, README (setup steps, "Good to know", "How it uses your sheet").

## Out of scope

- Keeping the Google sign-in as a second way in.
- A QR code for the link and key.
- Push notifications and the cloud function.
- Changes to the email report.

## Changes

| File | Change |
|---|---|
| `apps-script/` | The web app: `doPost`, ops, key handling, the Разходи menu, tests, deploy steps. |
| `backend.js` | Calls to the script instead of Google; no sign-in or picker. |
| `app.js` | Настройки → Връзка, the first-start screen, edits and deletes in the queue, Няма достъп, no first-tap renewal. |
| `i18n.js` | The texts above; the sign-in texts removed. |
| `tests/` | The fake script endpoint and the scenarios above. |
| `README.md` | Setup without Google Cloud, Good to know, How it uses your sheet. |
| `ROADMAP.md` | Both items ticked and moved to Done when built. |
