// The merge's logic and checks on small sample files. Run: node --test tools/merge/ (tools/check.sh runs it).
const test = require('node:test');
const assert = require('node:assert/strict');
const { merge, describe, MergeStop } = require('./merge');
const { readYear, toSheet, toSerial } = require('./sheet');

const TODAY = '2026-12-10';
const GROUPS = ['Храна', 'Дом', 'Коли', 'Други'];
const CATEGORIES = [
  { name: 'храна', group: 'Храна', kind: 'Променлив' },
  { name: 'ток', group: 'Дом', kind: 'Постоянен' },
  { name: 'гориво', group: 'Коли', kind: 'Променлив' },
  { name: 'други', group: 'Други', kind: 'Променлив' },
];

/** A yearly file whose Баланс agrees with its entries, as the real formulas would (by month number only). */
function year(y, o = {}) {
  const f = {
    year: y, expenses: [], income: [], deposits: [], brokerage: [], categories: CATEGORIES, cars: ['ML'],
    incomeSources: ['заплата'], investTypes: ['Акции/Фондове'], groups: GROUPS, assets: [], ...o,
  };
  const listed = new Set(f.categories.map((c) => c.name));
  const sum = (xs, m) => xs.filter((e) => Number(e.date.slice(5, 7)) === m).reduce((a, e) => a + e.amount, 0);
  f.balance = o.balance || Array.from({ length: 12 }, (_, i) => ({
    income: sum(f.income, i + 1),
    spending: sum(f.expenses.filter((e) => !e.category || listed.has(e.category)), i + 1),
    oneOff: sum(f.expenses.filter((e) => e.oneOff), i + 1),
    invested: sum(f.deposits, i + 1),
  }));
  return f;
}
const exp = (date, amount, category = 'храна', more = {}) => ({ date, amount, category, car: '', oneOff: false, note: '', ...more });
const stops = (fn) => {
  try { fn(); } catch (e) { if (e instanceof MergeStop) return e.problems; throw e; }
  assert.fail('expected the merge to stop');
};

test('every row of every year, oldest first', () => {
  const r = merge([
    year(2026, { expenses: [exp('2026-02-01', 3), exp('2026-01-05', 2)], income: [{ date: '2026-01-10', amount: 100, source: 'заплата', note: '' }] }),
    year(2025, { expenses: [exp('2025-06-01', 1)], deposits: [{ date: '2025-03-01', amount: 50, type: 'Акции/Фондове', note: '' }] }),
  ], { today: TODAY });
  assert.deepEqual(r.expenses.map((e) => e.date), ['2025-06-01', '2026-01-05', '2026-02-01']);
  assert.equal(r.income.length, 1);
  assert.equal(r.deposits.length, 1);
  assert.deepEqual(r.counts, { 'Записи': 3, 'Приходи': 1, 'Инвестиции': 1 });
  assert.equal(r.report.checkedMonths, 24);
});

test('a moved year: the date wins, the report lists it and how much moved', () => {
  const r = merge([
    year(2025, { expenses: [exp('2025-12-20', 10)] }),
    year(2026, { expenses: [exp('2025-12-30', 25), exp('2026-01-02', 5)] }),
  ], { today: TODAY });
  assert.deepEqual(r.expenses.map((e) => [e.date, e.amount]), [['2025-12-20', 10], ['2025-12-30', 25], ['2026-01-02', 5]]);
  assert.equal(r.report.moved.length, 1);
  assert.deepEqual(r.report.movedTotals, [{ tab: 'Записи', from: 2026, to: 2025, amount: 25 }]);
  assert.match(describe(r), /Записи 2026 → 2025: 25\.00/);
});

test('Категории: the union of every year; what this year lacks is retired', () => {
  const old = [...CATEGORIES, { name: 'ипотека', group: 'Дом', kind: 'Постоянен' }];
  const r = merge([
    year(2019, { categories: old, cars: ['ML', 'А4'], expenses: [exp('2019-05-01', 300, 'ипотека')] }),
    year(2026),
  ], { today: TODAY });
  assert.deepEqual(r.categories.map((c) => [c.name, c.group, c.active]), [
    ['храна', 'Храна', true], ['ток', 'Дом', true], ['ипотека', 'Дом', false], ['гориво', 'Коли', true], ['други', 'Други', true],
  ]);
  assert.deepEqual(r.cars, [{ name: 'ML', active: true }, { name: 'А4', active: false }]);
  assert.deepEqual(r.groups, GROUPS);
});

