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
  const head = header(cap(title), 'Месечен отчет');
  if (n.empty) return page(subject, head, [card(null, note('Няма записи за ' + title + '.'))], '');
  const s = n.statement;
  const RC = calc();
  const groupName = (g) => (g === RC.UNKNOWN ? TEXT.unknownGroup : g);
  const max = Math.max(1, ...n.groups.map((g) => Math.max(g.amount, g.avg)));
  return page(subject, head, [
    card('Сметка на месеца', [
      line('Приходи', '+' + money(s.income), 'pos'),
      line('Разходи', '−' + money(s.spend).replace('−', ''), 'neg'),
      line('в т.ч. еднократни', money(s.oneOff), s.oneOff ? 'warn' : '', 'sub'),
      line('редовни', money(s.regular), '', 'sub'),
      line('Вложено в инвестиции', money(s.invested), '', 'sub'),
      rule(),
      line('Остават', money(s.left), s.left < 0 ? 'neg' : 'pos', 'total'),
    ]),
    card('Разходите в сравнение', [
      compare('Средно за последните 12 месеца', n.avg12, s.spend),
      compare('Същият месец миналата година', n.lastYear, s.spend),
    ]),
    card('По групи', n.groups.map((g) => groupRow(groupName(g.name), g.amount, g.avg, max)), legend('средно на месец')),
    card('Най-големите разходи', n.top.map((e, i) => expenseRow(e, i === 0))),
  ], TEXT.waiting);
}

function weeklyEmail(data, monday) {
  const n = weeklyNumbers(data, monday);
  const RC = calc();
  const [, m1, d1] = monday.split('-').map(Number);
  const [, m2, d2] = addDays(monday, 6).split('-').map(Number);
  const span = d1 + ' ' + MONTHS_SHORT[m1 - 1] + ' – ' + d2 + ' ' + MONTHS_SHORT[m2 - 1];
  const subject = 'Разходи: седмица ' + span;
  const head = header('Седмица ' + span, 'Седмичен отчет');
  if (n.empty) return page(subject, head, [card(null, note('Няма записи за седмицата ' + span + '.'))], '');
  const max = Math.max(1, ...n.top.map((g) => g.amount));
  return page(subject, head, [
    card(null, [
      line('Разходи за седмицата', money(n.spend), '', 'total'),
      compare('Средна седмица (последните 12 месеца)', n.avgWeek, n.spend),
    ]),
    card('Най-много по групи', n.top.map((g) => groupRow(g.name === RC.UNKNOWN ? TEXT.unknownGroup : g.name, g.amount, null, max))),
  ], TEXT.waiting);
}

/* ---------- formatting: the app's look, in tables and inline styles that the Gmail app keeps ---------- */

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
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

// The app's colours (styles.css), light, with the dark ones for mail apps that follow the phone's dark mode.
const C = {
  bg: '#F6F7F9', card: '#FFFFFF', ink: '#14181F', muted: '#5B6472', track: '#EEF0F3', line: '#D9DEE5',
  accent: '#116A55', pos: '#116A55', neg: '#B42318', warn: '#8A3F06', over: '#B45309',
  upBg: '#FEF3E2', up: '#8A3F06', downBg: '#E3F1EC', down: '#116A55',
};
const DARK = {
  bg: '#0F1216', card: '#1A1F26', ink: '#E8ECF1', muted: '#9AA4B2', track: '#242A33', line: '#2F3742',
  accent: '#178A6B', pos: '#5AD3AA', neg: '#FF8B7E', warn: '#F4B26A', over: '#E08A35',
  upBg: '#3A2712', up: '#F4B26A', downBg: '#143A31', down: '#5AD3AA',
};
const FONT = 'Inter,system-ui,-apple-system,\'Segoe UI\',Roboto,Arial,sans-serif';
const NUM = 'font-variant-numeric:tabular-nums;white-space:nowrap;';
const DARK_CSS = '@media (prefers-color-scheme:dark){' +
  'body,.x-bg{background:' + DARK.bg + '!important}.x-card{background:' + DARK.card + '!important}' +
  '.x-ink{color:' + DARK.ink + '!important}.x-muted{color:' + DARK.muted + '!important}.x-pos{color:' + DARK.pos + '!important}' +
  '.x-neg{color:' + DARK.neg + '!important}.x-warn{color:' + DARK.warn + '!important}.x-track{background:' + DARK.track + '!important}' +
  '.x-fill{background:' + DARK.accent + '!important}.x-over{background:' + DARK.over + '!important}.x-mark{background:' + DARK.ink + '!important}.x-markb{border-color:' + DARK.ink + '!important}' +
  '.x-rule{border-color:' + DARK.line + '!important}.x-up{background:' + DARK.upBg + '!important;color:' + DARK.up + '!important}' +
  '.x-down{background:' + DARK.downBg + '!important;color:' + DARK.down + '!important}.x-head{background:' + DARK.accent + '!important}}';
const tone = { pos: ['x-pos', C.pos], neg: ['x-neg', C.neg], warn: ['x-warn', C.warn], '': ['x-ink', C.ink] };

