/* Разходи / Expenses: the web app the phones talk to, an Apps Script attached to "budget all years"
   (docs/specs/apps-script-web-app.md). Pasted into the script editor by hand next to report-email.js; see README.md.
   Published as a web app that runs as the sheet's owner and that anyone with the link can call: each phone proves it
   is allowed with a key of its own. The keys are made and removed from the sheet's Разходи menu.
   Everything but the entry points Apps Script calls by name lives inside WebApp: the script files share one global
   scope, so names here must not clash with report-email.js or report-calc.js. */

/* ---------- entry points, called by Apps Script ---------- */

/** Every call from a phone: a JSON body sent as text/plain, { key, id, op, ... }. Answers JSON. */
function doPost(e) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const tz = book.getSpreadsheetTimeZone();
  const day = (d) => Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  const answer = WebApp.handle({
    book,
    props: PropertiesService.getScriptProperties(),
    cache: CacheService.getScriptCache(),
    lock: LockService.getScriptLock(),
    today: day(new Date()),
    hash: WebApp.sha256,
    isoOfDate: day,
  }, e && e.postData ? e.postData.contents : '');
  return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON);
}

/** Opening the sheet adds the Разходи menu. */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Разходи')
    .addItem('Нов телефон', 'menuNewPhone')
    .addItem('Премахни телефон', 'menuRemovePhone')
    .addToUi();
}

/** Разходи → Нов телефон: asks for a name, makes a key and shows the link and the key once. */
function menuNewPhone() {
  const ui = SpreadsheetApp.getUi();
  const asked = ui.prompt('Нов телефон', 'Име на телефона, например „iPhone на Светлин“:', ui.ButtonSet.OK_CANCEL);
  const name = asked.getResponseText().trim();
  if (asked.getSelectedButton() !== ui.Button.OK || !name) return;
  const key = WebApp.newKey(() => Utilities.getUuid());
  const props = PropertiesService.getScriptProperties();
  WebApp.addPhone(props, name, WebApp.sha256(key));
  const url = ScriptApp.getService().getUrl() || '';
  ui.showModalDialog(HtmlService.createHtmlOutput(WebApp.newPhoneHtml(name, /\/exec$/.test(url) ? url : '', key)).setWidth(460).setHeight(300), 'Нов телефон');
}

/** Разходи → Премахни телефон: lists the phones with the day each was last used and removes the chosen one. */
function menuRemovePhone() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  const phones = WebApp.listPhones(props);
  if (!phones.length) { ui.alert('Премахни телефон', 'Няма добавени телефони.', ui.ButtonSet.OK); return; }
  const asked = ui.prompt('Премахни телефон', WebApp.phoneListText(phones) + '\n\nНомер на телефона, който да премахна:', ui.ButtonSet.OK_CANCEL);
  if (asked.getSelectedButton() !== ui.Button.OK) return;
  const phone = phones[Number(asked.getResponseText().trim()) - 1];
  if (!phone) { ui.alert('Премахни телефон', 'Няма телефон с този номер.', ui.ButtonSet.OK); return; }
  WebApp.removePhone(props, phone.id);
  ui.alert('Премахни телефон', 'Премахнат: ' + phone.name + '. Ключът му вече не работи.', ui.ButtonSet.OK);
}

