# Research: inconsistencies in "budget all years"

Ticket: #35, part of map #34 (Sheet format v2: language-neutral structure and a clean category model).

**Question.** What inconsistencies does the real "budget all years" hold today? Every oddity the author should rule on, with how many rows it touches and in which years. Findings only: no rulings, no changes to the sheet.

**Source.** The author's Google Sheet "budget all years", read on 2026-12-18 through the Google Sheets connector (read only): tabs Категории, Записи (A1:G10009), Приходи (A1:E1002), Инвестиции (A1:K500) and the labels of Разходи and Баланс. Counts come from small scripts over the read values; note patterns were matched by keyword, so their counts are close but a hand check may shift one or two rows. Per the repository's privacy rule this file has no amounts, no single dates, and quotes notes only as short generic patterns; people's names appear only where they already sit in a category or source name.

**Size.** Записи holds 8 679 entries (2016: 265, 2017: 1 013, 2018: 976, 2019: 977, 2020: 723, 2021: 695, 2022: 780, 2023: 853, 2024: 876, 2025: 890, 2026: 631). Приходи holds 353 entries (2017–2026). Инвестиции holds 60 deposits (2020–2026).

Numbering is only for reference in the rulings (Q&A in `docs/specs/`).

---

## A. Категории: the lists themselves

| # | Oddity | Touches |
|---|---|---|
| A1 | **A category named after a person**: `Алекс джобни` (group Семейство). It is also the only category that starts with a capital letter; the other 28 are lower case. | 306 rows, 2017–2026 |
| A2 | **Income sources named after people**: `Свилен заплата`, `Деси заплата`, capitalised, while `бонуси`, `болнични`, `подаръци`, `други` are lower case. The person and the kind of income share one value. | 240 rows (120 each), 2017–2026 |
| A3 | **Cars mix scripts and naming styles**: `А4` and `А3` are spelled with a Cyrillic `А` (U+0410), `ML` with Latin letters, `Тойота` is a brand in Cyrillic rather than a model. Typed notes use both `а3`/`a3` and `мл`/`ml`. | the 4 cars, 301 rows |
| A4 | **Groups, categories, sources and types have different casing rules**: groups are capitalised (`Храна`, `Дом`, …), categories lower case, investment types capitalised (`Акции/Фондове`, `Земя`, …), sources mixed (A2). | lists only |
| A5 | **The group `Храна` holds one category, `храна`**: same word as group and category, differing only in case. | 3 355 rows, 2016–2026 |
| A6 | **Only categories and cars have an `Активна` column.** Income sources, investment types and groups cannot be retired. Retired today: category `ипотека`, cars `А4`, `А3`. | lists only |
| A7 | **`ипотека` is retired but still holds rows** up to 2025 (fine as history; listed so the rule for retired values is explicit). Its notes also carry a property insurance (2 rows) and early repayment of a different consumer loan (1 row). | 115 rows, 2016–2025 |
| A8 | **Investment types never used**: `Земя`, `Злато`, `Кеш`. Every deposit is `Акции/Фондове`. Income from selling land sits in Приходи under `други` with the land in the note (see C5). | 3 unused types |
| A9 | **Categories with no rows**: none. All 29 categories, all 7 groups, all 4 cars and all 6 income sources are used. | – |
| A10 | **вид looks off for some categories** (for the author to judge): `кола – застраховка, преглед, данък` is `Постоянен` but its notes are mostly tyre changes, car washes and fines (see B6); `банкови такси` and `данъци и такси` are `Постоянен` but hold one-offs (closing a card, a property insurance). `техника, ремонти` and `битови` are `Променлив` and hold the big one-offs (see D2). | see B6, D2 |
| A11 | **The years list (O) is typed by hand**, 2026 down to 2016, while Записи starts in 2016, Приходи in 2017 and Инвестиции in 2020: there is no income in 2016 and no deposit before 2020. | lists only |
| A12 | **Labels in the summary tabs are Bulgarian text in the cells**: Разходи lists the 29 categories and groups by name, plus `Без категория (провери)`, `Общо разходи`, `в т.ч. еднократни`, `Регулярни разходи`; Баланс has row labels and month names (`Яну`, …). Relevant to the language-neutral goal of #34. | Разходи, Баланс |

## B. Записи: overlapping categories (the same thing in more than one place)