test('income sources, investment types and groups: this year\'s lists only', () => {
  const r = merge([
    year(2024, { incomeSources: ['стара заплата'], investTypes: ['Злато'] }),
    year(2026, { incomeSources: ['заплата', 'бонуси'] }),
  ], { today: TODAY });
  assert.deepEqual(r.incomeSources, ['заплата', 'бонуси']);
  assert.deepEqual(r.investTypes, ['Акции/Фондове']);
});

test('a group conflict stops the merge until the author picks the group', () => {
  const moved = CATEGORIES.map((c) => (c.name === 'ток' ? { ...c, group: 'Други' } : c));
  const files = [year(2020, { categories: moved }), year(2026)];
  const p = stops(() => merge(files, { today: TODAY }));
  assert.equal(p.length, 1);
  assert.equal(p[0].kind, 'group');
  assert.match(p[0].message, /"ток" is in different groups: 2026 Дом, 2020 Други/);
  const r = merge(files, { today: TODAY, decisions: { groups: { 'ток': 'Дом' } } });
  assert.equal(r.categories.find((c) => c.name === 'ток').group, 'Дом');
});

test('a retired category in a group this year doesn\'t have stops the merge', () => {
  const files = [year(2018, { categories: [...CATEGORIES, { name: 'заем', group: 'Заеми', kind: 'Постоянен' }], groups: [...GROUPS, 'Заеми'] }), year(2026)];
  const p = stops(() => merge(files, { today: TODAY }));
  assert.match(p[0].message, /"заем" is in group "Заеми", which isn't one of this year's groups/);
  const r = merge(files, { today: TODAY, decisions: { groups: { 'заем': 'Други' } } });
  assert.deepEqual(r.categories.find((c) => c.name === 'заем'), { name: 'заем', group: 'Други', kind: 'Постоянен', active: false });
});

test('a different Вид takes this year\'s and is only reported', () => {
  const r = merge([
    year(2021, { categories: CATEGORIES.map((c) => (c.name === 'ток' ? { ...c, kind: 'Променлив' } : c)) }),
    year(2026),
  ], { today: TODAY });
  assert.equal(r.categories.find((c) => c.name === 'ток').kind, 'Постоянен');
  assert.deepEqual(r.report.kinds, [{ name: 'ток', byYear: { 2026: 'Постоянен', 2021: 'Променлив' }, chosen: 'Постоянен' }]);
});

test('near-duplicate names stop the merge; the author\'s pick renames the entries too', () => {
  const files = [
    year(2022, { categories: CATEGORIES.map((c) => (c.name === 'ток' ? { ...c, name: 'Ток ' } : c)), cars: ['ml'], expenses: [exp('2022-04-01', 40, 'Ток ', { car: 'ml' })] }),
    year(2026),
  ];
  const p = stops(() => merge(files, { today: TODAY }));
  assert.deepEqual(p.map((x) => x.kind), ['name', 'name']);
  assert.match(p[0].message, /category names differ only in spaces or capital letters: "Ток ", "ток"|"ток", "Ток "/);
  assert.match(p[1].message, /car names/);
  const r = merge(files, { today: TODAY, decisions: { names: { 'Ток ': 'ток', ml: 'ML' } } });
  assert.deepEqual([r.expenses[0].category, r.expenses[0].car], ['ток', 'ML']);
  assert.equal(r.categories.filter((c) => loose(c.name) === 'ток').length, 1);
  assert.equal(r.cars.length, 1);
});
const loose = (s) => s.trim().toLowerCase();

test('a total that doesn\'t match that year\'s Баланс stops the merge', () => {
  const f = year(2023, { expenses: [exp('2023-03-03', 12.5)] });
  f.balance[2] = { ...f.balance[2], spending: 12 };
  const p = stops(() => merge([f, year(2026)], { today: TODAY }));
  assert.equal(p.length, 1);
  assert.equal(p[0].message, '2023-03: spending 12.5 in the entries, 12 in Баланс.');
  const r = merge([f, year(2026)], { today: TODAY, decisions: { totals: { '2023-03': 'ok' } } });
  assert.deepEqual(r.report.acceptedMonths, ['2023-03']);
});

