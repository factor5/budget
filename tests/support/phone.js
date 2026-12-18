// The app as a person uses it on a phone: tap, type, read the screen.
// This is the only file that knows the app's buttons and labels. When a screen changes,
// fix it here and the specs keep reading the same.
// The driver uses the English interface; category names are whatever the sheet says.

const { expect } = require('@playwright/test');

const TABS = { new: /^(New|Нов)$/, recent: /^(Recent|Последни)$/, month: /^(Report|Отчет)$/, settings: /^(Settings|Настройки)$/ };

/** "1,234.50 €", "−3,000 €", "+5,407 €" → number */
function parseMoney(text) {
  const m = /([+−-]?)([\d,]+(?:\.\d+)?)\s*€/.exec(text);
  if (!m) throw new Error('No amount in ' + JSON.stringify(text));
  const n = Number(m[2].replace(/,/g, ''));
  return m[1] === '−' || m[1] === '-' ? -n : n;
}

/** 12.5 → '12.50' as typed on the keypad */
function amountKeys(amount) {
  const s = typeof amount === 'number' ? String(amount) : amount.replace(',', '.');
  return [...s].map((ch) => (ch === '.' ? 'Decimal point' : ch));
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

class Phone {
  constructor({ context, page, google, name }) {
    this.context = context; this.page = page; this.google = google; this.name = name;
    this.offline = false;
  }

  /* ---------- opening ---------- */

  /** Opens the app. In a fresh phone it switches the app to English first, through Settings. */
  async open({ demo = false, english = true } = {}) {
    await this.page.goto(demo ? '/index.html?demo=1' : '/index.html');
    await expect(this.tab('new')).toBeVisible();
    if (english && (await this.page.locator('html').getAttribute('lang')) !== 'en') {
      await this.tab('settings').click();
      const en = this.page.getByRole('button', { name: 'English' });
      if (await en.count()) await en.click(); // not offered before Google is set up
      await this.tab('new').click();
    }
    return this;
  }

  async reload() {
    await this.page.reload();
    await expect(this.tab('new')).toBeVisible();
  }

  /* ---------- connecting to the sheet's script (first start, Settings → Connection) ---------- */

  /** Types the script's link and this phone's key (from the sheet's Разходи → Нов телефон), taps Connect and waits
   *  until the sheet is read. On the first-start screen, or in Settings → Connection. */
  async connect(url, key) {
    const message = await this.tryConnect(url, key);
    // Works in either language, so a phone can stay on the Bulgarian default.
    expect(message).toMatch(/^(Connected to “|Свързано с „).*(”|“)\.$/);
    await this.waitUntilSynced();
  }

  /** Types the link and key and taps Connect. Returns what the app says: "Connected to “…”." or why it couldn't. */
  async tryConnect(url, key) {
    await this.startConnecting(url, key);
    let said = '';
    await expect.poll(async () => {
      said = (await this.messagesSinceConnecting()).find((t) => /^(Connected to|Свързано с) /.test(t)) ||
        ((await this.connectError().count()) ? (await this.connectError().first().textContent()).trim() : '');
      return said;
    }).not.toBe('');
    return said;
  }

  /** Types the link and key and taps Connect, without waiting for the script's answer. */
  async startConnecting(url, key) {
    const f = this.connectionFields();
    await f.url.fill(url);
    await f.key.fill(key);
    await this.dismissToast();
    await this.noteMessages();
    await f.connect.click();
  }

  /** Why connecting failed, under the fields ("The key is wrong or has been removed.", "No internet."…). */
  connectError() { return this.screen().getByRole('alert'); }

  /** From now on, every message the app shows is noted (one can replace another at once, e.g. "Connected to …" by
   *  an error from the first read). */
  async noteMessages() {
    await this.page.evaluate(() => {
      const el = document.getElementById('toast');
      if (window.__toastSeen) window.__toastSeen.disconnect();
      window.__toasts = [];
      window.__toastSeen = new MutationObserver(() => { const t = el.hidden ? '' : el.textContent.trim(); if (t) window.__toasts.push(t); });
      window.__toastSeen.observe(el, { childList: true, subtree: true, characterData: true, attributes: true });
    });
  }
  async messagesSinceConnecting() { return this.page.evaluate(() => window.__toasts || []); }

  /** The link and key fields with their Connect button, wherever they show. */
  connectionFields() {
    const s = this.screen();
    return {
      url: s.getByRole('textbox', { name: /^(Script link|Адрес на скрипта)$/ }),
      key: s.getByRole('textbox', { name: /^(Key|Ключ)$/ }),
      connect: s.getByRole('button', { name: /^(Connect|Свържи)$/ }),
    };
  }

  /** Settings → Connection, as text. */
  connectionCard() { return this.screen().getByRole('region', { name: /^(Connection|Връзка)$/ }); }

  /** Settings → Connection → Disconnect. With changes waiting, answers the question: 'disconnect' or 'cancel'. */
  async disconnect(answer) {
    await this.goTo('settings');
    await this.connectionCard().getByRole('button', { name: 'Disconnect' }).click();
    if (answer) await this.answerDisconnectQuestion(answer);
  }

  /** Answers "N waiting to be sent. Disconnect anyway?": 'disconnect' or 'cancel'. */
  async answerDisconnectQuestion(answer) {
    const q = this.disconnectQuestion();
    await expect(q).toBeVisible();
    await q.getByRole('button', { name: answer === 'disconnect' ? 'Disconnect' : 'Cancel' }).click();
    await expect(q).toBeHidden();
  }

  /** "2 waiting to be sent. Disconnect anyway?" */
  disconnectQuestion() { return this.page.getByRole('dialog').filter({ hasText: /waiting to be sent\. Disconnect anyway\?/ }); }

  /** The phone's day ('yyyy-mm-dd' in Sofia), which the script notes as the day the key was last used. */
  today() { return (this.now || new Date()).toLocaleDateString('sv-SE', { timeZone: 'Europe/Sofia' }); }

  /* ---------- navigation and header ---------- */

  tab(which) { return this.page.getByRole('navigation').getByRole('button', { name: TABS[which] }); }
  async goTo(which) { await this.tab(which).click(); }

  async title() { return (await this.page.getByRole('heading', { level: 1 }).textContent()).trim(); }
  async subtitle() { return (await this.page.getByRole('banner').locator('span').last().textContent()).trim(); }

  /** The connection badge at the top right: 'Synced', 'Offline', '2 waiting', 'No access', 'Demo'… */
  statusBadge() { return this.page.getByRole('banner').getByRole('button'); }
  async status() { const b = this.statusBadge(); return (await b.isVisible()) ? (await b.textContent()).trim() : ''; }
  async tapStatus() { await this.statusBadge().click(); }
  async waitUntilSynced() { await expect(this.statusBadge()).toHaveText(/^(Synced|Синхронизирано)$/); }
  /** Whether the phone is sending to the script right now (the badge is busy while its changes are on their way). */
  async sending() { return (await this.statusBadge().getAttribute('aria-busy')) === 'true'; }
  /** Waits until what the phone is sending to the script has been answered (or has failed and waits). */
  async waitUntilSent() { await expect(this.statusBadge()).not.toHaveAttribute('aria-busy', 'true'); }

  toast() { return this.page.getByRole('status', { includeHidden: true }); }
  async expectToast(text) { await expect(this.toast()).toContainText(text); }

  /** Main content of the screen, for "this text is shown" checks. */
  screen() { return this.page.getByRole('main'); }

  /* ---------- New entry ---------- */

  async addExpense({ amount, category, car, oneOff, note, date }) {
    await this.fillEntry({ kind: 'Expense', amount, choice: category, car, oneOff, note, date });
    return this.saveEntry();
  }

  async addIncome({ amount, source, note, date }) {
    await this.fillEntry({ kind: 'Income', amount, choice: source, note, date });
    return this.saveEntry();
  }

  async addDeposit({ amount, type, note, date }) {
    await this.fillEntry({ kind: 'Deposit', amount, choice: type, note, date });
    return this.saveEntry();
  }

  async fillEntry({ kind, amount, choice, car, oneOff, note, date }) {
    await this.goTo('new');
    // Wait for the form: until the categories have loaded there is no Entry type to choose.
    await expect(this.screen().getByRole('region', { name: 'Keypad' })).toBeVisible();
    if (kind) await this.chooseKind(kind);
    if (amount != null) await this.typeAmount(amount);
    if (choice) await this.chooseCategory(choice);
    if (car !== undefined) await this.chooseCar(car);
    if (oneOff !== undefined) await this.setPressed(this.screen().getByRole('button', { name: 'One-off' }), oneOff);
    if (date) await this.screen().locator('input[type="date"]').fill(date);
    if (note) await this.screen().getByRole('textbox', { name: 'Note' }).fill(note);
  }

  async chooseKind(kind) {
    const group = this.screen().getByRole('group', { name: 'Entry type' });
    if (await group.count()) await group.getByRole('button', { name: kind }).click();
  }

  async typeAmount(amount) {
    const keypad = this.screen().getByRole('region', { name: 'Keypad' });
    for (const key of amountKeys(amount)) await keypad.getByRole('button', { name: key, exact: true }).click();
  }

  async pressKeys(...keys) {
    const names = { del: 'Delete digit', ',': 'Decimal point', '.': 'Decimal point' };
    const keypad = this.screen().getByRole('region', { name: 'Keypad' });
    for (const k of keys) await keypad.getByRole('button', { name: names[k] || k, exact: true }).click();
  }

  async shownAmount() { return (await this.screen().getByRole('region', { name: 'Amount' }).textContent()).replace(/\s/g, ''); }

  /** Taps a category button, or finds it under "More…". */
  async chooseCategory(name) {
    const quick = this.categoryButtons().getByRole('button', { name, exact: true });
    if (await quick.count()) { await quick.click(); return; }
    await this.categoryButtons().getByRole('button', { name: 'More…' }).click();
    await this.page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
  }

  categoryButtons() { return this.screen().getByRole('region', { name: 'Category' }); }
  /** The category buttons themselves, without the Keep toggle beside the label. */
  categoryChips() { return this.categoryButtons().getByRole('button').and(this.page.locator(':not([aria-label="Keep the category after saving"])')); }

  /** The category (or source / type) buttons shown without opening "More…". */
  async quickCategories() {
    return (await this.categoryChips().allTextContents()).map((s) => s.trim()).filter((s) => s !== 'More…');
  }

  /** The "More…" list, grouped as shown: { 'Food': ['храна'], ... } */
  async allCategories() {
    await this.categoryButtons().getByRole('button', { name: 'More…' }).click();
    const dialog = this.page.getByRole('dialog');
    const out = await dialog.evaluate((el) => {
      const groups = {}; let current = '';
      for (const node of el.querySelectorAll('*')) {
        if (node.children.length === 0 && node.tagName !== 'BUTTON' && node.textContent.trim() && !node.closest('button') && node.tagName !== 'H2') current = node.textContent.trim();
        if (node.tagName === 'BUTTON') (groups[current] = groups[current] || []).push(node.textContent.trim());
      }
      return groups;
    });
    await this.closeSheet();
    return out;
  }

  /** The car buttons under the category (shown for car categories): buttons in Details other than date and one-off. */
  carButtons() { return this.screen().getByRole('region', { name: 'Details' }).getByRole('button').filter({ hasNotText: /One-off/ }).and(this.page.locator(':not([role="button"])')); }

  async chooseCar(car) {
    if (!car) { // no car: un-press whichever is pressed
      for (const b of await this.carButtons().all()) if ((await b.getAttribute('aria-pressed')) === 'true') await b.click();
      return;
    }
    await this.setPressed(this.carButtons().filter({ hasText: new RegExp('^' + esc(car) + '$') }), true);
  }

  /** [{ car: 'ML', selected: false }, ...], empty when the category isn't a car one. */
  async carChoices() {
    const out = [];
    for (const b of await this.carButtons().all()) out.push({ car: (await b.textContent()).trim(), selected: (await b.getAttribute('aria-pressed')) === 'true' });
    return out;
  }

  async setPressed(button, on) {
    if (((await button.getAttribute('aria-pressed')) === 'true') !== !!on) await button.click();
    await expect(button).toHaveAttribute('aria-pressed', String(!!on));
  }

  saveButton() { return this.screen().getByRole('button', { name: /^(Save |Choose a category)/ }); }

  /** Taps Save and returns what the message said at once: 'saved' (being sent) or 'kept' (offline or no access,
   *  waiting on the phone). Returns once the script has answered the send (see the badge for whether it went). */
  async saveEntry() {
    await expect(this.saveButton()).toBeEnabled();
    await this.dismissToast();
    await this.saveButton().click();
    await expect(this.toast()).toHaveText(/^(Saved: |Kept on the phone: )/);
    const said = (await this.toast().textContent()).startsWith('Saved') ? 'saved' : 'kept';
    await this.waitUntilSent();
    return said;
  }

  /* ---------- Catching up: the date line, Keep, duplicates ---------- */

  dateRegion() { return this.screen().getByRole('region', { name: /^(Date|Дата)$/ }); }
  /** The date line under the amount: { text: 'Today, Mar 18', notToday: false, value: '2026-03-18' } */
  async dateShown() {
    const r = this.dateRegion();
    return {
      text: (await r.getByRole('button', { name: /^Date: / }).textContent()).trim(),
      notToday: await r.evaluate((el) => el.classList.contains('past')),
      value: await r.locator('input[type="date"]').inputValue(),
    };
  }
  async pickDate(iso) { await this.goTo('new'); await this.dateRegion().locator('input[type="date"]').fill(iso); }
  previousDayButton() { return this.dateRegion().getByRole('button', { name: 'Previous day' }); }
  nextDayButton() { return this.dateRegion().getByRole('button', { name: 'Next day' }); }

  keepButton() { return this.categoryButtons().getByRole('button', { name: 'Keep the category after saving' }); }
  async setKeep(on) { await this.setPressed(this.keepButton(), on); }

  /** The "Already entered?" question shown by Save for a likely duplicate. */
  duplicateQuestion() { return this.page.getByRole('dialog').filter({ hasText: 'Already entered?' }); }

  /** Taps Save on the form as it is, then answers the duplicate question: 'again' or 'cancel'. */
  async saveDuplicate(answer) {
    await this.dismissToast();
    await this.saveButton().click();
    await expect(this.duplicateQuestion()).toBeVisible();
    await this.duplicateQuestion().getByRole('button', { name: answer === 'again' ? 'Save again' : 'Cancel' }).click();
    if (answer === 'again') await expect(this.toast()).toHaveText(/^(Saved: |Kept on the phone: )/);
    else await expect(this.duplicateQuestion()).toBeHidden();
  }

  /* ---------- Undo after saving ---------- */

  /** The Undo button on the message shown after saving. */
  undoButton() { return this.toast().getByRole('button', { name: /^(Undo|Undoing…)$/ }); }

  /** Taps Undo and returns the message shown afterwards ("Undone: …" or "Couldn't undo. …"). */
  async undo() {
    await this.undoButton().click();
    await expect(this.toast()).toHaveText(/^(Undone: |Couldn't undo)/);
    return (await this.toast().textContent()).trim();
  }

  /** What the New form holds: kind, amount, chosen category, note, one-off. */
  async form() {
    const pressed = async (loc) => { for (const b of await loc.all()) if ((await b.getAttribute('aria-pressed')) === 'true') return (await b.textContent()).trim(); return null; };
    const kinds = this.screen().getByRole('group', { name: 'Entry type' });
    const oneOff = this.screen().getByRole('button', { name: 'One-off' });
    return {
      kind: (await kinds.count()) ? await pressed(kinds.getByRole('button')) : null,
      amount: await this.shownAmount(),
      category: await pressed(this.categoryChips()),
      note: await this.screen().getByRole('textbox', { name: 'Note' }).inputValue(),
      oneOff: (await oneOff.count()) ? (await oneOff.getAttribute('aria-pressed')) === 'true' : null,
    };
  }

  /* ---------- Recent ---------- */

  /** The list on Recent, newest first: [{ category, amount, details, day }] */
  async recentEntries() {
    await expect(this.screen().getByRole('combobox', { name: 'Month' })).toBeVisible();
    const sections = this.screen().locator('section:has(ul)');
    const out = [];
    for (const sec of await sections.all()) {
      const day = (await sec.locator(':scope > :first-child > :first-child').textContent()).trim();
      for (const item of await sec.getByRole('listitem').all()) {
        const lines = (await item.innerText()).split('\n').map((s) => s.trim()).filter(Boolean);
        // badge letter, category, details, amount
        const amountLine = lines.find((l) => /€$/.test(l));
        const [, category, details] = lines;
        out.push({ day, category, details, amount: parseMoney(amountLine), waiting: await item.getByRole('button').isDisabled() });
      }
    }
    return out;
  }

  /** Day headers on Recent with their totals: [{ day: 'Today, March 18', total: 21.5 }] */
  async recentDays() {
    const out = [];
    for (const sec of await this.screen().locator('section:has(ul)').all()) {
      const head = sec.locator(':scope > :first-child');
      out.push({ day: (await head.locator(':scope > :first-child').textContent()).trim(), total: parseMoney(await head.locator(':scope > :last-child').textContent()) });
    }
    return out;
  }

  /** Recent's switch: 'Expenses', 'Income' or 'Deposits' (in Bulgarian 'Разходи', 'Приходи', 'Инвестиции'). */
  recentSwitch() { return this.screen().getByRole('group', { name: /^(Entries to show|Записи за показване)$/ }); }
  async showRecent(side) {
    await this.goTo('recent');
    await this.recentSwitch().getByRole('button', { name: side, exact: true }).click();
    await expect(this.recentSwitch().getByRole('button', { name: side, exact: true })).toHaveAttribute('aria-pressed', 'true');
  }
  /** The side Recent shows, as its button says. */
  async recentSide() { return (await this.recentSwitch().getByRole('button', { pressed: true }).textContent()).trim(); }

  /** Recent's second picker: Category on Expenses, Source on Income, Type on Deposits. */
  recentPicker() { return this.screen().getByRole('combobox', { name: /^(Category|Source|Type|Категория|Източник|Тип)$/ }); }
  /** What the second picker is called: 'Source', 'Тип', … */
  async recentPickerName() { return this.recentPicker().getAttribute('aria-label'); }
  /** The switch's buttons, in order. */
  async recentSides() { return (await this.recentSwitch().getByRole('button').allTextContents()).map((s) => s.trim()); }
  async filterRecent({ month, category, source, type } = {}) {
    if (month !== undefined) await this.screen().getByRole('combobox', { name: 'Month' }).selectOption({ label: month });
    if (category !== undefined) await this.screen().getByRole('combobox', { name: 'Category' }).selectOption({ label: category || 'All' });
    if (source !== undefined) await this.screen().getByRole('combobox', { name: 'Source' }).selectOption({ label: source || 'All' });
    if (type !== undefined) await this.screen().getByRole('combobox', { name: 'Type' }).selectOption({ label: type || 'All' });
  }
  /** The amounts on Recent as written, in list order: ['+5,000.00 €', '9.00 €'] */
  async recentAmounts() { return (await this.screen().getByRole('listitem').locator('.amt').allTextContents()).map((s) => s.trim()); }
  async recentPickerChoices() { return (await this.recentPicker().locator('option').allTextContents()).map((s) => s.trim()); }
  async recentPickerSelected() { return this.recentPicker().evaluate((s) => s.options[s.selectedIndex].text); }

  async recentMonthChoices() { return (await this.screen().getByRole('combobox', { name: 'Month' }).locator('option').allTextContents()).map((s) => s.trim()); }
  async recentCategoryChoices() { return (await this.screen().getByRole('combobox', { name: 'Category' }).locator('option').allTextContents()).map((s) => s.trim()); }
  async recentSelectedMonth() { return this.screen().getByRole('combobox', { name: 'Month' }).evaluate((s) => s.options[s.selectedIndex].text); }
  searchBox() { return this.screen().getByRole('searchbox', { name: /^(Search notes and cars|Търси в бележки и коли|Search notes|Търси в бележките)$/ }); }
  /** Types into the search box on Recent one key at a time, like a person. */
  async search(text) { await this.goTo('recent'); await this.searchBox().pressSequentially(text); }
  async clearSearch() { await this.screen().getByRole('button', { name: /Clear search|Изчисти търсенето/ }).click(); }
  /** The bold parts of each entry's details line, in list order: [['гуми'], []] */
  async recentHighlights() { return Promise.all((await this.screen().getByRole('listitem').all()).map((li) => li.locator('mark').allTextContents())); }

  /** "3 entries · 45.00 €" shown when a filter is on. */
  async recentSummary() {
    const text = await this.screen().getByText(/^\d+ entr(y|ies)$/).locator('..').innerText();
    return { count: Number(/(\d+) entr/.exec(text)[1]), total: parseMoney(text) };
  }

  entryRow({ category, amount }) {
    let item = this.screen().getByRole('listitem').filter({ hasText: category });
    if (amount != null) item = item.filter({ hasText: new RegExp(esc(amount.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')) + ' €') });
    return item;
  }

  async openEntry(which) {
    await this.goTo('recent');
    await this.entryRow(which).first().getByRole('button').click();
    await expect(this.editSheet()).toBeVisible();
  }

  editSheet() { return this.page.getByRole('dialog').filter({ has: this.page.getByRole('heading', { name: 'Edit entry' }) }); }

  async editEntryForm() {
    const d = this.editSheet();
    const car = d.getByRole('combobox', { name: 'Car' });
    const oneOff = d.getByRole('checkbox', { name: 'One-off' });
    return {
      amount: await d.getByRole('textbox', { name: 'Amount (€)' }).inputValue(),
      date: await d.getByLabel('Date').inputValue(),
      // The category, or the source of income, or the type of a deposit.
      category: await d.getByRole('combobox', { name: /^(Category|Source|Type)$/ }).evaluate((s) => s.value),
      car: (await car.count()) ? await car.evaluate((s) => s.value) : null,
      oneOff: (await oneOff.count()) ? await oneOff.isChecked() : null,
      note: await d.getByRole('textbox', { name: 'Note' }).inputValue(),
    };
  }

  /** What the open edit sheet offers: { categories, cars } for an expense, { categories: [], cars: [], sources } for income,
   *  { …, types } for a deposit; without the empty choice (none: []). */
  async editChoices() {
    const d = this.editSheet();
    const options = async (name) => { const sel = d.getByRole('combobox', { name }); return (await sel.count()) ? sel.evaluate((s) => [...s.options].filter((o) => o.value).map((o) => o.text.trim())) : []; };
    const out = { categories: await options('Category'), cars: await options('Car') };
    for (const [k, name] of [['sources', 'Source'], ['types', 'Type']]) if (await d.getByRole('combobox', { name }).count()) out[k] = await options(name);
    return out;
  }

  /** Changes an entry on Recent. Returns the message shown once the script has answered (with { waitUntilSent: false }:
   *  the message shown at once). */
  async editEntry(which, changes, { waitUntilSent = true } = {}) {
    await this.openEntry(which);
    const d = this.editSheet();
    if (changes.amount != null) await d.getByRole('textbox', { name: 'Amount (€)' }).fill(String(changes.amount));
    if (changes.date) await d.getByLabel('Date').fill(changes.date);
    if (changes.category) await d.getByRole('combobox', { name: 'Category' }).selectOption(changes.category);
    if (changes.source) await d.getByRole('combobox', { name: 'Source' }).selectOption(changes.source);
    if (changes.type) await d.getByRole('combobox', { name: 'Type' }).selectOption(changes.type);
    if (changes.car !== undefined) await d.getByRole('combobox', { name: 'Car' }).selectOption(changes.car || '');
    if (changes.oneOff !== undefined) await d.getByRole('checkbox', { name: 'One-off' }).setChecked(changes.oneOff);
    if (changes.note !== undefined) await d.getByRole('textbox', { name: 'Note' }).fill(changes.note);
    await this.dismissToast();
    await d.getByRole('button', { name: 'Save changes' }).click();
    return waitUntilSent ? this.messageOnceSent() : this.nextToast();
  }

  /** The message after an edit or delete, once the script has answered it: "Entry updated." or why it wasn't. */
  async messageOnceSent() {
    await this.nextToast();
    await this.waitUntilSent();
    return this.nextToast();
  }

  /** Deletes an entry on Recent (Delete, then "Are you sure?"). Returns the message shown, as editEntry does. */
  async deleteEntry(which, { waitUntilSent = true } = {}) {
    await this.openEntry(which);
    await this.editSheet().getByRole('button', { name: 'Delete' }).click();
    await this.dismissToast();
    await this.editSheet().getByRole('button', { name: 'Are you sure?' }).click();
    return waitUntilSent ? this.messageOnceSent() : this.nextToast();
  }

  /** Clears the current message so the next one can be read. */
  async dismissToast() { await this.toast().evaluate((el) => { el.hidden = true; el.textContent = ''; }); }

  async nextToast() {
    await expect(this.toast()).toBeVisible();
    await expect(this.toast()).not.toHaveText('');
    return (await this.toast().textContent()).trim();
  }

  async closeSheet() {
    await this.page.mouse.click(5, 5); // tap the dimmed area above the sheet
    await expect(this.page.getByRole('dialog')).toBeHidden();
  }

  /* ---------- Month ---------- */

  /** The month statement and the spending by group, as numbers. */
  async monthSummary() {
    const card = this.screen().getByRole('region', { name: 'Month summary' });
    await expect(card).toBeVisible();
    const lines = (await card.innerText()).split('\n').map((s) => s.trim()).filter(Boolean);
    const after = (label) => { const i = lines.indexOf(label); return i < 0 ? undefined : parseMoney(lines[i + 1]); };
    const footnote = lines.find((l) => /% of income|invested/.test(l)) || '';
    const groups = (await this.barCard('Spending by group')).map((b) => ({ group: b.name, amount: b.amount, average: b.average }));
    return {
      income: after('Income'), spending: Math.abs(after('Spending')), regular: after('regular'), oneOff: after('one-off'), left: after('Left'),
      footnote, groups,
    };
  }

  /** Month's Income by source card: one row per source as its bar's label says, or null when the card isn't shown. */
  async incomeBySource() {
    if (!(await this.screen().getByRole('region', { name: 'Income by source' }).count())) return null;
    return (await this.barCard('Income by source')).map((b) => ({ source: b.name, amount: b.amount, average: b.average }));
  }

  // A card of bars on Month (Spending by group, Income by source), from the bars' labels.
  async barCard(name) {
    const out = [];
    for (const bar of await this.screen().getByRole('region', { name }).getByRole('img').all()) {
      const label = await bar.getAttribute('aria-label'); // "Food: 380 €, average 400 €", or "Food: 380 €" before any month is finished
      const m = /^(.*?): (.*?€)(?:, average (.*€))?$/.exec(label);
      out.push({ name: m[1], amount: parseMoney(m[2]), average: m[3] ? parseMoney(m[3]) : null });
    }
    return out;
  }

  async monthPeriod() { return (await this.screen().getByText(/^(to date|whole month)$/).textContent()).trim(); }
  monthMenu() { return this.screen().getByRole('combobox', { name: 'Month' }); }
  async pickMonth(name) { await this.monthMenu().selectOption({ label: name }); }
  async monthChoices() { return (await this.monthMenu().locator('option').allTextContents()).map((s) => s.trim()); }
  async shownMonth() { return this.monthMenu().evaluate((s) => s.options[s.selectedIndex].text); }

  /* ---------- Report → Year ---------- */

  /** Report's Month | Year switch. */
  async showReport(side) { await this.screen().getByRole('group', { name: 'Report type' }).getByRole('button', { name: side }).click(); }

  /** The year card as text and numbers. bars: one per month so far, from their labels. */
  async yearSummary() {
    const y = await this.yearCard('Spending this year');
    const bars = y.labels.map((label) => { // "March: 1,720 €, one-off 0 €, 2025: 1,900 €"
      const m = /^(\w+): (.*?€), one-off (.*?€)(?:, (\d{4}): (.*€))?$/.exec(label);
      return Object.assign({ month: m[1], spending: parseMoney(m[2]), oneOff: parseMoney(m[3]) }, m[4] ? { lastYear: parseMoney(m[5]) } : {});
    });
    return Object.assign(y.summary, { bars });
  }

  /** Year's Spending | Income switch on its chart card. */
  async showYearChart(side) { await this.screen().getByRole('group', { name: 'Chart type' }).getByRole('button', { name: side }).click(); }
  async shownYearChart() { return (await this.screen().getByRole('group', { name: 'Chart type' }).getByRole('button', { pressed: true }).textContent()).trim(); }

  /**
   * Year's Income side as text and numbers. bars: one per month so far. compareColour: 'green' or 'red' for the
   * percentage against last year. sources: the By source list, each with its total and last year's same months (and
   * the colour of its percentage).
   */
  async yearIncome() {
    const y = await this.yearCard('Income this year');
    const bars = y.labels.map((label) => { // "March: 5,400 €, 2025: 5,200 €"
      const m = /^(\w+): (.*?€)(?:, (\d{4}): (.*€))?$/.exec(label);
      return Object.assign({ month: m[1], income: parseMoney(m[2]) }, m[3] ? { lastYear: parseMoney(m[4]) } : {});
    });
    const sources = [];
    for (const item of await y.card.getByRole('list', { name: 'By source' }).getByRole('listitem').all()) {
      const [source, total, prev] = (await item.innerText()).split('\n').map((s) => s.trim()).filter(Boolean);
      const m = prev ? /^(\d{4}): (.*?€)(?: · ([+−]?\d+%))?$/.exec(prev) : null;
      const colour = m && m[3] ? { colour: await this.changeColour(item) } : {};
      sources.push(Object.assign({ source, total: parseMoney(total) }, m ? { lastYear: parseMoney(m[2]), change: m[3] || '' } : {}, colour));
    }
    return Object.assign(y.summary, { bars, sources, compareColour: await this.changeColour(y.card.locator('.y-compare').first()) });
  }

  async changeColour(where) {
    const pct = where.locator('.pos, .neg');
    if (!(await pct.count())) return null;
    return (await pct.getAttribute('class')).includes('pos') ? 'green' : 'red';
  }

  // The parts both sides of Year share: heading, total, comparison, average, the bars' labels.
  async yearCard(name) {
    const card = this.screen().getByRole('region', { name });
    await expect(card).toBeVisible();
    const lines = (await card.innerText()).split('\n').map((s) => s.trim()).filter(Boolean);
    const labels = [];
    for (const b of await card.getByRole('button').all()) {
      const label = await b.getAttribute('aria-label');
      if (label) labels.push(label); // the Spending | Income switch has none
    }
    const heading = (await card.getByRole('heading').first().textContent()).trim();
    const at = lines.indexOf(heading);
    const avg = lines.find((l) => /^avg /.test(l));
    return { card, labels, summary: {
      heading, upTo: lines[at + 1] && /^to /.test(lines[at + 1]) ? lines[at + 1] : '',
      total: parseMoney(lines.find((l) => /^[\d,.]+ €$/.test(l))),
      compare: lines.filter((l) => /^Last year, same months/.test(l) || /^·|^[+−]?\d+%$/.test(l)).join(' ').replace(/\s+·\s+/g, ' · '),
      average: avg ? parseMoney(avg.slice(4)) : null,
      text: lines.join('\n'),
    } };
  }
  async tapYearBar(month) { await this.screen().getByRole('button', { name: new RegExp('^' + month + ':') }).click(); }

  /** Report's notes: entries with an unknown category, the sheet's Баланс differing from the app's numbers. */
  reportNotes() { return this.screen().getByRole('note'); }

  /* ---------- Settings ---------- */

  /**
   * The phone was set up by an app version that signed in with Google (before the script, with its Google sign-in, its
   * file and the queue as that version kept them), and the app has just been updated: then the app opens again.
   */
  async signedInWithGoogleBeforeUpdate(file) {
    await this.page.evaluate((sheet) => {
      ['s.url', 's.key', 's.name', 's.noAccess', 'layoutOk', 'oldLayout'].forEach((k) => localStorage.removeItem(k));
      localStorage.setItem('g.sheet', JSON.stringify(sheet));
      localStorage.setItem('g.token', JSON.stringify({ value: 'old-token', exp: Date.now() + 3600e3 }));
      localStorage.setItem('g.consented', 'true');
      // That version's queue held only new entries, without an op.
      const queue = JSON.parse(localStorage.getItem('queue') || '[]').map(({ id, kind, entry }) => ({ id, kind, entry }));
      localStorage.setItem('queue', JSON.stringify(queue));
    }, { id: file.id, name: file.title });
    await this.reload();
  }

  /** The message shown instead of the screens while the script is in a yearly file, with its Connection button. */
  oldLayoutMessage() { return this.screen().getByRole('alert').filter({ hasText: 'This is a yearly file (the old layout).' }); }
  /** Taps Connection on that message: it opens Settings. */
  async openConnectionFromOldLayoutMessage() { await this.oldLayoutMessage().getByRole('button', { name: 'Connection' }).click(); }

  /** The "This is for 2025. Save it?" question before saving a date in an earlier year. */
  olderYearQuestion() { return this.page.getByRole('dialog').filter({ hasText: /This is for \d{4}\. Save it\?/ }); }

  /** Taps Save on the form as it is and answers the older-year question. Returns 'saved', 'kept' or 'cancelled'. */
  async saveAnsweringOlderYear(answer) {
    await expect(this.saveButton()).toBeEnabled();
    await this.dismissToast();
    await this.saveButton().click();
    await this.answerOlderYear(answer);
    if (answer !== 'save') return 'cancelled';
    await expect(this.toast()).toHaveText(/^(Saved: |Kept on the phone: )/);
    return (await this.toast().textContent()).startsWith('Saved') ? 'saved' : 'kept';
  }

  /** Changes an entry's date on Recent to an earlier year and answers the question. Returns the message, or null. */
  async moveEntryAnsweringOlderYear(which, date, answer) {
    await this.openEntry(which);
    const d = this.editSheet();
    await d.getByLabel('Date').fill(date);
    await this.dismissToast();
    await d.getByRole('button', { name: 'Save changes' }).click();
    await this.answerOlderYear(answer);
    if (answer !== 'save') { await expect(this.editSheet()).toBeVisible(); return null; }
    return this.nextToast();
  }

  /** Answers the older-year question: 'save' or 'cancel'. */
  async answerOlderYear(answer) {
    await expect(this.olderYearQuestion()).toBeVisible();
    await this.olderYearQuestion().getByRole('button', { name: answer === 'save' ? 'Save' : 'Cancel', exact: true }).click();
    await expect(this.olderYearQuestion()).toBeHidden();
  }

  /** The app version at the foot of Settings, as a number. */
  async appVersion() {
    await this.goTo('settings');
    const text = (await this.screen().getByText(/^(Version|Версия) \d+$/).textContent()).trim();
    return Number(text.replace(/\D/g, ''));
  }

  /** What the app keeps on this phone (browser storage), by key: to check that signing out leaves nothing behind. */
  async keptOnPhone() { return this.page.evaluate(() => Object.keys(localStorage)); }

  /** Report's error message when reading the sheet failed (shown with Try again). */
  reportError() { return this.screen().getByRole('alert'); }

  async refreshCategories() {
    await this.goTo('settings');
    await this.screen().getByRole('button', { name: 'Refresh' }).click();
    await this.expectToast('Refreshed.');
  }

  async setSetting(title, on) {
    await this.goTo('settings');
    await this.screen().getByRole('checkbox', { name: new RegExp('^' + esc(title)) }).setChecked(on);
  }

  async setLanguage(label) { await this.goTo('settings'); await this.screen().getByRole('button', { name: label }).click(); }
  async setTheme(label) { await this.goTo('settings'); await this.screen().getByRole('group', { name: /Theme|Тема/ }).getByRole('button', { name: label }).click(); }
  /** 'dark' or 'light', from how the page actually looks. */
  async appearance() {
    const rgb = await this.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const [r, g, b] = rgb.match(/\d+/g).map(Number);
    return (0.299 * r + 0.587 * g + 0.114 * b) < 128 ? 'dark' : 'light';
  }
  /** The colour Android gives the status bar while the app is open. */
  async statusBarColor() { return this.page.locator('meta[name="theme-color"]').getAttribute('content'); }
  /** The phone's own dark mode setting. */
  async setPhoneDarkMode(on) { await this.page.emulateMedia({ colorScheme: on ? 'dark' : 'light' }); }

  /** Chrome offers to install the app. Resolves to true once the install prompt has been shown. */
  async browserOffersInstall() {
    await this.page.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true });
      window.__installPrompted = false;
      e.prompt = () => { window.__installPrompted = true; };
      e.userChoice = Promise.resolve({ outcome: 'accepted' });
      window.dispatchEvent(e);
    });
    return { wasShown: () => this.page.evaluate(() => window.__installPrompted) };
  }

  /* ---------- connection ---------- */

  async goOffline() { this.offline = true; await this.context.setOffline(true); }
  async goOnline() { this.offline = false; await this.context.setOffline(false); }

  /** Moves the phone's clock forward, e.g. past the 20 seconds a read waits for the script. */
  async laterBy(ms) { this.now = new Date((this.now || Date.now()).valueOf() + ms); await this.page.clock.setFixedTime(this.now); }

  /** A tap on nothing in particular (the screen's title). */
  async tapAnywhere() { await this.page.getByRole('heading', { level: 1 }).click(); }

  /** Switching back to the app from another app. */
  async comeBackToApp() {
    await this.page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
  }
}

module.exports = { Phone, parseMoney };
