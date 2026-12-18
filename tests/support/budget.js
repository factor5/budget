// The budget file for all years (a copy of "budget template all years") as the person sees it in Google Sheets.
// This is the contract between the app and the sheet: which tab holds what, in which column
// (docs/specs/one-file-all-years.md). createBudget(…, { layout: 'yearly' }) makes a yearly file of the old layout.
// Tests read and change the sheet only through this file, never through raw cells.

const TABS = { entries: 'Записи', income: 'Приходи', invest: 'Инвестиции', balance: 'Баланс', lists: 'Категории' };

// Google Sheets stores dates as days since 30 Dec 1899.
const EPOCH = Date.UTC(1899, 11, 30);
const toSerial = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 864e5); };
const fromSerial = (n) => new Date(EPOCH + Math.round(n) * 864e5).toISOString().slice(0, 10);
// Column A of Записи, Приходи and Инвестиции in the author's file (locale bg_BG).
const DATE_FORMAT = { type: 'DATE', pattern: 'dd.mm.yyyy' };
const DATED_TABS = ['Записи', 'Приходи', 'Инвестиции'];

const DEFAULT_CATEGORIES = {
  'Храна': ['храна'],
  'Дом': ['битови', 'ток', 'вода'],
  'Коли': ['гориво', 'кола – ремонт'],
  'Семейство': ['дрехи, обувки', 'училище'],
  'Здраве': ['лекарства'],
  'Свободно време': ['спорт', 'почивки'],
  'Други': ['други'],
};
const DEFAULT_CARS = ['ML', 'Тойота'];
const DEFAULT_INCOME_SOURCES = ['заплата', 'бонуси', 'други'];
const DEFAULT_INVEST_TYPES = ['Акции/Фондове', 'Злато', 'Кеш'];

// Баланс: B1 is the year it shows; rows 5–11 are that year's month statement; column B is January.
const BALANCE = { income: 5, spending: 6, oneOff: 7, regular: 8, left: 9, invested: 11 };
// Категории: A category, B group, C вид, D active mark ("не" = retired), rows 2–101; F cars, G their mark, rows 2–21;
// I income sources (2–15); K investment types (2–12); M the groups for Баланс (2–11).
const LISTS = { cat: 0, group: 1, kind: 2, catMark: 3, car: 5, carMark: 6, income: 8, invest: 10, groups: 12 };
// The yearly files before (old layout): A category, B group, D cars, F income sources, H investment types, nothing in B1.
const YEARLY = { cat: 0, group: 1, car: 3, income: 5, invest: 7 };

class Budget {
  constructor(spreadsheet) {
    this.s = spreadsheet;
    this.pinned = spreadsheet.pinned = spreadsheet.pinned || new Set(); // months whose Баланс a test set by hand (setMonth)
    // Баланс is formulas in the real sheet: it follows the entries on every read.
    spreadsheet.beforeRead = () => { if (spreadsheet.tabs.some((t) => t.title === TABS.balance)) this.balanceFormulas(); };
  }

  get title() { return this.s.title; }
  get id() { return this.s.id; }

  /* ---------- reading, as a person looking at the sheet ---------- */

  expenses() {
    return this.rows(TABS.entries, 6).map(([date, amount, category, car, oneOff, note]) => ({
      date: typeof date === 'number' ? fromSerial(date) : date, amount, category, car: car || '', oneOff: oneOff === true, note: note || '',
    }));
  }

  income() { return this.rows(TABS.income, 4).map(([date, amount, source, note]) => ({ date: fromSerial(date), amount, source, note: note || '' })); }

  deposits() { return this.rows(TABS.invest, 4).map(([date, amount, type, note]) => ({ date: fromSerial(date), amount, type, note: note || '' })); }

  /** Column A of a tab's data rows as Sheets shows it: "18.03.2026" with a date format, "46099" without one. */
  datesAsShown(title) {
    const tab = this.s.tab(title);
    const out = [];
    for (let r = 1; r < tab.usedRows; r++) {
      const v = tab.get(r, 0);
      if (v === undefined || v === null || v === '') continue;
      const f = tab.getFormat(r, 0);
      out.push(typeof v === 'number' && f && f.type === 'DATE' && f.pattern === 'dd.mm.yyyy' ? fromSerial(v).split('-').reverse().join('.') : String(v));
    }
    return out;
  }

  /** Non-empty data rows of a tab, below the header row. */
  rows(title, cols) {
    const tab = this.s.tab(title);
    const out = [];
    for (let r = 1; r < tab.usedRows; r++) {
      const row = Array.from({ length: cols }, (_, c) => tab.get(r, c));
      if (row.some((v) => v !== undefined && v !== null && v !== '')) out.push(row);
    }
    return out;
  }

  /* ---------- changing, as another phone or the person in Google Sheets ---------- */

  addExpense(e) { this.appendRow(TABS.entries, expenseRow(e)); return this; }
  addIncome(e) { this.appendRow(TABS.income, [toSerial(e.date), e.amount, e.source, e.note || '']); return this; }
  addDeposit(e) { this.appendRow(TABS.invest, [toSerial(e.date), e.amount, e.type, e.note || '']); return this; }

