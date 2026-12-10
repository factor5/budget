// The merge of the yearly budget files into one file for all years (docs/specs/one-file-all-years.md, "The merge").
// Pure logic: it takes each year's tabs as data (see sheet.js readYear) and returns the merged rows and a report.
// It never touches Google; a Claude session reads the yearly files and writes the new one.
//
// merge(files, { today, decisions }) returns { expenses, income, deposits, brokerage, categories, cars,
// incomeSources, investTypes, groups, checks, counts, report }, or throws MergeStop with every problem the author
// has to decide. The author's answers go into `decisions`, and the merge runs again from scratch:
//   decisions.names  { "Ток": "ток" }               a near-duplicate name and the one to keep (categories and cars)
//   decisions.groups { "ипотека": "Дом" }           the group of a category whose group differs between years
//   decisions.values { "2025-12-31|Брокерска сметка": 107051.51 }  the value to keep for a date with two values
//   decisions.totals { "2024-03": "ok" }           a month whose difference from that year's Баланс is accepted

class MergeStop extends Error {
  constructor(problems) {
    super('The merge stopped; the author decides:\n' + problems.map((p) => '- ' + p.message).join('\n'));
    this.name = 'MergeStop';
    this.problems = problems;
  }
}

const BROKERAGE = 'Брокерска сметка';
const cents = (x) => Math.round((Number(x) || 0) * 100);
const yearOf = (iso) => Number(iso.slice(0, 4));
const monthOf = (iso) => Number(iso.slice(5, 7));
// Names that differ only in spaces or capital letters are one name to a person.
const loose = (s) => String(s).trim().replace(/\s+/g, ' ').toLocaleLowerCase('bg');

