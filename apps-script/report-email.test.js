// The email report against a fake spreadsheet, mailbox and clock. Run: node --test apps-script/ (tools/check.sh runs it).
const test = require('node:test');
const assert = require('node:assert/strict');
const { runReport, monthlyNumbers, weeklyNumbers, money, diff } = require('./report-email');
const ReportCalc = require('../report-calc.js');

/* ---------- fakes ---------- */

const EPOCH = Date.UTC(1899, 11, 30);
const serial = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 864e5); };

// A sheet tab as rows of values; row 1 is the header.
class Tab {
  constructor(rows) { this.rows = rows; this.formats = {}; }
  getLastRow() { let n = this.rows.length; while (n > 0 && this.rows[n - 1].every((v) => v === '' || v == null)) n--; return n; }
  getRange(a, col, nr, nc) {
    if (typeof a === 'string') {
      const [, c1, r1, c2, r2] = a.match(/^([A-Z])(\d+)(?::([A-Z])(\d+))?$/);
      const ci = (c) => c.charCodeAt(0) - 64;
      return this.range(Number(r1), ci(c1), Number(r2 || r1) - Number(r1) + 1, ci(c2 || c1) - ci(c1) + 1);
    }
    return this.range(a, col, nr, nc);
  }
  range(r, c, nr, nc) {
    const tab = this;
    return {
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => { const row = tab.rows[r - 1 + i]; const v = row && row[c - 1 + j]; return v == null ? '' : v; })),
      setValue(v) { while (tab.rows.length < r) tab.rows.push([]); tab.rows[r - 1][c - 1] = v; return this; },
      setNumberFormat(f) { tab.formats[r + ':' + c] = f; return this; },
    };
  }
}

/** The file for all years with an Имейл tab at its start values, and the given entries. */
function book({ expenses = [], income = [], invest = [], email = {}, noEmailTab = false } = {}) {
  const e = Object.assign({ monthly: true, day: 2, weekly: false, sendNow: false, lastMonth: '', lastWeek: '' }, email);
  const tabs = {
    'Записи': new Tab([['Дата', 'Сума', 'Категория', 'Кола', 'Еднократен', 'Бележка']].concat(expenses.map((x) => [serial(x.date), x.amount, x.cat, '', !!x.oneOff, x.note || '']))),
    'Приходи': new Tab([['Дата', 'Сума', 'Източник', 'Бележка']].concat(income.map((x) => [serial(x.date), x.amount, 'заплата', '']))),
    'Инвестиции': new Tab([['Дата', 'Сума', 'Тип', 'Бележка']].concat(invest.map((x) => [serial(x.date), x.amount, 'Злато', '']))),
    'Категории': new Tab([['Категория', 'Група'], ['храна', 'Храна'], ['ток', 'Дом'], ['гориво', 'Коли'], ['почивки', 'Свободно време']]),
  };
  if (!noEmailTab) {
    tabs['Имейл'] = new Tab([
      ['Настройка', 'Стойност'], ['Месечен отчет', e.monthly], ['Ден от месеца', e.day], ['Седмичен отчет (понеделник)', e.weekly],
      ['Изпрати месечния отчет сега', e.sendNow], ['Последен месечен', e.lastMonth], ['Последна седмица', e.lastWeek],
    ]);
  }
  return { tabs, getSheetByName: (n) => tabs[n] || null, email: (row) => tabs['Имейл'].rows[row - 1][1] };
}

// Sofia's clock: weekday from the date (1 Monday … 7 Sunday).
function at(iso, hour) {
  const [year, month, day] = iso.split('-').map(Number);
  const wd = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return { year, month, day, hour, weekday: wd === 0 ? 7 : wd };
}

function run(b, iso, hour) {
  const outbox = [];
  runReport({ book: b, send: (m) => outbox.push(m), now: at(iso, hour), isoOfDate: () => assert.fail('no Date cells here') });
  return outbox;
}

const exp = (date, amount, cat = 'храна', more = {}) => Object.assign({ date, amount, cat }, more);

