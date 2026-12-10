// Between the sheets and merge.js: readYear turns one yearly file's cells into the data merge() takes, and toSheet
// turns merge()'s result into the ranges to write into a fresh copy of "budget template all years".
// Cells are read unformatted (numbers, dates as serial numbers, TRUE/FALSE), not as Sheets shows them ("4 736 €").

// Google Sheets stores dates as days since 30 Dec 1899.
const EPOCH = Date.UTC(1899, 11, 30);
const toSerial = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 864e5); };
const fromSerial = (n) => new Date(EPOCH + Math.round(n) * 864e5).toISOString().slice(0, 10);

const filled = (v) => v !== undefined && v !== null && v !== '';
const text = (v) => (filled(v) ? String(v).trim() : '');
const num = (v) => (typeof v === 'number' ? v : Number(String(v).replace(/\s/g, '').replace(',', '.')));
const date = (v, where) => {
  if (typeof v === 'number') return fromSerial(v);
  const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(text(v));
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  throw new Error(`${where}: "${v}" is not a date; read the cells unformatted`);
};
const column = (rows, c) => rows.map((r) => text((r || [])[c])).filter(Boolean);

/**
 * One yearly file ("budget YYYY (new format)"), its yearly layout:
 *   tabs['Записи']      A2:F   date, amount, category, car, one-off, note
 *   tabs['Приходи']     A2:D   date, amount, source, note
 *   tabs['Инвестиции']  A3:H   deposits in A:D, brokerage value checks in G:H (the summary below them is skipped)
 *   tabs['Категории']   A2:J   category, group, вид, cars (D), income sources (F), investment types (H), groups (J)
 *   tabs['Баланс']      A5:M11 the month statement, found by the labels in column A
 *   tabs['Имущество']   A4:E   asset, start of the year, now, change, note; up to the "Общо" row
 */
function readYear({ year, tabs }) {
  const T = (name) => tabs[name] || [];
  const at = (tab, i) => `${year} ${tab} row ${i}`;
  const expenses = T('Записи').map((r, i) => ({ r, i })).filter(({ r }) => r && (filled(r[0]) || filled(r[1]))).map(({ r, i }) => ({
    date: date(r[0], at('Записи', i + 2)), amount: num(r[1]), category: text(r[2]), car: text(r[3]),
    oneOff: r[4] === true || text(r[4]).toUpperCase() === 'TRUE', note: text(r[5]),
  }));
  const income = T('Приходи').map((r, i) => ({ r, i })).filter(({ r }) => r && (filled(r[0]) || filled(r[1]))).map(({ r, i }) => ({
    date: date(r[0], at('Приходи', i + 2)), amount: num(r[1]), source: text(r[2]), note: text(r[3]),
  }));
  const inv = T('Инвестиции');
  const deposits = inv.map((r, i) => ({ r, i })).filter(({ r }) => r && (filled(r[0]) || filled(r[1]))).map(({ r, i }) => ({
    date: date(r[0], at('Инвестиции', i + 3)), amount: num(r[1]), type: text(r[2]), note: text(r[3]),
  }));
  // G:H: a dated value per row; the yearly summary (Начална стойност, …) has labels in G, not dates.
  const brokerage = inv.map((r, i) => ({ r, i })).filter(({ r }) => r && filled(r[6]) && filled(r[7]) && (typeof r[6] === 'number' || /^\d\d\.\d\d\.\d{4}$/.test(text(r[6]))))
    .map(({ r, i }) => ({ date: date(r[6], at('Инвестиции G', i + 3)), value: num(r[7]) }));
  const lists = T('Категории');
  const categories = lists.filter((r) => r && filled(r[0])).map((r) => ({ name: text(r[0]), group: text(r[1]), kind: text(r[2]) }));
  const labels = { 'Приходи': 'income', 'Разходи': 'spending', 'в т.ч. еднократни': 'oneOff', 'Вложено в инвестиции': 'invested' };
  const balance = Array.from({ length: 12 }, () => ({}));
  for (const r of T('Баланс')) {
    const key = labels[text((r || [])[0])];
    if (key) for (let m = 0; m < 12; m++) balance[m][key] = filled(r[m + 1]) && r[m + 1] !== '-' ? num(r[m + 1]) : 0;
  }
  if (balance.some((b) => Object.keys(b).length !== 4)) throw new Error(`${year} Баланс: expected the rows ${Object.keys(labels).join(', ')}`);
  const assets = [];
  for (const r of T('Имущество')) {
    const name = text((r || [])[0]);
    if (name === 'Общо') break;
    if (!name) continue;
    assets.push({ name, start: filled(r[1]) ? num(r[1]) : '', now: filled(r[2]) ? num(r[2]) : '', note: text(r[4]) });
  }
  return {
    year, expenses, income, deposits, brokerage, categories,
    cars: column(lists, 3), incomeSources: column(lists, 5), investTypes: column(lists, 7), groups: column(lists, 9),
    balance, assets,
  };
}

// "budget template all years": where each list goes and how many rows it has.
const LIMITS = { 'Записи': 9999, categories: 100, cars: 20, incomeSources: 14, investTypes: 11, groups: 10 };

/** The ranges to write into a fresh copy of the template, and the note with the row counts (for the way back). */
function toSheet(result, { year }) {
  const tooMany = (what, n, max) => { if (n > max) throw new Error(`toSheet: ${n} ${what}, the template has room for ${max}`); };
  tooMany('expenses', result.expenses.length, LIMITS['Записи']);
  for (const k of ['categories', 'cars', 'incomeSources', 'investTypes', 'groups']) tooMany(k, result[k].length, LIMITS[k]);
  const mark = (active) => (active ? '' : 'не');
  const ranges = [];
  const put = (tab, col1, col2, firstRow, values) => {
    if (values.length) ranges.push({ range: `${tab}!${col1}${firstRow}:${col2}${firstRow + values.length - 1}`, values });
  };
  put('Записи', 'A', 'F', 2, result.expenses.map((e) => [toSerial(e.date), e.amount, e.category, e.car, !!e.oneOff, e.note]));
  put('Приходи', 'A', 'D', 2, result.income.map((e) => [toSerial(e.date), e.amount, e.source, e.note]));
  put('Инвестиции', 'A', 'D', 3, result.deposits.map((e) => [toSerial(e.date), e.amount, e.type, e.note]));
  put('Инвестиции', 'G', 'H', 3, result.brokerage.map((r) => [toSerial(r.date), r.value]));
  put('Категории', 'A', 'D', 2, result.categories.map((c) => [c.name, c.group, c.kind, mark(c.active)]));
  put('Категории', 'F', 'G', 2, result.cars.map((c) => [c.name, mark(c.active)]));
  put('Категории', 'I', 'I', 2, result.incomeSources.map((s) => [s]));
  put('Категории', 'K', 'K', 2, result.investTypes.map((s) => [s]));
  put('Категории', 'M', 'M', 2, result.groups.map((s) => [s]));
  put('Имущество', 'A', 'D', 4, result.checks.map((c) => [toSerial(c.date), c.asset, c.value, c.note]));
  ranges.push({ range: 'Баланс!B1', values: [[year]] });
  const c = result.counts;
  const note = `Редове при сливането на ${result.mergedOn}: Записи ${c['Записи']}, Приходи ${c['Приходи']}, Инвестиции ${c['Инвестиции']}.`;
  return { ranges, note };
}

module.exports = { readYear, toSheet, toSerial, fromSerial, LIMITS };
