/* Разходи / Expenses: the counting by year and month behind Отчет, and behind the email report
   (docs/specs/apps-script-email-report.md). The app loads this file, and the same file is pasted into the Apps Script,
   so the two can't drift apart. Plain functions only: no screen, no texts, no window. */
const ReportCalc = (function () {
  'use strict';
  const UNKNOWN = ''; // the group of expenses whose category is empty or not in Категории
  const yearOfIso = (iso) => Number(String(iso).slice(0, 4));
  const monthOfIso = (iso) => Number(String(iso).slice(5, 7));
  const sourceOf = (e) => (e.cat ? String(e.cat) : ''); // an income's source as saved, '' for none

  // Twelve month statements of a year's entries. data: { entries, income, invest }, each a list of { date (ISO), amount,
  // and for expenses cat and oneOff, for income cat: its source }. cats: Категории as { name, group }. finished: how
  // many months count for the group and source averages (0: none yet).
  // sources (docs/specs/income-report.md): the month's income per source as saved ('' for none), each source with
  // income this month or a non-zero average.
  function calcYear(data, cats, finished, year) {
    const groupOf = new Map(cats.map((c) => [c.name, c.group]));
    const names = [...new Set(cats.map((c) => c.group))];
    const ms = Array.from({ length: 12 }, () => ({ income: 0, spend: 0, oneOff: 0, invested: 0, unknown: 0, by: {}, src: {} }));
    // By year and month, as Баланс does.
    const at = (e) => (yearOfIso(e.date) === year ? ms[monthOfIso(e.date) - 1] || null : null);
    data.entries.forEach((e) => {
      const m = at(e); if (!m) return;
      const g = groupOf.has(e.cat) ? groupOf.get(e.cat) : UNKNOWN;
      m.spend += e.amount; if (e.oneOff) m.oneOff += e.amount;
      if (g === UNKNOWN) m.unknown++;
      m.by[g] = (m.by[g] || 0) + e.amount;
    });
    const sources = new Set();
    data.income.forEach((e) => {
      const m = at(e); if (!m) return;
      const s = sourceOf(e);
      m.income += e.amount; m.src[s] = (m.src[s] || 0) + e.amount; sources.add(s);
    });
    data.invest.forEach((e) => { const m = at(e); if (m) m.invested += e.amount; });
    const avg = (g) => (finished ? ms.slice(0, finished).reduce((a, m) => a + (m.by[g] || 0), 0) / finished : null);
    const avgs = new Map(names.concat(UNKNOWN).map((g) => [g, avg(g)]));
    const srcAvg = (s) => (finished ? ms.slice(0, finished).reduce((a, m) => a + (m.src[s] || 0), 0) / finished : null);
    const srcAvgs = new Map([...sources].map((s) => [s, srcAvg(s)]));
    return ms.map((m) => {
      const shown = names.concat(m.by[UNKNOWN] || avgs.get(UNKNOWN) ? [UNKNOWN] : []);
      return {
        income: m.income, spend: m.spend, oneOff: m.oneOff, regular: m.spend - m.oneOff, left: m.income - m.spend, invested: m.invested,
        unknown: m.unknown, groups: shown.map((g) => ({ name: g, amount: m.by[g] || 0, avg: avgs.get(g) })),
        sources: [...sources].filter((s) => m.src[s] || srcAvgs.get(s)).map((s) => ({ name: s, amount: m.src[s] || 0, avg: srcAvgs.get(s) })),
      };
    });
  }

  // Each source's income in a year's months 1 to upTo (docs/specs/income-report.md): a Map of name ('' for none) to sum.
  function sourceTotals(income, year, upTo) {
    const out = new Map();
    income.forEach((e) => {
      if (yearOfIso(e.date) !== year || monthOfIso(e.date) > upTo) return;
      const s = sourceOf(e);
      out.set(s, (out.get(s) || 0) + e.amount);
    });
    return out;
  }

  return { UNKNOWN, yearOfIso, calcYear, sourceTotals };
})();
// Node (the script's tests) reads it with require().
if (typeof module !== 'undefined' && module.exports) module.exports = ReportCalc;