/* ---------- when the monthly email goes out ---------- */

test('the monthly email goes out on the chosen day in the 8:00 hour, once', () => {
  const b = book({ expenses: [exp('2026-11-05', 40)] });
  const first = run(b, '2026-12-02', 8);
  assert.equal(first.length, 1);
  assert.equal(first[0].subject, 'Разходи: ноември 2026');
  assert.equal(b.email(6), '2026-11');
  assert.equal(b.tabs['Имейл'].formats['6:2'], '@');
  assert.equal(run(b, '2026-12-02', 8).length, 0, 'a second run in the same hour sends nothing');
});

test('nothing is sent on other days, other hours, or with monthly switched off', () => {
  const b = book({ expenses: [exp('2026-11-05', 40)] });
  assert.equal(run(b, '2026-12-01', 8).length, 0);
  assert.equal(run(b, '2026-12-03', 8).length, 0);
  assert.equal(run(b, '2026-12-02', 7).length, 0);
  assert.equal(run(b, '2026-12-02', 9).length, 0);
  assert.equal(run(book({ expenses: [exp('2026-11-05', 40)], email: { monthly: false } }), '2026-12-02', 8).length, 0);
  assert.equal(run(book({ email: { day: 15 } }), '2026-12-15', 8).length, 1, 'the day set in Имейл');
});

test('without the Имейл tab nothing happens', () => {
  assert.equal(run(book({ noEmailTab: true }), '2026-12-02', 8).length, 0);
});

test('an empty or unreadable Имейл value falls back to its start value', () => {
  const b = book({ email: { monthly: '', day: 'abc', weekly: '', sendNow: '' } });
  assert.equal(run(b, '2026-12-02', 8).length, 1, 'monthly on, on the 2nd');
  const w = book({ email: { monthly: '', day: 40, weekly: '' } });
  assert.equal(run(w, '2026-12-07', 8).length, 0, 'weekly off, and day 40 counts as the 2nd');
});

/* ---------- the monthly numbers ---------- */

test('its numbers match report-calc.js: statement, 12-month average, same month last year, groups, top 5', () => {
  const expenses = [
    exp('2026-11-03', 100), exp('2026-11-10', 300, 'гориво', { note: 'пълен резервоар' }), exp('2026-11-20', 500, 'почивки', { oneOff: true, note: 'хотел' }),
    exp('2026-11-21', 20, 'ток'), exp('2026-11-22', 60, ''), exp('2026-11-23', 10, 'стара категория'), exp('2026-11-24', 5),
    exp('2025-11-15', 400), // same month last year, and the first of the 12 months before (Nov 2025 – Oct 2026)
    exp('2026-01-15', 240), exp('2025-12-01', 120, 'ток'),
    exp('2026-12-01', 999), // after the month: not counted
  ];
  const data = { entries: expenses.map((e) => ({ date: e.date, amount: e.amount, cat: e.cat, oneOff: !!e.oneOff, note: e.note || '' })), income: [{ date: '2026-11-10', amount: 2000 }], invest: [{ date: '2026-11-12', amount: 150 }] };
  const cats = [{ name: 'храна', group: 'Храна' }, { name: 'ток', group: 'Дом' }, { name: 'гориво', group: 'Коли' }, { name: 'почивки', group: 'Свободно време' }];
  const n = monthlyNumbers(Object.assign({ cats }, data), 2026, 11);

  const st = ReportCalc.calcYear(data, cats, 0, 2026)[10];
  assert.deepEqual(n.statement, { income: st.income, spend: st.spend, oneOff: st.oneOff, regular: st.regular, invested: st.invested, left: st.left });
  assert.deepEqual(n.statement, { income: 2000, spend: 995, oneOff: 500, regular: 495, invested: 150, left: 1005 });
  assert.equal(n.avg12, (400 + 120 + 240) / 12, 'November 2025 to October 2026');
  assert.equal(n.lastYear, 400);

  const g = Object.fromEntries(n.groups.map((x) => [x.name, x]));
  assert.equal(g['Храна'].amount, 105);
  assert.equal(g['Храна'].avg, (400 + 240) / 12);
  assert.equal(g['Дом'].amount, 20);
  assert.equal(g['Дом'].avg, 10);
  assert.equal(g[ReportCalc.UNKNOWN].amount, 70, 'empty and unlisted categories count as Непозната категория');
  assert.deepEqual(n.groups.map((x) => x.amount), [500, 300, 105, 70, 20], 'biggest first');

  assert.deepEqual(n.top.map((e) => [e.date, e.amount, e.cat, e.note]), [
    ['2026-11-20', 500, 'почивки', 'хотел'], ['2026-11-10', 300, 'гориво', 'пълен резервоар'], ['2026-11-03', 100, 'храна', ''],
    ['2026-11-22', 60, '', ''], ['2026-11-21', 20, 'ток', ''],
  ]);
});