// Every block is { html, text }: the formatted email and its plain-text twin.
function page(subject, head, cards, foot) {
  const html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">' +
    '<title>' + esc(subject) + '</title><style>' + DARK_CSS + '</style></head>' +
    '<body class="x-bg" style="margin:0;padding:0;background:' + C.bg + '">' +
    '<table role="presentation" class="x-bg" width="100%" cellpadding="0" cellspacing="0" style="background:' + C.bg + ';font-family:' + FONT + '">' +
    '<tr><td align="center" style="padding:16px 12px 24px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">' +
    [head].concat(cards).map((b) => '<tr><td style="padding:0 0 12px">' + b.html + '</td></tr>').join('') +
    (foot ? '<tr><td class="x-muted" style="padding:4px 8px;color:' + C.muted + ';font-size:12px;line-height:1.5;text-align:center">' + esc(foot) + '</td></tr>' : '') +
    '</table></td></tr></table></body></html>';
  const text = [head].concat(cards).map((b) => b.text).filter(Boolean).join('\n\n') + (foot ? '\n\n' + foot : '');
  return { subject, htmlBody: html, body: text.trim() };
}

function header(title, kind) {
  return {
    html: '<table role="presentation" class="x-head" width="100%" cellpadding="0" cellspacing="0" style="background:' + C.accent + ';border-radius:18px">' +
      '<tr><td style="padding:18px 20px;color:#FFFFFF">' +
      '<div style="font-size:12px;letter-spacing:.6px;text-transform:uppercase;opacity:.8">Разходи · ' + esc(kind) + '</div>' +
      '<div style="font-size:24px;font-weight:700;letter-spacing:-.3px;margin-top:4px">' + esc(title) + '</div></td></tr></table>',
    text: '', // the subject says it
  };
}

// A white card with a title (h2 as in the app) and rows; `aside` sits right of the title.
function card(title, rows, aside) {
  rows = [].concat(rows);
  return {
    html: '<table role="presentation" class="x-card" width="100%" cellpadding="0" cellspacing="0" style="background:' + C.card + ';border-radius:18px">' +
      '<tr><td style="padding:16px 18px">' +
      (title ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
        '<td class="x-ink" style="font-size:16px;font-weight:600;color:' + C.ink + ';padding-bottom:10px">' + esc(title) + '</td>' +
        (aside ? '<td align="right" style="padding-bottom:10px">' + aside.html + '</td>' : '') + '</tr></table>' : '') +
      rows.map((r) => r.html).join('') + '</td></tr></table>',
    text: (title ? title.toUpperCase() + '\n' : '') + rows.map((r) => r.text).filter(Boolean).join('\n'),
  };
}

function note(text) {
  return { html: '<div class="x-ink" style="font-size:15px;color:' + C.ink + '">' + esc(text) + '</div>', text };
}

// A statement line, as on Отчет → Месец: kind 'sub' (smaller, indented, muted) or 'total' (the big number).
function line(label, value, color, kind) {
  const [cls, col] = tone[color || ''];
  const sub = kind === 'sub', total = kind === 'total';
  const labelStyle = sub ? 'font-size:13px;color:' + C.muted + ';padding-left:14px' : 'font-size:15px;color:' + C.ink + (total ? ';font-weight:600' : '');
  const valueStyle = NUM + 'color:' + col + ';' + (total ? 'font-size:26px;font-weight:700;letter-spacing:-.5px' : sub ? 'font-size:13px;font-weight:500' : 'font-size:15px;font-weight:600');
  return {
    html: '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
      '<td class="' + (sub ? 'x-muted' : 'x-ink') + '" style="padding:3px 0;' + labelStyle + '">' + esc(label) + '</td>' +
      '<td class="' + (sub && !color ? 'x-muted' : cls) + '" align="right" style="padding:3px 0;' + valueStyle + (sub && !color ? ';color:' + C.muted : '') + '">' + esc(value) + '</td>' +
      '</tr></table>',
    text: (sub ? '  ' : '') + label + '  ' + value,
  };
}

function rule() {
  return { html: '<div class="x-rule" style="border-top:1px solid ' + C.line + ';margin:8px 0 4px;font-size:0;line-height:0">&nbsp;</div>', text: '' };
}

// Spending against a reference: the reference's amount, and the difference as a chip (amber above, green below).
function compare(label, then, now) {
  const up = Math.round(now - then) > 0;
  const chip = '<span class="' + (up ? 'x-up' : 'x-down') + '" style="display:inline-block;padding:3px 9px;border-radius:999px;font-size:12px;font-weight:600;' + NUM +
    'background:' + (up ? C.upBg : C.downBg) + ';color:' + (up ? C.up : C.down) + '">' + esc(diff(now, then)) + '</span>';
  return {
    html: '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 8px"><tr>' +
      '<td><div class="x-muted" style="font-size:13px;color:' + C.muted + '">' + esc(label) + '</div>' +
      '<div class="x-ink" style="font-size:17px;font-weight:600;color:' + C.ink + ';' + NUM + 'margin-top:2px">' + esc(money(then)) + '</div></td>' +
      '<td align="right" valign="bottom" style="padding-left:8px">' + chip + '</td></tr></table>',
    text: label + '  ' + money(then) + '  ' + diff(now, then),
  };
}