function merge(files, { today, decisions = {} } = {}) {
  if (!files.length) throw new Error('merge: no files');
  if (!/^\d{4}-\d\d-\d\d$/.test(today || '')) throw new Error('merge: today must be YYYY-MM-DD');
  const d = { names: {}, groups: {}, values: {}, totals: {}, ...decisions };
  const years = [...files].sort((a, b) => a.year - b.year);
  const current = years[years.length - 1];
  if (new Set(years.map((f) => f.year)).size !== years.length) throw new Error('merge: two files for the same year');
  const problems = [];
  const report = { moved: [], movedTotals: [], kinds: [], leftAside: [], checkedMonths: 0, acceptedMonths: [] };

  // ---- 1. Names: near-duplicates stop, unless the author picked one ----
  const rename = (name) => (name in d.names ? d.names[name] : name);
  for (const [what, lists] of [
    ['category', years.map((f) => f.categories.map((c) => c.name))],
    ['car', years.map((f) => f.cars)],
  ]) {
    const byLoose = new Map();
    for (const name of lists.flat()) {
      const n = rename(name);
      if (!byLoose.has(loose(n))) byLoose.set(loose(n), new Set());
      byLoose.get(loose(n)).add(n);
    }
    for (const variants of byLoose.values()) {
      if (variants.size > 1) {
        const v = [...variants];
        problems.push({ kind: 'name', key: v, message: `${what} names differ only in spaces or capital letters: ${v.map((x) => `"${x}"`).join(', ')}. Pick one (decisions.names).` });
      }
    }
  }

  // ---- 2. Категории: the union of every year, retired = not in the current year's list ----
  const groups = [...current.groups];
  const seen = new Map(); // name -> { name, group, kind, years: { year: {group, kind} } }
  for (const f of [...years].reverse()) {
    for (const c of f.categories) {
      const name = rename(c.name);
      if (!seen.has(name)) seen.set(name, { name, byYear: {} });
      seen.get(name).byYear[f.year] = { group: c.group, kind: c.kind || '' };
    }
  }
  const activeNames = new Set(current.categories.map((c) => rename(c.name)));
  const categories = [];
  for (const c of seen.values()) {
    const ys = Object.keys(c.byYear).map(Number).sort((a, b) => b - a);
    const latest = c.byYear[ys[0]];
    const groupSet = new Set(ys.map((y) => c.byYear[y].group));
    let group = latest.group;
    if (c.name in d.groups) group = d.groups[c.name];
    else if (groupSet.size > 1) {
      problems.push({ kind: 'group', key: c.name, message: `"${c.name}" is in different groups: ${ys.map((y) => `${y} ${c.byYear[y].group}`).join(', ')}. Pick its group (decisions.groups).` });
    }
    if (!groups.includes(group) && !(groupSet.size > 1 && !(c.name in d.groups))) {
      problems.push({ kind: 'group', key: c.name, message: `"${c.name}" is in group "${group}", which isn't one of this year's groups (${groups.join(', ')}). Pick its group (decisions.groups).` });
    }
    const kindSet = new Set(ys.map((y) => c.byYear[y].kind).filter(Boolean));
    if (kindSet.size > 1) report.kinds.push({ name: c.name, byYear: Object.fromEntries(ys.map((y) => [y, c.byYear[y].kind])), chosen: latest.kind });
    categories.push({ name: c.name, group, kind: latest.kind, active: activeNames.has(c.name), lastYear: ys[0] });
  }
  // Order: by this year's groups; inside a group this year's order first, then retired ones, newest first.
  const currentOrder = new Map(current.categories.map((c, i) => [rename(c.name), i]));
  categories.sort((a, b) => (groups.indexOf(a.group) - groups.indexOf(b.group))
    || (a.active !== b.active ? (a.active ? -1 : 1) : 0)
    || (a.active ? currentOrder.get(a.name) - currentOrder.get(b.name) : b.lastYear - a.lastYear || a.name.localeCompare(b.name, 'bg')));
  categories.forEach((c) => delete c.lastYear);

  const activeCars = new Set(current.cars.map(rename));
  const cars = [];
  for (const f of [...years].reverse()) for (const car of f.cars.map(rename)) if (!cars.some((c) => c.name === car)) cars.push({ name: car, active: activeCars.has(car) });
  cars.sort((a, b) => (a.active === b.active ? 0 : a.active ? -1 : 1));

  // ---- 3. Entries: every row, the year of its date wins ----
  const tabs = { expenses: 'Записи', income: 'Приходи', deposits: 'Инвестиции' };
  const all = { expenses: [], income: [], deposits: [] };
  for (const f of years) {
    for (const tab of Object.keys(tabs)) {
      (f[tab] || []).forEach((e, i) => {
        const row = { ...e };
        if (tab === 'expenses') { row.category = e.category ? rename(e.category) : ''; row.car = e.car ? rename(e.car) : ''; }
        all[tab].push({ row, from: f.year, i });
        if (yearOf(e.date) !== f.year) report.moved.push({ tab: tabs[tab], from: f.year, to: yearOf(e.date), entry: e });
      });
    }
  }
  const byDate = (a, b) => (a.row.date < b.row.date ? -1 : a.row.date > b.row.date ? 1 : a.from - b.from || a.i - b.i);
  const out = {};
  for (const tab of Object.keys(tabs)) out[tab] = all[tab].sort(byDate).map((x) => x.row);
  const totals = new Map();
  for (const m of report.moved) {
    const k = `${m.tab}|${m.from}|${m.to}`;
    totals.set(k, (totals.get(k) || 0) + cents(m.entry.amount));
  }
  report.movedTotals = [...totals].map(([k, c]) => { const [tab, from, to] = k.split('|'); return { tab, from: Number(from), to: Number(to), amount: c / 100 }; });

  // ---- 4. Checks against each year's own Баланс, counted by the file each entry came from ----
  for (const f of years) {
    const listed = new Set(f.categories.map((c) => c.name));
    for (const e of f.expenses) if (e.category && !listed.has(e.category)) report.leftAside.push({ year: f.year, entry: e });
    for (let m = 1; m <= 12; m++) {
      const inM = (e) => monthOf(e.date) === m;
      const sum = (xs) => xs.reduce((a, e) => a + cents(e.amount), 0);
      const es = f.expenses.filter(inM);
      const ours = {
        income: sum((f.income || []).filter(inM)),
        spending: sum(es.filter((e) => !e.category || listed.has(e.category))),
        oneOff: sum(es.filter((e) => e.oneOff)),
        invested: sum((f.deposits || []).filter(inM)),
      };
      const theirs = (f.balance || [])[m - 1];
      if (!theirs) { problems.push({ kind: 'total', key: `${f.year}`, message: `${f.year}: no Баланс numbers for month ${m}.` }); continue; }
      const key = `${f.year}-${String(m).padStart(2, '0')}`;
      const diff = Object.keys(ours).filter((k) => ours[k] !== cents(theirs[k]));
      report.checkedMonths++;
      if (!diff.length) continue;
      if (d.totals[key] === 'ok') { report.acceptedMonths.push(key); continue; }
      problems.push({ kind: 'total', key, message: `${key}: ${diff.map((k) => `${k} ${ours[k] / 100} in the entries, ${cents(theirs[k]) / 100} in Баланс`).join('; ')}.` });
    }
  }

  // ---- 5. Инвестиции G:H and Имущество: dated checks across years ----
  const dedupe = (rows, label) => {
    const byKey = new Map();
    for (const r of rows) {
      const k = `${r.date}|${label(r)}`;
      if (!byKey.has(k)) byKey.set(k, []);
      byKey.get(k).push(r);
    }
    const kept = [];
    for (const [k, rs] of byKey) {
      const values = [...new Set(rs.map((r) => cents(r.value)))];
      if (values.length === 1) { kept.push(rs[0]); continue; }
      if (k in d.values) { kept.push({ ...rs[0], value: d.values[k], note: (rs.find((r) => cents(r.value) === cents(d.values[k])) || rs[0]).note }); continue; }
      problems.push({ kind: 'value', key: k, message: `${k.replace('|', ' ')} has different values: ${values.map((v) => v / 100).join(', ')}. Pick one (decisions.values).` });
    }
    return kept.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  };
  const brokerage = dedupe(years.flatMap((f) => (f.brokerage || []).map((r) => ({ date: r.date, value: r.value }))), () => BROKERAGE)
    .map(({ date, value }) => ({ date, value }));
  const assetRows = [];
  for (const f of years) {
    for (const a of f.assets || []) {
      if (a.name === BROKERAGE) continue; // comes from Инвестиции G:H
      if (a.start !== undefined && a.start !== null && a.start !== '') assetRows.push({ date: `${f.year}-01-01`, asset: a.name, value: Number(a.start), note: a.note || '' });
      if (f === current && a.now !== undefined && a.now !== null && a.now !== '') assetRows.push({ date: today, asset: a.name, value: Number(a.now), note: a.note || '' });
    }
  }
  const checks = dedupe(assetRows, (r) => r.asset);

  if (problems.length) throw new MergeStop(problems);

  return {
    ...out,
    brokerage,
    categories,
    cars,
    incomeSources: [...current.incomeSources],
    investTypes: [...current.investTypes],
    groups,
    checks,
    // For the way back: rows below these counts were added after the switch.
    mergedOn: today,
    counts: { 'Записи': out.expenses.length, 'Приходи': out.income.length, 'Инвестиции': out.deposits.length },
    report,
  };
}