test('January compares with the 12 months of the year before', () => {
  const b = book({ expenses: [exp('2027-01-10', 300), exp('2026-01-20', 1200), exp('2026-02-05', 120), exp('2025-12-31', 9999)] });
  const sent = run(b, '2027-02-02', 8);
  assert.equal(sent[0].subject, 'Разходи: януари 2027');
  const cats = [{ name: 'храна', group: 'Храна' }];
  const data = { cats, entries: [exp('2027-01-10', 300), exp('2026-01-20', 1200), exp('2026-02-05', 120), exp('2025-12-31', 9999)].map((e) => Object.assign({ oneOff: false, note: '' }, e)), income: [], invest: [] };
  const n = monthlyNumbers(data, 2027, 1);
  assert.equal(n.avg12, (1200 + 120) / 12, 'January to December 2026');
  assert.equal(n.lastYear, 1200);
});

test('the monthly email is formatted: statement, comparisons in € and %, groups, top 5, the closing line', () => {
  const b = book({
    expenses: [exp('2026-11-03', 1240), exp('2026-11-04', 60, ''), exp('2025-11-05', 1000)],
    income: [{ date: '2026-11-01', amount: 3000 }], invest: [{ date: '2026-11-02', amount: 200 }],
  });
  const [m] = run(b, '2026-12-02', 8);
  for (const s of ['Сметка на месеца', 'Приходи', 'в т.ч. еднократни', 'редовни', 'Вложено в инвестиции', 'Остават',
    'Средно за последните 12 месеца', 'Същият месец миналата година', 'По групи', 'Непозната категория', 'Най-големите разходи',
    'Записите, които още чакат на някой телефон, не са включени.']) {
    assert.ok(m.htmlBody.includes(s), s);
    assert.ok(m.body.includes(s.toUpperCase()) || m.body.includes(s), s + ' (plain text)');
  }
  assert.ok(m.htmlBody.includes(money(1300)), '1 300 €');
  assert.ok(m.htmlBody.includes(diff(1300, 1000)), 'same month last year: +300 € (+30%)');
  assert.equal(diff(1300, 1000), '+300 € (+30%)');
  assert.equal(money(-1240.4), '−1 240 €');
});

test('a month with no entries gets the short note', () => {
  const [m] = run(book({ expenses: [exp('2026-10-05', 40)] }), '2026-12-02', 8);
  assert.equal(m.subject, 'Разходи: ноември 2026');
  assert.equal(m.body, 'Няма записи за ноември 2026.');
});

/* ---------- send one now ---------- */

test('send one now sends last month\'s report at the next run and clears the tick; the scheduled one still goes out', () => {
  const b = book({ expenses: [exp('2026-11-05', 40)], email: { sendNow: true } });
  const now = run(b, '2026-12-01', 14);
  assert.equal(now.length, 1);
  assert.equal(now[0].subject, 'Разходи: ноември 2026');
  assert.equal(b.email(5), false, 'the tick is cleared');
  assert.equal(b.email(6), '', 'it doesn\'t count as the scheduled email');
  assert.equal(run(b, '2026-12-01', 15).length, 0);
  assert.equal(run(b, '2026-12-02', 8).length, 1, 'the scheduled one on the chosen day');
  assert.equal(b.email(6), '2026-11');
});

