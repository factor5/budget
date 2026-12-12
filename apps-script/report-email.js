/* Разходи / Expenses: the email report, an Apps Script attached to "budget all years"
   (docs/specs/apps-script-email-report.md). Pasted into the script editor by hand next to report-calc.js; see README.md.
   A timer runs hourly() every hour. Each run reads only the Имейл tab, and the entries only when an email is due.
   ReportCalc (report-calc.js) is used inside functions only: Apps Script loads the script files in an order of its own. */

// Имейл, column B: the settings rows and their start values (an empty or unreadable value counts as its start value).
const EMAIL_TAB = 'Имейл';
const ROW = { monthly: 2, day: 3, weekly: 4, sendNow: 5, lastMonth: 6, lastWeek: 7 };
const SEND_HOUR = 8; // Sofia time
const TIME_ZONE = 'Europe/Sofia';

const MONTHS = ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'];
const MONTHS_SHORT = ['яну', 'фев', 'мар', 'апр', 'май', 'юни', 'юли', 'авг', 'сеп', 'окт', 'ное', 'дек'];
const TEXT = {
  unknownGroup: 'Непозната категория',
  waiting: 'Записите, които още чакат на някой телефон, не са включени.',
};

/* ---------- entry points, run by Apps Script ---------- */

/** Run once in the editor: installs the hourly timer (and removes an older one of its own). */
function setup() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'hourly').forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('hourly').timeBased().everyHours(1).create();
}

/** The hourly timer. */
function hourly() {
  runReport({
    book: SpreadsheetApp.getActiveSpreadsheet(),
    send: (mail) => MailApp.sendEmail(Object.assign({ to: Session.getEffectiveUser().getEmail(), name: 'Разходи' }, mail)),
    now: clockParts(new Date(), (d, f) => Utilities.formatDate(d, TIME_ZONE, f)),
    isoOfDate: (d) => Utilities.formatDate(d, TIME_ZONE, 'yyyy-MM-dd'),
  });
}

// Sofia's date, hour and weekday (1 Monday … 7 Sunday) of a moment.
function clockParts(date, format) {
  const [year, month, day, hour, weekday] = format(date, 'yyyy-M-d-H-u').split('-').map(Number);
  return { year, month, day, hour, weekday };
}

/* ---------- one run ---------- */

/**
 * env: { book (the spreadsheet), send({ subject, htmlBody, body }), now: { year, month, day, hour, weekday },
 * isoOfDate(Date) for date cells }. Returns what it sent, for the tests.
 */
function runReport(env) {
  const tab = env.book.getSheetByName(EMAIL_TAB);
  if (!tab) return [];
  const s = readSettings(tab.getRange('B2:B7').getValues());
  const now = env.now;
  const atHour = now.hour === SEND_HOUR;
  const prev = previousMonth(now.year, now.month);
  const monthKey = prev.year + '-' + pad(prev.month);
  const monday = addDays(isoOf(now.year, now.month, now.day), -7);
  const dueMonthly = s.monthly && atHour && now.day === s.day && s.lastMonth !== monthKey;
  const dueWeekly = s.weekly && atHour && now.weekday === 1 && s.lastWeek !== monday;
  if (!dueMonthly && !dueWeekly && !s.sendNow) return [];

  const data = readData(env.book, env.isoOfDate);
  const sent = [];
  // Send one now asks for last month's report, whatever the day. When the scheduled one goes out in the same run,
  // one email answers both.
  if (dueMonthly || s.sendNow) { const m = monthlyEmail(data, prev.year, prev.month); env.send(m); sent.push(m); }
  if (dueMonthly) writeText(tab, ROW.lastMonth, monthKey);
  if (s.sendNow) tab.getRange('B' + ROW.sendNow).setValue(false);
  if (dueWeekly) { const w = weeklyEmail(data, monday); env.send(w); sent.push(w); writeText(tab, ROW.lastWeek, monday); }
  return sent;
}

