# Spec: Editing income and deposits on the phone

Status: agreed, 2026-12-18. Roadmap item: **Catching mistakes → Editing income and deposits on the phone**.

## Why

Последни lets you change or delete an expense, but income and deposits can only be fixed in the sheet. A salary typed
with the wrong amount or date, or a deposit saved under the wrong type, means opening Google Sheets on the phone.
This feature gives income and deposits the same edit and delete that expenses have, on the same screen.

## Where it goes

- **Последни gets a switch at the top: Разходи | Приходи | Инвестиции** (EN **Expenses | Income | Deposits**),
  above the search box. Each side is its own list of that kind's entries. Income and deposits are **not** mixed into
  the expense list: a 5 000 € salary would distort the day totals and the "so far" line.
- **Income and deposits come in the same change**: they share one shape (date, amount, source or type, note).
- **Which side shows:** Последни remembers the last side chosen. Saving an entry on Нов also sets the remembered side
  to the kind just saved, so after saving a salary, Последни opens on Приходи. Switching Нов's mode without saving
  changes nothing.

## Behaviour

### The list on Приходи and Инвестиции

- Laid out like the expense list: waiting entries first, then the sheet's, newest first, grouped by day with each day's
  total; the same paging ("Покажи още") and the same limit when no filter is on.
- **Each row:** a letter badge with the source's (or type's) first letter on **one fixed colour per kind** (green for
  income, an indigo of its own for deposits; sources have no groups to colour by), the source or type name, under it
  the note (or **Без бележка**), and the amount. **Income amounts are green with a plus sign** (`+5 000,00 €`).
  Deposits show their amount plain.
- **Filters:** the month picker is the same. The second picker lists the sources (on Приходи) or the types (on
  Инвестиции) used in that kind's entries, in Категории's order, then any old names. Search looks in the note only
  (these entries have no car); the placeholder says so.
- **Switching sides** keeps the month and the search text and clears the second picker (the names differ per kind).
- **The subtitle** ("Март до момента: …") follows the side on Последни: the month's spending on Разходи, the month's
  income on Приходи, the month's deposits on Инвестиции. On **Нов** it stays as today (spending, in every mode).
- **The title** stays **Последни записи** / **Записи** on every side; the switch shows the kind.
- **The hint** under the list is shortened to its first sentence on every side:
  **Докоснете запис, за да го промените или изтриете.** (EN **Tap an entry to change or delete it.**)

### The edit sheet

- Tapping an income entry or a deposit opens the same edit sheet as for expenses, with: **amount**, **date**,
  **source** (or **type**) and **note**. No car, no one-off.
- **Source list:** every income source in Категории (column I; sources have no Активна mark), plus the entry's own
  source if it is no longer in the list (renamed), so opening and saving never changes it. The same for types
  (column K).
- **The kind cannot be changed.** Turning income into an expense means deleting it and entering it again: moving an
  entry between tabs would take an append and a remove that must both succeed, against the one-write-one-step rule for
  several phones.
- **Save and delete** work as for expenses: an empty or zero amount is refused, a date after today is not possible,
  moving the date into an earlier year asks first (**Това е за 2025. Да запиша ли?**), and delete asks
  **Сигурни ли сте?** before it goes. The toasts are the same (**Променено**, **Изтрито**).
- A change shows in the list and in Отчет at once.

## Sheet

Nothing new. An edit rewrites the entry's own row in **Приходи** (A Дата, B Сума, C Източник, D Бележка) or
**Инвестиции** (A Дата, B Сума, C Вид, D Бележка); a delete removes it. The Apps Script web app already does both
(`update` and `remove` for kinds `income` and `invest`, each after checking that the row still holds that entry);
only the phone changes.

## Offline and other phones

The same rules as expenses:

- Waiting income and deposits show at the top of their side, greyed with **чака връзка**, and can't be tapped until
  sent.
- An edit or delete made offline waits in the queue and shows in the list at once; the badge counts it.
- If another phone changed or deleted the entry first, the app shows the existing message (**Записът е променен от
  друго устройство. Списъкът е обновен – опитайте пак.**) and reloads that side's list from the sheet.
- `?demo=1` works on all three sides, without touching Google.

## Texts (bg / en)

| Key use | bg | en |
|---|---|---|
| Switch | Разходи \| Приходи \| Инвестиции | Expenses \| Income \| Deposits |
| Second picker label | Източник / Тип | Source / Type |
| Search placeholder on Приходи and Инвестиции | Търси в бележките | Search notes |
| Edit sheet field | Източник / Тип | Source / Type |
| Hint under the list (all sides) | Докоснете запис, за да го промените или изтриете. | Tap an entry to change or delete it. |

**Тип** is the Инвестиции column's own header (Категории's **Вид** column is something else). Everything else reuses today's texts. Source and type names come from the sheet and are not translated.

## Tests

- Последни's switch: income and deposits listed on their own sides; the side is remembered; saving income on Нов opens
  Последни on Приходи; switching keeps month and search and clears the source picker.
- Rows: the green plus on income, the note line, day totals; the subtitle per side.
- Edit and delete of an income entry and a deposit write the right row of Приходи / Инвестиции; a renamed source is kept
  on save; the earlier-year question.
- Offline: an income edit made offline is sent later; a waiting income entry can't be tapped.
- `multiple-phones.spec.js`: an income edit racing a delete from another phone gives the message and reloads the list.
- Demo: editing income in `?demo=1`.

## Out of scope

- Changing an entry's kind (income ↔ expense ↔ deposit).
- Opening Последни from Отчет (tapping a source in Приходи по източници): a separate roadmap idea.
- Changing the subtitle on Нов.
- Undo after an edit (expense edits have none either).