| # | Oddity | Rows, years |
|---|---|---|
| B1 | **Fuel never says which car.** All 338 `гориво` rows have an empty Кола, while every one of the 301 rows in the three `кола – …` categories has a car. 2 `гориво` rows are fuel for the lawnmower (also 4 more lawnmower-fuel rows in `битови` and `техника, ремонти`). | 338 rows, 2016–2026 |
| B2 | **Car washes** in `кола – застраховка, преглед, данък` (8), `услуги` (6), `кола – части и консумативи` (2). | 16, 2017–2025 |
| B3 | **Fines**: `кола – застраховка, преглед, данък` (2), `услуги` (4), `други` (2); traffic fines among them. | 8, 2017–2026 |
| B4 | **Tyres** (buy, change, store) split between `кола – застраховка, преглед, данък` (33), `кола – части и консумативи` (12), `кола – ремонт` (3). | 48, 2016–2026 |
| B5 | **Car tax** in `данъци и такси` with the car only in the note (6 rows), and once in `други` as "new car tax"; `кола – застраховка, преглед, данък` also has its own tax rows. | 7, 2021–2025 |
| B6 | **Heating and boiler**: pellets and firewood in `отопление` (18), `битови` (5), `услуги` (2, transport of pellets); boiler or central-heating repairs in `услуги` (10), `техника, ремонти` (5), `отопление` (3), `битови` (2). | pellets 25, 2016–2026; repairs 20, 2016–2026 |
| B7 | **Glasses and eye care** in `лекарства` (8), `доктор, зъболекар` (4), `дрехи, обувки` (2), `спорт` (1). | 15, 2017–2026 |
| B8 | **Massage** in `доктор, зъболекар` (5) and `услуги` (2). | 7, 2019–2022 |
| B9 | **Supplements, vitamins, protein**: mostly `спорт` (83), also `храна` (5), `лекарства` (3), `техника, ремонти` (3); and car "additives" in `кола – части и консумативи` (5) share the word. | 99 by keyword, 2016–2026 |
| B10 | **Cosmetics** in `услуги` as a fixed prefix "hairdresser, cosmetics" (112) and in `лекарства` (3). | 115, 2017–2026 |
| B11 | **Water**: the water utility in `вода` (8), `услуги` (4) and once in `ток`; water filters in `вода` and in `техника, ремонти`. | 13 utility rows, 2017–2025 |
| B12 | **Property insurance** in `ипотека` (2), `банкови такси` (1), `услуги` (1). | 4, 2019–2024 |
| B13 | **Lodging outside `почивки`**: hotel, rent, flat in `услуги` (11); one pet hotel in `животни`. | 12, 2017–2024 |
| B14 | **Phones and accessories** outside `телефон`: devices and repairs in `техника, ремонти` (10), `битови` (2), `подаръци, празници, рожд. дни` (2), `животни` (1). | 15, 2017–2023 |
| B15 | **School vs learning**: courses, lessons, textbooks under `училище` (5) as well as `обучение`; university exam and fees under `Алекс джобни` (2) and school prom under `Алекс джобни` / `училище`. | ~11, 2018–2026 |
| B16 | **Donations** in `подаръци, празници, рожд. дни` (8) and `други` (1). | 9, 2019–2026 |
| B17 | **A building job (septic pit) tracked in `други`** with labour and materials in the note (17), plus related rows in `услуги` (4). `други` is otherwise small (39 rows in all). | 21, 2016–2024 |
| B18 | **Subscriptions named two ways**: the same AI service as a Latin brand and as its company name in Cyrillic (2 + 2 rows, 2026); music service as a Latin brand and as a Cyrillic short form. | 4 + 62, 2017–2026 |

## C. Notes that carry what should be a field