function readSettings(rows) {
  const v = (row) => rows[row - 2] && rows[row - 2][0];
  const bool = (x, start) => (x === true || x === false ? x : x === 'TRUE' ? true : x === 'FALSE' ? false : start);
  const day = Number(v(ROW.day));
  const text = (x) => (x instanceof Date ? '' : String(x == null ? '' : x).trim());
  return {
    monthly: bool(v(ROW.monthly), true),
    day: Number.isInteger(day) && day >= 1 && day <= 28 ? day : 2,
    weekly: bool(v(ROW.weekly), false),
    sendNow: bool(v(ROW.sendNow), false),
    lastMonth: text(v(ROW.lastMonth)),
    lastWeek: text(v(ROW.lastWeek)),
  };
}

// Plain text, so Sheets doesn't turn 2026-11 into a date.
function writeText(tab, row, value) { tab.getRange('B' + row).setNumberFormat('@').setValue(value); }

/* ---------- reading the entries ---------- */

// The same rows the app reads (backend.js): Записи A:F, Приходи and Инвестиции A:D, Категории A:B.
function readData(book, isoOfDate) {
  const rows = (name, cols) => {
    const sh = book.getSheetByName(name);
    const last = sh ? sh.getLastRow() : 0;
    return last < 2 ? [] : sh.getRange(2, 1, last - 1, cols).getValues();
  };
  const blank = (x) => x === '' || x == null;
  const iso = (x) => {
    if (x instanceof Date) return isoOfDate(x);
    if (typeof x === 'number') return new Date(Date.UTC(1899, 11, 30) + Math.round(x) * 864e5).toISOString().slice(0, 10);
    const d = String(x).trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    return d ? d[3] + '-' + pad(Number(d[2])) + '-' + pad(Number(d[1])) : String(x).trim();
  };
  const dated = (r) => !blank(r[0]) && !blank(r[1]);
  const entries = rows('Записи', 6).filter(dated).map((r) => ({
    date: iso(r[0]), amount: Number(r[1]) || 0, cat: String(r[2] || ''), oneOff: r[4] === true || r[4] === 'TRUE', note: String(r[5] || ''),
  }));
  const other = (name) => rows(name, 4).filter(dated).map((r) => ({ date: iso(r[0]), amount: Number(r[1]) || 0 }));
  const cats = rows('Категории', 2).filter((r) => r[0]).map((r) => ({ name: String(r[0]), group: String(r[1] || 'Други') }));
  return { entries, income: other('Приходи'), invest: other('Инвестиции'), cats };
}

/* ---------- the numbers ---------- */

function calc() { return typeof ReportCalc !== 'undefined' ? ReportCalc : require('../report-calc.js'); }

