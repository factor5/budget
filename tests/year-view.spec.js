// Report → Year: a bar per month, the year's average, last year's same month (docs/specs/year-view.md).
// The phones' clock is 18 March 2026: January and February are finished, March is running.
const { test, expect } = require('./support/fixtures');
const { createBudget } = require('./support/budget');

const THIS_YEAR = (budget) => budget
  .setMonth(1, { income: 5000, spending: 1600 })
  .setMonth(2, { income: 5000, spending: 2400, oneOff: 800 })
  .setMonth(3, { income: 5000, spending: 900 });

function lastYear(google, title = 'budget 2025') {
  const b = createBudget(google, title);
  [1500, 2500, 1900, 1650, 1750, 1800, 2300, 1950, 1600, 1700, 1850, 2400].forEach((s, i) => b.setMonth(i + 1, { income: 5000, spending: s }));
  return b;
}

test('Year shows a bar per month so far, one-off on top, and the year’s spending', async ({ phone, budget }) => {
  THIS_YEAR(budget);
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

test('the average counts finished months only', async ({ phone, budget }) => {
  THIS_YEAR(budget);
  await phone.goTo('month');
  await phone.showReport('Year');
  // (1600 + 2400) / 2; March's 900 so far doesn't pull it down.
  expect((await phone.yearSummary()).average).toBe(2000);
});

test.describe('in January', () => {
  test.use({ now: '2026-01-20T10:00:00+02:00' });
  test('there is no average yet', async ({ phone, budget }) => {
    budget.setMonth(1, { income: 5000, spending: 700 });
    await phone.goTo('month');
    await phone.showReport('Year');
    const y = await phone.yearSummary();
    expect(y.average).toBe(null);
    expect(y.bars).toHaveLength(1);
  });
});

test('without last year’s file there are no marks, and a hint says where to pick it', async ({ phone, budget }) => {
  THIS_YEAR(budget);
  await phone.goTo('month');
  await phone.showReport('Year');
  const y = await phone.yearSummary();
  expect(y.bars.every((b) => b.lastYear === undefined)).toBe(true);
  expect(y.compare).toBe('');
  expect(y.text).toContain('To compare with last year, pick its file in Settings.');
});

test('with last year’s file: a mark per month and the same months compared', async ({ phone, budget, google }) => {
  THIS_YEAR(budget); lastYear(google);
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

test('spending more than last year shows the difference in percent', async ({ phone, budget, google }) => {
  budget.setMonth(1, { spending: 1650 }).setMonth(2, { spending: 2750 });
  lastYear(google);
  await phone.chooseLastYear('budget 2025');
  await phone.expectToast('Last year: budget 2025');
  await phone.goTo('month');
  await phone.showReport('Year');
  expect((await phone.yearSummary()).compare).toBe('Last year, same months: 4,000 € · +10%');
});

test('tapping a month’s bar opens that month', async ({ phone, budget }) => {
  THIS_YEAR(budget);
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

test('when last year’s file can’t be read, the year still shows, with a message', async ({ phone, budget, google }) => {
  THIS_YEAR(budget);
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

test.describe('kept numbers', () => {
  test('offline after loading once, Report shows the kept numbers with a note, and updates when back', async ({ phone, budget }) => {
    THIS_YEAR(budget);
    await phone.goTo('month');
    expect((await phone.monthSummary()).spending).toBe(900);
    budget.setMonth(3, { income: 5000, spending: 950 });
    await phone.goOffline();
    await phone.goTo('new');
    await phone.goTo('month');
    await expect(phone.reportNote()).toHaveText('No internet. Showing the numbers from today, 10:00.');
    expect((await phone.monthSummary()).spending).toBe(900);
    await phone.showReport('Year');
    expect((await phone.yearSummary()).total).toBe(4900);
    await phone.goOnline();
    await expect(phone.reportNote()).toHaveCount(0);
    expect((await phone.yearSummary()).total).toBe(4950);
  });

  test('kept numbers survive reopening the app; after the sign-in ran out the note says so', async ({ phone, budget, google }) => {
    THIS_YEAR(budget);
    await phone.goTo('month');
    expect((await phone.monthSummary()).spending).toBe(900);
    await phone.laterBy(2 * 60 * 60 * 1000);
    await phone.reload();
    google.onNextSignIn('cancel'); // the first tap's renewal window is closed, so the app stays signed out
    await phone.goTo('month');
    await expect(phone.reportNote()).toHaveText('Sign in to refresh. Showing the numbers from today, 10:00.');
    expect((await phone.monthSummary()).spending).toBe(900);
    await phone.tapStatus();
    await phone.waitUntilSynced();
    await phone.goTo('month');
    await expect(phone.reportNote()).toHaveCount(0);
  });

  test('offline with nothing kept: a clear message and Try again, never Loading', async ({ phone }) => {
    await phone.goOffline();
    await phone.goTo('month');
    await phone.showReport('Year');
    await expect(phone.screen()).toContainText("The year loads when you're online.");
    await expect(phone.screen()).not.toContainText('Loading…');
    await expect(phone.screen().getByRole('button', { name: 'Try again' })).toBeVisible();
  });
});

test('the demo shows the year with a sample last year', async ({ newPhone }) => {
  const phone = await newPhone({ demo: true });
  await phone.goTo('month');
  await phone.showReport('Year');
  const y = await phone.yearSummary();
  expect(y.bars).toHaveLength(3);
  expect(y.bars.every((b) => b.lastYear > 0)).toBe(true);
  expect(y.compare).toMatch(/^Last year, same months: /);
});
