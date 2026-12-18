/* Data layer: the sheet's Apps Script web app (real) and Demo (in memory, for trying the app). */
(function () {
  'use strict';
  const T = (k, v) => (window.I18N ? window.I18N.t(k, v) : k);

  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage unavailable */ } },
  };

  // Google Sheets stores dates as days since 30 Dec 1899; the script sends them so.
  const EPOCH = Date.UTC(1899, 11, 30);
  const serialToIso = (n) => new Date(EPOCH + Math.round(n) * 864e5).toISOString().slice(0, 10);

  // A read that gets no answer gives up after this long (the script can be slow to wake). Writes are never cut short:
  // one that did reach the sheet would otherwise be sent a second time.
  const READ_TIMEOUT = 20000; // ms

  class Offline extends Error { constructor() { super('offline'); this.code = 'offline'; } }
  // The script refused the key: wrong, or removed in the sheet (Разходи → Премахни телефон).
  class NoAccess extends Error { constructor() { super(T('badKey')); this.code = 'no-access'; } }
  // The link doesn't answer as the script does.
  class BadUrl extends Error { constructor() { super(T('badUrl')); this.code = 'bad-url'; } }

  // Баланс!A4:O21: rows 5–11 the month statement of the year in B1; column B is January.
  // Read only to compare with the app's own numbers.
  function parseBalance(rows, year) {
    const num = (r, c) => { const v = rows[r] && rows[r][c]; return typeof v === 'number' ? v : 0; };
    const months = [];
    for (let c = 1; c <= 12; c++) months.push({ income: num(1, c), spend: num(2, c), oneOff: num(3, c), invested: num(7, c) });
    return { year, months };
  }

  // Категории: A category, B group, C вид, D active mark ("не" = retired); F cars with the mark in G;
  // I income sources; K investment types (the current year's lists, no mark). The script sends each as its rows.
  const blank = (v) => v === '' || v == null;
  const isoOf = (v) => (typeof v === 'number' ? serialToIso(v) : String(v));
  const retired = (v) => String(v == null ? '' : v).trim().toLowerCase() === 'не';

  // cats: every category, retired ones too (old entries keep theirs); cars: active ones.
  function parseLists(cats, cars, inc, inv) {
    return {
      cats: cats.filter((r) => r[0]).map((r) => ({ name: String(r[0]), group: String(r[1] || 'Други'), active: !retired(r[3]) })),
      cars: cars.filter((r) => r[0] && !retired(r[1])).map((r) => String(r[0])),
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

  /* ---------------- The sheet's Apps Script ---------------- */
  // Every read and write goes to the web app in the sheet's Apps Script (apps-script/web-app.js,
  // docs/specs/apps-script-web-app.md). The phone proves it is allowed with a key of its own: no Google sign-in.

  // Same date, amount, category, car, one-off and note: the same entry as far as anyone can tell.
  const sameEntry = (x, o) => x.date === o.date && Math.abs(x.amount - o.amount) < 0.005 && x.cat === o.cat && (x.car || '') === (o.car || '') && (x.note || '') === (o.note || '') && !!x.oneOff === !!o.oneOff;

  // The web app's link as Google shows it (Deploy → Manage deployments → Web app URL).
  const SCRIPT_URL = /^https:\/\/script\.google\.com\/(a\/[^/]+\/)?macros\/s\/[\w-]+\/exec$/;

  // An entry as the script takes it: only the fields it knows (row only for the entry being changed).
  function plain(e, withRow) {
    const o = { date: e.date, amount: e.amount, cat: e.cat };
    if (e.car != null) o.car = String(e.car);
    if (e.oneOff != null) o.oneOff = !!e.oneOff;
    if (e.note != null) o.note = String(e.note);
    if (withRow) o.row = e.row;
    return o;
  }

  class ScriptBackend {
    constructor() {
      this.url = store.get('s.url', '');
      this.key = store.get('s.key', '');
      this.name = store.get('s.name', '');
      this.noAccess = store.get('s.noAccess', false);
      // Kept by the versions that signed in with Google; nothing reads them any more.
      ['g.token', 'g.sheet', 'g.consented', 'g.lastYear'].forEach((k) => store.del(k));
      this.demo = false;
    }

    get hasSheet() { return !!(this.url && this.key); }
    get sheetId() { return this.hasSheet ? this.url : null; }
    get sheetName() { return this.name; }
    // Connected with a key the script still takes: reads and writes may go out.
    get ready() { return this.hasSheet && !this.noAccess; }

    setNoAccess(on) { this.noAccess = !!on; if (on) store.set('s.noAccess', true); else store.del('s.noAccess'); }

    // One call to the script: the key and { op, ... }. A read gives up after READ_TIMEOUT by the phone's clock.
    async call(body, read) {
      if (!navigator.onLine) throw new Offline();
      const ctl = read && window.AbortController ? new AbortController() : null;
      const started = Date.now();
      let timedOut = false;
      const tick = ctl ? setInterval(() => { if (Date.now() - started >= READ_TIMEOUT) { timedOut = true; ctl.abort(); } }, 1000) : null;
      let res;
      try {
        // As text/plain the browser sends it straight away, without first asking the script (a CORS preflight),
        // which Apps Script doesn't answer.
        res = await fetch(this.url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(Object.assign({ key: this.key }, body)),
          signal: ctl ? ctl.signal : undefined,
        });
      } catch (e) { const err = new Offline(); err.timedOut = timedOut; throw err; }
      finally { clearInterval(tick); }
      if (!res.ok) { const err = new Error(T('errorN', { n: res.status })); err.code = 'http'; throw err; }
      let j;
      try { j = await res.json(); } catch (e) { throw new BadUrl(); }
      if (!j || typeof j.ok !== 'boolean') throw new BadUrl();
      if (j.ok) return j;
      if (j.code === 'bad-key') throw new NoAccess();
      if (j.code === 'row-changed') { const err = new Error(T('entryMoved')); err.code = 'moved'; throw err; }
      throw new Error(j.message || T('somethingWrong'));
    }

    // A call with the kept key. A refused key stops everything until a working one is entered.
    async request(body, read) {
      try { return await this.call(body, read); } catch (e) { if (e.code === 'no-access') this.setNoAccess(true); throw e; }
    }

    // Настройки → Връзка: asks the script for its file's name with this link and key, and keeps them only if it answers.
    async connect(url, key) {
      url = String(url || '').trim(); key = String(key || '').trim();
      if (!SCRIPT_URL.test(url)) throw new BadUrl();
      if (!key) throw new NoAccess();
      if (!navigator.onLine) throw new Offline();
      const was = { url: this.url, key: this.key };
      this.url = url; this.key = key;
      let j;
      try { j = await this.call({ op: 'hello' }, true); } catch (e) {
        Object.assign(this, was);
        // Online, yet no answer at all, or Google's own error page (no script at that link).
        if ((e.code === 'offline' && navigator.onLine && !e.timedOut) || e.code === 'http') throw new BadUrl();
        throw e;
      }
      this.name = String(j.name || '');
      store.set('s.url', url); store.set('s.key', key); store.set('s.name', this.name);
      this.setNoAccess(false);
      return this.name;
    }

    // Forgets the link and the key on this phone.
    disconnect() {
      this.url = ''; this.key = ''; this.name = '';
      ['s.url', 's.key', 's.name', 's.noAccess'].forEach((k) => store.del(k));
      this.noAccess = false;
    }

    // Every year's lists, expenses, income and deposits in one read, as the Sheets API gave them before. A yearly file
    // (the old layout: no year in Баланс!B1) gives { oldLayout: true }, nothing else is used. With { balance: true }
    // also the Баланс tab, which the app only compares its own numbers with (docs/specs/report-from-entries.md).
    async loadAll(opts) {
      const withBalance = !!(opts && opts.balance);
      const j = await this.request({ op: 'loadAll', balance: withBalance }, true);
      if (!j.year) return { oldLayout: true };
      return {
        lists: parseLists(j.cats || [], j.cars || [], j.sources || [], j.types || []),
        entries: parseEntries(j.entries || []), income: parseOther(j.income || []), invest: parseOther(j.invest || []),
        balance: withBalance ? parseBalance(j.balance || [], j.year) : null,
      };
    }

    // One kind of entry, every year: 'expense' (Записи), 'income' (Приходи) or 'invest' (Инвестиции).
    async loadEntries(kind) {
      const k = kind || 'expense';
      const rows = (await this.request({ op: 'loadEntries', kind: k }, true)).rows || [];
      return k === 'expense' ? parseEntries(rows) : parseOther(rows);
    }

    // A change from the waiting queue: { id, op: 'append' | 'update' | 'remove', kind, entry, orig }. The script
    // remembers the id for 6 hours, so sending it again after a lost answer doesn't write twice. Resolves to its row.
    async send(change) {
      const body = { op: change.op || 'append', id: change.id, kind: change.kind };
      if (change.entry) body.entry = plain(change.entry);
      if (change.orig) body.orig = plain(change.orig, true);
      return (await this.request(body)).row;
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
      this.demo = true; this.hasSheet = true; this.ready = true; this.noAccess = false; this.sheetId = 'demo';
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
        income.push({ date: day(y - 1, i + 1, 2), amount: 3000, cat: 'Деси заплата', note: '' });
        if (i === 2 || i === 11) income.push({ date: day(y - 1, i + 1, 20), amount: 1500, cat: 'бонуси', note: '' });
      });
      income.push({ date: day(y - 1, 12, 24), amount: 400, cat: 'подаръци', note: '' });
      // The earlier months of this year, then the last two months in detail.
      const made = [1580, 1720, 1690, 1800, 1610, 1950, 2100, 1700, 1640, 1720, 1660];
      for (let mm = 1; mm < prev; mm++) seed.push(...spread(y, mm, made[mm - 1], mm === 2 ? 420 : 0));
      seed.push(...recent);
      // Both salaries every month, except Деси's in February (so Месец shows a missing salary), and two bonuses.
      for (let mm = 1; mm <= m; mm++) {
        income.push({ date: d(mm, 1), amount: 5407, cat: 'Свилен заплата', note: '' });
        if (mm !== 2) income.push({ date: d(mm, 1), amount: 3200, cat: 'Деси заплата', note: '' });
        if (mm === 3 || mm === 6) income.push({ date: d(mm, 1), amount: mm === 3 ? 1800 : 2000, cat: 'бонуси', note: '' });
      }
      // Oldest first, as in the real file.
      seed.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
      this.entries = seed.map((s, i) => ({ row: i + 2, date: s[0], amount: s[1], cat: s[2], car: s[3] || '', oneOff: !!s[4], note: s[5] || '' }));
      this.income = income.sort((a, b) => (a.date < b.date ? -1 : 1)).map((e, i) => Object.assign({ row: i + 2 }, e));
      this.invest = [];
    }
    wait() { return new Promise((r) => setTimeout(r, 250)); }
    async loadLists() {
      await this.wait();
      return {
        cats: DEMO_CATS.map(([name, group]) => ({ name, group, active: true })).concat(DEMO_RETIRED.map(([name, group]) => ({ name, group, active: false }))),
        cars: ['ML', 'Тойота'],
        incomeSources: ['Свилен заплата', 'Деси заплата', 'бонуси', 'болнични', 'подаръци', 'други'],
        investTypes: ['Акции/Фондове', 'Земя', 'Злато', 'Кеш'],
      };
    }
    async loadEntries(kind) {
      await this.wait();
      return (kind === 'income' ? this.income : kind === 'invest' ? this.invest : this.entries).map((e) => Object.assign({}, e));
    }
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
    // The same changes the script takes (ScriptBackend.send), on the made-up entries.
    async send(change) {
      await this.wait();
      if (!navigator.onLine) throw new Offline();
      const op = change.op || 'append', kind = change.kind, e = change.entry, orig = change.orig;
      const list = kind === 'income' ? this.income : kind === 'invest' ? this.invest : this.entries;
      if (op === 'append') {
        const row = Math.max(1, ...list.map((x) => x.row)) + 1;
        list.push(Object.assign({ row }, e));
        return row;
      }
      // The row that still holds the entry, as the script finds it.
      let i = list.findIndex((x) => x.row === orig.row && sameEntry(x, orig));
      if (i < 0) i = list.findIndex((x) => sameEntry(x, orig));
      if (i < 0) { const err = new Error(T('entryMoved')); err.code = 'moved'; throw err; }
      const row = list[i].row;
      if (op === 'update') { list[i] = Object.assign({ row }, e); return row; }
      list.splice(i, 1);
      list.forEach((x, j) => { if (x.row > row) list[j] = Object.assign({}, x, { row: x.row - 1 }); });
      return row;
    }
  }

  window.Backend = { ScriptBackend, DemoBackend, Offline, store, sameEntry };
})();
