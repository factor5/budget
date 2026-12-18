// Demo mode (?demo=1): sample data to try the app, never calling the sheet's script.
const { test, expect } = require('./support/fixtures');

test('the demo works fully with sample data and never calls the sheet’s script', async ({ newPhone, google }) => {
  const phone = await newPhone({ demo: true });
  await expect(phone.statusBadge()).toHaveText('Demo');

  expect(await phone.addExpense({ amount: 12, category: 'храна', note: 'демо' })).toBe('saved');
  await phone.goTo('recent');
  await expect(phone.entryRow({ category: 'храна', amount: 12 })).toBeVisible();
  expect((await phone.recentEntries()).length).toBeGreaterThan(10);

  await phone.goTo('month');
  const month = await phone.monthSummary();
  expect(month.income).toBeGreaterThan(0);
  expect(month.groups.map((g) => g.group)).toContain('Food');

  await phone.addIncome({ amount: 100, source: 'бонуси' });
  await phone.addDeposit({ amount: 50, type: 'Злато' });

  expect(google.apiCalls()).toEqual([]);
});

test('entries in the demo can be changed and deleted', async ({ newPhone }) => {
  const phone = await newPhone({ demo: true });
  await phone.addExpense({ amount: 12.34, category: 'храна', note: 'за промяна' });
  expect(await phone.editEntry({ category: 'храна', amount: 12.34 }, { amount: '43.21' })).toBe('Entry updated.');
  await expect(phone.entryRow({ category: 'храна', amount: 43.21 })).toBeVisible();
  expect(await phone.deleteEntry({ category: 'храна', amount: 43.21 })).toBe('Entry deleted.');
  await expect(phone.entryRow({ category: 'храна', amount: 43.21 })).toHaveCount(0);
});

test('income and deposits in the demo can be changed and deleted', async ({ newPhone }) => {
  const phone = await newPhone({ demo: true });
  await phone.addIncome({ amount: 12.34, source: 'други', note: 'за промяна' });
  await phone.goTo('recent');
  expect(await phone.recentSide()).toBe('Income');
  expect(await phone.editEntry({ category: 'други', amount: 12.34 }, { amount: '43.21', source: 'подаръци' })).toBe('Entry updated.');
  await expect(phone.entryRow({ category: 'подаръци', amount: 43.21 })).toBeVisible();
  expect(await phone.deleteEntry({ category: 'подаръци', amount: 43.21 })).toBe('Entry deleted.');
  await expect(phone.entryRow({ category: 'подаръци', amount: 43.21 })).toHaveCount(0);
  await phone.addDeposit({ amount: 50, type: 'Кеш' });
  expect(await phone.deleteEntry({ category: 'Кеш', amount: 50 })).toBe('Entry deleted.');
});

test('the demo has no sheet settings, and Exit demo goes back to the real app untouched', async ({ newPhone }) => {
  const phone = await newPhone({ demo: true });
  await phone.addExpense({ amount: 12, category: 'храна' });
  await phone.goTo('settings');
  await expect(phone.screen().getByRole('button', { name: 'Change sheet' })).toHaveCount(0);
  await expect(phone.screen().getByRole('button', { name: 'Sign out of Google' })).toHaveCount(0);
  await phone.screen().getByRole('link', { name: 'Exit demo' }).click();
  await expect(phone.screen()).toContainText('Connect your sheet');
});

test('the demo keeps its entries apart from the real sheet', async ({ phone, newPhone, budget }) => {
  await phone.addExpense({ amount: 1, category: 'храна' });
  await phone.page.goto('/index.html?demo=1');
  await phone.addExpense({ amount: 999, category: 'храна' });
  await phone.page.goto('/index.html');
  await phone.waitUntilSynced();
  expect(budget.expenses().map((e) => e.amount)).toEqual([1]);
  expect(await phone.subtitle()).toBe('March so far: 1 €');
});

// docs/specs/one-file-all-years.md, "Demo": three years in one sample file, with a retired category.
test('the demo holds three years: search finds the oldest, and the retired category is only in the past', async ({ newPhone }) => {
  const phone = await newPhone({ demo: true });
  await phone.search('съединител');
  expect(await phone.recentDays()).toEqual([{ day: 'May 12 2024', total: 230 }]);
  await phone.clearSearch();
  expect(await phone.recentCategoryChoices()).toContain('ипотека');
  await phone.goTo('new');
  expect(Object.values(await phone.allCategories()).flat()).not.toContain('ипотека');
  await phone.fillEntry({ choice: 'гориво' });
  expect((await phone.carChoices()).map((c) => c.car)).toEqual(['ML', 'Тойота']);
});

// docs/specs/income-report.md, "Offline and other phones": the demo's income has several sources over two years.
test('the demo shows income by source on Month and Year, with a missing salary', async ({ newPhone }) => {
  const phone = await newPhone({ demo: true });
  await phone.goTo('month');
  await expect.poll(async () => ((await phone.incomeBySource()) || []).length).toBeGreaterThan(1);
  await phone.pickMonth('February');
  expect((await phone.incomeBySource()).find((r) => r.source === 'Деси заплата')).toMatchObject({ amount: 0 });
  await phone.showReport('Year');
  await phone.showYearChart('Income');
  const y = await phone.yearIncome();
  expect(y.bars.every((b) => b.lastYear > 0)).toBe(true);
  expect(y.sources.length).toBeGreaterThan(1);
  expect(y.sources.filter((s) => s.lastYear > 0).length).toBeGreaterThan(1);
});
