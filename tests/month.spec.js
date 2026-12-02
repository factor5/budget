// Report → Month: the month's statement and spending by group, as the Баланс tab works them out.
const { test, expect } = require('./support/fixtures');

const MARCH = {
  income: 5407, spending: 3460, oneOff: 1420, invested: 300,
  groups: { 'Храна': { amount: 380, average: 410 }, 'Дом': { amount: 1650, average: 600 }, 'Коли': { amount: 273, average: 250 } },
};

test('shows this month’s statement from the Баланс tab', async ({ phone, budget }) => {
  budget.setMonth(3, MARCH);
  await phone.goTo('month');
  expect(await phone.title()).toBe('Report 2026');
  expect(await phone.shownMonth()).toBe('March');
  expect(await phone.monthPeriod()).toBe('to date');
  expect(await phone.monthSummary()).toEqual({
    income: 5407, spending: 3460, regular: 2040, oneOff: 1420, left: 1947,
    footnote: '36% of income · invested 300 €',
    groups: [
      { group: 'Home', amount: 1650, average: 600 },
      { group: 'Food', amount: 380, average: 410 },
      { group: 'Cars', amount: 273, average: 250 },
    ],
  });
});

test('the month menu lists January to this month; earlier months show the whole month', async ({ phone, budget, google }) => {
  budget.setMonth(1, { income: 4000, spending: 3000 }).setMonth(2, { income: 5000, spending: 4500 }).setMonth(3, MARCH);
  await phone.goTo('month');
  expect(await phone.monthChoices()).toEqual(['January', 'February', 'March']);
  await expect(phone.screen().getByRole('button', { name: /^(Previous|Next) month$/ })).toHaveCount(0); // no arrows
  const reads = google.apiCalls('values:batchGet').length;
  await phone.pickMonth('February');
  expect(await phone.title()).toBe('Report 2026');
  expect(await phone.monthPeriod()).toBe('whole month');
  expect(await phone.monthSummary()).toMatchObject({ income: 5000, spending: 4500, left: 500 });
  await phone.pickMonth('January');
  expect(await phone.monthSummary()).toMatchObject({ income: 4000, left: 1000 });
  // The whole year comes in one read: changing month asks Google nothing.
  expect(google.apiCalls('values:batchGet').length).toBe(reads);
});

test('a month that spent more than it earned shows a negative balance', async ({ phone, budget }) => {
  budget.setMonth(3, { income: 1000, spending: 1500 });
  await phone.goTo('month');
  expect(await phone.monthSummary()).toMatchObject({ left: -500, footnote: '-50% of income' });
});

test('without income there is no percentage', async ({ phone, budget }) => {
  budget.setMonth(3, { income: 0, spending: 200 });
  await phone.goTo('month');
  expect((await phone.monthSummary()).footnote).toBe('');
});

test('after saving an entry the month is read again', async ({ phone, budget }) => {
  budget.setMonth(3, MARCH);
  await phone.goTo('month');
  expect((await phone.monthSummary()).spending).toBe(3460);
  // The sheet's formulas update when the entry arrives.
  budget.setMonth(3, { ...MARCH, spending: 3500 });
  await phone.addExpense({ amount: 40, category: 'храна' });
  await phone.goTo('month');
  // The kept numbers show at once and are replaced when the new read arrives.
  await expect.poll(async () => (await phone.monthSummary()).spending).toBe(3500);
});

test('the month needs internet the first time', async ({ phone, budget }) => {
  budget.setMonth(3, MARCH);
  await phone.goOffline();
  await phone.goTo('month');
  await expect(phone.screen()).toContainText('The month needs internet to load.');
  await phone.goOnline();
  expect((await phone.monthSummary()).income).toBe(5407);
});

test('an error from Google is shown in place of the month', async ({ phone, google }) => {
  google.failAllRequests(500, 'Internal error encountered.');
  await phone.goTo('month');
  await expect(phone.screen()).toContainText('Internal error encountered.');
});

test('after an error the month waits; Try again asks Google once more', async ({ phone, google, budget }) => {
  budget.setMonth(3, MARCH);
  google.failAllRequests(500, 'Internal error encountered.');
  await phone.goTo('month');
  await expect(phone.screen()).toContainText('Internal error encountered.');
  google.stopFailing();
  await phone.screen().getByRole('button', { name: 'Try again' }).click();
  expect((await phone.monthSummary()).income).toBe(5407);
});

test('after an error, going to another month tries again', async ({ phone, google, budget }) => {
  budget.setMonth(2, { income: 5000, spending: 4500 });
  google.failNextRequest(500, 'Internal error encountered.');
  await phone.goTo('month');
  await expect(phone.screen()).toContainText('Internal error encountered.');
  await phone.pickMonth('February');
  expect((await phone.monthSummary()).income).toBe(5000);
});

test('a lasting Google error does not make the app ask Google over and over', async ({ phone, google }) => {
  google.failAllRequests(500, 'Internal error encountered.');
  const before = google.apiCalls().length;
  await phone.goTo('month');
  await expect(phone.screen()).toContainText('Internal error encountered.');
  await phone.page.waitForTimeout(2000);
  expect(google.apiCalls().length - before).toBeLessThan(5);
});

test('when the one-hour sign-in has run out, Month asks to sign in instead of loading forever', async ({ phone, budget }) => {
  budget.setMonth(3, MARCH);
  await phone.laterBy(61 * 60 * 1000);
  await phone.goTo('month');
  await expect(phone.screen()).toContainText('Tap "Sign in" at the top right.');
  await expect(phone.screen()).not.toContainText('Loading…');
  await phone.tapStatus();
  await phone.waitUntilSynced();
  await phone.goTo('month');
  expect((await phone.monthSummary()).income).toBe(5407);
});

test('when Google doesn’t answer, Month stops loading, says so, and loads on Try again', async ({ phone, budget, google }) => {
  budget.setMonth(3, MARCH);
  google.stopAnswering();
  await phone.goTo('month');
  await expect(phone.screen()).toContainText('Loading…');
  // Reads give up after 15 seconds on the phone's real timer.
  await expect(phone.screen()).toContainText('The month needs internet to load.', { timeout: 25000 });
  google.answerAgain();
  await phone.screen().getByRole('button', { name: 'Try again' }).click();
  expect((await phone.monthSummary()).income).toBe(5407);
});