/** The monthly report's numbers for year y, month m (1–12), counted by report-calc.js as Отчет counts them. */
function monthlyNumbers(data, y, m) {
  const RC = calc();
  const years = new Map();
  const month = (year, mm) => {
    if (!years.has(year)) years.set(year, RC.calcYear(data, data.cats, 0, year));
    return years.get(year)[mm - 1];
  };
  const st = month(y, m);
  // The 12 months before it, across the year boundary.
  const before = [];
  for (let i = 1; i <= 12; i++) { const p = addMonths(y, m, -i); before.push(month(p.year, p.month)); }
  const byGroup = (x) => new Map(x.groups.map((g) => [g.name, g.amount]));
  const avgOf = (name) => before.reduce((a, x) => a + (byGroup(x).get(name) || 0), 0) / 12;
  const names = [...new Set(data.cats.map((c) => c.group))];
  if (st.groups.some((g) => g.name === RC.UNKNOWN) || before.some((x) => byGroup(x).get(RC.UNKNOWN))) names.push(RC.UNKNOWN);
  const groups = names.map((name) => ({ name, amount: byGroup(st).get(name) || 0, avg: avgOf(name) }))
    .filter((g) => g.amount || g.avg)
    .sort((a, b) => b.amount - a.amount || b.avg - a.avg);
  const key = y + '-' + pad(m);
  const top = data.entries.filter((e) => e.date.slice(0, 7) === key)
    .sort((a, b) => b.amount - a.amount || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(0, 5)
    .map((e) => ({ date: e.date, amount: e.amount, cat: e.cat, note: e.note }));
  const any = [data.entries, data.income, data.invest].some((xs) => xs.some((e) => e.date.slice(0, 7) === key));
  return {
    empty: !any,
    statement: { income: st.income, spend: st.spend, oneOff: st.oneOff, regular: st.regular, invested: st.invested, left: st.left },
    avg12: before.reduce((a, x) => a + x.spend, 0) / 12,
    lastYear: month(y - 1, m).spend,
    groups,
    top,
  };
}

/** The weekly report's numbers for the week starting on Monday `monday` (ISO). */
function weeklyNumbers(data, monday) {
  const RC = calc();
  const end = addDays(monday, 7);
  const groupOf = new Map(data.cats.map((c) => [c.name, c.group]));
  const inWeek = data.entries.filter((e) => e.date >= monday && e.date < end);
  const by = new Map();
  inWeek.forEach((e) => { const g = groupOf.has(e.cat) ? groupOf.get(e.cat) : RC.UNKNOWN; by.set(g, (by.get(g) || 0) + e.amount); });
  // An average week of the 12 months before: the 52 weeks before it.
  const from = addDays(monday, -364);
  const year = data.entries.filter((e) => e.date >= from && e.date < monday).reduce((a, e) => a + e.amount, 0);
  return {
    empty: inWeek.length === 0,
    spend: inWeek.reduce((a, e) => a + e.amount, 0),
    top: [...by].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount).slice(0, 3),
    avgWeek: year / 52,
  };
}

/* ---------- the emails ---------- */

function monthlyEmail(data, y, m) {
  const n = monthlyNumbers(data, y, m);
  const title = MONTHS[m - 1] + ' ' + y;
  const subject = 'Разходи: ' + title;
  if (n.empty) return mail(subject, [p('Няма записи за ' + title + '.')]);
  const s = n.statement;
  const RC = calc();
  const groupName = (g) => (g === RC.UNKNOWN ? TEXT.unknownGroup : g);
  const parts = [
    h2('Сметка на месеца'),
    table([
      ['Приходи', money(s.income)],
      ['Разходи', money(s.spend)],
      ['в т.ч. еднократни', money(s.oneOff), 'sub'],
      ['редовни', money(s.regular), 'sub'],
      ['Вложено в инвестиции', money(s.invested)],
      ['Остават', money(s.left), 'total'],
    ]),
    h2('Разходите в сравнение'),
    table([
      ['Средно за последните 12 месеца', money(n.avg12), null, diff(s.spend, n.avg12)],
      ['Същият месец миналата година', money(n.lastYear), null, diff(s.spend, n.lastYear)],
    ], ['', '', 'Разлика']),
    h2('По групи'),
    table(n.groups.map((g) => [groupName(g.name), money(g.amount), null, money(g.avg), signed(g.amount - g.avg)]), ['Група', 'Сега', 'Средно', 'Разлика']),
    h2('Най-големите разходи'),
    table(n.top.map((e) => [shortDate(e.date), money(e.amount), null, e.cat || TEXT.unknownGroup, e.note]), ['Дата', 'Сума', 'Категория', 'Бележка'], [0, 2, 3]),
    p(TEXT.waiting, 'muted'),
  ];
  return mail(subject, parts);
}

function weeklyEmail(data, monday) {
  const n = weeklyNumbers(data, monday);
  const RC = calc();
  const [, m1, d1] = monday.split('-').map(Number);
  const [, m2, d2] = addDays(monday, 6).split('-').map(Number);
  const span = d1 + ' ' + MONTHS_SHORT[m1 - 1] + ' – ' + d2 + ' ' + MONTHS_SHORT[m2 - 1];
  const subject = 'Разходи: седмица ' + span;
  if (n.empty) return mail(subject, [p('Няма записи за седмицата ' + span + '.')]);
  return mail(subject, [
    table([
      ['Разходи за седмицата', money(n.spend), 'total'],
      ['Средна седмица (последните 12 месеца)', money(n.avgWeek), null, diff(n.spend, n.avgWeek)],
    ]),
    h2('Най-много по групи'),
    table(n.top.map((g) => [g.name === RC.UNKNOWN ? TEXT.unknownGroup : g.name, money(g.amount)])),
    p(TEXT.waiting, 'muted'),
  ]);
}