const WebApp = (function () {
  // Script Properties: 'phone:' + the key's SHA-256 hash → { name }, and 'used:' + the same hash → the day it was last
  // used. Kept apart so that noting the day (no lock) can never bring back a phone removed at the same moment.
  const PHONE = 'phone:', USED = 'used:';

  // The tabs and columns the app reads and writes (backend.js, tests/support/budget.js): Записи A:F (Дата, Сума,
  // Категория, Кола, Еднократен, Бележка); Приходи and Инвестиции A:D (Дата, Сума, Източник/Тип, Бележка).
  // toRow: an entry from the phone as the tab's row; fromRow: a tab's row as an entry, to compare (see sameEntry).
  const TABS = {
    expense: {
      name: 'Записи', cols: 6,
      toRow: (e) => [serialOf(e.date), e.amount, e.cat, e.car || '', !!e.oneOff, e.note || ''],
      fromRow: (r) => ({ car: String(r[3] || ''), oneOff: r[4] === true || r[4] === 'TRUE', note: String(r[5] || '') }),
    },
    income: { name: 'Приходи', cols: 4, toRow: (e) => [serialOf(e.date), e.amount, e.cat, e.note || ''], fromRow: (r) => ({ note: String(r[3] || '') }) },
  };
  TABS.invest = Object.assign({}, TABS.income, { name: 'Инвестиции' });
  const LISTS = 'Категории', BALANCE = 'Баланс';
  // Категории: A2:D101 categories (A name, B group, C вид, D "не" = retired), F2:G21 cars and their mark,
  // I2:I15 income sources, K2:K12 investment types. Баланс: B1 the year (none in a yearly file), A4:O21 the statement.
  const LIST_RANGES = { cats: [2, 1, 100, 4], cars: [2, 6, 20, 2], sources: [2, 9, 14, 1], types: [2, 11, 11, 1] };
  const BALANCE_RANGE = [4, 1, 18, 15];

  /* ---------- one call ---------- */

  /**
   * env: { book (the spreadsheet), props (Script Properties), cache (the script cache), lock (the script lock),
   * today ('yyyy-MM-dd', Sofia), hash(key) → hex, isoOfDate(Date) for date cells }. text: the request body.
   * Answers { ok: true, ... } or { ok: false, code } with code bad-key, row-changed, bad-request or error.
   */
  function handle(env, text) {
    let req;
    try { req = JSON.parse(text); } catch (e) { return fail('bad-request'); }
    if (!req || typeof req !== 'object') return fail('bad-request');
    if (!knownKey(env, req.key)) return fail('bad-key');
    try {
      if (req.op === 'hello') return { ok: true, name: env.book.getName() };
      if (req.op === 'loadAll') return loadAll(env, !!req.balance);
      if (req.op === 'loadEntries') return TABS[req.kind || 'expense'] ? { ok: true, rows: dataRows(env, req.kind || 'expense') } : fail('bad-request');
      if (WRITES[req.op]) return write(env, req);
      return fail('bad-request');
    } catch (err) {
      return { ok: false, code: 'error', message: String(err && err.message || err) };
    }
  }

  const fail = (code) => ({ ok: false, code });

  // Also notes the day the phone was last used (once a day, not on every call).
  function knownKey(env, key) {
    if (typeof key !== 'string' || !key) return false;
    const hash = env.hash(key);
    if (!env.props.getProperty(PHONE + hash)) return false;
    if (env.props.getProperty(USED + hash) !== env.today) env.props.setProperty(USED + hash, env.today);
    return true;
  }

  /* ---------- reading ---------- */

  // The rows the phone gets are those the Sheets API gave it before (values unformatted, dates as day numbers),
  // so the app reads them as it always has: rows from the range's first row, empty rows at the end left out.
  function loadAll(env, withBalance) {
    const out = { ok: true, year: yearOf(env), entries: dataRows(env, 'expense'), income: dataRows(env, 'income'), invest: dataRows(env, 'invest') };
    const lists = sheet(env, LISTS);
    Object.keys(LIST_RANGES).forEach((k) => { out[k] = rangeRows(env, lists, LIST_RANGES[k]); });
    if (withBalance) out.balance = cells(env, valuesAt(sheet(env, BALANCE), BALANCE_RANGE));
    return out;
  }

  function yearOf(env) {
    const sh = env.book.getSheetByName(BALANCE);
    const v = sh ? sh.getRange(1, 2).getValues()[0][0] : '';
    return typeof v === 'number' && v > 1900 ? v : null;
  }

  // A data tab's rows from row 2 down to its last row with anything in its columns.
  function dataRows(env, kind) {
    const t = TABS[kind], sh = sheet(env, t.name);
    const last = sh.getLastRow();
    return last < 2 ? [] : rangeRows(env, sh, [2, 1, last - 1, t.cols]);
  }

  function rangeRows(env, sh, at) { return trimEnd(cells(env, valuesAt(sh, at))); }
  const valuesAt = (sh, at) => sh.getRange(at[0], at[1], at[2], at[3]).getValues();

  function trimEnd(rows) {
    let n = rows.length;
    while (n > 0 && rows[n - 1].every(blank)) n--;
    return rows.slice(0, n);
  }

  const blank = (v) => v === '' || v == null;
  const EPOCH = Date.UTC(1899, 11, 30); // Sheets' day 0
  const serialOf = (iso) => { const p = iso.split('-').map(Number); return Math.round((Date.UTC(p[0], p[1] - 1, p[2]) - EPOCH) / 864e5); };
  const isoOfSerial = (n) => new Date(EPOCH + Math.round(n) * 864e5).toISOString().slice(0, 10);
  // Apps Script gives date cells as Dates; the phone gets the day number Sheets keeps.
  const cells = (env, rows) => rows.map((r) => r.map((v) => (v instanceof Date ? serialOf(env.isoOfDate(v)) : v)));

  function sheet(env, name) {
    const sh = env.book.getSheetByName(name);
    if (!sh) throw new Error('No tab ' + name);
    return sh;
  }

  /* ---------- writing ---------- */

  const WRITES = { append, update, remove };
  const REMEMBER = 6 * 3600; // seconds an op id is remembered (the most the script cache keeps)

  // One write at a time across every phone (the script lock). A repeated op id (an answer the phone never got)
  // gets the earlier answer instead of writing again.
  function write(env, req) {
    if (typeof req.id !== 'string' || !req.id || req.id.length > 100 || !TABS[req.kind]) return fail('bad-request');
    if (req.op !== 'remove' && !validEntry(req.entry)) return fail('bad-request');
    if (req.op !== 'append' && !(validEntry(req.orig) && Number.isInteger(req.orig.row) && req.orig.row >= 2)) return fail('bad-request');
    const memo = 'op:' + req.id;
    env.lock.waitLock(30000);
    try {
      const earlier = env.cache.get(memo);
      if (earlier) return JSON.parse(earlier);
      const answer = WRITES[req.op](env, req);
      // Only what was done is remembered: a refused change is checked afresh. The script cache is Google's best
      // effort; if it can't keep the id, the phone still gets the answer of a write that did happen.
      if (answer.ok) { try { env.cache.put(memo, JSON.stringify(answer), REMEMBER); } catch (e) { /* not remembered */ } }
      return answer;
    } finally {
      env.lock.releaseLock();
    }
  }

  const isText = (v) => v === undefined || typeof v === 'string';
  function validEntry(e) {
    return !!e && typeof e === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && typeof e.amount === 'number' && isFinite(e.amount) &&
      typeof e.cat === 'string' && e.cat !== '' && isText(e.car) && isText(e.note) && (e.oneOff === undefined || typeof e.oneOff === 'boolean');
  }

  // Adds the entry at the first empty row of column A, pushing down only this tab's columns, as the app did:
  // the formats (checkbox, dropdowns) of the entry above, or of the row below for the first entry, and the date
  // always shown as a date. Under the lock, two phones saving at once each get their own row.
  function append(env, req) {
    const sh = sheet(env, TABS[req.kind].name);
    const values = TABS[req.kind].toRow(req.entry), cols = values.length;
    const r = nextRow(sh);
    sh.getRange(r, 1, 1, cols).insertCells(SpreadsheetApp.Dimension.ROWS);
    sh.getRange(r > 2 ? r - 1 : r + 1, 1, 1, cols).copyTo(sh.getRange(r, 1, 1, cols), SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false);
    sh.getRange(r, 1).setNumberFormat(DATE_FORMAT);
    sh.getRange(r, 1, 1, cols).setValues([values]);
    return { ok: true, row: r };
  }

  function update(env, req) {
    const sh = sheet(env, TABS[req.kind].name);
    const r = locate(env, sh, req.kind, req.orig);
    if (!r) return fail('row-changed');
    const values = TABS[req.kind].toRow(req.entry);
    sh.getRange(r, 1, 1, values.length).setValues([values]);
    return { ok: true, row: r };
  }

  function remove(env, req) {
    const sh = sheet(env, TABS[req.kind].name);
    const r = locate(env, sh, req.kind, req.orig);
    if (!r) return fail('row-changed');
    sh.deleteRow(r);
    return { ok: true, row: r };
  }

  const DATE_FORMAT = 'dd.mm.yyyy'; // how the author's sheet shows dates (locale bg_BG)

  // The row under the last one with anything in column A.
  function nextRow(sh) {
    const last = sh.getLastRow();
    const col = last ? sh.getRange(1, 1, last, 1).getValues() : [];
    let n = col.length;
    while (n > 0 && blank(col[n - 1][0])) n--;
    return n + 1;
  }

  // The row that still holds the entry: its own row if unchanged, or else the nearest row holding the same entry
  // (another phone added or deleted rows above). 0 when no row holds it any more.
  function locate(env, sh, kind, orig) {
    const t = TABS[kind];
    const entries = [];
    dataRows(env, kind).forEach((r, i) => {
      if (blank(r[0]) || blank(r[1])) return;
      entries.push(Object.assign({ row: i + 2, date: typeof r[0] === 'number' ? isoOfSerial(r[0]) : String(r[0]), amount: Number(r[1]) || 0, cat: String(r[2] || '') }, t.fromRow(r)));
    });
    const same = (x) => sameEntry(x, orig);
    const atRow = entries.find((x) => x.row === orig.row);
    if (atRow && same(atRow)) return orig.row;
    const matches = entries.filter(same);
    if (!matches.length) return 0;
    return matches.reduce((a, b) => (Math.abs(b.row - orig.row) < Math.abs(a.row - orig.row) ? b : a)).row;
  }

  // Same date, amount, category, car, one-off and note: the same entry as far as anyone can tell (as backend.js).
  const sameEntry = (x, o) => x.date === o.date && Math.abs(x.amount - o.amount) < 0.005 && x.cat === o.cat &&
    (x.car || '') === (o.car || '') && (x.note || '') === (o.note || '') && !!x.oneOff === !!o.oneOff;

  /* ---------- phones and their keys ---------- */

  function addPhone(props, name, hash) { props.setProperty(PHONE + hash, JSON.stringify({ name })); }

  /** The phones, by name: { id (the key's hash), name, lastUsed ('yyyy-MM-dd' or '') }. */
  function listPhones(props) {
    const all = props.getProperties();
    return Object.keys(all).filter((k) => k.indexOf(PHONE) === 0)
      .map((k) => { const id = k.slice(PHONE.length); return { id, name: JSON.parse(all[k]).name, lastUsed: all[USED + id] || '' }; })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  function removePhone(props, id) { props.deleteProperty(PHONE + id); props.deleteProperty(USED + id); }

  /** 64 random hex characters from two UUIDs (uuid: Utilities.getUuid in the script). */
  function newKey(uuid) { return (uuid() + uuid()).replace(/-/g, '').toLowerCase(); }

  // Utilities.computeDigest gives bytes as signed numbers (-128…127).
  function hexOf(bytes) { return bytes.map((b) => ((b + 256) % 256).toString(16).padStart(2, '0')).join(''); }

  function sha256(text) {
    return hexOf(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8));
  }

  const shownDay = (iso) => (iso ? iso.split('-').reverse().join('.') : 'още не е ползван');
  function phoneListText(phones) {
    return phones.map((p, i) => (i + 1) + '. ' + p.name + ' (последно: ' + shownDay(p.lastUsed) + ')').join('\n');
  }

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // The link and the key in boxes that select themselves on a tap, to copy into the phone's Настройки → Връзка.
  function newPhoneHtml(name, url, key) {
    const box = (label, value) => '<p style="margin:12px 0 4px">' + label + '</p>' +
      '<input readonly value="' + esc(value) + '" onclick="this.select()" style="width:100%;font:13px monospace;padding:6px">';
    return '<div style="font:14px Arial,sans-serif">' +
      '<p>Ключ за „' + esc(name) + '“. Показва се само сега: копирайте го в телефона, в <b>Настройки → Връзка</b>.</p>' +
      (url ? box('Адрес на скрипта', url) : '<p>Адрес на скрипта: <b>Deploy → Manage deployments</b>, полето „Web app URL“.</p>') +
      box('Ключ', key) + '</div>';
  }

  return { handle, addPhone, listPhones, removePhone, newKey, hexOf, sha256, phoneListText, newPhoneHtml };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = { WebApp };
