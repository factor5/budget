// Connecting a phone to the sheet's script with a key of its own (docs/specs/apps-script-web-app.md):
// Настройки → Връзка, the first start, disconnecting, a key removed while in use, a phone from before the update.
const { test, expect } = require('./support/fixtures');

test.describe('connecting', () => {
  test('the first start asks for the script link and a key, with where to get them', async ({ newPhone }) => {
    const phone = await newPhone({ connect: false });
    await expect(phone.screen()).toContainText('Connect your sheet');
    await expect(phone.screen()).toContainText('From the sheet: Разходи → Нов телефон.');
    await expect(phone.connectionFields().url).toBeVisible();
    await expect(phone.connectionFields().key).toBeVisible();
    await expect(phone.statusBadge()).toBeHidden();
  });

  test('with the right key the phone shows the file’s name and loads the categories', async ({ newPhone, google, budget }) => {
    const phone = await newPhone({ connect: false });
    const script = google.script(budget);
    expect(await phone.tryConnect(script.url, script.addPhone('iPhone'))).toBe('Connected to “budget all years”.');
    await phone.waitUntilSynced();
    expect(await phone.quickCategories()).toEqual(['храна', 'битови', 'ток', 'вода', 'гориво', 'кола – ремонт', 'дрехи, обувки']);
    expect(await phone.subtitle()).toBe('March so far: 0 €');
    await phone.goTo('settings');
    await expect(phone.connectionCard()).toContainText('Connected to “budget all years”.');
    await expect(phone.connectionCard().getByRole('button', { name: 'Disconnect' })).toBeVisible();
  });

  test('the connection is remembered when the app is opened again', async ({ phone, google, budget }) => {
    budget.addExpense({ date: '2026-03-17', amount: 40, category: 'храна' });
    await phone.reload();
    await phone.waitUntilSynced();
    expect(await phone.subtitle()).toBe('March so far: 40 €');
    expect(google.apiCalls('script hello')).toHaveLength(1); // only when connecting
  });

  test('a wrong key is refused and what was typed stays', async ({ newPhone, google, budget }) => {
    const phone = await newPhone({ connect: false });
    const url = google.script(budget).url;
    expect(await phone.tryConnect(url, 'not-a-key')).toBe('The key is wrong or has been removed.');
    await expect(phone.connectionFields().url).toHaveValue(url);
    await expect(phone.connectionFields().key).toHaveValue('not-a-key');
    await phone.reload();
    await expect(phone.screen()).toContainText('Connect your sheet');
  });

  test('a link that isn’t the script’s is refused', async ({ newPhone, google, budget }) => {
    const phone = await newPhone({ connect: false });
    const key = google.script(budget).addPhone('iPhone');
    expect(await phone.tryConnect('https://docs.google.com/spreadsheets/d/abc/edit', key)).toBe("That link isn't the script's.");
    expect(await phone.tryConnect('https://script.google.com/macros/s/AKfycbNoSuchScript/exec', key)).toBe("That link isn't the script's.");
    await expect(phone.connectionFields().url).toHaveValue('https://script.google.com/macros/s/AKfycbNoSuchScript/exec');
  });

  test('connecting needs internet', async ({ newPhone, google, budget }) => {
    const phone = await newPhone({ connect: false });
    const script = google.script(budget);
    await phone.goOffline();
    expect(await phone.tryConnect(script.url, script.addPhone('iPhone'))).toBe('No internet.');
  });

  test('a script that doesn’t answer for 20 seconds counts as no internet', async ({ newPhone, google, budget }) => {
    const phone = await newPhone({ connect: false });
    const script = google.script(budget);
    google.stopAnswering();
    const f = phone.connectionFields();
    await f.url.fill(script.url);
    await f.key.fill(script.addPhone('iPhone'));
    await f.connect.click();
    await expect.poll(() => google.apiCalls('script hello').length).toBe(1);
    await phone.laterBy(19 * 1000);
    await expect(phone.screen().getByRole('alert')).toHaveCount(0);
    await phone.laterBy(2 * 1000);
    await expect(phone.screen().getByRole('alert')).toHaveText('No internet.');
    google.answerAgain();
  });

  test('the script notes the day each phone was last used', async ({ phone, google, budget }) => {
    const script = google.script(budget);
    const props = script.props.getProperties();
    expect(Object.keys(props).filter((k) => k.startsWith('used:')).map((k) => props[k])).toEqual(['2026-03-18']);
  });
});