/* ---------- formatting: small tables, readable in the Gmail app ---------- */

const NBSP = ' ';
// 1 240 €, as the app writes whole euros.
function money(n) {
  const r = Math.round(n);
  return (r < 0 ? '−' : '') + String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP) + NBSP + '€';
}
function signed(n) { return Math.round(n) > 0 ? '+' + money(n) : money(n); }
// The difference in € and in %: +120 € (+9%).
function diff(now, then) {
  const pct = then ? Math.round((now - then) / then * 100) : null;
  return signed(now - then) + (pct == null ? '' : ' (' + (pct > 0 ? '+' : pct < 0 ? '−' : '') + Math.abs(pct) + '%)');
}
function shortDate(iso) { const [, m, d] = iso.split('-').map(Number); return d + ' ' + MONTHS_SHORT[m - 1]; }

function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
const CELL = 'padding:4px 10px 4px 0;vertical-align:top;';
function h2(text) { return { html: '<h3 style="margin:18px 0 6px;font-size:15px">' + esc(text) + '</h3>', text: '\n' + text.toUpperCase() }; }
function p(text, kind) {
  return { html: '<p style="margin:14px 0 0;' + (kind === 'muted' ? 'color:#666;font-size:12px' : '') + '">' + esc(text) + '</p>', text: '\n' + text };
}
// rows: [label, amount, kind ('sub' | 'total' | null), ...more cells]. Cells are right-aligned (amounts) except the
// columns in `left` (by position among the shown cells).
function table(rows, head, left = [0]) {
  const cells = (r) => [r[0], r[1]].concat(r.slice(3));
  const td = (v, i, kind, tag) => {
    const style = CELL + (left.includes(i) ? 'text-align:left;' : 'text-align:right;white-space:nowrap;') +
      (kind === 'total' ? 'font-weight:bold;border-top:1px solid #999;' : '') +
      (kind === 'sub' ? 'color:#555;padding-left:14px;' : '') +
      (tag === 'th' ? 'color:#666;font-weight:normal;font-size:12px;' : '');
    return '<' + tag + ' style="' + style + '">' + esc(String(v == null ? '' : v).trim()) + '</' + tag + '>';
  };
  const html = '<table style="border-collapse:collapse;font-size:14px">' +
    (head ? '<tr>' + head.map((v, i) => td(v, i, null, 'th')).join('') + '</tr>' : '') +
    rows.map((r) => '<tr>' + cells(r).map((v, i) => td(v, i, r[2], 'td')).join('') + '</tr>').join('') + '</table>';
  const text = rows.map((r) => cells(r).map((v) => String(v == null ? '' : v).trim()).filter(Boolean).join('  ')).join('\n');
  return { html, text };
}
function mail(subject, parts) {
  return {
    subject,
    htmlBody: '<div style="font-family:Arial,sans-serif;color:#222">' + parts.map((x) => x.html).join('') + '</div>',
    body: parts.map((x) => x.text).join('\n').trim(),
  };
}

/* ---------- dates ---------- */

function pad(n) { return String(n).padStart(2, '0'); }
function isoOf(y, m, d) { const t = new Date(Date.UTC(y, m - 1, d)); return t.toISOString().slice(0, 10); }
function addDays(iso, n) { const [y, m, d] = iso.split('-').map(Number); return isoOf(y, m, d + n); }
function addMonths(y, m, n) { const i = y * 12 + (m - 1) + n; return { year: Math.floor(i / 12), month: (i % 12) + 1 }; }
function previousMonth(y, m) { return addMonths(y, m, -1); }

// Node (the tests) reads it with require(); Apps Script has no module and ignores this.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { runReport, readSettings, monthlyNumbers, weeklyNumbers, monthlyEmail, weeklyEmail, clockParts, money, diff };
}
