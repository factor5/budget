// Report → Month: the month's statement and spending by group, calculated on the phone from the entries
// (docs/specs/report-from-entries.md). The phones' clock is 18 March 2026: January and February are finished.
const { test, expect } = require('./support/fixtures');
const { createBudget } = require('./support/budget');

const MARCH = {
  income: [
    { date: '2026-01-05', amount: 4000, source: 'заплата' },
    { date: '2026-02-05', amount: 5000, source: 'заплата' },
    { date: '2026-03-05', amount: 5407, source: 'заплата' },
  ],
  expenses: [
    { date: '2026-01-10', amount: 400, category: 'храна' },
    { date: '2026-01-20', amount: 500, category: 'ток' },
    { date: '2026-02-10', amount: 420, category: 'храна' },
    { date: '2026-02-12', amount: 700, category: 'ток' },
    { date: '2026-02-20', amount: 500, category: 'гориво', car: 'ML' },
    { date: '2026-03-02', amount: 200, category: 'храна' },
    { date: '2026-03-05', amount: 1420, category: 'битови', oneOff: true, note: 'врати' },
    { date: '2026-03-08', amount: 230, category: 'ток' },
    { date: '2026-03-10', amount: 180, category: 'храна' },
    { date: '2026-03-12', amount: 273, category: 'гориво', car: 'Тойота' },
  ],
  deposits: [{ date: '2026-03-15', amount: 300, type: 'Злато' }],
};

/** Opens Report → Month and waits until it shows what the sheet holds (Report reads the sheet when it opens). */
async function monthOnceRead(phone, expected) {
  await phone.goTo('month');
  await expect.poll(async () => phone.monthSummary()).toMatchObject(expected);
  return phone.monthSummary();
}

