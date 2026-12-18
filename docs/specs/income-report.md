# Spec: Income in Отчет

Status: agreed, 2026-12-18. Roadmap item: **Seeing where the money goes → Income in Отчет**.

## Why

Отчет shows spending by year, by month and by group, but income only as one line in Месец's statement. There is no
way to see how much each source brought, whether income is steady from month to month, or how it compares with last
year. This feature shows income the same way spending is shown, inside the screens that exist today.

## Where it goes

- **Inside the existing sides** of Отчет; no third side on the Месец | Година switch.
  - **Месец** gets a card **Приходи по източници** under **Разходи по групи**, because income and spending are one
    month's statement.
  - **Година** gets a **Разходи | Приходи** switch on its chart card, so the screen stays one card long.
- **The current year only**, as Отчет is today, with last year (from the same file) for comparison.
- "By type" means the **Източник** column of Приходи, by its **name as saved** in the entry. Sources are not grouped:
  Категории has no group column for them, and there are only about six.

## Behaviour

### Месец: Приходи по източници

- A card under Разходи по групи, laid out the same way: one row per source with the month's amount, a bar, and a
  mark at the source's **monthly average** (the average of finished months, as everywhere in Отчет; none in January).
  The heading carries the same **средно на месец** key as Разходи по групи when any source has an average.
- Rows are sorted by the month's amount, largest first.
- **Which sources show:** every source with income this month **or** a non-zero average this year. A source at 0 this
  month but with income in other months stays, at 0 beside its average mark, so a missing salary is visible.
  A source with nothing this month and a 0 average is hidden.
- The bar has no "over" colour (more income than usual is not a warning). Only the average mark is shown.
- An income entry with an **empty source** shows as **Без източник** (EN **No source**). A source that is not in
  Категории's current list (an old name) shows under its own name, as saved.
- With no income in the year at all, the card is left out.
- The statement above (Приходи, Разходи, Остават, …) is unchanged.

### Година: Разходи | Приходи

- The chart card has a two-way switch **Разходи | Приходи** (EN **Spending | Income**). **Разходи** is today's chart,
  unchanged.
- Година opens on **Разходи** when the app is opened. Within a session the switch stays on whichever side was last
  chosen, like Месец | Година.
- **Приходи** shows:
  - Heading **Приходи 2026**, and on the right **до 18 дек** while the year is running (empty for a finished year).
  - The year's income so far in large type (all months, the current one included).
  - Under it, when last year has entries and at least one month is finished:
    **Миналата година за същите месеци: 60 000 € · +4%**. Same months = the finished months of both years.
    **The colours are the reverse of spending:** higher is **green**, lower is **red**. Left out when last year's
    figure is 0.
  - **One plain bar per month** (accent colour, not split by source), January to December; the current month dimmer,
    later months without a bar; the month initials underneath.
  - **The average** of finished months as a dashed line labelled **средно 5 400 €**; none in January.
  - **Last year's same month** as a short mark across each bar, for all twelve months, when last year has entries.
  - Legend: **приходи**, **2025** (only with last year), **– – средно (завършени месеци)**.
  - **Tapping a bar** (or its initial) opens Отчет → Месец on that month, as on Разходи.
  - Each bar's accessible label: *Март: 5 400 €, 2025: 5 200 €* (the year part only with last year).
- **По източници** (EN **By source**): a list under the chart with the year's total per source:
  - Each row: the source, the year's total so far, and, when last year has entries and a month is finished,
    **2025: 36 000 € · +7%** for the same finished months. The % uses the same colours as above, and is left out when
    last year's figure for that source is 0.
  - Sorted by the year's total, largest first.
  - **Which sources show:** every source with income in this year **or** in last year's same months. Names are matched
    exactly: a renamed source shows as two rows (the old name at 0 this year, the new one without a last-year
    figure). The app does not guess that two names mean the same thing.
  - Empty source: **Без източник**, as on Месец.

### Counting

- Income counts in the month of its **Дата**, by year and month, as Баланс does (and as the self-check against
  Баланс expects). A December salary paid on 3 January is January income; Месец for December then shows less
  income and may show a negative Остават. This is accepted; a "for month" field would change the sheet.
- The figures come from the entries on the phone, as the rest of Отчет does
  ([Отчет calculated from the entries](report-from-entries.md)): `report-calc.js` gains the per-source sums
  (plain functions, like the rest of the file).

## Sheet

Nothing changes. The app only reads Приходи (Дата, Сума, Източник) as it does today. The self-check against Баланс
already compares Приходи per month and is unchanged.

## Offline and other phones

- Works offline from the entries kept on the phone, and includes income **still waiting** to be sent, like the rest of
  Отчет.
- Income added from another phone shows after the next reload, as today.
- `?demo=1`: the demo's income gets several sources (both salaries, бонуси, подаръци, …) spread over this year and last
  year, with one month where a salary is missing, so both new views have something to show.

## Texts (bg / en)

| Key (suggested) | bg | en |
|---|---|---|
| `byIncomeSource` | Приходи по източници | Income by source |
| `noSource` | Без източник | No source |
| `yearChartKind` (switch label) | Вид графика | Chart type |
| `spendL` / `incomeL` (switch, reused) | Разходи / Приходи | Spending / Income |
| `incomeYear` | Приходи {year} | Income {year} |
| `incomeLegend` | приходи | income |
| `yearIncomeBar` | {month}: {sum} | {month}: {sum} |
| `bySourceYear` | По източници | By source |
| `sourcePrev` | {year}: {sum} | {year}: {sum} |

Source names come from the sheet and are never translated. Existing texts (`upTo`, `lastYearSame`, `avgShort`,
`avgFinished`, `avgMonth`, `yearBarPrev`) are reused.

## Tests

`tests/month.spec.js`:

- Приходи по източници lists each source's amount for the month, sorted largest first, with its average mark.
- A source with nothing this month but income earlier stays at 0 beside its average; one with nothing all year is hidden.
- Income with an empty source shows as Без източник; an old source name shows as saved.
- A waiting (offline) income entry is counted.

`tests/year-view.spec.js`:

- The switch shows Разходи by default; Приходи shows the year's income, a bar per month, the average line and last
  year's marks; the choice stays within the session.
- The comparison with last year is green when higher and red when lower.
- По източници: totals per source with last year's same months and %; a renamed source shows as two rows.
- Tapping an income bar opens Месец on that month.
- Without last year's entries there are no marks and no comparison.

`tests/demo.spec.js`: the demo shows both new views.

## Out of scope

- **Picking another year** in Отчет (it shows the current year only, for spending and income alike).
- **Grouping sources** (for example "Заплати" for both salaries).
- **Deposits by type** (stays in ROADMAP as **Investments over the year**).
- **Income by source in the email report** (a new ROADMAP idea).
- **Editing income on the phone** (stays in ROADMAP as **Editing income and deposits on the phone**).

## Changes

| File | Change |
|---|---|
| `report-calc.js` | Income per source per month for a year. |
| `app.js` | Приходи по източници on Месец; the Разходи \| Приходи switch, income chart and По източници on Година. |
| `i18n.js` | Bulgarian and English texts. |
| `styles.css` | Income bars and the list, in light and dark theme. |
| `backend.js` | Demo income with several sources over two years. |
| `tests/month.spec.js`, `tests/year-view.spec.js`, `tests/demo.spec.js`, `tests/support/phone.js` | The tests above and their helpers. |
| `ROADMAP.md`, `README.md` | Move the item to **Done**; describe the new views. |
