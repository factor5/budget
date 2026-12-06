// Google sign-in lasts an hour; after that, or if access is withdrawn, nothing typed is lost.
const { test, expect } = require('./support/fixtures');

const HOUR = 3600 * 1000;

test('after an hour the badge asks to sign in; saving signs in again without the consent screen', async ({ phone, google, budget }) => {
  await phone.laterBy(HOUR + 1);
  await phone.comeBackToApp();
  await expect(phone.statusBadge()).toHaveText('Sign in');

  expect(await phone.addExpense({ amount: 12, category: 'храна' })).toBe('saved');
  expect(google.signIns.map((s) => s.prompt)).toEqual(['consent', '']);
  expect(budget.expenses()).toHaveLength(1);
});

test('tapping "Sign in" signs in and reloads from the sheet', async ({ phone, budget }) => {
  await phone.laterBy(HOUR + 1);
  await phone.comeBackToApp();
  budget.addExpense({ date: '2026-03-18', amount: 80, category: 'вода' });
  await phone.tapStatus();
  await phone.waitUntilSynced();
  expect(await phone.subtitle()).toBe('March so far: 80 €');
});

test('if sign-in is cancelled while saving, the entry waits on the phone', async ({ phone, google, budget }) => {
  await phone.goTo('new'); // the first tap after opening, with the hour still fresh: no renewal later
  await phone.laterBy(HOUR + 1);
  google.onNextSignIn('cancel');
  expect(await phone.addExpense({ amount: 12, category: 'храна' })).toBe('kept');
  await expect(phone.statusBadge()).toHaveText('1 waiting');
  expect(budget.expenses()).toEqual([]);

  await phone.tapStatus();
  await phone.waitUntilSynced();
  expect(budget.expenses()).toHaveLength(1);
});

test('if Google withdraws access, the entry waits and goes out after signing in again', async ({ phone, google, budget }) => {
  google.revokeAllTokens();
  expect(await phone.addExpense({ amount: 12, category: 'храна' })).toBe('kept');
  await expect(phone.statusBadge()).toHaveText('1 waiting');

  await phone.tapStatus();
  await phone.waitUntilSynced();
  expect(budget.expenses()).toHaveLength(1);
  expect(google.signIns).toHaveLength(2);
});

test('the Month screen asks to sign in when access has ended, and loads after signing in', async ({ phone, budget, google }) => {
  budget.setMonth(3, { income: 100, spending: 50 });
  google.revokeAllTokens();
  await phone.goTo('month');
  await expect(phone.screen()).toContainText('Tap "Sign in" at the top right.');
  await expect(phone.statusBadge()).toHaveText('Sign in');
  await phone.tapStatus();
  await phone.waitUntilSynced();
  await phone.goTo('month');
  expect((await phone.monthSummary()).income).toBe(100);
});

test('when the Month screen asks to sign in, the badge offers it straight away', async ({ phone, google }) => {
  google.revokeAllTokens();
  await phone.goTo('month');
  await expect(phone.screen()).toContainText('Tap "Sign in" at the top right.');
  await expect(phone.statusBadge()).toHaveText('Sign in', { timeout: 3000 });
});

test('a Google error is shown as Google words it, and nothing changes', async ({ phone, google, budget }) => {
  budget.addExpense({ date: '2026-03-18', amount: 80, category: 'вода' });
  await phone.refreshCategories();
  google.failNextRequest(403, 'The caller does not have permission');
  expect(await phone.editEntry({ category: 'вода' }, { amount: '81' })).toBe('The caller does not have permission');
  expect(budget.expenses()[0].amount).toBe(80);
});

test.describe('renewing on the first tap after coming back', () => {
  const MIN = 60 * 1000;

  test('with under 10 minutes left, the first tap opens Google once and still types the digit', async ({ phone, google, budget }) => {
    await phone.laterBy(55 * MIN);
    await phone.comeBackToApp();
    await phone.pressKeys('7');
    await expect.poll(() => google.signIns.length).toBe(2);
    expect(google.signIns[1].prompt).toBe('');
    expect(await phone.shownAmount()).toMatch(/^7/);
    await phone.waitUntilSynced();

    await phone.laterBy(20 * MIN); // the old hour would have run out by now
    expect(await phone.addExpense({ amount: 12, category: 'храна' })).toBe('saved');
    expect(google.signIns).toHaveLength(2);
    expect(budget.expenses()).toHaveLength(1);
  });

  test('once the hour has run out, the first tap signs in again and the badge goes back to synced', async ({ phone, google }) => {
    await phone.laterBy(HOUR + 1);
    await phone.comeBackToApp();
    await expect(phone.statusBadge()).toHaveText('Sign in');
    await phone.pressKeys('7');
    await phone.waitUntilSynced();
    expect(google.signIns).toHaveLength(2);
  });

  test('with more time left, the first tap opens no window', async ({ phone, google }) => {
    await phone.laterBy(30 * MIN);
    await phone.comeBackToApp();
    await phone.pressKeys('7');
    await phone.goTo('recent');
    await phone.goTo('new');
    expect(google.signIns).toHaveLength(1);
  });

  test('a waiting entry goes out after renewing', async ({ phone, budget }) => {
    await phone.goTo('new'); // use up this return's try while the hour is fresh
    await phone.laterBy(HOUR + 1);
    await phone.goOffline();
    expect(await phone.addExpense({ amount: 12, category: 'храна' })).toBe('kept');
    await phone.goOnline();
    await phone.comeBackToApp();
    await phone.pressKeys('7');
    await phone.waitUntilSynced();
    expect(budget.expenses()).toHaveLength(1);
  });

  test('if the window is closed, no more windows until leaving and coming back', async ({ phone, google }) => {
    await phone.laterBy(HOUR + 1);
    await phone.comeBackToApp();
    google.onNextSignIn('cancel');
    await phone.pressKeys('7');
    await expect.poll(() => google.signIns.length).toBe(2);
    await phone.pressKeys('8');
    await phone.goTo('recent');
    await expect(phone.statusBadge()).toHaveText('Sign in');
    expect(google.signIns).toHaveLength(2);

    await phone.comeBackToApp();
    await phone.goTo('new');
    await phone.waitUntilSynced();
    expect(google.signIns).toHaveLength(3);
  });

  test('offline at the first tap: no window; the next tap once online opens it', async ({ phone, google }) => {
    await phone.laterBy(HOUR + 1);
    await phone.goOffline();
    await phone.comeBackToApp();
    await phone.pressKeys('7');
    expect(google.signIns).toHaveLength(1);
    await phone.goOnline();
    await phone.pressKeys('8');
    await phone.waitUntilSynced();
    expect(google.signIns).toHaveLength(2);
  });

  test('a phone that has never signed in opens no window on its own', async ({ newPhone, google }) => {
    const fresh = await newPhone({ connect: false });
    await fresh.laterBy(HOUR + 1);
    await fresh.comeBackToApp();
    await fresh.tapAnywhere();
    await fresh.tapAnywhere();
    expect(google.signIns).toEqual([]);
  });
});