test.describe('with a filled sheet', () => {
  test.use({ budgetOptions: MARCH });

  test('shows this month’s statement calculated from the entries', async ({ phone }) => {
    await phone.goTo('month');
    expect(await phone.title()).toBe('Report 2026');
    expect(await phone.shownMonth()).toBe('March');
    expect(await phone.monthPeriod()).toBe('to date');
    expect(await phone.monthSummary()).toEqual({
      income: 5407, spending: 2303, regular: 883, oneOff: 1420, left: 3104,
      footnote: '57% of income · invested 300 €',
      // Every group in Категории; the average is that of January and February.
      groups: [
        { group: 'Home', amount: 1650, average: 600 },
        { group: 'Food', amount: 380, average: 410 },
        { group: 'Cars', amount: 273, average: 250 },
        { group: 'Family', amount: 0, average: 0 },
        { group: 'Health', amount: 0, average: 0 },
        { group: 'Leisure', amount: 0, average: 0 },
        { group: 'Other', amount: 0, average: 0 },
      ],
    });
    await expect(phone.screen()).toContainText('Calculated from the entries in the sheet and those waiting on the phone.');
    // The sheet's Баланс agrees: no note.
    await expect(phone.reportNotes()).toHaveCount(0);
  });

  test('the month menu lists January to this month; earlier months show the whole month', async ({ phone, google }) => {
    await phone.goTo('month');
    expect(await phone.monthChoices()).toEqual(['January', 'February', 'March']);
    await expect(phone.screen().getByRole('button', { name: /^(Previous|Next) month$/ })).toHaveCount(0); // no arrows
    await expect.poll(() => google.apiCalls('script loadAll').length).toBeGreaterThan(0);
    const reads = google.apiCalls('script load').length;
    await phone.pickMonth('February');
    expect(await phone.title()).toBe('Report 2026');
    expect(await phone.monthPeriod()).toBe('whole month');
    expect(await phone.monthSummary()).toMatchObject({ income: 5000, spending: 1620, oneOff: 0, left: 3380 });
    await phone.pickMonth('January');
    expect(await phone.monthSummary()).toMatchObject({ income: 4000, spending: 900, left: 3100 });
    // Changing month asks the sheet nothing.
    expect(google.apiCalls('script load').length).toBe(reads);
  });

  test('a saved entry counts at once, also while it waits offline', async ({ phone }) => {
    await phone.goTo('month');
    expect((await phone.monthSummary()).spending).toBe(2303);
    await phone.goOffline();
    await phone.addExpense({ amount: 40, category: 'храна' });
    await phone.addIncome({ amount: 100, source: 'бонуси' });
    await phone.addDeposit({ amount: 50, type: 'Злато' });
    await phone.goTo('month');
    const m = await phone.monthSummary();
    expect(m).toMatchObject({ income: 5507, spending: 2343, left: 3164, footnote: '57% of income · invested 350 €' });
    expect(m.groups.find((g) => g.group === 'Food').amount).toBe(420);
    await expect(phone.screen()).not.toContainText('No internet');
  });

  test('an entry from another phone shows once Report reads the sheet again', async ({ phone, budget }) => {
    await phone.goTo('month');
    expect((await phone.monthSummary()).spending).toBe(2303);
    budget.addExpense({ date: '2026-03-17', amount: 97, category: 'лекарства' });
    await phone.goTo('new');
    const m = await monthOnceRead(phone, { spending: 2400 });
    expect(m.groups.find((g) => g.group === 'Health')).toEqual({ group: 'Health', amount: 97, average: 0 });
  });

  test('when the sheet’s Баланс differs, a quiet note says where', async ({ phone, budget }) => {
    budget.setMonth(3, { income: 5407, spending: 2363, oneOff: 1420, invested: 300 });
    await phone.goTo('month');
    await expect(phone.reportNotes()).toHaveText(["The sheet's Баланс differs for March: 2,363 € there, 2,303 € here."]);
    // The app's own numbers stay.
    expect((await phone.monthSummary()).spending).toBe(2303);
  });

  test('Refresh in Settings checks Баланс again, so a fixed sheet clears the note', async ({ phone, budget }) => {
    budget.setMonth(3, { income: 5407, spending: 2363, oneOff: 1420, invested: 300 });
    await phone.goTo('month');
    await expect(phone.reportNotes()).toHaveCount(1);
    budget.setMonth(3, { income: 5407, spending: 2303, oneOff: 1420, invested: 300 }); // fixed in the sheet
    await phone.refreshCategories();
    await phone.goOffline(); // no fresh read from Report itself
    await phone.goTo('month');
    await expect(phone.reportNotes()).toHaveCount(0);
  });

  test('an entry still waiting on the phone doesn’t make Баланс look different', async ({ phone, google }) => {
    await phone.goOffline();
    await phone.addExpense({ amount: 40, category: 'храна' });
    await phone.goTo('month');
    google.failNextRequest('Service unavailable'); // sending the waiting entry fails; it keeps waiting
    const reads = google.apiCalls('script loadAll').length;
    await phone.goOnline();
    await expect.poll(() => google.apiCalls('script loadAll').length).toBeGreaterThan(reads);
    await expect(phone.statusBadge()).toHaveText('1 waiting');
    expect((await phone.monthSummary()).spending).toBe(2343);
    await expect(phone.reportNotes()).toHaveCount(0);
  });

  test('an error in the sheet’s script doesn’t hide the month: the numbers show, with the error and Try again', async ({ phone, google, budget }) => {
    google.failAllRequests('Internal error encountered.');
    await phone.goTo('month');
    await expect(phone.reportError()).toContainText('Internal error encountered.');
    expect((await phone.monthSummary()).spending).toBe(2303);
    // It stays until the person tries again, and then the sheet is read.
    await phone.goTo('new');
    await phone.goTo('month');
    await expect(phone.reportError()).toContainText('Internal error encountered.');
    google.stopFailing();
    budget.addExpense({ date: '2026-03-17', amount: 97, category: 'лекарства' });
    await phone.reportError().getByRole('button', { name: 'Try again' }).click();
    await expect(phone.reportError()).toHaveCount(0);
    await expect.poll(async () => (await phone.monthSummary()).spending).toBe(2400);
  });

  test('undoing a sent income or deposit takes it out of the month', async ({ phone }) => {
    await phone.addIncome({ amount: 100, source: 'бонуси' });
    await phone.waitUntilSynced();
    await phone.undo();
    await phone.addDeposit({ amount: 50, type: 'Злато' });
    await phone.waitUntilSynced();
    await phone.undo();
    await phone.goOffline(); // what the phone keeps, without a fresh read
    await phone.goTo('month');
    expect(await phone.monthSummary()).toMatchObject({ income: 5407, footnote: '57% of income · invested 300 €' });
  });

  test('an income sent while Month is reading the sheet still counts', async ({ phone }) => {
    await phone.goOffline();
    await phone.addIncome({ amount: 100, source: 'бонуси' });
    await phone.goTo('month');
    await phone.goOnline(); // sending and reading start together
    await phone.waitUntilSynced();
    await expect.poll(async () => (await phone.monthSummary()).income).toBe(5507);
  });

  test('when the script doesn’t answer, Month shows the phone’s numbers straight away', async ({ phone, google }) => {
    google.stopAnswering();
    await phone.goTo('month');
    expect((await phone.monthSummary()).spending).toBe(2303);
    await expect(phone.screen()).not.toContainText('Loading…');
    google.answerAgain();
  });
});

