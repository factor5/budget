// Settings: following the sheet's lists, language, theme, switching sheets, a new year, signing out, installing.
const { test, expect } = require('./support/fixtures');
const fs = require('fs');
const path = require('path');
const { createBudget } = require('./support/budget');
const { version } = require('../tools/sw-version');

test.describe('lists from the Категории tab', () => {
  test('Refresh picks up categories added or removed in the sheet', async ({ phone, budget }) => {
    await phone.goTo('settings');
    await expect(phone.screen()).toContainText('12 from the Категории tab');
    budget.setLists({ categories: { 'Храна': ['храна', 'ресторант'], 'Дом': ['ток'] } });
    await phone.refreshCategories();
    await expect(phone.screen()).toContainText('3 from the Категории tab');
    await phone.goTo('new');
    expect(await phone.quickCategories()).toEqual(['храна', 'ресторант', 'ток']);
  });

  test('cars, income sources and deposit types follow the sheet too', async ({ phone, budget }) => {
    budget.setLists({ cars: ['Тойота', 'Ford'], incomeSources: ['заплата', 'наем'], investTypes: ['Земя'] });
    await phone.refreshCategories();
    await phone.fillEntry({ choice: 'гориво' });
    expect((await phone.carChoices()).map((c) => c.car)).toEqual(['Тойота', 'Ford']);
    await phone.fillEntry({ kind: 'Income' });
    expect(await phone.quickCategories()).toEqual(['заплата', 'наем']);
    await phone.fillEntry({ kind: 'Deposit' });
    expect(await phone.quickCategories()).toEqual(['Земя']);
  });

  test('a category used in the past but removed from the sheet still shows on Recent', async ({ phone, budget }) => {
    budget.addExpense({ date: '2026-03-01', amount: 10, category: 'стара категория' });
    await phone.refreshCategories();
    await phone.goTo('recent');
    expect(await phone.recentCategoryChoices()).toEqual(['All', 'стара категория']);
  });
});

// docs/specs/one-file-all-years.md, "Retired categories and cars": marked "не" in Категории.
test.describe('retired categories and cars', () => {
  test.use({ budgetOptions: {
    categories: { 'Храна': ['храна'], 'Дом': ['ток', 'ипотека'], 'Коли': ['гориво'] }, retired: ['ипотека'],
    cars: ['ML'], retiredCars: ['А4'],
    expenses: [
      { date: '2025-12-20', amount: 400, category: 'ипотека' },
      { date: '2025-12-21', amount: 400, category: 'ипотека' },
      { date: '2025-12-22', amount: 50, category: 'гориво', car: 'А4' },
      { date: '2026-03-02', amount: 20, category: 'храна' },
    ],
  } });

  test('are not offered on New, not even as a frequent choice', async ({ phone }) => {
    await phone.goTo('new');
    expect(await phone.quickCategories()).toEqual(['гориво', 'храна', 'ток']); // every active one: no More…
    await phone.goTo('settings');
    await expect(phone.screen()).toContainText('3 from the Категории tab'); // ипотека not counted
    await phone.goTo('new');
    await phone.fillEntry({ choice: 'гориво' });
    expect((await phone.carChoices()).map((c) => c.car)).toEqual(['ML']);
  });

  test('the edit sheet offers an entry’s own retired category and car, and saving keeps them', async ({ phone, budget }) => {
    await phone.openEntry({ category: 'ипотека' });
    expect((await phone.editChoices()).categories).toContain('ипотека');
    await phone.closeSheet();
    expect(await phone.editEntry({ category: 'ипотека' }, { note: 'последна вноска' })).toBe('Entry updated.');
    await phone.openEntry({ category: 'гориво' });
    expect((await phone.editChoices()).cars).toEqual(['ML', 'А4']);
    await phone.closeSheet();
    expect(await phone.editEntry({ category: 'гориво' }, { amount: '55' })).toBe('Entry updated.');
    expect(budget.expenses()).toEqual(expect.arrayContaining([
      expect.objectContaining({ category: 'ипотека', note: 'последна вноска' }),
      expect.objectContaining({ category: 'гориво', car: 'А4', amount: 55 }),
    ]));
  });

  test('another entry’s edit sheet doesn’t offer them', async ({ phone }) => {
    await phone.openEntry({ category: 'храна' });
    expect(await phone.editChoices()).toEqual({ categories: ['храна', 'ток', 'гориво'], cars: [] });
  });
});

test.describe('language', () => {
  test('the app starts in Bulgarian', async ({ newPhone }) => {
    const phone = await newPhone({ english: false, connect: false });
    expect(await phone.title()).toBe('Нов разход');
    expect((await phone.page.getByRole('navigation').getByRole('button').allTextContents()).map((s) => s.trim())).toEqual(['Нов', 'Последни', 'Отчет', 'Настройки']);
  });

  test('Bulgarian shows amounts like the sheet does: 1 334,50', async ({ newPhone, budget }) => {
    budget.addExpense({ date: '2026-03-01', amount: 1334.5, category: 'храна' });
    const phone = await newPhone({ english: false });
    await phone.goTo('recent');
    await expect(phone.screen().getByRole('listitem')).toContainText('1 334,50 €');
    await expect(phone.page.getByRole('banner')).toContainText('Март до момента: 1 335 €');
  });

  test('switching to English translates the app but not the sheet’s names, and is remembered', async ({ newPhone, budget }) => {
    const phone = await newPhone({ english: false });
    await phone.setLanguage('English');
    expect(await phone.title()).toBe('Settings');
    await phone.goTo('new');
    expect(await phone.allCategories()).toMatchObject({ Food: ['храна'], Cars: ['гориво', 'кола – ремонт'] });
    await phone.reload();
    expect(await phone.title()).toBe('New expense');
    await phone.setLanguage('Български');
    expect(await phone.title()).toBe('Настройки');
  });
});

