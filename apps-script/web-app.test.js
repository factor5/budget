// The web app (web-app.js) against a fake spreadsheet, Script Properties, cache and lock.
// Run: node --test apps-script/ (tools/check.sh runs it).
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

// The two Apps Script enums web-app.js uses, as Google's reference names them.
global.SpreadsheetApp = { Dimension: { ROWS: 'ROWS' }, CopyPasteType: { PASTE_FORMAT: 'PASTE_FORMAT' } };
const { WebApp } = require('./web-app');

/* ---------- fakes ---------- */

const EPOCH = Date.UTC(1899, 11, 30);
const serial = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 864e5); };
const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

// A tab as Apps Script shows it: getValues() gives '' for empty cells, number formats travel with their cells.
// Every change checks that the script holds its lock, as all writes must.
class Sheet {
  constructor(book, rows) { this.book = book; this.cells = rows.map((r) => r.slice()); this.fmt = rows.map((r) => r.map(() => null)); }
  getLastRow() { let n = this.cells.length; while (n > 0 && this.cells[n - 1].every((v) => v === '' || v == null)) n--; return n; }
  getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); }
  deleteRow(r) { this.changing(); this.cells.splice(r - 1, 1); this.fmt.splice(r - 1, 1); }
  changing() { if (!this.book.lock.held) throw new Error('changed the sheet without the lock'); }
  ensure(r) { while (this.cells.length < r) { this.cells.push([]); this.fmt.push([]); } }
  value(r, c) { const row = this.cells[r - 1]; const v = row && row[c - 1]; return v == null ? '' : v; }
  format(r, c) { const row = this.fmt[r - 1]; return (row && row[c - 1]) || null; }
}
class Range {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  each(f) { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) f(this.r + i, this.c + j, i, j); }
  getValues() { return Array.from({ length: this.nr }, (_, i) => Array.from({ length: this.nc }, (_, j) => this.sh.value(this.r + i, this.c + j))); }
  setValues(v) { this.sh.changing(); this.each((r, c, i, j) => { this.sh.ensure(r); this.sh.cells[r - 1][c - 1] = v[i][j]; }); return this; }
  setNumberFormat(f) { this.sh.changing(); this.each((r, c) => { this.sh.ensure(r); this.sh.fmt[r - 1][c - 1] = f; }); return this; }
  // Shifts these columns' cells (values and formats) down from this row; other columns stay.
  insertCells(dim) {
    assert.equal(dim, 'ROWS');
    this.sh.changing();
    const last = Math.max(this.sh.cells.length, this.r);
    this.sh.ensure(last + this.nr);
    for (let row = last + this.nr; row >= this.r + this.nr; row--) {
      for (let c = this.c; c < this.c + this.nc; c++) {
        this.sh.cells[row - 1][c - 1] = this.sh.value(row - this.nr, c);
        this.sh.fmt[row - 1][c - 1] = this.sh.format(row - this.nr, c);
      }
    }
    this.each((r, c) => { this.sh.cells[r - 1][c - 1] = ''; this.sh.fmt[r - 1][c - 1] = null; });
    return this;
  }
  copyTo(dest, type, transposed) {
    assert.equal(type, 'PASTE_FORMAT'); assert.equal(transposed, false);
    this.sh.changing();
    this.each((r, c, i, j) => { this.sh.ensure(dest.r + i); this.sh.fmt[dest.r + i - 1][dest.c + j - 1] = this.sh.format(r, c); });
  }
}

const DATE_FMT = 'dd.mm.yyyy';
const expRow = (e) => [serial(e.date), e.amount, e.cat, e.car || '', !!e.oneOff, e.note || ''];
const otherRow = (e) => [serial(e.date), e.amount, e.cat, e.note || ''];