test('a month that spent more than it earned shows a negative balance', async ({ phone, budget }) => {
  budget.addIncome({ date: '2026-03-01', amount: 1000, source: 'заплата' }).addExpense({ date: '2026-03-02', amount: 1500, category: 'почивки' });
  expect(await monthOnceRead(phone, { spending: 1500 })).toMatchObject({ left: -500, footnote: '-50% of income' });
});

test('without income there is no percentage', async ({ phone, budget }) => {
  budget.addExpense({ date: '2026-03-02', amount: 200, category: 'храна' });
  expect((await monthOnceRead(phone, { spending: 200 })).footnote).toBe('');
});

test('an expense with an unknown or empty category still counts, under Unknown category, with a note', async ({ phone, budget }) => {
  budget.addExpense({ date: '2026-03-02', amount: 100, category: 'храна' })
    .addExpense({ date: '2026-03-03', amount: 40, category: 'паркинг' })
    .addExpense({ date: '2026-03-04', amount: 10, category: '' });
  const m = await monthOnceRead(phone, { spending: 150 });
  expect(m.left).toBe(-150);
  expect(m.groups.slice(0, 2)).toEqual([{ group: 'Food', amount: 100, average: 0 }, { group: 'Unknown category', amount: 50, average: 0 }]);
  // The sheet's Баланс leaves the unknown category out, so the self-check notices too.
  await expect(phone.reportNotes()).toHaveText([
    '2 entries with an unknown category.',
    "The sheet's Баланс differs for March: 100 € there, 150 € here.",
  ]);
});

test.describe('with more than 7 groups', () => {
  const categories = { 'Храна': ['храна'], 'Дом': ['ток'], 'Коли': ['гориво'], 'Семейство': ['училище'], 'Здраве': ['лекарства'],
    'Свободно време': ['спорт'], 'Други': ['други'], 'Животни': ['ветеринар'], 'Подаръци': ['подаръци'] };
  test.use({ budgetOptions: { categories, expenses: [{ date: '2026-03-02', amount: 60, category: 'ветеринар' }, { date: '2026-03-03', amount: 30, category: 'подаръци' }] } });

  test('every group appears', async ({ phone }) => {
    await phone.goTo('month');
    const groups = (await phone.monthSummary()).groups.map((g) => g.group);
    expect(groups).toEqual(['Животни', 'Подаръци', 'Food', 'Home', 'Cars', 'Family', 'Health', 'Leisure', 'Other']);
  });
});

test.describe('in January', () => {
  test.use({ now: '2026-01-20T10:00:00+02:00', budgetOptions: { expenses: [{ date: '2026-01-10', amount: 120, category: 'храна' }] } });

  test('no month is finished, so there is no average yet', async ({ phone }) => {
    await phone.goTo('month');
    const m = await phone.monthSummary();
    expect(m.groups[0]).toEqual({ group: 'Food', amount: 120, average: null });
    await expect(phone.screen()).not.toContainText('monthly average');
  });
});

// docs/specs/one-file-all-years.md, "Self-check against Баланс": whichever year Баланс!B1 shows is compared.
test('the self-check compares the year Баланс!B1 shows, and names it', async ({ phone, budget }) => {
  budget.addExpense({ date: '2025-03-10', amount: 1200, category: 'храна' }).addExpense({ date: '2026-03-02', amount: 200, category: 'храна' })
    .showYear(2025).setMonth(3, { spending: 1000 });
  await phone.goTo('month');
  await expect(phone.reportNotes()).toHaveText(["The sheet's Баланс differs for March 2025: 1,000 € there, 1,200 € here."]);
  expect((await phone.monthSummary()).spending).toBe(200); // Month still shows this year
});