test.describe('vibrate on tap', () => {
  const countVibrations = (phone) => phone.page.evaluate(() => window.__buzzes || 0);
  test.beforeEach(async ({ context }) => {
    await context.addInitScript(() => { navigator.vibrate = () => { window.__buzzes = (window.__buzzes || 0) + 1; return true; }; });
  });

  test('pressing buttons gives a short buzz, and it can be turned off', async ({ phone }) => {
    await phone.goTo('new');
    const before = await countVibrations(phone);
    await phone.pressKeys('1', '2');
    expect(await countVibrations(phone)).toBe(before + 2);
    await phone.setSetting('Vibrate on tap', false);
    await phone.goTo('new');
    const off = await countVibrations(phone);
    await phone.pressKeys('3');
    expect(await countVibrations(phone)).toBe(off);
    await phone.reload();
    await phone.goTo('new');
    await phone.pressKeys('4');
    expect(await countVibrations(phone)).toBe(0);
  });
});

test.describe('theme', () => {
  test('follows the phone’s dark mode by default', async ({ phone }) => {
    await phone.setPhoneDarkMode(false);
    expect(await phone.appearance()).toBe('light');
    await phone.setPhoneDarkMode(true);
    expect(await phone.appearance()).toBe('dark');
  });

  test('can be set to dark or light regardless of the phone, and is remembered', async ({ phone }) => {
    await phone.setPhoneDarkMode(false);
    await phone.setTheme('Dark');
    expect(await phone.appearance()).toBe('dark');
    expect(await phone.statusBarColor()).toBe('#0F1216');
    await phone.reload();
    expect(await phone.appearance()).toBe('dark');

    await phone.setPhoneDarkMode(true);
    await phone.setTheme('Light');
    expect(await phone.appearance()).toBe('light');
    expect(await phone.statusBarColor()).toBe('#116A55');

    await phone.setTheme('Automatic');
    expect(await phone.appearance()).toBe('dark');
  });
});

test.describe('sheets', () => {
  test('Change sheet switches to another file; new entries go there', async ({ phone, google, budget }) => {
    const other = createBudget(google, 'budget 2026 – вила', { expenses: [{ date: '2026-03-05', amount: 70, category: 'ток' }] });
    await phone.goTo('settings');
    await phone.screen().getByRole('button', { name: 'Change sheet' }).click();
    await phone.pickInGooglePicker(other.title);
    await phone.expectToast('Connected: budget 2026 – вила');
    expect(await phone.subtitle()).toBe(other.title);
    await phone.addExpense({ amount: 5, category: 'вода' });
    expect(other.expenses().map((e) => e.category)).toEqual(['ток', 'вода']);
    expect(budget.expenses()).toEqual([]);
  });

  test('there are no year buttons: one file holds every year', async ({ phone }) => {
    await phone.goTo('settings');
    await expect(phone.screen().getByRole('button', { name: 'Change sheet' })).toBeVisible();
    await expect(phone.screen().getByRole('button', { name: /New year/ })).toHaveCount(0);
    await expect(phone.screen().getByRole('button', { name: /last year/ })).toHaveCount(0);
    await expect(phone.screen()).not.toContainText('Last year');
  });
});

test('Sign out forgets the sheet and ends Google access', async ({ phone, google, budget }) => {
  await phone.goTo('settings');
  await phone.screen().getByRole('button', { name: 'Sign out of Google' }).click();
  await phone.expectToast('Signed out.');
  await phone.goTo('new');
  await expect(phone.screen()).toContainText('Connect your sheet');
  expect(google.hasValidAccess()).toBe(false);

  await phone.connect(budget.title);
  expect(google.signIns.map((s) => s.prompt)).toEqual(['consent', 'consent']);
});

test('Sign out leaves no entries on the phone, last year’s included', async ({ phone, budget }) => {
  budget.addExpense({ date: '2025-03-10', amount: 120, category: 'храна' });
  await phone.refreshCategories();
  await phone.goTo('month');
  await phone.showReport('Year');
  await expect.poll(async () => (await phone.yearSummary()).bars[2].lastYear).toBe(120);
  expect((await phone.keptOnPhone()).filter((k) => k.startsWith('cache.'))).not.toEqual([]);
  await phone.goTo('settings');
  await phone.screen().getByRole('button', { name: 'Sign out of Google' }).click();
  await phone.expectToast('Signed out.');
  expect((await phone.keptOnPhone()).filter((k) => k.startsWith('cache.'))).toEqual([]);
});

test('Settings shows the app version, the one the offline copy is named after', async ({ phone }) => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  expect(await phone.appVersion()).toBe(version(sw));
});

test.describe('install', () => {
  test('explains how to install when Chrome has not offered it', async ({ phone }) => {
    await phone.goTo('settings');
    await expect(phone.screen()).toContainText('choose "Install app"');
  });

  test('offers an install button when Chrome allows it', async ({ phone }) => {
    await phone.goTo('settings');
    const offer = await phone.browserOffersInstall();
    await phone.screen().getByRole('button', { name: 'Install on this phone' }).click();
    expect(await offer.wasShown()).toBe(true);
    await expect(phone.screen().getByRole('button', { name: 'Install on this phone' })).toHaveCount(0);
  });
});
