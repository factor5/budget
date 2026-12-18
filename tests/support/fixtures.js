// What every spec gets: a fake Google account with the budget file for all years in it, and a phone.
//
//   test('…', async ({ phone, budget, google, newPhone }) => { … })
//
//   google   – the fake Google (Drive, and the sheet's Apps Script web app on each file) shared by all phones
//   budget   – "budget all years" in that Drive (tests/support/budget.js)
//   phone    – the app opened on a phone, connected to the budget's script with a key of its own
//   newPhone – opens the app on another phone. Options: connect: false (stop before connecting),
//              demo: true, english: false (keep the Bulgarian default), sheet: another file's title (its script)
//
// Options (test.use): now – the phones' date and time; budgetOptions – what the budget starts with.

const base = require('@playwright/test');
const { devices } = base;
const { FakeGoogle } = require('./fake-google');
const { createBudget } = require('./budget');
const { Phone } = require('./phone');

const test = base.test.extend({
  now: ['2026-03-18T10:00:00+02:00', { option: true }],
  budgetOptions: [{}, { option: true }],

  google: async ({}, use) => { await use(new FakeGoogle()); },

  budget: async ({ google, budgetOptions }, use) => {
    await use(createBudget(google, 'budget all years', budgetOptions));
  },

  newPhone: async ({ browser, context, google, budget, now }, use, testInfo) => {
    const opened = [];
    const make = async ({ connect = true, demo = false, sheet = budget.title, english = true } = {}) => {
      // The first phone uses the test's own browser context, so it gets traces on failure.
      const ctx = opened.length === 0 ? context : await browser.newContext({
        ...devices['Pixel 7'],
        baseURL: testInfo.project.use.baseURL,
        timezoneId: testInfo.project.use.timezoneId,
        serviceWorkers: 'block',
      });
      const page = ctx === context ? (context.pages()[0] || await context.newPage()) : await ctx.newPage();
      const phone = new Phone({ context: ctx, page, google, name: 'phone ' + (opened.length + 1) });
      opened.push(phone);
      phone.now = new Date(now);
      await ctx.clock.setFixedTime(phone.now);
      await google.attach(ctx, phone);
      await phone.open({ demo, english });
      if (connect && !demo) {
        const script = google.script(google.file(sheet));
        await phone.connect(script.url, script.addPhone(phone.name));
      }
      return phone;
    };
    await use(make);
    for (const p of opened.slice(1)) await p.context.close();
  },

  phone: async ({ newPhone }, use) => { await use(await newPhone()); },
});

module.exports = { test, expect: base.expect };
