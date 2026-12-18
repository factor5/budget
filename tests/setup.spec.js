// Getting started on the right file: the script must be in the file for all years (docs/specs/one-file-all-years.md).
// Connecting itself (the link and the key) is in connect.spec.js.
const { test, expect } = require('./support/fixtures');
const { createBudget } = require('./support/budget');

// "The old layout": the script the phone is connected to is in a yearly file.
test.describe('a script in a yearly file', () => {
  test('waiting entries are not sent to it; they go to the file for all years once its script is connected', async ({ phone, budget, google }) => {
    const yearly = createBudget(google, 'budget 2026 (new format)', { layout: 'yearly' });
    google.failAllRequests('Service unavailable'); // the entry waits on the phone
    await phone.addExpense({ amount: 40, category: 'храна' });
    google.stopFailing();
    await phone.disconnect('disconnect');
    const there = google.script(yearly);
    expect(await phone.tryConnect(there.url, there.addPhone('phone 1'))).toBe('Connected to “budget 2026 (new format)”.');
    await phone.goTo('new');
    await expect(phone.oldLayoutMessage()).toBeVisible();
    await expect(phone.statusBadge()).toHaveText('1 waiting');
    await phone.tapStatus();
    await expect(phone.statusBadge()).toHaveText('1 waiting');
    expect(yearly.expenses()).toEqual([]);

    await phone.oldLayoutMessage().getByRole('button', { name: 'Connection' }).click();
    expect(await phone.title()).toBe('Settings');
    await phone.disconnect('disconnect');
    const script = google.script(budget);
    await phone.connect(script.url, script.addPhone('phone 1, again'));
    await expect(phone.oldLayoutMessage()).toHaveCount(0);
    expect(budget.expenses()).toEqual([expect.objectContaining({ amount: 40, category: 'храна' })]);
    expect(yearly.expenses()).toEqual([]);
  });

  test('a phone that opens on one shows the message instead of the screens', async ({ newPhone, google }) => {
    const yearly = createBudget(google, 'budget 2026 (new format)', { layout: 'yearly' });
    const phone = await newPhone({ connect: false });
    const script = google.script(yearly);
    await phone.tryConnect(script.url, script.addPhone('phone 1'));
    await phone.reload();
    await expect(phone.oldLayoutMessage()).toBeVisible();
    await expect(phone.oldLayoutMessage().getByRole('button', { name: 'Connection' })).toBeVisible();
    await phone.goTo('recent');
    await expect(phone.oldLayoutMessage()).toBeVisible();
  });
});