  /** Inserts a row right under the header, pushing every entry down one row. */
  insertExpenseAtTop(e) {
    const tab = this.s.tab(TABS.entries);
    tab.spliceRows(1, 0, expenseRow(e));
    tab.setFormat(1, 0, DATE_FORMAT);
    return this;
  }

  /** Deletes the expense row matching all the given fields (the rows below move up). */
  deleteExpense(match) {
    const tab = this.s.tab(TABS.entries);
    tab.spliceRows(this.expenseRowIndex(match), 1);
    return this;
  }

  /** Deletes the income row matching all the given fields (another phone, or the sheet itself). */
  deleteIncome(match) {
    const tab = this.s.tab(TABS.income);
    for (let r = 1; r < tab.usedRows; r++) {
      const [date, amount, source, note] = Array.from({ length: 4 }, (_, c) => tab.get(r, c));
      if (date == null || date === '') continue;
      if (matches({ date: fromSerial(date), amount, source, note: note || '' }, match)) { tab.spliceRows(r, 1); return this; }
    }
    throw new Error('No income like ' + JSON.stringify(match) + ' in ' + this.title);
  }

  editExpense(match, changes) {
    const r = this.expenseRowIndex(match);
    const current = this.expenses().find((x) => matches(x, match));
    expenseRow(Object.assign({}, current, changes)).forEach((v, c) => this.s.tab(TABS.entries).set(r, c, v));
    return this;
  }

  expenseRowIndex(match) {
    const tab = this.s.tab(TABS.entries);
    for (let r = 1; r < tab.usedRows; r++) {
      const [date, amount, category, car, oneOff, note] = Array.from({ length: 6 }, (_, c) => tab.get(r, c));
      if (date == null || date === '') continue;
      if (matches({ date: fromSerial(date), amount, category, car: car || '', oneOff: oneOff === true, note: note || '' }, match)) return r;
    }
    throw new Error('No expense like ' + JSON.stringify(match) + ' in ' + this.title);
  }

  appendRow(title, values) {
    const tab = this.s.tab(title);
    const r = Math.max(1, tab.usedRows);
    values.forEach((v, c) => tab.set(r, c, v));
    if (DATED_TABS.includes(title)) tab.setFormat(r, 0, DATE_FORMAT);
  }

  get yearly() { return !!this.s.yearly; }

  /**
   * Replaces the lists on the Категории tab. Pass only what changes. retired: category names marked "не" (they stay
   * in categories, with their group); retiredCars: car names marked "не" (listed after the active cars).
   */
  setLists({ categories, retired = [], cars, retiredCars = [], incomeSources, investTypes } = {}) {
    const tab = this.s.tab(TABS.lists);
    const column = (col, values, max) => { for (let i = 0; i < max; i++) tab.set(i + 1, col, values[i] === undefined ? undefined : values[i]); };
    if (this.yearly) {
      if (categories) {
        const flat = Object.entries(categories).flatMap(([group, names]) => names.map((n) => [n, group]));
        for (let i = 0; i < 40; i++) { tab.set(i + 1, YEARLY.cat, flat[i] ? flat[i][0] : undefined); tab.set(i + 1, YEARLY.group, flat[i] ? flat[i][1] : undefined); }
      }
      if (cars) column(YEARLY.car, cars, 14);
      if (incomeSources) column(YEARLY.income, incomeSources, 19);
      if (investTypes) column(YEARLY.invest, investTypes, 14);
      return this;
    }
    if (categories) {
      const flat = Object.entries(categories).flatMap(([group, names]) => names.map((n) => [n, group]));
      for (let i = 0; i < 100; i++) {
        const c = flat[i];
        tab.set(i + 1, LISTS.cat, c ? c[0] : undefined); tab.set(i + 1, LISTS.group, c ? c[1] : undefined);
        tab.set(i + 1, LISTS.kind, c ? 'Променлив' : undefined); tab.set(i + 1, LISTS.catMark, c && retired.includes(c[0]) ? 'не' : undefined);
      }
      column(LISTS.groups, [...new Set(flat.map((c) => c[1]))], 10);
    }
    if (cars) {
      const all = cars.concat(retiredCars);
      for (let i = 0; i < 20; i++) { tab.set(i + 1, LISTS.car, all[i]); tab.set(i + 1, LISTS.carMark, all[i] && retiredCars.includes(all[i]) ? 'не' : undefined); }
    }
    if (incomeSources) column(LISTS.income, incomeSources, 14);
    if (investTypes) column(LISTS.invest, investTypes, 11);
    return this;
  }

  /** Баланс!B1: the year Баланс shows (the author changes it in Sheets). */
  showYear(year) { this.s.tab(TABS.balance).set(0, 1, year); return this; }
  get shownYear() { return this.s.tab(TABS.balance).get(0, 1); }

  /**
   * Makes the Баланс tab show these numbers for a month (1–12) instead of what its formulas work out from the
   * entries, like a sheet whose formulas went wrong. The app only compares its own numbers with Баланс.
   */
  setMonth(month, { income = 0, spending = 0, oneOff = 0, invested = 0 }) {
    this.pinned.add(month);
    this.putMonth(month, { income, spending, oneOff, invested });
    return this;
  }

