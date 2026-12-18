# Idea: a local database on the phone, synced with the sheet in batches

Not a spec: nothing here is agreed yet. It keeps the author's idea and the first look at it (2026-12-18) so nothing is lost before a spec Q&A. Roadmap line: **Local database and sync by changes** under Foundation.

## The idea (the author's words)

> How feasible is it to redesign the app with some local db or storage, to make it much easier to be used and extended and also much faster than now. It can still synchronize the data in batches while it's active with Google Sheets.

## What the app already does

The app is already half way to this:

- **Every year is kept on the phone.** After each read, entries, income, deposits and the lists sit in `localStorage` (`backend.js` `store`, `app.js` `keepSheet`).
- **Saves, edits and deletes are instant on the phone.** They wait in the queue and are sent in order behind (`app.js` `flush`, `sendQueue`).
- **Отчет and search work from the phone's copy,** offline too.

So a local store and background sending exist, in a simple form. The redesign is about what that form can't do.

## Where it is weak today

1. **Entries have no identity of their own.** An entry is known by its row number plus a match on its content (`changeLocally`, the script's same-entry check). That is fragile with several phones (rows move when another phone deletes one), and it blocks real syncing: there is no way to ask "what changed since my last sync?"
2. **Every refresh reads every year again.** About 9,000 rows from 2016 on, through Apps Script: 1–2 s, more when the script has been idle. This is most of the slowness, and it grows every year.
3. **`localStorage` is small and blocking.** About 5 MB, synchronous; each change rewrites a whole list as JSON. IndexedDB has no such limit, can be queried and doesn't block the screen.
4. **Hand edits in the sheet are noticed only by reading everything again.**

## What the redesign would mean

- A **stable id on every row** of Записи, Приходи and Инвестиции (and perhaps on list rows in Категории).
- **Sync by changes:** the script sends only the rows changed since the phone's last sync; the phone sends its queue in batches, not one call per change.
- **IndexedDB** as the phone's store.
- **A data layer behind one clean interface**, so screens and new features don't touch syncing at all (see the `codebase-design` skill for the vocabulary): easier to extend.

## How it ties into sheet format v2

Points 1 and 4 need the sheet itself to change:

- an **id column** in each entry tab;
- probably a **"changed at" column**;
- a way to **stamp hand edits**, for example an on-edit trigger in the sheet's Apps Script. Whether that is reliable (simple vs installable triggers, edits by paste, edits made by the script itself, several rows at once) is a research question.

If [sheet format v2](https://github.com/factor5/budget/issues/34) is designed without them, the file has to be migrated twice. The phone side (IndexedDB, the sync rules, conflicts) doesn't touch the sheet and can be its own later effort.

## Open questions (asked, not yet answered)

7. **Where does this live?** (a) Inside the v2 map: one ticket on "the sheet as a sync source" (ids, changed-at, hand edits), with the local database redesign marked out of scope there as the next effort. (b) Its own map now, alongside v2. (c) Widen v2's destination to both.
   *Lean:* (a). v2 lays the ground the sync needs; the app redesign is its own map once v2's layout is fixed. Doing both at once means two migrations and a rewrite in flight together.
8. **What feels slow today?** Opening the app, refreshing, Отчет, search, or the waiting badge taking long to clear? Saves already show at once, so the redesign should aim at what is felt.
   *Lean:* opening and refreshing, both from the full read of every year.
9. **Who edits the sheet by hand?** Is the sheet still a place to type or fix entries, or does that become rare, the app being the main way in?
   *Lean:* hand edits stay allowed but rare. Sync must notice them, but it can do that with an occasional full check rather than on every refresh.

## Other things a spec will have to settle

- **Conflicts:** two phones change the same entry, or the phone and a hand edit do. Last change wins, or ask? Today a change to an entry that moved is dropped with a message.
- **Deletes:** with sync by changes, a deleted row has to leave a trace (a tombstone, or a periodic full id check), or other phones never learn of it.
- **Undo, the waiting badge, "Няма достъп":** keep behaving as now on top of the new store.
- **Moving the phone's data over:** the first start after the update moves today's `localStorage` cache and queue into IndexedDB without losing waiting entries.
- **Storage the browser may clear:** ask for persistent storage (`navigator.storage.persist()`); the sheet stays the source of truth, so a cleared store means one full read, never lost data, except entries still waiting.
- **Demo mode** (`?demo=1`) and the tests' fake Google: both need the new store and sync.
- **The email report** reads the sheet directly and is not affected, apart from new columns it must skip.
- **Cloud function backend** (Roadmap, Foundation): not needed for this; batches and changes-since work through Apps Script.