/** "budget all years" with a few entries, its lists and Баланс for 2026. */
function book({ expenses = [], income = [], invest = [] } = {}) {
  const b = { lock: { held: false, waits: 0, waitLock() { this.held = true; this.waits++; }, releaseLock() { this.held = false; } } };
  const lists = [['Категория', 'Група', 'Вид', 'Активна', '', 'Кола', 'Активна', '', 'Източник', '', 'Тип']];
  [['храна', 'Храна', '', '', '', 'ML', '', '', 'заплата', '', 'Злато'], ['гориво', 'Коли', '', '', '', 'Тойота', 'не', '', 'бонуси', '', 'Кеш'], ['ипотека', 'Дом', '', 'не']]
    .forEach((r) => lists.push(r));
  const balance = [['Година', 2026]];
  balance.push([], [], ['', 'яну', 'фев'], ['Приходи', 5000, 5100], ['Разходи', 1800, 1700]);
  b.tabs = {
    'Записи': new Sheet(b, [['Дата', 'Сума', 'Категория', 'Кола', 'Еднократен', 'Бележка']].concat(expenses.map(expRow))),
    'Приходи': new Sheet(b, [['Дата', 'Сума', 'Източник', 'Бележка']].concat(income.map(otherRow))),
    'Инвестиции': new Sheet(b, [['Дата', 'Сума', 'Тип', 'Бележка']].concat(invest.map(otherRow))),
    'Категории': new Sheet(b, lists),
    'Баланс': new Sheet(b, balance),
  };
  Object.values(b.tabs).forEach((t) => { for (let r = 2; r <= t.cells.length; r++) if (t !== b.tabs['Категории'] && t !== b.tabs['Баланс']) t.fmt[r - 1][0] = DATE_FMT; });
  b.getName = () => 'budget all years';
  b.getSheetByName = (n) => b.tabs[n] || null;
  return b;
}

// Script Properties and the script cache, as Apps Script's PropertiesService and CacheService give them.
function properties() {
  const m = new Map();
  return { getProperty: (k) => (m.has(k) ? m.get(k) : null), setProperty(k, v) { m.set(k, String(v)); return this; }, deleteProperty(k) { m.delete(k); return this; }, getProperties: () => Object.fromEntries(m), map: m };
}
function cache() {
  const m = new Map();
  return { get: (k) => (m.has(k) ? m.get(k).value : null), put: (k, value, seconds) => { m.set(k, { value, seconds }); }, map: m };
}

/** A phone with a key, a sheet and the script around them. */
function setup(data) {
  const b = book(data);
  const props = properties();
  const today = { iso: '2026-03-18' };
  const env = { book: b, props, cache: cache(), lock: b.lock, hash: sha256, isoOfDate: () => assert.fail('no Date cells here') };
  Object.defineProperty(env, 'today', { get: () => today.iso });
  const key = 'k-' + Math.random().toString(36).slice(2);
  WebApp.addPhone(props, 'iPhone', sha256(key));
  props.setProperty('used:' + sha256(key), '2026-03-01');
  const call = (req) => WebApp.handle(env, JSON.stringify(Object.assign({ key }, req)));
  return { b, props, env, key, call, today, tab: (n) => b.tabs[n] };
}

/* ---------- keys ---------- */

test('hello answers with the file name for a known key', () => {
  const { call } = setup();
  assert.deepEqual(call({ op: 'hello' }), { ok: true, name: 'budget all years' });
});

test('a wrong, missing or removed key is refused before anything is read or written', () => {
  const { env, props, key, b } = setup({ expenses: [{ date: '2026-03-01', amount: 10, cat: 'храна' }] });
  const ask = (req) => WebApp.handle(env, JSON.stringify(req));
  assert.deepEqual(ask({ key: 'nope', op: 'hello' }), { ok: false, code: 'bad-key' });
  assert.deepEqual(ask({ op: 'hello' }), { ok: false, code: 'bad-key' });
  WebApp.removePhone(props, WebApp.listPhones(props)[0].id);
  assert.deepEqual(ask({ key, op: 'append', id: 'a1', kind: 'expense', entry: { date: '2026-03-18', amount: 5, cat: 'храна' } }), { ok: false, code: 'bad-key' });
  assert.equal(b.tabs['Записи'].getLastRow(), 2, 'nothing written');
});

