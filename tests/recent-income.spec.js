// Recent's Income and Deposits sides: listing, filtering, and changing or deleting income and deposits
// (docs/specs/edit-income-deposits.md).
const { test, expect } = require('./support/fixtures');

test.use({
  budgetOptions: {
    expenses: [
      { date: '2026-03-17', amount: 20, category: 'вода' },
      { date: '2026-03-18', amount: 9, category: 'храна' },
    ],
    income: [
      { date: '2026-02-01', amount: 5000, source: 'заплата' },
      { date: '2026-02-20', amount: 800, source: 'бонуси', note: 'Q4' },
      { date: '2026-03-01', amount: 5100, source: 'заплата' },
      { date: '2026-03-01', amount: 150, source: 'други', note: 'наем гараж' },
    ],
    deposits: [
      { date: '2026-02-05', amount: 300, type: 'Злато', note: 'монета' },
      { date: '2026-03-05', amount: 500, type: 'Акции/Фондове' },
    ],
  },
});

test('Recent has Expenses, Income and Deposits, each with its own list, days and totals', async ({ phone }) => {
  await phone.goTo('recent');
  expect(await phone.recentSide()).toBe('Expenses');
  expect((await phone.recentEntries()).map((e) => e.category)).toEqual(['храна', 'вода']);

  await phone.showRecent('Income');
  expect(await phone.title()).toBe('Recent entries');
  expect(await phone.recentDays()).toEqual([
    { day: 'March 1', total: 5250 },
    { day: 'February 20', total: 800 },
    { day: 'February 1', total: 5000 },
  ]);
  expect((await phone.recentEntries()).map(({ category, amount, details }) => ({ category, amount, details }))).toEqual([
    { category: 'други', amount: 150, details: 'наем гараж' },
    { category: 'заплата', amount: 5100, details: 'No note' },
    { category: 'бонуси', amount: 800, details: 'Q4' },
    { category: 'заплата', amount: 5000, details: 'No note' },
  ]);
  // Income is green, with a plus.
  expect(await phone.recentAmounts()).toEqual(['+150.00 €', '+5,100.00 €', '+800.00 €', '+5,000.00 €']);

  await phone.showRecent('Deposits');
  expect((await phone.recentEntries()).map(({ category, details }) => ({ category, details }))).toEqual([
    { category: 'Акции/Фондове', details: 'No note' },
    { category: 'Злато', details: 'монета' },
  ]);
  expect(await phone.recentAmounts()).toEqual(['500.00 €', '300.00 €']);
  // One hint for every side.
  await expect(phone.screen()).toContainText('Tap an entry to change or delete it.');
  await expect(phone.screen()).not.toContainText('Only expenses are shown');
});

test('the subtitle follows the side: the month’s spending, income or deposits so far', async ({ phone }) => {
  await phone.goTo('recent');
  expect(await phone.subtitle()).toBe('March so far: 29 €');
  await phone.showRecent('Income');
  expect(await phone.subtitle()).toBe('March so far: 5,250 €');
  await phone.showRecent('Deposits');
  expect(await phone.subtitle()).toBe('March so far: 500 €');
  // New keeps showing the spending, whatever its mode.
  await phone.goTo('new');
  expect(await phone.subtitle()).toBe('March so far: 29 €');
  await phone.chooseKind('Income');
  expect(await phone.subtitle()).toBe('March so far: 29 €');
});

test('Recent remembers its side, also after closing the app', async ({ phone }) => {
  await phone.showRecent('Deposits');
  await phone.goTo('new');
  await phone.goTo('recent');
  expect(await phone.recentSide()).toBe('Deposits');
  await phone.reload();
  await phone.goTo('recent');
  expect(await phone.recentSide()).toBe('Deposits');
});

test('saving on New opens Recent on the kind just saved; only switching New’s mode does not', async ({ phone }) => {
  await phone.goTo('new');
  await phone.chooseKind('Deposit');
  await phone.goTo('recent');
  expect(await phone.recentSide()).toBe('Expenses');

  await phone.addIncome({ amount: 40, source: 'други' });
  await phone.goTo('recent');
  expect(await phone.recentSide()).toBe('Income');
  expect((await phone.recentEntries())[0]).toMatchObject({ category: 'други', amount: 40 });
});

test('Income filters by source; switching sides keeps the month and the search and clears the picker', async ({ phone }) => {
  await phone.showRecent('Income');
  // Sources used, in Категории's order.
  expect(await phone.recentPickerChoices()).toEqual(['All', 'заплата', 'бонуси', 'други']);
  await phone.filterRecent({ source: 'заплата' });
  expect((await phone.recentEntries()).map((e) => e.amount)).toEqual([5100, 5000]);
  expect(await phone.recentSummary()).toEqual({ count: 2, total: 10100 });

  await phone.filterRecent({ source: '', month: 'March' });
  await phone.searchBox().pressSequentially('гараж');
  expect((await phone.recentEntries()).map((e) => e.amount)).toEqual([150]);

  await phone.filterRecent({ source: 'други' });
  await phone.showRecent('Deposits');
  expect(await phone.recentSelectedMonth()).toBe('March');
  await expect(phone.searchBox()).toHaveValue('гараж');
  expect(await phone.recentPickerSelected()).toBe('All');
  expect(await phone.recentPickerChoices()).toEqual(['All', 'Акции/Фондове', 'Злато']);
});

