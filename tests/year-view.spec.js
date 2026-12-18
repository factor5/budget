// Report → Year: a bar per month, the year's average, last year's same month (docs/specs/year-view.md),
// calculated on the phone from the entries (docs/specs/report-from-entries.md); last year is in the same file.
// The phones' clock is 18 March 2026: January and February are finished, March is running.
const { test, expect } = require('./support/fixtures');

const THIS_YEAR = {
  income: ['01', '02', '03'].map((m) => ({ date: '2026-' + m + '-01', amount: 5000, source: 'заплата' })),
  expenses: [
    { date: '2026-01-10', amount: 1600, category: 'храна' },
    { date: '2026-02-10', amount: 1600, category: 'храна' },
    { date: '2026-02-20', amount: 800, category: 'кола – ремонт', car: 'ML', oneOff: true },
    { date: '2026-03-10', amount: 900, category: 'храна' },
  ],
};

const day = (year, i) => year + '-' + String(i + 1).padStart(2, '0') + '-15';
// Last year's months, in the same file as this year's (docs/specs/one-file-all-years.md).
const LAST_YEAR = [1500, 2500, 1900, 1650, 1750, 1800, 2300, 1950, 1600, 1700, 1850, 2400].map((s, i) => ({ date: day(2025, i), amount: s, category: 'храна' }));
const addLastYear = (budget) => { LAST_YEAR.forEach((e) => budget.addExpense(e)); return budget; };

test.use({ budgetOptions: THIS_YEAR });

test('Year shows a bar per month so far, one-off on top, and the year’s spending', async ({ phone }) => {
  await phone.goTo('month');
  await phone.showReport('Year');
  const y = await phone.yearSummary();
  expect(y.heading).toBe('Spending 2026');
  expect(y.upTo).toBe('to Mar 18');
  expect(y.total).toBe(4900);
  expect(y.bars).toEqual([
    { month: 'January', spending: 1600, oneOff: 0 },
    { month: 'February', spending: 2400, oneOff: 800 },
    { month: 'March', spending: 900, oneOff: 0 },
  ]);
});

test('the average counts finished months only', async ({ phone }) => {
  await phone.goTo('month');
  await phone.showReport('Year');
  // (1600 + 2400) / 2; March's 900 so far doesn't pull it down.
  expect((await phone.yearSummary()).average).toBe(2000);
});

test.describe('in January', () => {
  test.use({ now: '2026-01-20T10:00:00+02:00', budgetOptions: { expenses: [{ date: '2026-01-10', amount: 700, category: 'храна' }] } });
  test('there is no average yet', async ({ phone }) => {
    await phone.goTo('month');
    await phone.showReport('Year');
    const y = await phone.yearSummary();
    expect(y.average).toBe(null);
    expect(y.bars).toHaveLength(1);
  });
});

test('without last year’s entries there are no marks and no comparison', async ({ phone }) => {
  await phone.goTo('month');
  await phone.showReport('Year');
  const y = await phone.yearSummary();
  expect(y.bars.every((b) => b.lastYear === undefined)).toBe(true);
  expect(y.compare).toBe('');
  expect(y.text).not.toContain('Settings');
});

test('last year from the same file: a mark per month and the same months compared', async ({ phone, budget }) => {
  addLastYear(budget);
  await phone.refreshCategories();
  await phone.goTo('month');
  await phone.showReport('Year');
  const y = await phone.yearSummary();
  expect(y.bars.map((b) => b.lastYear)).toEqual([1500, 2500, 1900]);
  // January and February: 4000 this year against 4000 last year.
  expect(y.compare).toBe('Last year, same months: 4,000 € · 0%');
});

test.describe('spending more than last year', () => {
  test.use({ budgetOptions: { expenses: LAST_YEAR.concat([{ date: '2026-01-10', amount: 1650, category: 'храна' }, { date: '2026-02-10', amount: 2750, category: 'храна' }]) } });
  test('shows the difference in percent', async ({ phone }) => {
    await phone.goTo('month');
    await phone.showReport('Year');
    expect((await phone.yearSummary()).compare).toBe('Last year, same months: 4,000 € · +10%');
  });
});