test('totals count by the file each entry came from, month number only, as the old Баланс did', () => {
  // 30.12.2025 in the 2026 file is in 2026's Баланс under December; the merge moves it to 2025 and still checks.
  const r = merge([year(2025), year(2026, { expenses: [exp('2025-12-30', 25)] })], { today: TODAY });
  assert.equal(r.expenses[0].date, '2025-12-30');
});

test('entries the old Баланс dropped for an unlisted category are left aside and listed', () => {
  const f = year(2017, { expenses: [exp('2017-04-01', 7, 'непозната'), exp('2017-04-02', 3, '')] });
  assert.equal(f.balance[3].spending, 3); // the empty category counts (Без категория), the unlisted one doesn't
  const r = merge([f, year(2026)], { today: TODAY });
  assert.deepEqual(r.report.leftAside.map((x) => [x.year, x.entry.category, x.entry.amount]), [[2017, 'непозната', 7]]);
  assert.equal(r.expenses.length, 2); // still copied
  assert.match(describe(r), /2017: 2017-04-01 7 "непозната"/);
});

test('G:H duplicates: the same date and value once; different values stop until the author picks', () => {
  const files = [
    year(2024, { brokerage: [{ date: '2024-06-30', value: 90000 }, { date: '2024-12-31', value: 100000 }] }),
    year(2025, { brokerage: [{ date: '2024-12-31', value: 100000 }, { date: '2025-12-31', value: 107051.51 }] }),
    year(2026, { brokerage: [{ date: '2025-12-31', value: 107000 }, { date: '2026-11-19', value: 129180.5 }] }),
  ];
  const p = stops(() => merge(files, { today: TODAY }));
  assert.equal(p.length, 1);
  assert.equal(p[0].message, '2025-12-31 Брокерска сметка has different values: 107051.51, 107000. Pick one (decisions.values).');
  const r = merge(files, { today: TODAY, decisions: { values: { '2025-12-31|Брокерска сметка': 107051.51 } } });
  assert.deepEqual(r.brokerage, [
    { date: '2024-06-30', value: 90000 }, { date: '2024-12-31', value: 100000 },
    { date: '2025-12-31', value: 107051.51 }, { date: '2026-11-19', value: 129180.5 },
  ]);
});

test('Имущество: start of each year on 1 January, this year\'s "now" on the merge day, brokerage left to G:H', () => {
  const r = merge([
    year(2025, { assets: [{ name: 'Разплащателна сметка', start: 8497.67, now: 9000, note: '16 620 лв' }, { name: 'Брокерска сметка', start: 1, now: 2 }] }),
    year(2026, { assets: [{ name: 'Разплащателна сметка', start: 12128, now: '', note: '' }, { name: 'Земя', start: 3170, now: 3300, note: '6 200 лв' }, { name: 'Злато', start: '', now: '' }] }),
  ], { today: TODAY });
  assert.deepEqual(r.checks, [
    { date: '2025-01-01', asset: 'Разплащателна сметка', value: 8497.67, note: '16 620 лв' },
    { date: '2026-01-01', asset: 'Разплащателна сметка', value: 12128, note: '' },
    { date: '2026-01-01', asset: 'Земя', value: 3170, note: '6 200 лв' },
    { date: TODAY, asset: 'Земя', value: 3300, note: '6 200 лв' },
  ]);
});

test('every problem is reported at once', () => {
  const f = year(2020, { categories: CATEGORIES.map((c) => (c.name === 'ток' ? { ...c, group: 'Други' } : c)), expenses: [exp('2020-01-01', 1)] });
  f.balance[0] = { ...f.balance[0], income: 5 };
  assert.deepEqual(stops(() => merge([f, year(2026)], { today: TODAY })).map((p) => p.kind), ['group', 'total']);
});