test('search on Income and Deposits looks in the note', async ({ phone }) => {
  await phone.showRecent('Deposits');
  await expect(phone.searchBox()).toHaveAttribute('placeholder', 'Search notes');
  await phone.searchBox().pressSequentially('моне');
  expect((await phone.recentEntries()).map((e) => e.category)).toEqual(['Злато']);
});

test('an income entry is changed in its own row of Приходи', async ({ phone, budget }) => {
  await phone.showRecent('Income');
  await phone.openEntry({ category: 'бонуси' });
  expect(await phone.editEntryForm()).toEqual({ amount: '800.00', date: '2026-02-20', category: 'бонуси', car: null, oneOff: null, note: 'Q4' });
  expect(await phone.editChoices()).toEqual({ categories: [], cars: [], sources: ['заплата', 'бонуси', 'други'] });
  await phone.closeSheet();

  expect(await phone.editEntry({ category: 'бонуси' }, { amount: '850', date: '2026-02-21', source: 'други', note: 'Q4 бонус' })).toBe('Entry updated.');
  expect(budget.income()).toEqual([
    { date: '2026-02-01', amount: 5000, source: 'заплата', note: '' },
    { date: '2026-02-21', amount: 850, source: 'други', note: 'Q4 бонус' },
    { date: '2026-03-01', amount: 5100, source: 'заплата', note: '' },
    { date: '2026-03-01', amount: 150, source: 'други', note: 'наем гараж' },
  ]);
  await expect(phone.entryRow({ category: 'други', amount: 850 })).toBeVisible();
  // Nothing else moved.
  expect(budget.expenses()).toHaveLength(2);
  expect(budget.deposits()).toHaveLength(2);
});

test('a deposit is changed and deleted in Инвестиции', async ({ phone, budget }) => {
  await phone.showRecent('Deposits');
  expect(await phone.editEntry({ category: 'Злато' }, { amount: '320', type: 'Кеш' })).toBe('Entry updated.');
  expect(budget.deposits()[0]).toEqual({ date: '2026-02-05', amount: 320, type: 'Кеш', note: 'монета' });

  expect(await phone.deleteEntry({ category: 'Акции/Фондове' })).toBe('Entry deleted.');
  expect(budget.deposits()).toEqual([{ date: '2026-02-05', amount: 320, type: 'Кеш', note: 'монета' }]);
  await expect(phone.entryRow({ category: 'Акции/Фондове' })).toHaveCount(0);
  expect(budget.income()).toHaveLength(4);
});

test('a change shows in Report at once', async ({ phone }) => {
  await phone.showRecent('Income');
  await phone.editEntry({ category: 'заплата', amount: 5100 }, { amount: '5400' }, { waitUntilSent: false });
  await phone.goTo('month');
  expect((await phone.monthSummary()).income).toBe(5550);
});

test('moving income to last year asks first', async ({ phone, budget }) => {
  await phone.showRecent('Income');
  expect(await phone.moveEntryAnsweringOlderYear({ category: 'бонуси' }, '2025-12-20', 'save')).toBe('Entry updated.');
  await phone.waitUntilSynced();
  expect(budget.income()[1]).toMatchObject({ date: '2025-12-20', source: 'бонуси' });
});

test('a source no longer in Категории is kept when the entry is saved', async ({ phone, budget }) => {
  budget.addIncome({ date: '2026-03-10', amount: 70, source: 'стар източник' });
  await phone.refreshCategories();
  await phone.showRecent('Income');
  await phone.openEntry({ category: 'стар източник' });
  expect((await phone.editChoices()).sources).toEqual(['заплата', 'бонуси', 'други', 'стар източник']);
  await phone.closeSheet();
  await phone.editEntry({ category: 'стар източник' }, { note: 'проверено' });
  expect(budget.income().at(-1)).toEqual({ date: '2026-03-10', amount: 70, source: 'стар източник', note: 'проверено' });
});

test('in Bulgarian the switch, the picker and the search say so', async ({ phone }) => {
  await phone.setLanguage('Български');
  await phone.goTo('recent');
  const sw = phone.screen().getByRole('group', { name: 'Записи за показване' });
  await expect(sw.getByRole('button')).toHaveText(['Разходи', 'Приходи', 'Инвестиции']);
  await sw.getByRole('button', { name: 'Приходи' }).click();
  await expect(phone.screen().getByRole('combobox', { name: 'Източник' })).toBeVisible();
  await expect(phone.searchBox()).toHaveAttribute('placeholder', 'Търси в бележките');
  await sw.getByRole('button', { name: 'Инвестиции' }).click();
  await expect(phone.screen().getByRole('combobox', { name: 'Тип' })).toBeVisible();
});