test.describe('counting by year and month', () => {
  test.use({ budgetOptions: {
    categories: { 'Храна': ['храна'], 'Дом': ['ток', 'ипотека'] }, retired: ['ипотека'],
    expenses: THIS_YEAR.expenses.concat(LAST_YEAR, [
      { date: '2025-01-20', amount: 300, category: 'ипотека' }, // retired since, still counted in its group
      { date: '2025-02-20', amount: 100, category: 'паркинг' }, // in no list at all: still counted
    ]),
  } });
  test('last year’s entries count in last year only, retired and unknown categories included', async ({ phone }) => {
    await phone.goTo('month');
    await phone.showReport('Year');
    const y = await phone.yearSummary();
    expect(y.bars.map((b) => b.spending)).toEqual([1600, 2400, 900]); // March 2025 doesn't add to March 2026
    expect(y.bars.map((b) => b.lastYear)).toEqual([1800, 2600, 1900]);
    expect(y.compare).toBe('Last year, same months: 4,400 € · −9%');
  });
});

test('tapping a month’s bar opens that month', async ({ phone }) => {
  await phone.goTo('month');
  await phone.showReport('Year');
  await phone.tapYearBar('February');
  expect(await phone.shownMonth()).toBe('February');
  expect(await phone.monthSummary()).toMatchObject({ spending: 2400, oneOff: 800 });
});

test.describe('offline', () => {
  test('Year shows the phone’s numbers, a waiting entry included, with no note', async ({ phone }) => {
    await phone.goTo('month');
    await phone.showReport('Year');
    expect((await phone.yearSummary()).total).toBe(4900);
    await phone.goOffline();
    await phone.addExpense({ amount: 50, category: 'храна' });
    await phone.goTo('month');
    const y = await phone.yearSummary();
    expect(y.total).toBe(4950);
    expect(y.bars[2]).toEqual({ month: 'March', spending: 950, oneOff: 0 });
    await expect(phone.reportNotes()).toHaveCount(0);
  });

  test('the numbers survive reopening the app, also when the key has been removed', async ({ phone, google, budget }) => {
    await phone.goTo('month');
    expect((await phone.monthSummary()).spending).toBe(900);
    google.script(budget).removePhone('phone 1');
    await phone.reload();
    await expect(phone.statusBadge()).toHaveText('No access');
    await phone.goTo('month');
    expect((await phone.monthSummary()).spending).toBe(900);
    await expect(phone.reportNotes()).toHaveCount(0);
    await expect(phone.screen()).not.toContainText('Loading…');
  });
});

test('the demo shows the year with last year from the same sample file', async ({ newPhone }) => {
  const phone = await newPhone({ demo: true });
  await phone.goTo('month');
  await phone.showReport('Year');
  await expect.poll(async () => (await phone.yearSummary()).bars.every((b) => b.lastYear > 0)).toBe(true);
  const y = await phone.yearSummary();
  expect(y.bars).toHaveLength(3);
  expect(y.compare).toMatch(/^Last year, same months: /);
});

// Income on Year (docs/specs/income-report.md): a Spending | Income switch on the chart card.
const INCOME = [
  ...['01', '02', '03'].map((m) => ({ date: '2026-' + m + '-01', amount: 5000, source: 'заплата' })),
  { date: '2026-02-20', amount: 600, source: 'бонуси' },
  ...Array.from({ length: 12 }, (_, i) => ({ date: day(2025, i), amount: 4800, source: 'заплата' })),
  { date: '2025-02-20', amount: 600, source: 'бонус' }, // the same thing under last year's name
  { date: '2025-12-20', amount: 300, source: 'подаръци' }, // after last year's same months
];

