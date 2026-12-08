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

  // Layout of the new-format budget file.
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

  // Баланс!A4:O21: rows 5–11 the month statement; column B is January. Read only to compare with the app's own numbers.
  function parseBalance(rows) {
    const num = (r, c) => { const v = rows[r] && rows[r][c]; return typeof v === 'number' ? v : 0; };
    const months = [];
    for (let c = 1; c <= 12; c++) months.push({ income: num(1, c), spend: num(2, c), oneOff: num(3, c), invested: num(7, c) });
    return { months };
  }

  const LIST_RANGES = [L.lists + '!A2:B41', L.lists + '!D2:D15', L.lists + '!F2:F20', L.lists + '!H2:H15'];
  const DATA_RANGES = [L.entries + '!A2:F', L.income + '!A2:D', L.invest + '!A2:D'];
  const blank = (v) => v === '' || v == null;
  const isoOf = (v) => (typeof v === 'number' ? serialToIso(v) : String(v));

  function parseLists(cats, cars, inc, inv) {
    return {
      cats: cats.filter((r) => r[0]).map((r) => ({ name: String(r[0]), group: String(r[1] || 'Други') })),
      cars: cars.map((r) => r[0]).filter(Boolean).map(String),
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
      this.lastYear = store.get('g.lastYear', null); // { id, name }: last year's file, for the year view
      this.consented = store.get('g.consented', false);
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
      this.token = null; this.sheet = null; this.consented = false; this.lastYear = null;
      store.del('g.token'); store.del('g.sheet'); store.del('g.consented'); store.del('g.lastYear');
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

    // id: another spreadsheet than the year's own (last year's file).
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
      this.sheet = { id: file.id, name: meta.properties.title, sheetIds: ids };
      store.set('g.sheet', this.sheet);
      return this.sheet;
    }

    async pickSheet() {
      await this.signIn();
      const file = await this.pickFile(T('pickYear'));
      return this.useFile(file);
    }

    async createYear(year) {
      await this.signIn();
      const tpl = await this.pickFile(T('pickTemplate'));
      const copy = await this.api('POST', 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(tpl.id) + '/copy', { name: 'budget ' + year });
      const old = this.sheet;
      const sheet = await this.useFile({ id: copy.id, name: copy.name });
      // The file written to until now becomes last year's, for the year view.
      if (old && old.id) this.setLastYear({ id: old.id, name: old.name });
      return sheet;
    }

    setLastYear(f) { this.lastYear = f; store.set('g.lastYear', f); }

    // Last year's file for the year view: picked once, checked for the new Баланс layout.
    async pickLastYear() {
      await this.signIn();
      const file = await this.pickFile(T('pickLastYear'));
      if (this.sheet && file.id === this.sheet.id) throw new Error(T('lastYearIsThis'));
      const meta = await this.api('GET', this.sheetsUrl('?fields=properties.title,sheets.properties.title', file.id));
      if (!meta.sheets.some((x) => x.properties.title === L.balance)) throw new Error(T('lastYearWrong'));
      const [labels] = await this.getRanges([L.balance + '!A5:A8'], file.id);
      // The real labels are Приходи, Разходи, "в т.ч. еднократни", "Регулярни разходи": match the key word in each.
      const want = [/^приходи/, /^разходи/, /еднократни/, /регулярни|редовни/];
      if (!want.every((w, i) => w.test(String((labels[i] || [])[0] || '').trim().toLowerCase()))) throw new Error(T('lastYearWrong'));
      this.setLastYear({ id: file.id, name: meta.properties.title });
      return this.lastYear;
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

    // Lists, expenses, income and deposits in one read; with { balance: true } also the Баланс tab,
    // which the app only compares its own numbers with (docs/specs/report-from-entries.md).
    async loadAll(opts) {
      const withBalance = !!(opts && opts.balance);
      const r = await this.getRanges(LIST_RANGES.concat(DATA_RANGES, withBalance ? [L.balance + '!A4:O21'] : []));
      return {
        lists: parseLists(r[0], r[1], r[2], r[3]),
        entries: parseEntries(r[4]), income: parseOther(r[5]), invest: parseOther(r[6]),
        balance: withBalance ? parseBalance(r[7]) : null,
      };
    }

    // Last year's entries and categories, or null when no last-year file is chosen.
    async loadLastYear() {
      if (!this.lastYear) return null;
      const r = await this.getRanges([LIST_RANGES[0]].concat(DATA_RANGES), this.lastYear.id);
      return { cats: parseLists(r[0], [], [], []).cats, entries: parseEntries(r[1]), income: parseOther(r[2]), invest: parseOther(r[3]) };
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
  const DEMO_CATS = [
    ['храна', 'Храна'], ['битови', 'Дом'], ['ток', 'Дом'], ['вода', 'Дом'], ['отопление', 'Дом'], ['интернет', 'Дом'], ['телефон', 'Дом'], ['абонаменти', 'Дом'],
    ['гориво', 'Коли'], ['кола – ремонт', 'Коли'], ['кола – застраховка, преглед, данък', 'Коли'], ['кола – части и консумативи', 'Коли'],
    ['дрехи, обувки', 'Семейство'], ['училище', 'Семейство'], ['Алекс джобни', 'Семейство'], ['обучение', 'Семейство'],
    ['лекарства', 'Здраве'], ['доктор, зъболекар', 'Здраве'],
    ['спорт', 'Свободно време'], ['култура, книги, кино', 'Свободно време'], ['почивки', 'Свободно време'], ['подаръци, празници, рожд. дни', 'Свободно време'],
    ['животни', 'Други'], ['техника, ремонти', 'Други'], ['услуги', 'Други'], ['данъци и такси', 'Други'], ['банкови такси', 'Други'], ['други', 'Други'],
  ];
  // How the demo's made-up months split between categories.
  const DEMO_SPREAD = [['храна', 0.3], ['ток', 0.25], ['гориво', 0.15], ['дрехи, обувки', 0.1], ['лекарства', 0.05], ['спорт', 0.08], ['други', 0.07]];

  class DemoBackend {
    constructor() {
      this.demo = true; this.configured = true; this.hasSheet = true; this.signedIn = true; Object.defineProperty(this, 'sheetName', { get: () => T('demoSheet'), configurable: true });
      const y = new Date().getFullYear(), m = new Date().getMonth() + 1;
      const d = (mm, dd) => y + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
      const prev = m > 1 ? m - 1 : 1;
      const today = new Date().getDate();
      const seed = [
        [d(prev, 3), 125, 'храна'], [d(prev, 5), 95, 'гориво', 'Тойота'], [d(prev, 8), 20, 'вода'], [d(prev, 11), 115, 'храна'], [d(prev, 14), 35, 'телефон'],
        [d(prev, 17), 114, 'храна'], [d(prev, 20), 58, 'гориво', 'ML'], [d(prev, 24), 131, 'ток'], [d(prev, 26), 86, 'дрехи, обувки'], [d(prev, 28), 44, 'Алекс джобни', '', false, 'бал'],
        [d(m, Math.max(1, today - 7)), 156, 'храна'], [d(m, Math.max(1, today - 7)), 82, 'битови', '', false, 'улук'], [d(m, Math.max(1, today - 6)), 37, 'вода'],
        [d(m, Math.max(1, today - 5)), 1420, 'услуги', '', true, 'врати, капаро'], [d(m, Math.max(1, today - 4)), 89, 'кола – застраховка, преглед, данък', 'ML', false, 'гуми смяна'],
        [d(m, Math.max(1, today - 3)), 184, 'гориво', 'Тойота'], [d(m, Math.max(1, today - 2)), 93, 'храна'], [d(m, Math.max(1, today - 2)), 12, 'битови'],
        [d(m, Math.max(1, today - 1)), 23, 'телефон'], [d(m, Math.max(1, today - 1)), 9, 'храна'], [d(m, today), 15, 'битови', '', false, 'брава'],
      ];
      // The earlier months of this year and all of last year get made-up entries spread over the groups.
      const made = [1580, 1720, 1690, 1800, 1610, 1950, 2100, 1700, 1640, 1720, 1660];
      const spread = (year, mm, total, oneOff) => {
        const day = (dd) => year + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
        const regular = total - oneOff;
        const out = DEMO_SPREAD.map(([cat, share], i) => [day(3 + i * 3), Math.round(regular * share), cat]);
        if (oneOff) out.push([day(25), oneOff, 'техника, ремонти', '', true]);
        return out;
      };
      for (let mm = prev - 1; mm >= 1; mm--) seed.unshift(...spread(y, mm, made[mm - 1], mm === 2 ? 420 : 0));
      this.entries = seed.map((s, i) => ({ row: i + 2, date: s[0], amount: s[1], cat: s[2], car: s[3] || '', oneOff: !!s[4], note: s[5] || '' }));
      this.income = [];
      for (let mm = 1; mm <= m; mm++) this.income.push({ date: d(mm, 1), amount: 5407, cat: 'Свилен заплата', note: '' });
      this.invest = [];
      // A made-up last year: steady months, a heavier summer and December.
      const base = [1650, 1500, 1900, 1650, 1750, 1800, 2300, 1950, 1600, 1700, 1850, 2400];
      this.last = { entries: [], income: [], invest: [] };
      base.forEach((total, i) => {
        spread(y - 1, i + 1, total, i === 6 ? 500 : 0).forEach((s) => this.last.entries.push({ date: s[0], amount: s[1], cat: s[2], car: '', oneOff: !!s[4], note: '' }));
        this.last.income.push({ date: (y - 1) + '-' + String(i + 1).padStart(2, '0') + '-01', amount: 5200, cat: 'Свилен заплата', note: '' });
      });
    }
    preload() { return Promise.resolve(); }
    signIn() { return Promise.resolve(); }
    signOut() {}
    pickSheet() { return Promise.resolve({ name: this.sheetName }); }
    createYear() { return Promise.reject(new Error(T('demoNoGoogle'))); }
    wait() { return new Promise((r) => setTimeout(r, 250)); }
    async loadLists() {
      await this.wait();
      return {
        cats: DEMO_CATS.map(([name, group]) => ({ name, group })),
        cars: ['ML', 'Тойота'],
        incomeSources: ['Свилен заплата', 'Деси заплата', 'бонуси', 'болнични', 'подаръци', 'други'],
        investTypes: ['Акции/Фондове', 'Земя', 'Злато', 'Кеш'],
      };
    }
    async loadEntries() { await this.wait(); return this.entries.map((e) => Object.assign({}, e)); }
    async loadAll(opts) {
      const lists = await this.loadLists();
      const copy = (xs) => xs.map((e) => Object.assign({}, e));
      const data = { lists, entries: copy(this.entries), income: copy(this.income), invest: copy(this.invest), balance: null };
      // The demo's Баланс agrees with its entries, as the real sheet's formulas would.
      if (opts && opts.balance) {
        const sum = (xs, m, f) => xs.filter((e) => Number(e.date.slice(5, 7)) === m && (!f || f(e))).reduce((a, e) => a + e.amount, 0);
        data.balance = { months: Array.from({ length: 12 }, (_, i) => ({
          income: sum(this.income, i + 1), spend: sum(this.entries, i + 1), oneOff: sum(this.entries, i + 1, (e) => e.oneOff), invested: sum(this.invest, i + 1),
        })) };
      }
      return data;
    }
    async loadLastYear() {
      await this.wait();
      return { cats: DEMO_CATS.map(([name, group]) => ({ name, group })), entries: this.last.entries.slice(), income: this.last.income.slice(), invest: [] };
    }
    get lastYear() { return { id: 'demo', name: T('demoLastYear') }; }
    pickLastYear() { return Promise.reject(new Error(T('demoNoGoogle'))); }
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