test('readYear reads a yearly file\'s cells, unformatted', () => {
  const s = toSerial;
  const f = readYear({
    year: 2025,
    tabs: {
      'Записи': [[s('2025-01-03'), 8.26, 'храна', '', false, ''], [s('2025-02-01'), 50, 'гориво', 'ML', true, 'Shell'], [], ['', '', '', '', false]],
      'Приходи': [['15.01.2025', 2000, 'заплата', '']],
      'Инвестиции': [
        [s('2025-01-08'), 500, 'Акции/Фондове', '', 202501, '', s('2024-12-31'), 100000],
        [s('2025-02-09'), 500, 'Акции/Фондове', '', 202502, '', s('2025-12-31'), 107051.51],
        [], ['', '', '', '', '', '', 'Начална стойност', 100000],
      ],
      'Категории': [['храна', 'Храна', 'Променлив', 'ML', '', 'заплата', '', 'Акции/Фондове', '', 'Храна'], ['гориво', 'Коли', 'Променлив', 'Тойота', '', '', '', '', '', 'Коли']],
      'Баланс': [
        ['Приходи', 2000, ...Array(11).fill(0)], ['Разходи', 8.26, 50, ...Array(10).fill(0)], ['в т.ч. еднократни', '-', 50, ...Array(10).fill('-')],
        ['Регулярни разходи'], ['Остават (приходи − разходи)'], ['Задържан дял от приходите'], ['Вложено в инвестиции', 500, 500, ...Array(10).fill('-')],
      ],
      'Имущество': [['Разплащателна сметка', 8497.67, '', '', 'бележка'], ['Брокерска сметка', 100000, 107051.51], ['Общо', 1, 2]],
    },
  });
  assert.equal(f.expenses.length, 2);
  assert.deepEqual(f.expenses[1], { date: '2025-02-01', amount: 50, category: 'гориво', car: 'ML', oneOff: true, note: 'Shell' });
  assert.equal(f.income[0].date, '2025-01-15');
  assert.deepEqual(f.brokerage, [{ date: '2024-12-31', value: 100000 }, { date: '2025-12-31', value: 107051.51 }]);
  assert.deepEqual([f.cars, f.incomeSources, f.investTypes, f.groups], [['ML', 'Тойота'], ['заплата'], ['Акции/Фондове'], ['Храна', 'Коли']]);
  assert.deepEqual(f.balance[1], { income: 0, spending: 50, oneOff: 50, invested: 500 });
  assert.equal(f.assets.length, 2);
  const r = merge([f, year(2026)], { today: TODAY });
  assert.equal(r.expenses.length, 2);
});

test('toSheet writes the template\'s columns and the row counts', () => {
  const r = merge([
    year(2019, { categories: [...CATEGORIES, { name: 'ипотека', group: 'Дом', kind: 'Постоянен' }], cars: ['ML', 'А4'] }),
    year(2026, { expenses: [exp('2026-01-05', 2, 'гориво', { car: 'ML', oneOff: true, note: 'Shell' })], brokerage: [{ date: '2026-11-19', value: 5 }], assets: [{ name: 'Земя', start: 3170, now: '' }] }),
  ], { today: TODAY });
  const { ranges, note } = toSheet(r, { year: 2026 });
  const at = (range) => (ranges.find((x) => x.range === range) || {}).values;
  assert.deepEqual(at('Записи!A2:F2'), [[toSerial('2026-01-05'), 2, 'гориво', 'ML', true, 'Shell']]);
  assert.deepEqual(at('Инвестиции!G3:H3'), [[toSerial('2026-11-19'), 5]]);
  assert.deepEqual(at('Категории!A2:D6')[2], ['ипотека', 'Дом', 'Постоянен', 'не']);
  assert.deepEqual(at('Категории!F2:G3'), [['ML', ''], ['А4', 'не']]);
  assert.deepEqual(at('Категории!M2:M5'), GROUPS.map((g) => [g]));
  assert.deepEqual(at('Имущество!A4:D4'), [[toSerial('2026-01-01'), 'Земя', 3170, '']]);
  assert.deepEqual(at('Баланс!B1'), [[2026]]);
  assert.equal(ranges.some((x) => x.range.startsWith('Приходи')), false); // nothing to write
  assert.equal(note, 'Редове при сливането на 2026-12-10: Записи 1, Приходи 0, Инвестиции 0.');
});

test('toSheet refuses lists the template has no room for', () => {
  const many = Array.from({ length: 11 }, (_, i) => `група ${i}`);
  const r = merge([year(2026, { groups: many, categories: [{ name: 'храна', group: 'група 0', kind: '' }] })], { today: TODAY });
  assert.throws(() => toSheet(r, { year: 2026 }), /11 groups, the template has room for 10/);
});
