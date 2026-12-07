// Report → Year: a bar per month, the year's average, last year's same month (docs/specs/year-view.md),
// calculated on the phone from each file's entries (docs/specs/report-from-entries.md).
// The phones' clock is 18 March 2026: January and February are finished, March is running.
const { test, expect } = require('./support/fixtures');
const { createBudget } = require('./support/budget');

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
function lastYear(google, title = 'budget 2025') {
  const b = createBudget(google, title);
  [1500, 2500, 1900, 1650, 1750, 1800, 2300, 1950, 1600, 1700, 1850, 2400].forEach((s, i) => b.addExpense({ date: day(2025, i), amount: s, category: 'храна' }));
  return b;
}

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

test('without last year’s file there are no marks, and a hint says where to pick it', async ({ phone }) => {
  await phone.goTo('month');
  await phone.showReport('Year');
  const y = await phone.yearSummary();
  expect(y.bars.every((b) => b.lastYear === undefined)).toBe(true);
  expect(y.compare).toBe('');
  expect(y.text).toContain('To compare with last year, pick its file in Settings.');
});

test('with last year’s file: a mark per month and the same months compared', async ({ phone, google }) => {
  lastYear(google);
  await phone.chooseLastYear('budget 2025');
  await phone.expectToast('Last year: budget 2025');
  await expect(phone.screen()).toContainText('Last year: budget 2025');
  await phone.goTo('month');
  await phone.showReport('Year');
  const y = await phone.yearSummary();
  expect(y.bars.map((b) => b.lastYear)).toEqual([1500, 2500, 1900]);
  // January and February: 4000 this year against 4000 last year.
  expect(y.compare).toBe('Last year, same months: 4,000 € · 0%');
  expect(y.text).not.toContain('To compare with last year');
});

test.describe('spending more than last year', () => {
  test.use({ budgetOptions: { expenses: [{ date: '2026-01-10', amount: 1650, category: 'храна' }, { date: '2026-02-10', amount: 2750, category: 'храна' }] } });
  test('shows the difference in percent', async ({ phone, google }) => {
    lastYear(google);
    await phone.chooseLastYear('budget 2025');
    await phone.expectToast('Last year: budget 2025');
    await phone.goTo('month');
    await phone.showReport('Year');
    expect((await phone.yearSummary()).compare).toBe('Last year, same months: 4,000 € · +10%');
  });
});

test('last year is calculated from its own entries and categories, unknown ones included', async ({ phone, google }) => {
  const old = lastYear(google);
  old.setLists({ categories: { 'Храна': ['храна'], 'Дом': ['наем'] } });
  old.addExpense({ date: '2025-01-20', amount: 300, category: 'наем' }).addExpense({ date: '2025-02-20', amount: 100, category: 'паркинг' });
  await phone.chooseLastYear('budget 2025');
  await phone.expectToast('Last year: budget 2025');
  await phone.goTo('month');
  await phone.showReport('Year');
  const y = await phone.yearSummary();
  expect(y.bars.map((b) => b.lastYear)).toEqual([1800, 2600, 1900]);
  expect(y.compare).toBe('Last year, same months: 4,400 € · −9%');
});

test('last year’s file is read once and kept', async ({ phone, google }) => {
  const old = lastYear(google);
  await phone.chooseLastYear('budget 2025');
  await phone.expectToast('Last year: budget 2025');
  await phone.goTo('month');
  await phone.showReport('Year');
  await expect.poll(async () => (await phone.yearSummary()).bars[0].lastYear).toBe(1500);
  const reads = () => google.apiCalls('values:batchGet').filter((r) => r.path.includes(old.id)).length;
  const before = reads();
  google.files.delete(old.id); // even gone from Drive, the kept numbers stay
  await phone.goTo('new');
  await phone.goTo('month');
  await phone.goOffline();
  await phone.goTo('new');
  await phone.goTo('month');
  const y = await phone.yearSummary();
  expect(y.bars.map((b) => b.lastYear)).toEqual([1500, 2500, 1900]);
  expect(y.text).not.toContain("Couldn't load last year.");
  expect(reads()).toBe(before);
});