test.describe('disconnecting', () => {
  test('forgets the link, the key and the sheet’s entries on this phone', async ({ phone }) => {
    expect((await phone.keptOnPhone()).filter((k) => k.startsWith('cache.') || k.startsWith('s.'))).not.toEqual([]);
    await phone.disconnect();
    await expect(phone.connectionFields().url).toBeVisible();
    expect((await phone.keptOnPhone()).filter((k) => k.startsWith('cache.') || k.startsWith('s.'))).toEqual([]);
    await phone.goTo('new');
    await expect(phone.screen()).toContainText('Connect your sheet');
  });

  test('with changes waiting it asks first; they stay and go out with the next connection', async ({ phone, google, budget }) => {
    await phone.goOffline();
    await phone.addExpense({ amount: 12, category: 'храна' });
    await phone.addExpense({ amount: 5, category: 'вода' });
    await phone.disconnect('cancel');
    await expect(phone.connectionCard()).toContainText('Connected to “budget all years”.');
    await phone.disconnect();
    await expect(phone.disconnectQuestion()).toHaveText(/^2 waiting to be sent\. Disconnect anyway\?/);
    await phone.disconnectQuestion().getByRole('button', { name: 'Disconnect' }).click();
    await expect(phone.connectionFields().url).toBeVisible();

    await phone.goOnline();
    const script = google.script(budget);
    await phone.connect(script.url, script.addPhone('phone 1, again'));
    expect(budget.expenses().map((e) => e.amount)).toEqual([12, 5]);
  });
});

test.describe('a key removed in the sheet', () => {
  test('the phone keeps what it has, says No access, and sends it all once a new key is entered', async ({ phone, google, budget }) => {
    const script = google.script(budget);
    script.removePhone('phone 1');
    await phone.addExpense({ amount: 12, category: 'храна' });
    await expect(phone.statusBadge()).toHaveText('No access');
    expect(budget.expenses()).toEqual([]);
    await phone.goTo('recent');
    await expect(phone.entryRow({ category: 'храна', amount: 12 })).toBeVisible();

    // Nothing more is sent until a working key is entered.
    expect(await phone.addExpense({ amount: 5, category: 'вода' })).toBe('kept');
    const calls = google.apiCalls().length;
    await phone.tapStatus();
    expect(await phone.title()).toBe('Settings');
    await expect(phone.connectionCard()).toContainText('The key is wrong or has been removed.');
    await expect(phone.connectionFields().url).toHaveValue(script.url);
    expect(google.apiCalls().length).toBe(calls);

    await phone.connect(script.url, script.addPhone('phone 1, new key'));
    expect(budget.expenses().map((e) => e.amount)).toEqual([12, 5]);
  });

  test('Report shows the phone’s numbers and says why it can’t read the sheet', async ({ phone, google, budget }) => {
    budget.addExpense({ date: '2026-03-10', amount: 30, category: 'храна' });
    await phone.refreshCategories();
    google.script(budget).removePhone('phone 1');
    await phone.comeBackToApp(); // the read is refused
    await expect(phone.statusBadge()).toHaveText('No access');
    await phone.goTo('month');
    expect((await phone.monthSummary()).spending).toBe(30);
  });
});

test.describe('a phone that signed in with Google before the update', () => {
  test('opens with the connection fields; its waiting entries stay and go out once connected', async ({ phone, google, budget }) => {
    google.failAllRequests('Service unavailable'); // the entry waits on the phone
    await phone.addExpense({ amount: 12, category: 'храна' });
    await phone.signedInWithGoogleBeforeUpdate(budget);
    google.stopFailing();
    await expect(phone.screen()).toContainText('Connect your sheet');
    expect(budget.expenses()).toEqual([]);

    const script = google.script(budget);
    await phone.connect(script.url, script.addPhone('phone 1'));
    expect(budget.expenses()).toEqual([expect.objectContaining({ amount: 12, category: 'храна' })]);
    expect((await phone.keptOnPhone()).filter((k) => k.startsWith('g.'))).toEqual([]);
  });
});