test.describe('income', () => {
  test.use({ budgetOptions: { expenses: THIS_YEAR.expenses, income: INCOME } });

  test('Income shows the year’s income, a bar per month, the average, last year’s marks and totals per source', async ({ phone }) => {
    await phone.goTo('month');
    await phone.showReport('Year');
    expect(await phone.shownYearChart()).toBe('Spending');
    await phone.showYearChart('Income');
    const y = await phone.yearIncome();
    expect(y.heading).toBe('Income 2026');
    expect(y.upTo).toBe('to Mar 18');
    expect(y.total).toBe(15600);
    expect(y.bars).toEqual([
      { month: 'January', income: 5000, lastYear: 4800 },
      { month: 'February', income: 5600, lastYear: 5400 },
      { month: 'March', income: 5000, lastYear: 4800 },
    ]);
    expect(y.average).toBe(5300); // (5000 + 5600) / 2; March doesn't count yet
    // January and February: 10 600 € against 10 200 €, and more income is green.
    expect(y.compare).toBe('Last year, same months: 10,200 € · +4%');
    expect(y.compareColour).toBe('green');
    // Names are matched exactly: бонус (last year) and бонуси (this year) are two rows. подаръци came in December.
    expect(y.sources).toEqual([
      { source: 'заплата', total: 15000, lastYear: 9600, change: '+4%' },
      { source: 'бонуси', total: 600 },
      { source: 'бонус', total: 0, lastYear: 600, change: '−100%' },
    ]);
    expect(await phone.changeColour(phone.screen().getByRole('listitem').filter({ hasText: 'бонус' }).last())).toBe('red');
  });

  test('the Spending | Income choice stays within the session, and the app opens on Spending', async ({ phone }) => {
    await phone.goTo('month');
    await phone.showReport('Year');
    await phone.showYearChart('Income');
    await phone.goTo('new');
    await phone.goTo('month');
    expect(await phone.shownYearChart()).toBe('Income');
    await phone.showReport('Month');
    await phone.showReport('Year');
    expect(await phone.shownYearChart()).toBe('Income');
    await phone.reload();
    await phone.goTo('month');
    await phone.showReport('Year');
    expect(await phone.shownYearChart()).toBe('Spending');
    expect((await phone.yearSummary()).total).toBe(4900);
  });

  test('tapping an income bar opens that month', async ({ phone }) => {
    await phone.goTo('month');
    await phone.showReport('Year');
    await phone.showYearChart('Income');
    await phone.tapYearBar('February');
    expect(await phone.shownMonth()).toBe('February');
    expect((await phone.monthSummary()).income).toBe(5600);
  });
});

test.describe('income lower than last year', () => {
  test.use({ budgetOptions: { income: [
    { date: '2026-01-01', amount: 4000, source: 'заплата' }, { date: '2026-02-01', amount: 4000, source: 'заплата' },
    { date: '2025-01-01', amount: 5000, source: 'заплата' }, { date: '2025-02-01', amount: 5000, source: 'заплата' },
  ] } });
  test('is red', async ({ phone }) => {
    await phone.goTo('month');
    await phone.showReport('Year');
    await phone.showYearChart('Income');
    const y = await phone.yearIncome();
    expect(y.compare).toBe('Last year, same months: 10,000 € · −20%');
    expect(y.compareColour).toBe('red');
    expect(y.sources).toEqual([{ source: 'заплата', total: 8000, lastYear: 10000, change: '−20%' }]);
  });
});

test('income without last year’s entries has no marks, no comparison and no last-year figures', async ({ phone }) => {
  await phone.goTo('month');
  await phone.showReport('Year');
  await phone.showYearChart('Income');
  const y = await phone.yearIncome();
  expect(y.bars).toEqual([{ month: 'January', income: 5000 }, { month: 'February', income: 5000 }, { month: 'March', income: 5000 }]);
  expect(y.compare).toBe('');
  expect(y.sources).toEqual([{ source: 'заплата', total: 15000 }]);
});