test('after a day, last year’s file is read again', async ({ phone, google }) => {
  const old = lastYear(google);
  await phone.chooseLastYear('budget 2025');
  await phone.expectToast('Last year: budget 2025');
  await phone.goTo('month');
  await phone.showReport('Year');
  await expect.poll(async () => (await phone.yearSummary()).bars[0].lastYear).toBe(1500);
  old.addExpense({ date: '2025-01-28', amount: 100, category: 'храна' }); // a receipt added later
  await phone.goTo('new');
  await phone.goTo('month');
  expect((await phone.yearSummary()).bars[0].lastYear).toBe(1500); // the kept copy, the same day
  await phone.laterBy(25 * 60 * 60 * 1000);
  await phone.reload(); // the next morning: opening the app renews the sign-in on the first tap
  await phone.goTo('month');
  await phone.showReport('Year');
  await expect.poll(async () => (await phone.yearSummary()).bars[0].lastYear).toBe(1600);
});

test('tapping a month’s bar opens that month', async ({ phone }) => {
  await phone.goTo('month');
  await phone.showReport('Year');
  await phone.tapYearBar('February');
  expect(await phone.shownMonth()).toBe('February');
  expect(await phone.monthSummary()).toMatchObject({ spending: 2400, oneOff: 800 });
});

test('a file without the new Баланс layout, or this year’s own, is refused as last year', async ({ phone, google }) => {
  createBudget(google, 'budget 2024 (old)', { withoutTabs: ['Баланс'] });
  await phone.chooseLastYear('budget 2024 (old)');
  await phone.expectToast('That file isn\'t in the new format.');
  await phone.chooseLastYear('budget 2026 (new format)');
  await phone.expectToast('That\'s this year\'s file.');
  await expect(phone.screen()).toContainText('Last year: not chosen');
});

test('New year from the template makes the old file last year’s', async ({ phone, google, budget }) => {
  createBudget(google, 'budget template 2027');
  await phone.goTo('settings');
  await phone.screen().getByRole('button', { name: 'New year from template' }).click();
  await phone.pickInGooglePicker('budget template 2027');
  await phone.expectToast('Created and connected: budget 2027');
  await expect(phone.screen()).toContainText('Last year: ' + budget.title);
});

test('when last year’s file can’t be read, the year still shows, with a message', async ({ phone, google }) => {
  const old = lastYear(google);
  await phone.chooseLastYear('budget 2025');
  await phone.expectToast('Last year: budget 2025');
  google.files.delete(old.id); // removed from Drive
  await phone.goTo('month');
  await phone.showReport('Year');
  const y = await phone.yearSummary();
  expect(y.bars).toHaveLength(3);
  expect(y.text).toContain("Couldn't load last year.");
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

  test('the numbers survive reopening the app, also signed out', async ({ phone, google }) => {
    await phone.goTo('month');
    expect((await phone.monthSummary()).spending).toBe(900);
    await phone.laterBy(2 * 60 * 60 * 1000);
    await phone.reload();
    google.onNextSignIn('cancel'); // the first tap's renewal window is closed, so the app stays signed out
    await phone.goTo('month');
    expect((await phone.monthSummary()).spending).toBe(900);
    await expect(phone.reportNotes()).toHaveCount(0);
    await expect(phone.screen()).not.toContainText('Loading…');
  });
});

test('the demo shows the year with a sample last year', async ({ newPhone }) => {
  const phone = await newPhone({ demo: true });
  await phone.goTo('month');
  await phone.showReport('Year');
  // Last year's sample comes a moment after this year's numbers.
  await expect.poll(async () => (await phone.yearSummary()).bars.every((b) => b.lastYear > 0)).toBe(true);
  const y = await phone.yearSummary();
  expect(y.bars).toHaveLength(3);
  expect(y.compare).toMatch(/^Last year, same months: /);
});