// A group as on Отчет: name and amount, a bar (amber when above its average) with the average as a mark,
// and under it the average and the difference.
function groupRow(name, amount, avg, max) {
  const has = avg != null;
  const under = has ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
    '<td class="x-muted" style="font-size:12px;color:' + C.muted + ';' + NUM + '">средно ' + esc(money(avg)) + '</td>' +
    '<td align="right" class="' + (Math.round(amount - avg) > 0 ? 'x-warn' : 'x-muted') + '" style="font-size:12px;font-weight:600;' + NUM +
    'color:' + (Math.round(amount - avg) > 0 ? C.warn : C.muted) + '">' + esc(signed(amount - avg)) + '</td></tr></table>' : '';
  return {
    html: '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:2px 0 12px"><tr>' +
      '<td class="x-ink" style="font-size:14px;font-weight:500;color:' + C.ink + ';padding-bottom:5px">' + esc(name) + '</td>' +
      '<td class="x-ink" align="right" style="font-size:14px;font-weight:600;color:' + C.ink + ';' + NUM + 'padding-bottom:5px">' + esc(money(amount)) + '</td></tr>' +
      '<tr><td colspan="2" style="padding-bottom:4px">' + bar(amount, avg, max) + '</td></tr>' +
      (under ? '<tr><td colspan="2">' + under + '</td></tr>' : '') + '</table>',
    text: name + '  ' + money(amount) + (has ? '  средно ' + money(avg) + '  ' + signed(amount - avg) : ''),
  };
}

// The bar as table cells (the Gmail app drops positioned elements): fill and track, with the average as a 2px
// border where the segment after it starts.
function bar(amount, avg, max) {
  const pct = (x) => Math.max(0, Math.min(100, x / max * 100));
  const a = pct(amount);
  const fill = avg != null && amount > avg ? ['x-over', C.over] : ['x-fill', C.accent];
  const track = ['x-track', C.track];
  const at = avg == null ? null : pct(avg);
  // Cut points: the end of the fill, and the average; each segment is [from, to, colour].
  const cuts = [...new Set([0, a, at, 100].filter((x) => x != null))].sort((x, y) => x - y);
  const segs = [];
  for (let i = 1; i < cuts.length; i++) if (cuts[i] - cuts[i - 1] >= 0.5) segs.push([cuts[i - 1], cuts[i], cuts[i] <= a ? fill : track]);
  const markAfter = at == null ? -1 : segs.findIndex((x) => Math.abs(x[0] - at) < 0.01);
  const markEnd = at != null && markAfter < 0 ? segs.length - 1 : -1; // the average at the end of the bar
  const mark = 'solid ' + C.ink;
  const cells = segs.map((x, i) => {
    const r = (i === 0 ? 'border-top-left-radius:5px;border-bottom-left-radius:5px;' : '') +
      (i === segs.length - 1 ? 'border-top-right-radius:5px;border-bottom-right-radius:5px;' : '');
    const m = (i === markAfter && i > 0 ? 'border-left:2px ' + mark + ';' : '') + (i === markEnd ? 'border-right:2px ' + mark + ';' : '') +
      (i === markAfter && i === 0 ? 'border-left:2px ' + mark + ';' : '');
    return '<td class="' + x[2][0] + (m ? ' x-markb' : '') + '" width="' + (x[1] - x[0]).toFixed(1) + '%" height="10" style="background:' + x[2][1] + ';' + r + m + 'font-size:0;line-height:0">&nbsp;</td>';
  });
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="height:10px"><tr>' + cells.join('') + '</tr></table>';
}

function legend(text) {
  return {
    html: '<span class="x-muted" style="font-size:12px;color:' + C.muted + ';white-space:nowrap">' +
      '<span class="x-mark" style="display:inline-block;width:2px;height:11px;background:' + C.ink + ';vertical-align:-1px;margin-right:5px"></span>' + esc(text) + '</span>',
    text,
  };
}

// One of the biggest expenses: category, then date and note; the amount on the right.
function expenseRow(e, first) {
  const sub = [shortDate(e.date), e.note].filter(Boolean).join(' · ');
  return {
    html: '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="x-rule" style="' + (first ? '' : 'border-top:1px solid ' + C.track + ';') + '"><tr>' +
      '<td style="padding:8px 0"><div class="x-ink" style="font-size:14px;font-weight:500;color:' + C.ink + '">' + esc(e.cat || TEXT.unknownGroup) + '</div>' +
      '<div class="x-muted" style="font-size:12px;color:' + C.muted + ';margin-top:2px">' + esc(sub) + '</div></td>' +
      '<td class="x-ink" align="right" style="padding:8px 0 8px 10px;font-size:15px;font-weight:600;color:' + C.ink + ';' + NUM + '">' + esc(money(e.amount)) + '</td></tr></table>',
    text: [shortDate(e.date), money(e.amount), e.cat || TEXT.unknownGroup, e.note].filter(Boolean).join('  '),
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