test('keys are kept only as their SHA-256 hash, with the phone name and the day it was last used', () => {
  const { props, key, call, today } = setup();
  const stored = JSON.stringify(props.getProperties());
  assert.ok(!stored.includes(key), 'the key itself is not stored');
  assert.ok(stored.includes(sha256(key)));
  assert.deepEqual(WebApp.listPhones(props), [{ id: sha256(key), name: 'iPhone', lastUsed: '2026-03-01' }]);
  call({ op: 'hello' });
  assert.equal(WebApp.listPhones(props)[0].lastUsed, '2026-03-18');
  today.iso = '2026-03-20';
  call({ op: 'hello' });
  assert.equal(WebApp.listPhones(props)[0].lastUsed, '2026-03-20');
});

test('adding and removing phones: each has its own key, removing one leaves the other working', () => {
  const { props, env, key, call } = setup();
  WebApp.addPhone(props, 'Android на Деси', sha256('second-key'));
  assert.deepEqual(WebApp.listPhones(props).map((p) => p.name), ['Android на Деси', 'iPhone']);
  WebApp.removePhone(props, sha256(key));
  assert.deepEqual(call({ op: 'hello' }), { ok: false, code: 'bad-key' });
  assert.deepEqual(WebApp.handle(env, JSON.stringify({ key: 'second-key', op: 'hello' })).ok, true);
  assert.deepEqual(WebApp.listPhones(props), [{ id: sha256('second-key'), name: 'Android на Деси', lastUsed: '2026-03-18' }]);
  assert.equal(props.getProperty('used:' + sha256(key)), null, 'nothing of the removed phone is left');
});

test('a phone removed while its call is being answered stays removed', () => {
  const { props, key, call } = setup();
  const realGet = props.getProperty;
  // Премахни телефон runs between the key check and noting the day.
  props.getProperty = (k) => { const v = realGet(k); if (k === 'phone:' + sha256(key)) WebApp.removePhone(props, sha256(key)); return v; };
  call({ op: 'hello' });
  props.getProperty = realGet;
  assert.deepEqual(WebApp.listPhones(props), []);
  assert.deepEqual(call({ op: 'hello' }), { ok: false, code: 'bad-key' });
});