test('send one now on the scheduled hour sends one email for both', () => {
  const b = book({ expenses: [exp('2026-11-05', 40)], email: { sendNow: true } });
  assert.equal(run(b, '2026-12-02', 8).length, 1);
  assert.equal(b.email(5), false);
  assert.equal(b.email(6), '2026-11');
});

/* ---------- the weekly email ---------- */

test('the weekly email goes out on Mondays only when switched on, once per week', () => {
  const expenses = [exp('2026-12-01', 30)];
  assert.equal(run(book({ expenses }), '2026-12-07', 8).length, 0, 'off by default');
  const b = book({ expenses, email: { weekly: true } });
  assert.equal(run(b, '2026-12-06', 8).length, 0, 'Sunday');
  assert.equal(run(b, '2026-12-07', 9).length, 0, 'other hour');
  const [w] = run(b, '2026-12-07', 8);
  assert.equal(w.subject, 'Разходи: седмица 30 ное – 6 дек');
  assert.equal(b.email(7), '2026-11-30');
  assert.equal(b.tabs['Имейл'].formats['7:2'], '@');
  assert.equal(run(b, '2026-12-07', 8).length, 0, 'once per week');
});

test('the weekly email has the week\'s spending, its top 3 groups and the average week', () => {
  const entries = [
    exp('2026-11-30', 50), exp('2026-12-06', 70), exp('2026-12-02', 100, 'гориво'), exp('2026-12-03', 30, 'ток'), exp('2026-12-04', 10, 'почивки'),
    exp('2026-12-05', 25, ''), exp('2026-11-29', 5200), exp('2026-12-07', 999), exp('2025-11-30', 7777),
  ].map((e) => Object.assign({ oneOff: false, note: '' }, e));
  const cats = [{ name: 'храна', group: 'Храна' }, { name: 'ток', group: 'Дом' }, { name: 'гориво', group: 'Коли' }, { name: 'почивки', group: 'Свободно време' }];
  const n = weeklyNumbers({ cats, entries, income: [], invest: [] }, '2026-11-30');
  assert.equal(n.spend, 285);
  assert.deepEqual(n.top, [{ name: 'Храна', amount: 120 }, { name: 'Коли', amount: 100 }, { name: 'Дом', amount: 30 }]);
  assert.equal(n.avgWeek, 5200 / 52, 'the 52 weeks before the week (2025-11-30 is just outside)');

  const b = book({ expenses: entries, email: { weekly: true, monthly: false } });
  const [w] = run(b, '2026-12-07', 8);
  assert.ok(w.htmlBody.includes(money(285)) && w.htmlBody.includes('Храна') && w.htmlBody.includes(diff(285, 100)));
  assert.ok(!w.htmlBody.includes('Свободно време'), 'only the top 3');
});

test('a week with no entries gets the short note', () => {
  const [w] = run(book({ email: { weekly: true } }), '2026-12-07', 8);
  assert.equal(w.body, 'Няма записи за седмицата 30 ное – 6 дек.');
});

test('the weekly and monthly emails can go out in the same run', () => {
  // 2 November 2026 is a Monday.
  const b = book({ expenses: [exp('2026-10-28', 40)], email: { weekly: true } });
  assert.deepEqual(run(b, '2026-11-02', 8).map((m) => m.subject), ['Разходи: октомври 2026', 'Разходи: седмица 26 окт – 1 ное']);
});

/* ---------- reading the sheet ---------- */

test('date cells as Apps Script gives them (Date objects) and dd.mm.yyyy text are read', () => {
  const b = book();
  b.tabs['Записи'].rows.push([new Date(Date.UTC(2026, 10, 5)), 40, 'храна', '', false, ''], ['06.11.2026', 2, 'храна', '', false, '']);
  const out = [];
  runReport({ book: b, send: (m) => out.push(m), now: at('2026-12-02', 8), isoOfDate: (d) => d.toISOString().slice(0, 10) });
  assert.ok(out[0].htmlBody.includes(money(42)));
});