test.describe('in January, with Баланс!B1 still on last year', () => {
  test.use({ now: '2026-01-20T10:00:00+02:00' });

  test('there is no note', async ({ phone, budget }) => {
    budget.addExpense({ date: '2025-12-10', amount: 300, category: 'храна' }).addExpense({ date: '2026-01-05', amount: 40, category: 'храна' }).showYear(2025);
    await monthOnceRead(phone, { spending: 40 });
    await expect(phone.reportNotes()).toHaveCount(0);
  });
});

test('a lasting error in the script does not make the app ask it over and over', async ({ phone, google }) => {
  google.failAllRequests('Internal error encountered.');
  const before = google.apiCalls().length;
  await phone.goTo('month');
  await expect(phone.reportError()).toContainText('Internal error encountered.');
  await phone.page.waitForTimeout(2000);
  expect(google.apiCalls().length - before).toBeLessThan(5);
});

test('after connecting to another sheet’s script, Month never shows the old sheet’s numbers, even when the new one can’t be read', async ({ phone, budget, google }) => {
  budget.addExpense({ date: '2026-03-02', amount: 200, category: 'храна' });
  await monthOnceRead(phone, { spending: 200 });
  const other = createBudget(google, 'budget 2026 – вила', { expenses: [{ date: '2026-03-05', amount: 70, category: 'ток' }] });
  const script = google.script(other);
  const key = script.addPhone('phone 1');
  await phone.disconnect();
  google.failReadsOf(other, 'Internal error encountered.');
  expect(await phone.tryConnect(script.url, key)).toBe('Connected to “budget 2026 – вила”.');
  await phone.goTo('month');
  await expect(phone.screen()).toContainText('Internal error encountered.');
  await expect(phone.screen().getByRole('region', { name: 'Month summary' })).toHaveCount(0);
});

test('an expense dated in another year counts in that year, not in this year’s month', async ({ phone, budget }) => {
  budget.addExpense({ date: '2026-03-02', amount: 200, category: 'храна' }).addExpense({ date: '2025-03-30', amount: 50, category: 'храна' });
  await monthOnceRead(phone, { spending: 200 });
  await expect(phone.reportNotes()).toHaveCount(0);
});

// Income by source (docs/specs/income-report.md): under Spending by group, one row per source with its average.
test.describe('income by source', () => {
  test.use({ budgetOptions: {
    income: [
      { date: '2026-01-05', amount: 4000, source: 'заплата' },
      { date: '2026-01-06', amount: 3000, source: 'Деси заплата' },
      { date: '2026-02-05', amount: 5000, source: 'заплата' },
      { date: '2026-02-06', amount: 3000, source: 'Деси заплата' },
      { date: '2026-02-20', amount: 600, source: 'бонуси' },
      { date: '2025-12-20', amount: 200, source: 'подаръци' }, // last year: not this year's average
      { date: '2026-03-05', amount: 5407, source: 'заплата' },
      { date: '2026-03-10', amount: 120, source: '' },
      { date: '2026-03-11', amount: 80, source: 'наем гараж' }, // not in Категории's list
    ],
  } });

  test('lists each source largest first, with its average; a missing salary stays at 0, a source with nothing all year is hidden', async ({ phone }) => {
    await phone.goTo('month');
    expect(await phone.incomeBySource()).toEqual([
      { source: 'заплата', amount: 5407, average: 4500 },
      { source: 'No source', amount: 120, average: 0 },
      { source: 'наем гараж', amount: 80, average: 0 },
      { source: 'Деси заплата', amount: 0, average: 3000 },
      { source: 'бонуси', amount: 0, average: 300 },
    ]);
    await phone.pickMonth('February');
    expect((await phone.incomeBySource()).map((r) => r.source)).toEqual(['заплата', 'Деси заплата', 'бонуси']);
  });

  test('income still waiting on the phone counts under its source', async ({ phone }) => {
    await phone.goTo('month');
    await phone.goOffline();
    await phone.addIncome({ amount: 250, source: 'бонуси' });
    await phone.goTo('month');
    expect((await phone.incomeBySource()).find((r) => r.source === 'бонуси')).toEqual({ source: 'бонуси', amount: 250, average: 300 });
  });
});

test('without any income this year the card is left out', async ({ phone, budget }) => {
  budget.addExpense({ date: '2026-03-02', amount: 50, category: 'храна' });
  await phone.refreshCategories();
  await phone.goTo('month');
  await expect.poll(async () => (await phone.monthSummary()).spending).toBe(50);
  expect(await phone.incomeBySource()).toBe(null);
});