test('a new key is long and random', () => {
  const uuid = () => crypto.randomUUID();
  const a = WebApp.newKey(uuid), b = WebApp.newKey(uuid);
  assert.notEqual(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
});

test('the hash Apps Script computes (signed bytes) is written as plain hex', () => {
  const bytes = [...crypto.createHash('sha256').update('ключ', 'utf8').digest()].map((x) => (x > 127 ? x - 256 : x));
  assert.equal(WebApp.hexOf(bytes), sha256('ключ'));
});

test('a body that is not JSON, or an unknown op, is a bad request', () => {
  const { env, call } = setup();
  assert.deepEqual(WebApp.handle(env, 'not json'), { ok: false, code: 'bad-request' });
  assert.deepEqual(WebApp.handle(env, ''), { ok: false, code: 'bad-request' });
  assert.deepEqual(call({ op: 'drop' }), { ok: false, code: 'bad-request' });
});

/* ---------- reads ---------- */

const MARCH = {
  expenses: [{ date: '2026-03-01', amount: 40, cat: 'храна' }, { date: '2026-03-02', amount: 90, cat: 'гориво', car: 'ML', oneOff: true, note: 'гуми' }],
  income: [{ date: '2026-03-01', amount: 5000, cat: 'заплата' }],
  invest: [{ date: '2026-03-05', amount: 300, cat: 'Злато', note: 'монета' }],
};

test('loadAll gives the year, the lists and every entry as rows from row 2, as the app read them from Google', () => {
  const { call, tab } = setup(MARCH);
  const r = call({ op: 'loadAll' });
  assert.equal(r.ok, true);
  assert.equal(r.year, 2026);
  assert.deepEqual(r.entries, [[serial('2026-03-01'), 40, 'храна', '', false, ''], [serial('2026-03-02'), 90, 'гориво', 'ML', true, 'гуми']]);
  assert.deepEqual(r.income, [[serial('2026-03-01'), 5000, 'заплата', '']]);
  assert.deepEqual(r.invest, [[serial('2026-03-05'), 300, 'Злато', 'монета']]);
  // Категории A2:D101, F2:G21, I2:I15, K2:K12.
  assert.deepEqual(r.cats, [['храна', 'Храна', '', ''], ['гориво', 'Коли', '', ''], ['ипотека', 'Дом', '', 'не']]);
  assert.deepEqual(r.cars, [['ML', ''], ['Тойота', 'не']]);
  assert.deepEqual(r.sources, [['заплата'], ['бонуси']]);
  assert.deepEqual(r.types, [['Злато'], ['Кеш']]);
  assert.equal(r.balance, undefined, 'Баланс only when asked');
});

test('loadAll with balance adds Баланс A4:O21', () => {
  const { call } = setup(MARCH);
  const r = call({ op: 'loadAll', balance: true });
  assert.equal(r.balance.length, 18);
  assert.deepEqual(r.balance[0].slice(0, 3), ['', 'яну', 'фев']);
  assert.deepEqual(r.balance[1].slice(0, 3), ['Приходи', 5000, 5100]);
  assert.equal(r.balance[0].length, 15);
});

test('a file of the old yearly layout has no year: loadAll says so', () => {
  const { call, tab } = setup(MARCH);
  tab('Баланс').cells[0][1] = '';
  assert.equal(call({ op: 'loadAll' }).year, null);
});

test('date cells come as day numbers, as the app read them from Google', () => {
  const { call, tab, env } = setup();
  tab('Записи').cells.push([new Date(Date.UTC(2026, 2, 18)), 12, 'храна', '', false, '']);
  env.isoOfDate = (d) => d.toISOString().slice(0, 10);
  assert.deepEqual(call({ op: 'loadEntries' }).rows, [[serial('2026-03-18'), 12, 'храна', '', false, '']]);
});

test('loadEntries reads one tab: expenses by default, income or deposits by kind', () => {
  const { call } = setup(MARCH);
  assert.equal(call({ op: 'loadEntries' }).rows.length, 2);
  assert.deepEqual(call({ op: 'loadEntries', kind: 'income' }).rows, [[serial('2026-03-01'), 5000, 'заплата', '']]);
  assert.deepEqual(call({ op: 'loadEntries', kind: 'invest' }).rows, [[serial('2026-03-05'), 300, 'Злато', 'монета']]);
  assert.deepEqual(call({ op: 'loadEntries', kind: 'other' }), { ok: false, code: 'bad-request' });
});

test('reads take no lock', () => {
  const { call, b } = setup(MARCH);
  call({ op: 'loadAll', balance: true }); call({ op: 'loadEntries' });
  assert.equal(b.lock.waits, 0);
});

/* ---------- writes ---------- */

const EXP = { date: '2026-03-18', amount: 12.5, cat: 'храна', car: '', oneOff: false, note: 'хляб' };
const at = (row, e) => Object.assign({ row }, e);

test('append inserts its row at the first empty row of column A, with the formats of the row above', () => {
  const { call, tab, b } = setup(MARCH);
  const t = tab('Записи');
  t.cells[1][7] = 'бележка до таблицата'; // a cell beside the data, in column H: stays where it is
  t.fmt[2][4] = 'checkbox';
  const r = call({ op: 'append', id: 'op-1', kind: 'expense', entry: EXP });
  assert.deepEqual(r, { ok: true, row: 4 });
  assert.deepEqual(t.getRange(4, 1, 1, 6).getValues()[0], [serial('2026-03-18'), 12.5, 'храна', '', false, 'хляб']);
  assert.equal(t.format(4, 1), DATE_FMT);
  assert.equal(t.format(4, 5), 'checkbox', 'checkbox copied from the row above');
  assert.equal(t.value(2, 8), 'бележка до таблицата');
  assert.equal(b.lock.held, false, 'the lock is let go');
  assert.equal(b.lock.waits, 1);
});

test('append to a tab with only its header goes to row 2, with the formats of the row below and the date as a date', () => {
  const { call, tab } = setup();
  tab('Приходи').ensure(2); tab('Приходи').fmt[1] = ['money-fmt', 'money-fmt']; // the template's empty row 2
  assert.deepEqual(call({ op: 'append', id: 'op-1', kind: 'income', entry: { date: '2026-03-01', amount: 5000, cat: 'заплата', note: '' } }), { ok: true, row: 2 });
  assert.deepEqual(tab('Приходи').getRange(2, 1, 1, 4).getValues()[0], [serial('2026-03-01'), 5000, 'заплата', '']);
  assert.equal(tab('Приходи').format(2, 1), DATE_FMT);
  assert.equal(tab('Приходи').format(2, 2), 'money-fmt');
});

test('append of a deposit goes to Инвестиции', () => {
  const { call, tab } = setup(MARCH);
  assert.deepEqual(call({ op: 'append', id: 'op-1', kind: 'invest', entry: { date: '2026-03-18', amount: 200, cat: 'Кеш', note: 'спестени' } }), { ok: true, row: 3 });
  assert.deepEqual(tab('Инвестиции').getRange(3, 1, 1, 4).getValues()[0], [serial('2026-03-18'), 200, 'Кеш', 'спестени']);
});

test('a write without an id, of an unknown kind or with a broken entry is a bad request and writes nothing', () => {
  const { call, tab } = setup(MARCH);
  const bad = [
    { op: 'append', kind: 'expense', entry: EXP },
    { op: 'append', id: 'x', kind: 'gift', entry: EXP },
    { op: 'append', id: 'x', kind: 'expense', entry: Object.assign({}, EXP, { date: '18.03.2026' }) },
    { op: 'append', id: 'x', kind: 'expense', entry: Object.assign({}, EXP, { amount: '12' }) },
    { op: 'append', id: 'x', kind: 'expense', entry: Object.assign({}, EXP, { cat: '' }) },
    { op: 'update', id: 'x', kind: 'expense', entry: EXP },
    { op: 'remove', id: 'x', kind: 'expense', orig: at(1, EXP) },
  ];
  bad.forEach((req) => assert.deepEqual(call(req), { ok: false, code: 'bad-request' }, JSON.stringify(req)));
  assert.equal(tab('Записи').getLastRow(), 3);
});

test('update writes the row that still holds the entry', () => {
  const { call, tab } = setup(MARCH);
  const orig = at(3, Object.assign({}, MARCH.expenses[1], { note: 'гуми' }));
  const r = call({ op: 'update', id: 'op-1', kind: 'expense', orig, entry: Object.assign({}, EXP, { amount: 95 }) });
  assert.deepEqual(r, { ok: true, row: 3 });
  assert.deepEqual(tab('Записи').getRange(3, 1, 1, 6).getValues()[0], [serial('2026-03-18'), 95, 'храна', '', false, 'хляб']);
});

test('update finds its entry moved by another phone and writes it where it is now', () => {
  const { call, tab } = setup(MARCH);
  tab('Записи').cells.splice(1, 0, expRow({ date: '2026-02-28', amount: 7, cat: 'храна' })); // another phone added a row above
  const orig = at(2, MARCH.expenses[0]);
  assert.deepEqual(call({ op: 'update', id: 'op-1', kind: 'expense', orig, entry: Object.assign({}, MARCH.expenses[0], { amount: 41 }) }), { ok: true, row: 3 });
  assert.equal(tab('Записи').value(3, 2), 41);
  assert.equal(tab('Записи').value(2, 2), 7);
});

test('update and remove refuse an entry no row holds any more, and write nothing', () => {
  const { call, tab } = setup(MARCH);
  tab('Записи').cells[1][1] = 45; // changed in the sheet
  const before = JSON.stringify(tab('Записи').cells);
  const orig = at(2, MARCH.expenses[0]);
  assert.deepEqual(call({ op: 'update', id: 'op-1', kind: 'expense', orig, entry: EXP }), { ok: false, code: 'row-changed' });
  assert.deepEqual(call({ op: 'remove', id: 'op-2', kind: 'expense', orig }), { ok: false, code: 'row-changed' });
  assert.equal(JSON.stringify(tab('Записи').cells), before);
});

test('remove deletes the whole row that holds the entry', () => {
  const { call, tab } = setup(MARCH);
  assert.deepEqual(call({ op: 'remove', id: 'op-1', kind: 'expense', orig: at(2, MARCH.expenses[0]) }), { ok: true, row: 2 });
  assert.equal(tab('Записи').getLastRow(), 2);
  assert.equal(tab('Записи').value(2, 3), 'гориво');
});

test('remove of income or a deposit checks and deletes on its own tab', () => {
  const { call, tab } = setup(MARCH);
  assert.deepEqual(call({ op: 'remove', id: 'op-1', kind: 'invest', orig: at(2, MARCH.invest[0]) }), { ok: true, row: 2 });
  assert.equal(tab('Инвестиции').getLastRow(), 1);
  assert.deepEqual(call({ op: 'remove', id: 'op-2', kind: 'income', orig: at(2, Object.assign({}, MARCH.income[0], { amount: 1 })) }), { ok: false, code: 'row-changed' });
  assert.equal(tab('Приходи').getLastRow(), 2);
});

test('a repeated id answers with the earlier result and writes once, for 6 hours', () => {
  const { call, tab, env } = setup(MARCH);
  const req = { op: 'append', id: 'op-7', kind: 'expense', entry: EXP };
  const first = call(req);
  assert.deepEqual(call(req), first);
  assert.equal(tab('Записи').getLastRow(), 4, 'one row added');
  assert.equal(env.cache.map.get('op:op-7').seconds, 6 * 3600);
  const del = { op: 'remove', id: 'op-8', kind: 'expense', orig: at(2, MARCH.expenses[0]) };
  assert.deepEqual(call(del), { ok: true, row: 2 });
  assert.deepEqual(call(del), { ok: true, row: 2 });
  assert.equal(tab('Записи').getLastRow(), 3, 'one row deleted');
});

test('a write that is done but cannot be remembered still answers with its row', () => {
  const { call, tab, env } = setup(MARCH);
  env.cache.put = () => { throw new Error('cache full'); };
  assert.deepEqual(call({ op: 'append', id: 'op-1', kind: 'expense', entry: EXP }), { ok: true, row: 4 });
  assert.equal(tab('Записи').getLastRow(), 4);
});

test('a write that fails answers error, remembers nothing and lets the lock go', () => {
  const { call, b, env } = setup(MARCH);
  delete b.tabs['Записи'];
  const r = call({ op: 'append', id: 'op-1', kind: 'expense', entry: EXP });
  assert.equal(r.ok, false); assert.equal(r.code, 'error');
  assert.equal(b.lock.held, false);
  assert.equal(env.cache.map.size, 0);
});

/* ---------- pasted next to the other script files ---------- */

test('the three script files load together in one global scope, as in the editor', () => {
  const files = ['../report-calc.js', 'report-email.js', 'web-app.js'].map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8'));
  const ctx = vm.createContext({});
  files.forEach((src, i) => vm.runInContext(src, ctx, { filename: String(i) }));
  for (const fn of ['doPost', 'onOpen', 'menuNewPhone', 'menuRemovePhone', 'hourly', 'setup']) assert.equal(vm.runInContext('typeof ' + fn, ctx), 'function', fn);
});
