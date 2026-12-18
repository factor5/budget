// Without internet: entries wait on the phone and are sent later, in order, without being lost or sent twice.
const { test, expect } = require('./support/fixtures');

test('an entry saved offline waits on the phone and is sent when back online', async ({ phone, budget }) => {
  await phone.goOffline();
  await expect(phone.statusBadge()).toHaveText('Offline');

  expect(await phone.addExpense({ amount: 12, category: 'храна' })).toBe('kept');
  await phone.expectToast("Kept on the phone: 12.00 € · храна. It'll be sent when you're online.");
  await expect(phone.statusBadge()).toHaveText('1 waiting');
  expect(budget.expenses()).toEqual([]);

  await phone.goOnline();
  await phone.waitUntilSynced();
  expect(budget.expenses()).toEqual([expect.objectContaining({ amount: 12, category: 'храна' })]);
});

test('waiting entries are listed on Recent, and cannot be edited yet', async ({ phone }) => {
  await phone.goOffline();
  await phone.addExpense({ amount: 12, category: 'храна', note: 'пазар' });
  await phone.addExpense({ amount: 5, category: 'вода' });
  await phone.goTo('recent');
  await expect(phone.screen()).toContainText('2 entries waiting to be sent');
  expect((await phone.recentEntries()).map(({ category, details, waiting }) => ({ category, details, waiting }))).toEqual([
    { category: 'храна', details: 'пазар · waiting for connection', waiting: true },
    { category: 'вода', details: 'waiting for connection', waiting: true },
  ]);
});

test('several entries are sent in the order they were made, income and deposits included', async ({ phone, budget }) => {
  await phone.goOffline();
  await phone.addExpense({ amount: 1, category: 'храна' });
  await phone.addIncome({ amount: 2, source: 'бонуси' });
  await phone.addExpense({ amount: 3, category: 'ток' });
  await phone.addDeposit({ amount: 4, type: 'Кеш' });
  await expect(phone.statusBadge()).toHaveText('4 waiting');

  await phone.goOnline();
  await phone.waitUntilSynced();
  expect(budget.expenses().map((e) => e.amount)).toEqual([1, 3]);
  expect(budget.income().map((e) => e.amount)).toEqual([2]);
  expect(budget.deposits().map((e) => e.amount)).toEqual([4]);
});

test('waiting entries count in the month total in the header', async ({ phone }) => {
  await phone.goOffline();
  await phone.addExpense({ amount: 30, category: 'храна' });
  expect(await phone.subtitle()).toBe('March so far: 30 €');
});

test('if the script fails, the entry waits; tapping the badge sends it', async ({ phone, google, budget }) => {
  google.failNextRequest('The service is currently unavailable.');
  expect(await phone.addExpense({ amount: 12, category: 'храна' })).toBe('saved'); // confirmed at once, sent behind
  await expect(phone.statusBadge()).toHaveText('1 waiting');
  expect(budget.expenses()).toEqual([]);

  await phone.dismissToast();
  await phone.tapStatus();
  await phone.expectToast('Sent: 1');
  await phone.waitUntilSynced();
  expect(budget.expenses()).toHaveLength(1);
});

test('the Send button on Recent sends waiting entries', async ({ phone, google, budget }) => {
  google.failNextRequest();
  await phone.addExpense({ amount: 12, category: 'храна' });
  await phone.goTo('recent');
  await phone.screen().getByRole('button', { name: 'Send' }).click();
  await phone.waitUntilSynced();
  expect(budget.expenses()).toHaveLength(1);
  await expect(phone.screen()).not.toContainText('waiting to be sent');
});

test('waiting entries survive closing the app, and go out the next time it opens', async ({ phone, google, budget }) => {
  google.failNextRequest();
  await phone.addExpense({ amount: 12, category: 'храна' });
  await phone.reload();
  await phone.waitUntilSynced();
  expect(budget.expenses()).toEqual([expect.objectContaining({ amount: 12, category: 'храна' })]);
});

test('an entry is never sent twice', async ({ phone, budget }) => {
  await phone.goOffline();
  await phone.addExpense({ amount: 12, category: 'храна' });
  await phone.goOnline();
  await phone.waitUntilSynced();
  await phone.comeBackToApp();
  await phone.reload();
  await phone.waitUntilSynced();
  expect(budget.expenses()).toHaveLength(1);
});

test('an entry whose answer was lost on the way back is not written twice', async ({ phone, google, budget }) => {
  google.loseNextAnswer(); // it reaches the sheet, but the phone hears nothing
  await phone.addExpense({ amount: 12, category: 'храна' });
  await expect(phone.statusBadge()).toHaveText('1 waiting');
  expect(budget.expenses()).toHaveLength(1);
  await phone.tapStatus();
  await phone.waitUntilSynced();
  expect(budget.expenses()).toHaveLength(1);
  expect(google.apiCalls('script append')).toHaveLength(2); // sent again with the same id; the script remembered it
});

test('edits and deletes made offline wait in the same queue, in order, and go out once online', async ({ phone, budget }) => {
  budget.addExpense({ date: '2026-03-10', amount: 40, category: 'храна' }).addExpense({ date: '2026-03-12', amount: 7, category: 'вода' });
  await phone.refreshCategories();
  await phone.goOffline();
  await phone.addExpense({ amount: 3, category: 'ток' });
  expect(await phone.editEntry({ category: 'храна' }, { amount: '41' })).toBe('Entry updated.');
  expect(await phone.deleteEntry({ category: 'вода' })).toBe('Entry deleted.');
  await expect(phone.statusBadge()).toHaveText('3 waiting');
  await phone.goTo('recent');
  expect((await phone.recentEntries()).map(({ category, amount, waiting }) => ({ category, amount, waiting }))).toEqual([
    { category: 'ток', amount: 3, waiting: true },
    { category: 'храна', amount: 41, waiting: false },
  ]);
  expect(budget.expenses().map((e) => e.amount)).toEqual([40, 7]);

  await phone.goOnline();
  await phone.waitUntilSynced();
  expect(budget.expenses().map((e) => [e.category, e.amount])).toEqual([['храна', 41], ['ток', 3]]);
});

test('waiting income is listed on Recent’s Income side and cannot be edited yet; an income edit made offline goes out later', async ({ phone, budget }) => {
  budget.addIncome({ date: '2026-03-01', amount: 5000, source: 'заплата' });
  await phone.refreshCategories();
  await phone.goOffline();
  await phone.addIncome({ amount: 200, source: 'други', note: 'връщане' });
  await phone.goTo('recent');
  expect((await phone.recentEntries()).map(({ category, details, waiting }) => ({ category, details, waiting }))).toEqual([
    { category: 'други', details: 'връщане · waiting for connection', waiting: true },
    { category: 'заплата', details: 'No note', waiting: false },
  ]);
  expect(await phone.editEntry({ category: 'заплата' }, { amount: '5050' })).toBe('Entry updated.');
  await expect(phone.statusBadge()).toHaveText('2 waiting');
  await expect(phone.entryRow({ category: 'заплата', amount: 5050 })).toBeVisible();
  expect(await phone.subtitle()).toBe('March so far: 5,250 €');
  expect(budget.income().map((e) => e.amount)).toEqual([5000]);

  await phone.goOnline();
  await phone.waitUntilSynced();
  expect(budget.income().map((e) => [e.source, e.amount])).toEqual([['заплата', 5050], ['други', 200]]);
});