  /**
   * What the real Баланс formulas show: sums per month of the year in B1 (a yearly file: by month only).
   * Like them, Разходи leaves out categories not in Категории.
   */
  balanceFormulas() {
    const listed = new Set(this.rows(TABS.lists, 1).map(([c]) => c).filter((c) => c && c !== 'Категория'));
    const year = this.shownYear;
    const inMonth = (m) => (x) => Number(x.date.slice(5, 7)) === m && (this.yearly || Number(x.date.slice(0, 4)) === year);
    const sum = (xs) => xs.reduce((a, x) => a + (Number(x.amount) || 0), 0);
    const exp = this.expenses().filter((x) => x.date), inc = this.income(), dep = this.deposits();
    for (let m = 1; m <= 12; m++) {
      if (this.pinned.has(m)) continue;
      const es = exp.filter(inMonth(m));
      this.putMonth(m, { income: sum(inc.filter(inMonth(m))), spending: sum(es.filter((x) => listed.has(x.category))), oneOff: sum(es.filter((x) => x.oneOff)), invested: sum(dep.filter(inMonth(m))) });
    }
  }

  putMonth(month, { income, spending, oneOff, invested }) {
    const tab = this.s.tab(TABS.balance);
    const put = (row, v) => tab.set(row - 1, month, v);
    put(BALANCE.income, income); put(BALANCE.spending, spending); put(BALANCE.oneOff, oneOff);
    put(BALANCE.regular, spending - oneOff); put(BALANCE.left, income - spending); put(BALANCE.invested, invested);
  }
}

function expenseRow(e) { return [toSerial(e.date), e.amount, e.category, e.car || '', !!e.oneOff, e.note || '']; }
function matches(x, m) { return Object.entries(m).every(([k, v]) => x[k] === v); }

/**
 * Creates a budget file in the fake Drive, like a copy of "budget template all years" (year: what Баланс!B1 shows,
 * 2026 unless given). layout: 'yearly' makes one of the yearly files from before, which has no year in Баланс!B1.
 */
function createBudget(google, title, opts = {}) {
  const s = google.createSpreadsheet(title);
  s.yearly = opts.layout === 'yearly';
  const lists = s.addTab(TABS.lists);
  const heads = s.yearly ? ['Категория', 'Група', '', 'Кола', '', 'Източник', '', 'Тип']
    : ['Категория', 'Група', 'Вид', 'Активна', '', 'Кола', 'Активна', '', 'Източник', '', 'Тип', '', 'Групи'];
  heads.forEach((h, c) => lists.set(0, c, h || undefined));
  const entries = s.addTab(TABS.entries);
  ['Дата', 'Сума', 'Категория', 'Кола', 'Еднократен', 'Бележка'].forEach((h, c) => entries.set(0, c, h));
  const income = s.addTab(TABS.income);
  ['Дата', 'Сума', 'Източник', 'Бележка'].forEach((h, c) => income.set(0, c, h));
  const invest = s.addTab(TABS.invest);
  ['Дата', 'Сума', 'Тип', 'Бележка'].forEach((h, c) => invest.set(0, c, h));
  const balance = s.addTab(TABS.balance);
  balance.set(0, 0, 'Баланс по месеци');
  if (!s.yearly) balance.set(0, 1, opts.year || 2026);
  // Column A as in the author's real Баланс tab (rows 5–11).
  balance.set(4, 0, 'Приходи'); balance.set(5, 0, 'Разходи'); balance.set(6, 0, 'в т.ч. еднократни');
  balance.set(7, 0, 'Регулярни разходи'); balance.set(8, 0, 'Остават (приходи − разходи)');
  balance.set(9, 0, 'Задържан дял от приходите'); balance.set(10, 0, 'Вложено в инвестиции');
  (opts.extraTabs || []).forEach((t) => s.addTab(t));
  (opts.withoutTabs || []).forEach((t) => { s.tabs = s.tabs.filter((x) => x.title !== t); });

  const b = new Budget(s);
  if (!(opts.withoutTabs || []).includes(TABS.lists)) {
    b.setLists({
      categories: opts.categories || DEFAULT_CATEGORIES, retired: opts.retired || [],
      cars: opts.cars || DEFAULT_CARS, retiredCars: opts.retiredCars || [],
      incomeSources: opts.incomeSources || DEFAULT_INCOME_SOURCES,
      investTypes: opts.investTypes || DEFAULT_INVEST_TYPES,
    });
  }
  (opts.expenses || []).forEach((e) => b.addExpense(e));
  (opts.income || []).forEach((e) => b.addIncome(e));
  (opts.deposits || []).forEach((e) => b.addDeposit(e));
  return b;
}

/** A budget file already in the fake Drive, by its name. */
const openBudget = (google, title) => new Budget(google.file(title));

module.exports = { createBudget, openBudget, Budget, TABS, DEFAULT_CATEGORIES, DEFAULT_CARS, DEFAULT_INCOME_SOURCES, DEFAULT_INVEST_TYPES };
