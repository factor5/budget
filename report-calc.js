/* Разходи / Expenses: the counting by year and month behind Отчет, and behind the email report
   (docs/specs/apps-script-email-report.md). The app loads this file, and the same file is pasted into the Apps Script,
   so the two can't drift apart. Plain functions only: no screen, no texts, no window. */
// eslint-disable-next-line no-unused-vars
const ReportCalc = (function () {
  'use strict';
  const UNKNOWN = ''; // the group of expenses whose category is empty or not in Категории
  const yearOfIso = (iso) => Number(String(iso).slice(0, 4));

  // Twelve month statements of a year's entries. data: { entries, income, invest }, each a list of { date (ISO), amount,
  // and for expenses cat and oneOff }. cats: Категории as { name, group }. finished: how many months count for the
  // group averages (0: none yet).
  function calcYear(data, cats, finished, year) {
    const groupOf = new Map(cats.map((c) => [c.name, c.group]));
    const names = [...new Set(cats.map((c) => c.group))];
    const ms = Array.from({ length: 12 }, () => ({ income: 0, spend: 0, oneOff: 0, invested: 0, unknown: 0, by: {} }));
    // By year and month, as Баланс does.
    const at = (e) => (yearOfIso(e.date) === year ? ms[Number(String(e.date || '').slice(5, 7)) - 1] || null : null);
    data.entries.forEach((e) => {
      const m = at(e); if (!m) return;
      const g = groupOf.has(e.cat) ? groupOf.get(e.cat) : UNKNOWN;
      m.spend += e.amount; if (e.oneOff) m.oneOff += e.amount;
      if (g === UNKNOWN) m.unknown++;
      m.by[g] = (m.by[g] || 0) + e.amount;
    });
    data.income.forEach((e) => { const m = at(e); if (m) m.income += e.amount; });
    data.invest.forEach((e) => { const m = at(e); if (m) m.invested += e.amount; });
    const avg = (g) => (finished ? ms.slice(0, finished).reduce((a, m) => a + (m.by[g] || 0), 0) / finished : null);
    const avgs = new Map(names.concat(UNKNOWN).map((g) => [g, avg(g)]));
    return ms.map((m) => {
      const shown = names.concat(m.by[UNKNOWN] || avgs.get(UNKNOWN) ? [UNKNOWN] : []);
      return {
        income: m.income, spend: m.spend, oneOff: m.oneOff, regular: m.spend - m.oneOff, left: m.income - m.spend, invested: m.invested,
        unknown: m.unknown, groups: shown.map((g) => ({ name: g, amount: m.by[g] || 0, avg: avgs.get(g) })),
      };
    });
  }

  return { UNKNOWN, yearOfIso, calcYear };
})();
// Node (the script's tests) reads it with require().
if (typeof module !== 'undefined' && module.exports) module.exports = ReportCalc;