/** The report as plain text, for the session to show the author. */
function describe(result) {
  const r = result.report;
  const lines = [];
  lines.push(`Rows: Записи ${result.counts['Записи']}, Приходи ${result.counts['Приходи']}, Инвестиции ${result.counts['Инвестиции']}; brokerage values ${result.brokerage.length}; Имущество checks ${result.checks.length}.`);
  lines.push(`Категории: ${result.categories.filter((c) => c.active).length} active, ${result.categories.filter((c) => !c.active).length} retired; cars ${result.cars.filter((c) => c.active).length} active, ${result.cars.filter((c) => !c.active).length} retired.`);
  lines.push(`Checked ${r.checkedMonths} months against each year's Баланс${r.acceptedMonths.length ? `; accepted by the author: ${r.acceptedMonths.join(', ')}` : ''}.`);
  if (r.moved.length) {
    lines.push(`Entries in one year's file dated another year (${r.moved.length}):`);
    for (const m of r.moved) lines.push(`  ${m.tab} ${m.entry.date} ${m.entry.amount} ${m.entry.category || m.entry.source || m.entry.type || ''}: file ${m.from} → ${m.to}`);
    lines.push('Moved between years because of dates:');
    for (const t of r.movedTotals) lines.push(`  ${t.tab} ${t.from} → ${t.to}: ${t.amount.toFixed(2)}`);
  }
  if (r.leftAside.length) {
    lines.push(`Left out of the check, as the old Баланс left them out (category not in that year's list) (${r.leftAside.length}):`);
    for (const x of r.leftAside) lines.push(`  ${x.year}: ${x.entry.date} ${x.entry.amount} "${x.entry.category}"`);
  }
  for (const k of r.kinds) lines.push(`Вид differs for "${k.name}": ${Object.entries(k.byYear).map(([y, v]) => `${y} ${v}`).join(', ')}; kept ${k.chosen}.`);
  return lines.join('\n');
}

module.exports = { merge, describe, MergeStop };
