/* Data layer: Google Sheets (real) and Demo (in memory, for trying the app). */
(function () {
  'use strict';
  const T = (k, v) => (window.I18N ? window.I18N.t(k, v) : k);

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage unavailable */ } },
  };

  // Google Sheets stores dates as days since 30 Dec 1899.
  const EPOCH = Date.UTC(1899, 11, 30);
  const isoToSerial = (iso) => { const [y, m, d] = iso.split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 864e5); };
  // How the author's sheet shows dates in column A of Записи, Приходи and Инвестиции (locale bg_BG).
  const DATE_FORMAT = { type: 'DATE', pattern: 'dd.mm.yyyy' };
  const serialToIso = (n) => new Date(EPOCH + Math.round(n) * 864e5).toISOString().slice(0, 10);

  // Layout of the file for all years ("budget template all years", docs/specs/one-file-all-years.md).
  const L = {
    entries: 'Записи',
    income: 'Приходи',
    invest: 'Инвестиции',
    balance: 'Баланс',
    lists: 'Категории',
  };

  const READ_TIMEOUT = 15000; // ms

  class NeedsSignIn extends Error { constructor() { super('needs-sign-in'); this.code = 'needs-sign-in'; } }
  class Offline extends Error { constructor() { super('offline'); this.code = 'offline'; } }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector('script[src="' + src + '"]')) { resolve(); return; }
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = () => resolve(); s.onerror = () => reject(new Error(T('loadFailed', { src })));
      document.head.appendChild(s);
    });
  }

  // Баланс!B1: the year Баланс shows. A yearly file (the old layout) has nothing there.
  const YEAR_CELL = L.balance + '!B1';
  const yearOf = (rows) => { const v = rows[0] && rows[0][0]; return typeof v === 'number' && v > 1900 ? v : null; };
  // Баланс!A4:O21: rows 5–11 the month statement of the year in B1; column B is January.
  // Read only to compare with the app's own numbers.
  function parseBalance(rows, year) {
    const num = (r, c) => { const v = rows[r] && rows[r][c]; return typeof v === 'number' ? v : 0; };
    const months = [];
    for (let c = 1; c <= 12; c++) months.push({ income: num(1, c), spend: num(2, c), oneOff: num(3, c), invested: num(7, c) });
    return { year, months };
  }

  // Категории: A category, B group, C вид, D active mark ("не" = retired); F cars with the mark in G;
  // I income sources; K investment types (the current year's lists, no mark).
  const LIST_RANGES = [L.lists + '!A2:D101', L.lists + '!F2:G21', L.lists + '!I2:I15', L.lists + '!K2:K12'];
  const DATA_RANGES = [L.entries + '!A2:F', L.income + '!A2:D', L.invest + '!A2:D'];
  const blank = (v) => v === '' || v == null;
  const isoOf = (v) => (typeof v === 'number' ? serialToIso(v) : String(v));
  const retired = (v) => String(v == null ? '' : v).trim().toLowerCase() === 'не';

  // cats: every category, retired ones too (old entries keep theirs); cars: active ones; allCars: retired too.
  function parseLists(cats, cars, inc, inv) {
    const carRows = cars.filter((r) => r[0]);
    return {
      cats: cats.filter((r) => r[0]).map((r) => ({ name: String(r[0]), group: String(r[1] || 'Други'), active: !retired(r[3]) })),
      cars: carRows.filter((r) => !retired(r[1])).map((r) => String(r[0])),
      allCars: carRows.map((r) => String(r[0])),
      incomeSources: inc.map((r) => r[0]).filter(Boolean).map(String),
      investTypes: inv.map((r) => r[0]).filter(Boolean).map(String),
    };
  }
  // Записи: Дата, Сума, Категория, Кола, Еднократен, Бележка.
  function parseEntries(rows) {
    const out = [];
    rows.forEach((r, i) => {
      if (blank(r[0]) || blank(r[1])) return;
      out.push({ row: i + 2, date: isoOf(r[0]), amount: Number(r[1]) || 0, cat: String(r[2] || ''), car: String(r[3] || ''), oneOff: r[4] === true || r[4] === 'TRUE', note: String(r[5] || '') });
    });
    return out;
  }
  // Приходи and Инвестиции: Дата, Сума, Източник/Тип, Бележка.
  function parseOther(rows) {
    const out = [];
    rows.forEach((r, i) => {
      if (blank(r[0]) || blank(r[1])) return;
      out.push({ row: i + 2, date: isoOf(r[0]), amount: Number(r[1]) || 0, cat: String(r[2] || ''), note: String(r[3] || '') });
    });
    return out;
  }

  /* ---------------- Google ---------------- */
  // Same date, amount, category, car, one-off and note: the same entry as far as anyone can tell.
  const sameEntry = (x, o) => x.date === o.date && Math.abs(x.amount - o.amount) < 0.005 && x.cat === o.cat && (x.car || '') === (o.car || '') && (x.note || '') === (o.note || '') && !!x.oneOff === !!o.oneOff;

  class GoogleBackend {
    constructor(cfg) {
      this.cfg = cfg || {};
      this.token = store.get('g.token', null);
      this.sheet = store.get('g.sheet', null);
      this.consented = store.get('g.consented', false);
      store.del('g.lastYear'); // last year's file, picked separately before one file held every year
      this.tokenClient = null;
      this.signingIn = null; // the open sign-in window, if any
      this.scriptsReady = null;
      this.demo = false;
    }

    get configured() {
      const c = this.cfg;
      return !!(c.CLIENT_ID && c.API_KEY && c.APP_ID) && !/PASTE_/.test(c.CLIENT_ID + c.API_KEY + c.APP_ID);
    }
    get hasSheet() { return !!(this.sheet && this.sheet.id); }
    get sheetId() { return this.sheet ? this.sheet.id : null; }
    get sheetName() { return this.sheet ? this.sheet.name : ''; }
    get signedIn() { return !!(this.token && this.token.exp > Date.now() + 60000); }
    // Google's hour has run out or has less than 10 minutes left (docs/specs/renew-sign-in.md).
    get renewDue() { return !(this.token && this.token.exp > Date.now() + 10 * 60000); }

    preload() {
      if (!this.configured) return Promise.resolve();
      if (!this.scriptsReady) {
        this.scriptsReady = Promise.all([
          loadScript('https://accounts.google.com/gsi/client'),
          loadScript('https://apis.google.com/js/api.js'),
        ]).then(() => {
          this.tokenClient = google.accounts.oauth2.initTokenClient({
            client_id: this.cfg.CLIENT_ID,
            scope: 'https://www.googleapis.com/auth/drive.file',
            callback: () => {},
          });
          return new Promise((res) => gapi.load('picker', res));
        });
      }
      return this.scriptsReady;
    }

    // Must be called straight from a tap: Google opens a short sign-in window.
    // { renew: true } asks for a new hour even while the old one hasn't fully run out.
    // Only one window at a time: a second call while it's open waits for the same one.
    signIn(opts) {
      if (this.signingIn) return this.signingIn;
      if (this.signedIn && !(opts && opts.renew)) return Promise.resolve();
      if (!this.tokenClient) return Promise.reject(new Error(T('googleLoading')));
      const run = new Promise((resolve, reject) => {
        this.tokenClient.callback = (r) => {
          if (r.error) { reject(new Error(r.error_description || r.error)); return; }
          this.token = { value: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 };
          this.consented = true;
          store.set('g.token', this.token); store.set('g.consented', true);
          resolve();
        };
        this.tokenClient.error_callback = (e) => reject(new Error(e && e.type === 'popup_closed' ? T('signInCancelled') : T('signInFailed')));
        this.tokenClient.requestAccessToken({ prompt: this.consented ? '' : 'consent' });
      });
      this.signingIn = run;
      const done = () => { if (this.signingIn === run) this.signingIn = null; };
      run.then(done, done);
      return run;
    }

    signOut() {
      if (this.token && window.google && google.accounts && google.accounts.oauth2) {
        try { google.accounts.oauth2.revoke(this.token.value, () => {}); } catch (e) { /* ignore */ }
      }
      this.token = null; this.sheet = null; this.consented = false;
      store.del('g.token'); store.del('g.sheet'); store.del('g.consented');
    }

    async api(method, url, body) {
      if (!navigator.onLine) throw new Offline();
      if (!this.signedIn) throw new NeedsSignIn();
      let res;
      // A read that gets no answer (Wi-Fi without internet, weak signal) gives up after a while instead of hanging.
      // Writes are never cut short: one that did reach Google would then be sent a second time.
      const ctl = method === 'GET' && window.AbortController ? new AbortController() : null;
      const timer = ctl ? setTimeout(() => ctl.abort(), READ_TIMEOUT) : null;
      try {
        res = await fetch(url, {
          method,
          headers: Object.assign({ Authorization: 'Bearer ' + this.token.value }, body ? { 'Content-Type': 'application/json' } : {}),
          body: body ? JSON.stringify(body) : undefined,
          signal: ctl ? ctl.signal : undefined,
        });
      } catch (e) { throw new Offline(); }
      finally { clearTimeout(timer); }
      if (res.status === 401) { this.token = null; store.del('g.token'); throw new NeedsSignIn(); }
      if (!res.ok) {
        let msg = T('errorN', { n: res.status });
        try { const j = await res.json(); if (j.error && j.error.message) msg = j.error.message; } catch (e) { /* no body */ }
        throw new Error(msg);
      }
      return res.status === 204 ? null : res.json();
    }

    sheetsUrl(path, id) { return 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(id || this.sheet.id) + path; }

    // id: a file other than the connected one (a file being picked).
    async getRanges(ranges, id) {
      const q = ranges.map((r) => 'ranges=' + encodeURIComponent(r)).join('&');
      const j = await this.api('GET', this.sheetsUrl('/values:batchGet?' + q + '&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER', id));
      return j.valueRanges.map((v) => v.values || []);
    }

    pickFile(title) {
      return new Promise((resolve, reject) => {
        const view = new google.picker.DocsView(google.picker.ViewId.SPREADSHEETS).setMode(google.picker.DocsViewMode.LIST);
        const picker = new google.picker.PickerBuilder()
          .setTitle(title)
          .addView(view)
          .setOAuthToken(this.token.value)
          .setDeveloperKey(this.cfg.API_KEY)
          .setAppId(this.cfg.APP_ID)
          .setLocale('bg')
          .setCallback((data) => {
            if (data.action === google.picker.Action.PICKED) resolve({ id: data.docs[0].id, name: data.docs[0].name });
            else if (data.action === google.picker.Action.CANCEL) reject(new Error('cancel'));
          })
          .build();
        picker.setVisible(true);
      });
    }

    async useFile(file) {
      const meta = await this.api('GET', 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(file.id) + '?fields=properties.title,sheets.properties.sheetId,sheets.properties.title');
      const ids = {};
      meta.sheets.forEach((s) => { ids[s.properties.title] = s.properties.sheetId; });
      const missing = [L.entries, L.income, L.invest, L.balance, L.lists].filter((t) => !(t in ids));
      if (missing.length) throw new Error(T('wrongFormat', { missing: missing.join(', ') }));
      // A yearly file (no year in Баланс!B1) isn't used: its Категории columns mean other lists.
      const [cell] = await this.getRanges([YEAR_CELL], file.id);
      if (!yearOf(cell)) { const err = new Error(T('oldLayout')); err.code = 'old-layout'; throw err; }
      this.sheet = { id: file.id, name: meta.properties.title, sheetIds: ids };
      store.set('g.sheet', this.sheet);
      return this.sheet;
    }

    async pickSheet() {
      await this.signIn();
      const file = await this.pickFile(T('pickYear'));
      return this.useFile(file);
    }

    async loadLists() {
      const [cats, cars, inc, inv] = await this.getRanges(LIST_RANGES);
      return parseLists(cats, cars, inc, inv);
    }

    // Income and deposits: Дата, Сума, Източник/Тип, Бележка.
    async loadOther(kind) {
      const [rows] = await this.getRanges([(kind === 'income' ? L.income : L.invest) + '!A2:D']);
      return parseOther(rows);
    }

    async loadEntries() { return parseEntries((await this.getRanges([L.entries + '!A2:F']))[0]); }

    // Every year's lists, expenses, income and deposits in one read, with the year cell (a yearly file has none:
    // { oldLayout: true }, nothing else is used). With { balance: true } also the Баланс tab, which the app only
    // compares its own numbers with (docs/specs/report-from-entries.md).
    async loadAll(opts) {
      const withBalance = !!(opts && opts.balance);
      const r = await this.getRanges([YEAR_CELL].concat(LIST_RANGES, DATA_RANGES, withBalance ? [L.balance + '!A4:O21'] : []));
      const year = yearOf(r[0]);
      if (!year) return { oldLayout: true };
      return {
        lists: parseLists(r[1], r[2], r[3], r[4]),
        entries: parseEntries(r[5]), income: parseOther(r[6]), invest: parseOther(r[7]),
        balance: withBalance ? parseBalance(r[8], year) : null,
      };
    }

    async nextRow(tab) {
      const [col] = await this.getRanges([tab + '!A:A']);
      return col.length + 1;
    }

    async write(range, values) {
      return this.api('PUT', this.sheetsUrl('/values/' + encodeURIComponent(range) + '?valueInputOption=RAW'), { range, values: [values] });
    }

    // Adds a row by inserting fresh cells at the first empty row, in one atomic request.
    // If two phones save at the same moment, each insert gets its own row: nothing is overwritten.
    async insertRow(tab, values) {
      const sheetId = this.sheet.sheetIds[tab];
      const r = await this.nextRow(tab);
      const idx = r - 1, cols = values.length;
      const cell = (v) => ({ userEnteredValue: typeof v === 'number' ? { numberValue: v } : typeof v === 'boolean' ? { boolValue: v } : { stringValue: String(v) } });
      const span = (row, c1 = cols) => ({ sheetId, startRowIndex: row, endRowIndex: row + 1, startColumnIndex: 0, endColumnIndex: c1 });
      await this.api('POST', this.sheetsUrl(':batchUpdate'), {
        requests: [
          { insertRange: { range: span(idx), shiftDimension: 'ROWS' } },
          // Same formats, checkbox and dropdowns as the last entry above. The row below is usually
          // empty and unformatted (the app adds at the bottom); only the first entry has nothing above.
          { copyPaste: { source: span(idx > 1 ? idx - 1 : idx + 1), destination: span(idx), pasteType: 'PASTE_FORMAT' } },
          // The date always as a date, even if the row it copied from had none ("46353" otherwise).
          { repeatCell: { range: span(idx, 1), cell: { userEnteredFormat: { numberFormat: DATE_FORMAT } }, fields: 'userEnteredFormat.numberFormat' } },
          { updateCells: { start: { sheetId, rowIndex: idx, columnIndex: 0 }, rows: [{ values: values.map(cell) }], fields: 'userEnteredValue' } },
        ],
      });
      return r;
    }

    async append(kind, e) {
      if (kind === 'expense') return this.insertRow(L.entries, [isoToSerial(e.date), e.amount, e.cat, e.car || '', !!e.oneOff, e.note || '']);
      return this.insertRow(kind === 'income' ? L.income : L.invest, [isoToSerial(e.date), e.amount, e.cat, e.note || '']);
    }

    // Before changing or deleting, make sure the row still holds this entry:
    // someone else may have added or deleted rows since this phone last loaded.
    async locate(orig, kind) {
      const all = !kind || kind === 'expense' ? await this.loadEntries() : await this.loadOther(kind);
      const same = (x) => sameEntry(x, orig);
      const atRow = all.find((x) => x.row === orig.row);
      if (atRow && same(atRow)) return orig.row;
      const matches = all.filter(same);
      if (matches.length) return matches.reduce((a, b) => (Math.abs(b.row - orig.row) < Math.abs(a.row - orig.row) ? b : a)).row;
      const err = new Error(T('entryMoved')); err.code = 'moved'; throw err;
    }

    async update(row, e, orig) {
      const r = orig ? await this.locate(orig) : row;
      await this.write(L.entries + '!A' + r + ':F' + r, [isoToSerial(e.date), e.amount, e.cat, e.car || '', !!e.oneOff, e.note || '']);
      return r;
    }

    // kind: 'expense' (default), 'income' or 'invest'; picks the tab.
    async remove(row, orig, kind) {
      const r = orig ? await this.locate(orig, kind) : row;
      const tab = !kind || kind === 'expense' ? L.entries : kind === 'income' ? L.income : L.invest;
      await this.api('POST', this.sheetsUrl(':batchUpdate'), {
        requests: [{ deleteDimension: { range: { sheetId: this.sheet.sheetIds[tab], dimension: 'ROWS', startIndex: r - 1, endIndex: r } } }],
      });
      return r;
    }
  }

  /* ---------------- Demo ---------------- */
  // One made-up file over three years: this year, last year and the year before, with a retired category
  // ("ипотека") used only in the oldest year.
  const DEMO_CATS = [
    ['храна', 'Храна'], ['битови', 'Дом'], ['ток', 'Дом'], ['вода', 'Дом'], ['отопление', 'Дом'], ['интернет', 'Дом'], ['телефон', 'Дом'], ['абонаменти', 'Дом'],
    ['гориво', 'Коли'], ['кола – ремонт', 'Коли'], ['кола – застраховка, преглед, данък', 'Коли'], ['кола – части и консумативи', 'Коли'],
    ['дрехи, обувки', 'Семейство'], ['училище', 'Семейство'], ['Алекс джобни', 'Семейство'], ['обучение', 'Семейство'],
    ['лекарства', 'Здраве'], ['доктор, зъболекар', 'Здраве'],
    ['спорт', 'Свободно време'], ['култура, книги, кино', 'Свободно време'], ['почивки', 'Свободно време'], ['подаръци, празници, рожд. дни', 'Свободно време'],
    ['животни', 'Други'], ['техника, ремонти', 'Други'], ['услуги', 'Други'], ['данъци и такси', 'Други'], ['банкови такси', 'Други'], ['други', 'Други'],
  ];
  const DEMO_RETIRED = [['ипотека', 'Дом']];
  // How the demo's made-up months split between categories.
  const DEMO_SPREAD = [['храна', 0.3], ['ток', 0.25], ['гориво', 0.15], ['дрехи, обувки', 0.1], ['лекарства', 0.05], ['спорт', 0.08], ['други', 0.07]];

  class DemoBackend {
    constructor() {
      this.demo = true; this.configured = true; this.hasSheet = true; this.signedIn = true; this.sheetId = 'demo';
      Object.defineProperty(this, 'sheetName', { get: () => T('demoSheet'), configurable: true });
      const y = new Date().getFullYear(), m = new Date().getMonth() + 1;
      const pad = (n) => String(n).padStart(2, '0');
      const day = (year, mm, dd) => year + '-' + pad(mm) + '-' + pad(dd);
      const d = (mm, dd) => day(y, mm, dd);
      const prev = m > 1 ? m - 1 : 1;
      const today = new Date().getDate();
      const recent = [
        [d(prev, 3), 125, 'храна'], [d(prev, 5), 95, 'гориво', 'Тойота'], [d(prev, 8), 20, 'вода'], [d(prev, 11), 115, 'храна'], [d(prev, 14), 35, 'телефон'],
        [d(prev, 17), 114, 'храна'], [d(prev, 20), 58, 'гориво', 'ML'], [d(prev, 24), 131, 'ток'], [d(prev, 26), 86, 'дрехи, обувки'], [d(prev, 28), 44, 'Алекс джобни', '', false, 'бал'],
        [d(m, Math.max(1, today - 7)), 156, 'храна'], [d(m, Math.max(1, today - 7)), 82, 'битови', '', false, 'улук'], [d(m, Math.max(1, today - 6)), 37, 'вода'],
        [d(m, Math.max(1, today - 5)), 1420, 'услуги', '', true, 'врати, капаро'], [d(m, Math.max(1, today - 4)), 89, 'кола – застраховка, преглед, данък', 'ML', false, 'гуми смяна'],
        [d(m, Math.max(1, today - 3)), 184, 'гориво', 'Тойота'], [d(m, Math.max(1, today - 2)), 93, 'храна'], [d(m, Math.max(1, today - 2)), 12, 'битови'],
        [d(m, Math.max(1, today - 1)), 23, 'телефон'], [d(m, Math.max(1, today - 1)), 9, 'храна'], [d(m, today), 15, 'битови', '', false, 'брава'],
      ];
      // Made-up months spread over the groups.
      const spread = (year, mm, total, oneOff) => {
        const regular = total - oneOff;
        const out = DEMO_SPREAD.map(([cat, share], i) => [day(year, mm, 3 + i * 3), Math.round(regular * share), cat]);
        if (oneOff) out.push([day(year, mm, 25), oneOff, 'техника, ремонти', '', true]);
        return out;
      };
      const seed = [], income = [];
      // The year before last: the mortgage still paid ("ипотека", retired since), and an old car.
      [1500, 1450, 1700, 1500, 1600, 1650, 2100, 1800, 1500, 1550, 1700, 2200].forEach((total, i) => {
        seed.push([day(y - 2, i + 1, 2), 400, 'ипотека']);
        seed.push(...spread(y - 2, i + 1, total - 400, 0));
        income.push({ date: day(y - 2, i + 1, 1), amount: 4900, cat: 'Свилен заплата', note: '' });
      });
      seed.push([day(y - 2, 5, 12), 230, 'кола – ремонт', 'А4', false, 'съединител']);
      // Last year: steady months, a heavier summer and December.
      [1650, 1500, 1900, 1650, 1750, 1800, 2300, 1950, 1600, 1700, 1850, 2400].forEach((total, i) => {
        seed.push(...spread(y - 1, i + 1, total, i === 6 ? 500 : 0));
        income.push({ date: day(y - 1, i + 1, 1), amount: 5200, cat: 'Свилен заплата', note: '' });
      });
      // The earlier months of this year, then the last two months in detail.
      const made = [1580, 1720, 1690, 1800, 1610, 1950, 2100, 1700, 1640, 1720, 1660];
      for (let mm = 1; mm < prev; mm++) seed.push(...spread(y, mm, made[mm - 1], mm === 2 ? 420 : 0));
      seed.push(...recent);
      for (let mm = 1; mm <= m; mm++) income.push({ date: d(mm, 1), amount: 5407, cat: 'Свилен заплата', note: '' });
      // Oldest first, as in the real file.
      seed.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
      this.entries = seed.map((s, i) => ({ row: i + 2, date: s[0], amount: s[1], cat: s[2], car: s[3] || '', oneOff: !!s[4], note: s[5] || '' }));
      this.income = income.sort((a, b) => (a.date < b.date ? -1 : 1)).map((e, i) => Object.assign({ row: i + 2 }, e));
      this.invest = [];
    }
    preload() { return Promise.resolve(); }
    signIn() { return Promise.resolve(); }
    signOut() {}
    pickSheet() { return Promise.resolve({ id: this.sheetId, name: this.sheetName }); }
    wait() { return new Promise((r) => setTimeout(r, 250)); }
    async loadLists() {
      await this.wait();
      return {
        cats: DEMO_CATS.map(([name, group]) => ({ name, group, active: true })).concat(DEMO_RETIRED.map(([name, group]) => ({ name, group, active: false }))),
        cars: ['ML', 'Тойота'], allCars: ['ML', 'Тойота', 'А4'],
        incomeSources: ['Свилен заплата', 'Деси заплата', 'бонуси', 'болнични', 'подаръци', 'други'],
        investTypes: ['Акции/Фондове', 'Земя', 'Злато', 'Кеш'],
      };
    }
    async loadEntries() { await this.wait(); return this.entries.map((e) => Object.assign({}, e)); }
    async loadAll(opts) {
      const lists = await this.loadLists();
      const copy = (xs) => xs.map((e) => Object.assign({}, e));
      const data = { lists, entries: copy(this.entries), income: copy(this.income), invest: copy(this.invest), balance: null };
      // The demo's Баланс shows this year and agrees with its entries, as the real sheet's formulas would.
      if (opts && opts.balance) {
        const year = new Date().getFullYear();
        const sum = (xs, m, f) => xs.filter((e) => e.date.slice(0, 7) === year + '-' + String(m).padStart(2, '0') && (!f || f(e))).reduce((a, e) => a + e.amount, 0);
        data.balance = { year, months: Array.from({ length: 12 }, (_, i) => ({
          income: sum(this.income, i + 1), spend: sum(this.entries, i + 1), oneOff: sum(this.entries, i + 1, (e) => e.oneOff), invested: sum(this.invest, i + 1),
        })) };
      }
      return data;
    }
    async append(kind, e) {
      await this.wait();
      if (!navigator.onLine) throw new Offline();
      if (kind === 'expense') { const row = Math.max(1, ...this.entries.map((x) => x.row)) + 1; this.entries.push(Object.assign({ row }, e)); return row; }
      (kind === 'income' ? this.income : this.invest).push(Object.assign({}, e));
      return 0;
    }
    async update(row, e) { await this.wait(); if (!navigator.onLine) throw new Offline(); const i = this.entries.findIndex((x) => x.row === row); if (i >= 0) this.entries[i] = Object.assign({ row }, e); }
    async remove(row, orig, kind) {
      await this.wait(); if (!navigator.onLine) throw new Offline();
      if (kind && kind !== 'expense') {
        const list = kind === 'income' ? this.income : this.invest;
        const i = list.findIndex((x) => sameEntry(x, orig));
        if (i < 0) { const err = new Error(T('entryMoved')); err.code = 'moved'; throw err; }
        list.splice(i, 1); return 0;
      }
      if (orig && !this.entries.some((x) => x.row === row && sameEntry(x, orig))) {
        const m = this.entries.find((x) => sameEntry(x, orig));
        if (!m) { const err = new Error(T('entryMoved')); err.code = 'moved'; throw err; }
        row = m.row;
      }
      this.entries = this.entries.filter((x) => x.row !== row).map((x) => (x.row > row ? Object.assign({}, x, { row: x.row - 1 }) : x));
      return row;
    }
  }

  window.Backend = { GoogleBackend, DemoBackend, NeedsSignIn, Offline, store, isoToSerial, serialToIso };
})();