| # | Oddity | Rows, years |
|---|---|---|
| C1 | **Person in the note** (who the money was for). Five first names or nicknames occur: the two names of the income sources (A2) and the child of A1 under three spellings (the name in `Алекс джобни` plus two nickname forms). Any of the child's spellings: 273 rows; the two adults: 123 and 96 rows. Biggest users: `телефон` (255 rows whose note is just whose phone it is, 2017–2023) and `Алекс джобни` (92 rows whose note is the child's nickname, 2017–2025). | ~490 rows, 2016–2026 |
| C2 | **Car in the note** where the category is not a car category (`данъци и такси` 6, `услуги` 2), and car repeated in the note where Кола is already filled (29 rows, 2016–2026). In 1 row (2022) the car in the note differs from the Кола column. | 8 + 29 + 1 |
| C3 | **Sub-category as a fixed note prefix**: `храна` notes start with "eating out", "market" or "fruit and vegetables" (1 123 rows, 2016–2021, then they stop); `услуги` notes start with "transport" or "hairdresser, cosmetics" (258 rows, 2017–2025); `техника, ремонти` notes start with "tools, parts, household" (43 rows, 2018). These look like an older sub-category field written into the note, sometimes doubled ("…, cosmetics, cosmetics"). | 1 424 rows, 2016–2025 |
| C4 | **"Uncategorised" written in the note** under `други` (3 rows, 2017 and 2023), while Разходи and Баланс have their own `Без категория` line for an empty category. | 3 |
| C5 | **Income kind in the note** under Приходи `други`: a regular second income for one adult (the source's person name alone as the note: 66 rows monthly, 2019–2024, plus 2 more with that name and a reason), business-trip allowances (3), sales of used things including a car and tyres (6), inheritance and property shares (2), land sale (1), child tax relief (3; in 2024 merged into a `бонуси` row instead), a school allowance (1), gifts from people (2). | 88 rows in `други`, 2019–2026 |
| C6 | **Amounts and currency in notes**: notes with an amount in leva (8 rows, 2016–2025) or euro (1, 2026) in Записи, mostly heating and repairs; in Приходи several `други`/`бонуси` notes start with an amount in leva (≥ 5 rows, 2023–2024) while the amount column is in euro. | ~14 |
| C7 | **One-off marked only in the note**: "deposit" (`капаро`, 7 rows, 2016–2026), "50 %" or "1/2" (3 rows, 2024–2026). | 10 |
| C8 | **Uncertainty marks**: notes that are or contain `?` (12 rows, 2016–2026). | 12 |

## D. Еднократен (one-off)

| # | Oddity | Rows, years |
|---|---|---|
| D1 | **`TRUE` only in 2026** (8 rows: furniture, a pressure washer, windows and doors, a laptop, blinds). Every row before 2026 is `FALSE`, so the summaries' "в т.ч. еднократни" is empty for 2016–2025. | 8 TRUE / 8 671 FALSE |
| D2 | **Rows that look one-off but are `FALSE`**, by keyword (furniture, windows, laptop, washing machine, air conditioner, boiler, fridge, TV), outside the car categories: `техника, ремонти` 20, `битови` 8, `услуги` 4, `отопление` 1. A keyword list will miss others; the author would decide whether earlier years get marked. | ~33, 2017–2026 |
| D3 | **1 329 empty rows at the end of Записи** (rows 8 681–10 009) hold only a `FALSE` checkbox and nothing else. No empty rows sit between entries. | 1 329 rows |
| D4 | Приходи and Инвестиции have no Еднократен column; one-off incomes (bonuses, sales, inheritance) cannot be told apart from regular ones except by source or note. | Приходи |

## E. Mixed languages and spelling

| # | Oddity | Rows, years |
|---|---|---|
| E1 | **Latin text in notes**: 148 rows (2017–2026), 111 of them in `абонаменти` (brand names), the rest device and software names; no word mixes Cyrillic and Latin letters inside it. | 148 |
| E2 | **Car codes typed in both scripts** (`а3`/`a3`, `мл`/`ml`, `тойота`/`toyota`) in notes; the Кола column itself is consistent per car (see A3 for the list's own mix). | in C2's 37 rows |
| E3 | **Same word, different spelling or abbreviation** in notes, e.g. "англ"/"английски", "мат"/"математика", "зъбол"/"зъболекар", "плод зел"/"плод,зел"/"плод зеленчук", "прот.вафли"/"прот вафли", "фит"/"фитнес", one-letter typos ("фрзьор", "портомоне"), "дограма, 50%"/"дограма 50%". | dozens, scattered |
| E4 | **Doubled words** ("x, x") in 6 notes (2017), trailing comma in 5, double space in 1. | 12 |

## F. Other

| # | Oddity | Rows, years |
|---|---|---|
| F1 | **The share of entries with no note grows almost every year**: 12 % in 2016, 18 % in 2017, 47 % in 2019, 75 % in 2022, 84 % in 2025, 78 % in 2026. Not an error; it limits what any note-based clean-up can recover. | 4 937 rows without a note |
| F2 | **A zero amount**: one `гориво` row in 2019. | 1 |
| F3 | **Income dated on the 1st of the month** for every row from 2017 to November 2026 (monthly totals), then real dates from December 2026 (the app). The last two Приходи rows are out of date order (a November row after a December row); Записи is in date order throughout. Regular salary rows carry the note "monthly sum" up to November 2026 and an empty note after. | Приходи: 353 rows |
| F4 | **Gifts from the employer** are under `бонуси` (birthday and New Year: 5 rows, 2022, 2025, 2026), `подаръци` (2 rows, 2024) and `други` (2 rows, 2019, 2023). | 9, 2019–2026 |
| F5 | **`болнични` holds a non-sick-pay row** whose note says rent (1 row, 2020). | 1 |
| F6 | **Инвестиции is laid out differently from the other two entry tabs**: a group header in row 1, column headers in row 2, data from row 3, and on the same tab two side tables (broker account value G:H, the year summary J:K with a typed year). Notes are empty in all 60 deposits. | tab layout |
| F7 | **Names in notes beyond the family**: pet names (animals' rows), doctors' surnames, colleagues and relatives (gifts), an employer, shop names. Personal data that a shared or public format would carry along. | scattered, all years |

---

## Summary

The lists in Категории are small and fully used, but people and things are folded into names: a category named after a child, income sources named after the two adults, and cars whose names mix scripts. The bigger mess is in the notes, which carry what the format has no field for: who an entry was for (~490 rows), which car (fuel never has one: 338 rows), an old sub-category (1 424 rows), and the kind of an income (88 `други` rows). About a dozen kinds of spending are spread over two to four categories (car washes, fines, tyres, heating, glasses, lodging, property insurance). Еднократен is `TRUE` only in 2026, so earlier one-offs are not marked, and 1 329 empty checkbox rows trail Записи.
