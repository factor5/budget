/* Разходи / Expenses: the app's screens and behaviour. */
(function () {
  'use strict';
  const { ScriptBackend, DemoBackend, store, sameEntry } = window.Backend;
  const I = window.I18N; const t = I.t; const Theme = window.Theme;

  /* ---------- helpers ---------- */
  const $ = (sel) => document.querySelector(sel);
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'value') el.value = v;
        else if (k === 'checked') el.checked = !!v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.appendChild(typeof kid === 'string' || typeof kid === 'number' ? document.createTextNode(String(kid)) : kid);
    }
    return el;
  }
  function svg(paths, size) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    if (size) { s.setAttribute('width', size); s.setAttribute('height', size); }
    s.innerHTML = paths; // static icon markup only, never data
    return s;
  }
  const ICON = {
    check: '<path d="M20 6 9 17l-5-5"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
    spark: '<path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4"/>',
    wifiOff: '<path d="M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.8M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 10.7 5M12 20h.01"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
    left: '<path d="M15 18l-6-6 6-6"/>',
    right: '<path d="M9 18l6-6-6-6"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    pin: '<path d="M12 17v5M9 3h6M10 3v6l-3 4v2h10v-2l-3-4V3"/>',
  };

  const MONTHS = new Proxy([], { get: (_, k) => I.months()[k] });
  const MONTHS_SHORT = new Proxy([], { get: (_, k) => I.monthsShort()[k] });
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  // Bulgarian: 5 834,20 € (like the sheets). English: 5,834.20 €.
  const dec = () => (I.lang === 'en' ? '.' : ',');
  const fmtNum = (n, d) => {
    const [i, f] = Math.abs(n).toFixed(d).split('.');
    const th = I.lang === 'en' ? ',' : ' ';
    return (n < 0 ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, th) + (f ? dec() + f : '');
  };
  const showAmt = (a) => a.replace(',', dec());
  const money = (n) => fmtNum(n, 2) + ' €';
  const money0 = (n) => fmtNum(Math.round(n), 0) + ' €';
  const isoOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const todayIso = () => isoOf(new Date());
  const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return isoOf(new Date(y, m - 1, d + n)); };
  const dayLabel = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    const tIso = todayIso();
    const yd = new Date(); yd.setDate(yd.getDate() - 1);
    const yIso = yd.getFullYear() + '-' + String(yd.getMonth() + 1).padStart(2, '0') + '-' + String(yd.getDate()).padStart(2, '0');
    const base = I.lang === 'en' ? MONTHS[m - 1] + ' ' + d : d + ' ' + MONTHS[m - 1];
    if (iso === tIso) return t('today') + ', ' + base;
    if (iso === yIso) return t('yesterday') + ', ' + base;
    return base + (y !== new Date().getFullYear() ? ' ' + y : '');
  };
  // The date line on New: "Today, Mar 18" / "Fri, Aug 12" (with the year when it isn't this year).
  const dateLine = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    const base = I.lang === 'en' ? MONTHS_SHORT[m - 1] + ' ' + d : d + ' ' + MONTHS_SHORT[m - 1];
    const yr = y !== new Date().getFullYear() ? ' ' + y : '';
    if (iso === todayIso()) return t('today') + ', ' + base + yr;
    const wd = new Date(y, m - 1, d).toLocaleDateString(I.lang === 'en' ? 'en-US' : 'bg-BG', { weekday: 'short' }).replace('.', '');
    return cap(wd) + ', ' + base + yr;
  };
  // In the Save button and messages: "today" / "Aug 12" / "Jul 4 2019" (another year).
  const shortDate = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    const yr = y !== new Date().getFullYear() ? ' ' + y : '';
    return (I.lang === 'en' ? MONTHS_SHORT[m - 1] + ' ' + d : d + ' ' + MONTHS_SHORT[m - 1]) + yr;
  };
  const dayShort = (iso) => (iso === todayIso() ? t('todayLower') : shortDate(iso));
  const parseAmount = (s) => Number(String(s).replace(/\s/g, '').replace(',', '.')) || 0;
  // Desktop browsers open the calendar only from the small icon; open it on any click.
  const openPicker = (el) => {
    try { if (el.showPicker) { el.showPicker(); return; } } catch (_) {}
    el.focus(); el.click();
  };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const TONE_KEY = { 'Храна': 'food', 'Дом': 'home', 'Коли': 'cars', 'Семейство': 'family', 'Здраве': 'health', 'Свободно време': 'leisure', 'Други': 'other' };
  const TONE = new Proxy({}, { get: (_, g) => { const k = TONE_KEY[g]; return k ? ['var(--t-' + k + '-bg)', 'var(--t-' + k + ')'] : undefined; } });

  /* ---------- state ---------- */
  const params = new URLSearchParams(location.search);
  const demo = params.has('demo');
  const backend = demo ? new DemoBackend() : new ScriptBackend();
  const K = (k) => (demo ? 'demo.' : '') + k;

  const S = {
    view: 'add',
    mode: 'expense',
    amount: '0',
    cat: null,
    car: store.get(K('lastCar'), ''),
    oneOff: false,
    date: todayIso(),
    datePicked: false, // a date other than today was chosen: it's kept after saving (see keepDate below)
    keepCat: false,
    note: '',
    lists: store.get(K('cache.lists'), null),
    entries: store.get(K('cache.entries'), []),
    income: store.get(K('cache.income'), []),
    invest: store.get(K('cache.invest'), []),
    // Entries left waiting by versions before edits joined the queue have no op: they are new entries.
    queue: store.get(K('queue'), []).map((q) => (q.op ? q : Object.assign({ op: 'append' }, q))),
    settings: Object.assign({ quick: true, modes: true, haptics: true }, store.get(K('settings'), {})),
    month: new Date().getMonth() + 1,
    report: 'month', // Отчет: 'month' or 'year'
    yearChart: 'spend', // Година's chart: 'spend' or 'income'
    balFresh: false, // the sheet was read since Отчет last showed
    check: null, // where the sheet's Баланс differs from the app's numbers: { year, month, there, here }
    // The file for all years has a year in Баланс!B1; a yearly file (the old layout) hasn't. By file id:
    layoutOk: store.get(K('layoutOk'), null), // the connected file was seen with the year cell: the queue may be sent
    oldLayout: store.get(K('oldLayout'), null), // the connected file is a yearly one: nothing is sent to it
    olderOk: null, // a date before this year that Save was confirmed for (asked once per chosen date)
    reportError: null,
    reportBlocked: null, // 'offline' | 'noaccess': why the last read couldn't happen
    connectForm: { url: '', key: '', error: '' }, // Настройки → Връзка as typed, kept when connecting fails
    // Последни's side: 'expense', 'income' or 'invest'. Remembered, and set by each save on Нов
    // (docs/specs/edit-income-deposits.md).
    recentKind: ({ income: 'income', invest: 'invest' })[store.get(K('recentKind'))] || 'expense',
    editing: null,
    editingKind: 'expense',
    confirmDelete: false,
    installEvent: null,
  };
  const saveQueue = () => store.set(K('queue'), S.queue);
  // The queue holds new entries ('append') and changes to entries in the sheet ('update', 'remove'), in the order
  // they were made.
  const isAdd = (q) => q.op === 'append';
  // Where the phone keeps each kind of entry: S.entries, S.income or S.invest (and their cache.* copies).
  const listOf = (kind) => (kind === 'expense' ? 'entries' : kind);
  const queuedAdds = (kind) => S.queue.filter((q) => isAdd(q) && q.kind === kind);
  // Each kind's texts on Последни: the switch, the second picker (and the edit sheet's field), the search box.
  const KIND_TEXT = {
    expense: { side: 'sideExpense', picker: 'category', search: 'searchPh' },
    income: { side: 'sideIncome', picker: 'source', search: 'searchNotesPh' },
    invest: { side: 'sideInvest', picker: 'type', search: 'searchNotesPh' },
  };
  const KINDS = Object.keys(KIND_TEXT);
  function setRecentKind(kind) { S.recentKind = kind; store.set(K('recentKind'), kind); }
  // Kept by earlier versions (before Отчет was calculated from the entries, and last year's own file); nothing reads them.
  ['cache.balance', 'cache.lastYear', 'cache.lastYearEntries'].forEach((k) => store.del(K(k)));
  const thisYear = () => new Date().getFullYear();
  const yearOfIso = ReportCalc.yearOfIso;
  const activeCats = () => (S.lists ? S.lists.cats.filter((c) => c.active !== false) : []);
  const layoutOk = () => demo || (!!backend.sheetId && S.layoutOk === backend.sheetId);
  const onOldLayout = () => !demo && !!backend.sheetId && S.oldLayout === backend.sheetId;
  function markLayout(ok) {
    const id = backend.sheetId;
    S.layoutOk = ok ? id : null; S.oldLayout = ok ? null : id;
    store.set(K('layoutOk'), S.layoutOk); store.set(K('oldLayout'), S.oldLayout);
  }

  function groupOf(cat) {
    const c = S.lists && S.lists.cats.find((x) => x.name === cat);
    return c ? c.group : 'Други';
  }
  const isCarCat = (cat) => groupOf(cat) === 'Коли';

  /* ---------- toast ---------- */
  // One message at a time. A message can carry an action button (Undo after saving).
  // opts.background: a message nobody tapped for (e.g. an automatic refresh failing);
  // it never replaces a message that still has its button.
  let toastTimer = null, toastMs = 0, toastAction = null;
  const toastEl = () => $('#toast');
  // On New the message sits above the pinned Save button, never over it.
  function placeToast() { toastEl().classList.toggle('above-save', !!$('#save')); }
  function hideToast() { clearTimeout(toastTimer); toastEl().hidden = true; toastAction = null; }
  function startToastTimer() { clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, toastMs); }
  function toast(msg, ms, opts) {
    const el = toastEl();
    if (opts && opts.background && toastAction && !el.hidden) return;
    toastMs = ms || 2600; toastAction = (opts && opts.action) || null;
    const kids = [h('span', { class: 'toast-msg' }, msg)];
    if (toastAction) {
      kids.push(h('button', { type: 'button', class: 'toast-btn', onclick: () => {
        if (!toastAction || toastAction.busy) return;
        toastAction.busy = true; clearTimeout(toastTimer);
        const b = el.querySelector('.toast-btn'); if (b) { b.textContent = toastAction.busyLabel; b.disabled = true; }
        toastAction.run();
      } }, toastAction.label));
    }
    el.replaceChildren(...kids); el.hidden = false; placeToast();
    startToastTimer();
  }
  // Keep the message up while a finger or the keyboard is on it.
  (() => {
    const el = toastEl();
    const pause = () => { if (!el.hidden) clearTimeout(toastTimer); };
    const resume = () => { if (!el.hidden && !(toastAction && toastAction.busy) && !el.contains(document.activeElement)) startToastTimer(); };
    el.addEventListener('pointerdown', pause); el.addEventListener('focusin', pause);
    el.addEventListener('pointerup', resume); el.addEventListener('pointercancel', resume);
    el.addEventListener('focusout', () => setTimeout(resume, 0));
  })();

  /* ---------- sync with the sheet ---------- */
  // Every read and write goes to the sheet's script (docs/specs/apps-script-web-app.md). Saves, edits and deletes
  // change what the phone shows at once and wait in the queue; the queue is sent behind, in order.

  // One read of the file at a time: a second call while it runs gets the same one (all years are a big read).
  // A read of a file that's no longer the connected one is dropped. Resolves to how many waiting changes it sent.
  let refreshRun = null;
  function refresh(opts) {
    const quiet = !!(opts && opts.quiet);
    if (refreshRun && refreshRun.id === backend.sheetId) { if (!quiet) refreshRun.full = true; return refreshRun.done; }
    const run = { id: backend.sheetId, full: !quiet };
    run.done = readSheet(run).finally(() => { if (refreshRun === run) refreshRun = null; });
    refreshRun = run;
    return run.done;
  }
  async function readSheet(run) {
    if (!backend.hasSheet) return 0;
    if (!navigator.onLine || !backend.ready) { renderSync(); return 0; }
    try {
      const d = await backend.loadAll({ balance: true });
      if (backend.sheetId !== run.id) return 0; // connected to another script meanwhile
      if (d.oldLayout) { markLayout(false); render(); return 0; }
      markLayout(true);
      keepSheet(d); staleReport();
      if (run.full) render();
      else { renderSubtitle(); if (S.view === 'recent' && !S.editing) renderMain(); }
      return (await flush()) || 0;
    } catch (e) { if (backend.sheetId === run.id) handleError(e); return 0; }
  }

  // Another sheet (or disconnected): nothing from the old one may show under the new name.
  function forgetSheet() {
    S.entries = []; S.income = []; S.invest = []; S.lists = null; S.check = null;
    ['cache.entries', 'cache.lists', 'cache.income', 'cache.invest'].forEach((k) => store.del(K(k)));
  }
  // What one read of the sheet brought: kept on the phone for offline use. Баланс came in the same read,
  // so the self-check is worked out again here (a fixed cause clears the note at once).
  function keepSheet(d) {
    S.lists = d.lists;
    S.entries = withWaitingChanges('expense', d.entries); S.income = withWaitingChanges('income', d.income); S.invest = withWaitingChanges('invest', d.invest);
    S.check = d.balance ? selfCheck(d) : null;
    store.set(K('cache.lists'), d.lists); store.set(K('cache.entries'), S.entries);
    store.set(K('cache.income'), S.income); store.set(K('cache.invest'), S.invest);
  }

  // A waiting edit or delete (of an expense, income or a deposit), made on the phone's list at once: the row that holds the entry (its own,
  // or the nearest holding the same entry, as the script finds it), changed or taken out with the rows below moving up.
  function changeLocally(list, q) {
    const o = q.orig;
    let i = list.findIndex((x) => x.row === o.row && sameEntry(x, o));
    if (i < 0) list.forEach((x, j) => { if (sameEntry(x, o) && (i < 0 || Math.abs(x.row - o.row) < Math.abs(list[i].row - o.row))) i = j; });
    if (i < 0) return list;
    const row = list[i].row;
    if (q.op === 'update') { const out = list.slice(); out[i] = Object.assign({ row }, q.entry); return out; }
    return list.filter((_, j) => j !== i).map((x) => (x.row > row ? Object.assign({}, x, { row: x.row - 1 }) : x));
  }
  // One kind of the sheet's entries as read, with the edits and deletes still waiting on the phone.
  const withWaitingChanges = (kind, entries) => S.queue.filter((q) => !isAdd(q) && q.kind === kind).reduce(changeLocally, entries);

  let flushing = false, flushRun = null;
  // Where each sent entry went, by queue id, so Undo can find the row (this session only).
  const sentRows = {};
  function flush() {
    if (flushRun) return flushRun; // already sending: it sends whatever is queued, including new changes
    if (!S.queue.length || !navigator.onLine || !backend.ready || onOldLayout()) { renderSync(); return Promise.resolve(0); }
    // Not yet seen with the year cell (just connected, or an app just updated): read the file first; it sends once
    // the layout is right.
    if (!layoutOk()) return refresh({ quiet: true });
    flushRun = sendQueue().finally(() => { flushRun = null; });
    return flushRun;
  }
  async function sendQueue() {
    flushing = true; renderSync();
    let sent = 0;
    const touched = new Set(); // the kinds whose rows may have moved: read again below
    try {
      while (S.queue.length) {
        const q = S.queue[0];
        let row;
        try { row = await backend.send(q); } catch (e) {
          // Another phone changed or deleted the entry: this change is dropped and the list read again (below).
          if (!(e.code === 'moved' && !isAdd(q))) throw e;
          S.queue.shift(); saveQueue(); touched.add(q.kind);
          toast(e.message, 4000);
          continue;
        }
        if (isAdd(q)) {
          sentRows[q.id] = row;
          S[listOf(q.kind)].push(Object.assign({ row }, q.entry));
        }
        S.queue.shift(); saveQueue(); sent++; touched.add(q.kind);
      }
    } catch (e) { handleError(e); }
    flushing = false;
    store.set(K('cache.entries'), S.entries); store.set(K('cache.income'), S.income); store.set(K('cache.invest'), S.invest);
    if (touched.size) reloadEntries([...touched]);
    staleReport();
    renderSync(); renderSubtitle();
    if (S.view === 'recent' || S.view === 'month') renderMain();
    return sent;
  }

  // Re-read these kinds of entries so row numbers match the sheet (others may have added or deleted rows).
  async function reloadEntries(kinds) {
    if (demo || !backend.ready || !navigator.onLine) return;
    try {
      for (const kind of kinds) {
        const list = listOf(kind);
        S[list] = withWaitingChanges(kind, await backend.loadEntries(kind)); store.set(K('cache.' + list), S[list]);
      }
      staleReport();
      renderSubtitle(); if (S.view === 'recent' && !S.editing) renderMain();
    } catch (e) { if (e && e.code === 'no-access') renderSync(); /* otherwise the next refresh catches up */ }
  }

  // No internet or no access: the badge says so. Anything else (the script's own error) is shown as it words it.
  function handleError(e) {
    if (e && e.code === 'no-access') { renderSync(); if (S.view === 'settings') renderMain(); return; }
    if (e && e.code === 'offline') { renderSync(); return; }
    toast((e && e.message) || t('somethingWrong'), 4000, { background: true });
    renderSync();
  }

  // Настройки → Връзка and the first-start screen: the script's link and this phone's key.
  async function connect() {
    const f = S.connectForm;
    f.error = ''; f.busy = true; renderMain();
    try {
      const name = await backend.connect(f.url, f.key);
      S.connectForm = { url: '', key: '', error: '' };
      toast(t('connectedTo', { name }));
      staleReport(); render();
      await refresh();
    } catch (e) {
      f.busy = false;
      f.error = e.code === 'offline' ? t('noInternet') : e.message || t('somethingWrong');
      renderMain();
    }
  }
  // Forgets the link and key on this phone. Waiting changes stay for the next connection; with some, it asks first.
  function disconnect() {
    const go = () => { backend.disconnect(); forgetSheet(); staleReport(); S.connectForm = { url: '', key: '', error: '' }; render(); };
    const n = S.queue.length;
    if (!n) { go(); return; }
    openSheet([
      h('div', { class: 'grab' }),
      h('h2', { text: t('disconnectAsk', { n }) }),
      h('button', { type: 'button', class: 'btn danger', onclick: () => { closeSheet(); go(); } }, t('disconnect')),
      h('button', { type: 'button', class: 'btn secondary', onclick: closeSheet }, t('cancel')),
    ]);
  }
  // The two fields and Свържи. Shown until the script answers, and again when it refuses the key.
  function connectFields() {
    const f = S.connectForm;
    if (!f.url && backend.url) f.url = backend.url;
    const field = (label, k, attrs) => h('label', { class: 'field' }, label,
      h('input', Object.assign({ class: 'input', type: 'text', value: f[k], autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
        oninput: (ev) => { f[k] = ev.target.value; } }, attrs)));
    return [
      field(t('scriptUrl'), 'url', { inputmode: 'url', placeholder: 'https://script.google.com/macros/s/…/exec' }),
      field(t('scriptKey'), 'key', {}),
      f.error ? h('p', { class: 'small', role: 'alert', style: 'margin:0;color:var(--neg)' }, f.error) : null,
      h('p', { class: 'tiny muted', style: 'margin:0' }, t('connectHint')),
      h('button', { type: 'button', class: 'btn', disabled: f.busy || null, onclick: connect }, t('connect')),
    ];
  }

  /* ---------- header ---------- */
  // This month's total of one kind so far: spending, income or deposits, waiting entries included.
  function monthSum(kind, m) {
    const y = new Date().getFullYear();
    const pref = y + '-' + String(m).padStart(2, '0');
    const fromSheet = S[listOf(kind)].filter((e) => e.date.startsWith(pref)).reduce((s, e) => s + e.amount, 0);
    const queued = queuedAdds(kind).filter((q) => q.entry.date.startsWith(pref)).reduce((s, q) => s + q.entry.amount, 0);
    return fromSheet + queued;
  }
  function renderSubtitle() {
    const m = new Date().getMonth() + 1;
    const titles = { add: t(S.mode === 'income' ? 'titleIncome' : S.mode === 'invest' ? 'titleInvest' : 'titleExpense'), recent: t((S.recentMonth || S.recentCat || searchWords().length) ? 'titleEntries' : 'titleRecent'), month: '', settings: t('titleSettings') };
    $('#title').textContent = S.view === 'month' ? t('titleReport', { year: thisYear() }) : titles[S.view];
    const sub = $('#subtitle');
    if ((S.view === 'add' || S.view === 'recent') && backend.hasSheet) {
      // Нов always shows the spending; Последни the kind on its side.
      sub.textContent = t('soFar', { month: cap(MONTHS[m - 1]), sum: money0(monthSum(S.view === 'recent' ? S.recentKind : 'expense', m)) });
    }
    else if (S.view === 'settings' && backend.hasSheet) sub.textContent = backend.sheetName;
    else sub.textContent = '';
  }
  function renderSync() {
    const b = $('#sync');
    b.replaceChildren(); b.className = 'sync'; b.hidden = false; b.onclick = null;
    // While changes are on their way to the script the badge is busy; the waiting count shows until it confirms them.
    if (flushing) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy');
    if (demo) { b.append(svg(ICON.spark), t('demo')); b.classList.add('off'); return; }
    if (!backend.hasSheet) { b.hidden = true; return; }
    // The script refused the key: everything stays on the phone until a working key is entered in Настройки → Връзка.
    if (backend.noAccess) {
      b.classList.add('warn'); b.append(svg(ICON.lock), t('noAccess'));
      b.onclick = () => { closeSheet(); S.view = 'settings'; render(); window.scrollTo(0, 0); };
      return;
    }
    if (S.queue.length) {
      b.classList.add('warn');
      b.append(svg(flushing ? ICON.refresh : ICON.clock), t(S.queue.length === 1 ? 'waiting1' : 'waitingN', { n: S.queue.length }));
      if (flushing) return;
      b.onclick = async () => { const n = await flush(); if (n) toast(t('sentN', { n })); };
      return;
    }
    if (!navigator.onLine) { b.classList.add('off'); b.append(svg(ICON.wifiOff), t('offline')); return; }
    if (flushing) { b.append(svg(ICON.refresh), t('sending')); return; }
    b.append(svg(ICON.check), t('synced'));
    b.onclick = () => refresh();
  }

  /* ---------- screens ---------- */
  function render() {
    document.querySelectorAll('.tab').forEach((tb) => {
      if (tb.dataset.view === S.view) tb.setAttribute('aria-current', 'page'); else tb.removeAttribute('aria-current');
      const lbl = tb.querySelector('.tab-label'); if (lbl) lbl.textContent = t({ add: 'tabAdd', recent: 'tabRecent', month: 'tabReport', settings: 'tabSettings' }[tb.dataset.view]);
    });
    $('.tabs').setAttribute('aria-label', t('mainMenu')); document.title = t('appName');
    renderSubtitle(); renderSync(); renderMain();
  }
  function renderMain() {
    const main = $('#main');
    if (!demo && !backend.hasSheet && S.view !== 'settings') { main.replaceChildren(onboarding()); $('#app').classList.remove('fit'); placeToast(); return; }
    if (onOldLayout() && S.view !== 'settings') { main.replaceChildren(oldLayoutCard()); $('#app').classList.remove('fit'); placeToast(); return; }
    const v = { add: viewAdd, recent: viewRecent, month: viewMonth, settings: viewSettings }[S.view];
    const typing = document.activeElement && document.activeElement.id === 'recent-search' ? document.activeElement : null;
    const caret = typing ? [typing.selectionStart, typing.selectionEnd] : null;
    main.replaceChildren(v());
    $('#app').classList.toggle('fit', !!main.querySelector('.add'));
    if (typing) { const box = $('#recent-search'); if (box) { box.focus(); try { box.setSelectionRange(caret[0], caret[1]); } catch (_) {} } }
    placeToast();
  }

  // The first start (no connection yet): the link and key, as in Настройки → Връзка.
  function onboarding() {
    return h('div', { class: 'scroll' },
      h('section', { class: 'card' }, h('h2', { text: t('connectSheet') }), connectFields()));
  }

  // The script is in a yearly file (the old layout): nothing is sent there; the waiting changes stay on the phone
  // until the script of the file for all years is connected.
  function oldLayoutCard() {
    return h('div', { class: 'scroll' },
      h('section', { class: 'card', role: 'alert' },
        h('p', { class: 'small', style: 'margin:0' }, t('oldLayout')),
        h('div', { class: 'tiny muted' }, backend.sheetName),
        h('button', { type: 'button', class: 'btn', onclick: () => { S.view = 'settings'; render(); window.scrollTo(0, 0); } }, t('connection'))));
  }

  /* ----- Нов ----- */
  function currentChoices() {
    if (!S.lists) return [];
    if (S.mode === 'income') return S.lists.incomeSources;
    if (S.mode === 'invest') return S.lists.investTypes;
    return activeCats().map((c) => c.name);
  }
  function quickChoices() {
    const all = currentChoices();
    let pick;
    if (S.mode !== 'expense' || !S.settings.quick) pick = all.slice(0, 7);
    else {
      const since = new Date(); since.setDate(since.getDate() - 90);
      const sinceIso = since.toISOString().slice(0, 10);
      const freq = {};
      S.entries.forEach((e) => { if (e.date >= sinceIso && all.includes(e.cat)) freq[e.cat] = (freq[e.cat] || 0) + 1; });
      pick = Object.keys(freq).sort((a, b) => freq[b] - freq[a]).slice(0, 7);
      for (const c of all) { if (pick.length >= 7) break; if (!pick.includes(c)) pick.push(c); }
    }
    if (S.cat && !pick.includes(S.cat)) pick[pick.length - 1] = S.cat;
    return { pick, more: all.length > pick.length };
  }

  function setMode(m) { S.mode = m; S.cat = null; S.keepCat = false; S.oneOff = false; renderSubtitle(); renderMain(); }

  /* ----- Catching up: the date stays; any past date, older years asked once ----- */
  // A chosen date is kept after saving until the New screen hasn't been used for 10 minutes,
  // or the app is opened fresh. Spec: docs/specs/catch-up-entry.md.
  const KEEP_DATE_MS = 10 * 60 * 1000;
  let lastUse = Date.now();
  const touch = () => { lastUse = Date.now(); };
  // No dates after today; any day before it.
  const clampDate = (iso) => { const max = todayIso(); return iso > max ? max : iso; };
  function setDate(iso) {
    S.date = clampDate(iso || todayIso()); S.datePicked = S.date !== todayIso(); touch();
    if (S.olderOk !== S.date) S.olderOk = null;
    renderMain();
  }
  // "This is for 2025. Save it?" before saving a date in an earlier year. onYes saves; Cancel keeps the form.
  function askOlderYear(iso, onYes, onCancel) {
    openSheet([
      h('div', { class: 'grab' }),
      h('h2', { text: t('olderQ', { year: yearOfIso(iso) }) }),
      h('button', { type: 'button', class: 'btn', onclick: () => { closeSheet(); onYes(); } }, t('olderSave')),
      h('button', { type: 'button', class: 'btn secondary', onclick: () => { closeSheet(); if (onCancel) onCancel(); } }, t('cancel')),
    ]);
  }
  function checkKeptDate() {
    const today = todayIso();
    if (S.datePicked && Date.now() - lastUse >= KEEP_DATE_MS) {
      S.date = today; S.datePicked = false; S.keepCat = false; S.olderOk = null;
      if (S.view === 'add') renderMain();
      toast(t('dateBack'), 3500); // replaces an Undo left over from 10 minutes ago (timers sleep with the screen)
      return;
    }
    if (S.keepCat && Date.now() - lastUse >= KEEP_DATE_MS) { S.keepCat = false; if (S.view === 'add') renderMain(); }
    if (!S.datePicked && S.date !== today) { S.date = today; S.olderOk = null; if (S.view === 'add') renderMain(); } // past midnight
  }
  setInterval(checkKeptDate, 5000);

  function findDuplicate(date, amount, cat) {
    const same = (e) => e.date === date && Math.abs(e.amount - amount) < 0.005 && e.cat === cat;
    return S.entries.some(same) || queuedAdds('expense').some((q) => same(q.entry));
  }
  function askDuplicate(amount) {
    openSheet([
      h('div', { class: 'grab' }),
      h('h2', { text: t('dupTitle') }),
      h('p', { class: 'small', style: 'margin:0' }, t('dupText', { label: money(amount) + ' · ' + S.cat, day: dayShort(S.date) })),
      h('button', { type: 'button', class: 'btn', onclick: () => { closeSheet(); save({ dupOk: true }); } }, t('saveAgain')),
      h('button', { type: 'button', class: 'btn secondary', onclick: closeSheet }, t('cancel')),
    ]);
  }

  function pressKey(k) {
    let a = S.amount === '0' ? '' : S.amount;
    if (k === 'del') a = a.slice(0, -1);
    else if (k === ',') { if (!a.includes(',')) a = (a || '0') + ','; }
    else if (!(a.includes(',') && a.split(',')[1].length >= 2) && a.replace(',', '').length < 8) a += k;
    S.amount = a || '0';
    const n = $('#amount-num'); if (n) n.textContent = showAmt(S.amount);
    updateSaveBtn();
  }
  function saveLabel() {
    if (!S.cat) return t('chooseCategory');
    return t('saveBtn', { amount: showAmt(S.amount), cat: S.cat, day: dayShort(S.date) });
  }
  function updateSaveBtn() {
    const b = $('#save'); if (!b) return;
    b.textContent = saveLabel();
    b.disabled = !S.cat || parseAmount(S.amount) <= 0;
  }

  // opts.dupOk after "Save again" on the duplicate question.
  async function save(opts) {
    const amount = parseAmount(S.amount);
    if (!S.cat || amount <= 0) return;
    touch();
    if (yearOfIso(S.date) < thisYear() && S.olderOk !== S.date) {
      const date = S.date;
      askOlderYear(date, () => { S.olderOk = date; save(opts); });
      return;
    }
    if (S.mode === 'expense' && !(opts && opts.dupOk) && findDuplicate(S.date, amount, S.cat)) { askDuplicate(amount); return; }
    const entry = { date: S.date, amount, cat: S.cat, note: (S.note || '').trim() };
    if (S.mode === 'expense') {
      entry.car = isCarCat(S.cat) ? S.car : '';
      entry.oneOff = S.oneOff;
      if (entry.car) store.set(K('lastCar'), entry.car);
    }
    const label = money(amount) + ' · ' + S.cat + (entry.date !== todayIso() ? ' · ' + dayShort(entry.date) : '');
    const op = { id: uid(), op: 'append', kind: S.mode, entry };
    S.queue.push(op); saveQueue();
    setRecentKind(S.mode); // Последни opens on what was just saved
    S.amount = '0'; S.note = ''; S.oneOff = false;
    if (!S.datePicked) { S.date = todayIso(); S.olderOk = null; }
    if (!S.keepCat) S.cat = null;
    renderMain(); renderSubtitle();
    // Confirmed at once; the entry is sent behind and the badge shows it waiting until the script has it.
    // Without internet, or while the script can't be reached with this phone's key, the message says it waits.
    const action = { label: t('undo'), busyLabel: t('undoing'), run: () => undoSave(op, label) };
    toast(t(canSend() ? 'saved' : 'savedLocal', { label }), UNDO_MS, { action });
    flush();
  }
  const canSend = () => demo || (navigator.onLine && backend.ready && !onOldLayout());

  /* ----- Undo after saving ----- */
  const UNDO_MS = 6000;
  const formEmpty = () => parseAmount(S.amount) <= 0 && !S.cat;
  async function undoSave(op, label) {
    const inQueue = () => S.queue.some((q) => q.id === op.id);
    try {
      // Being written right now: let the send finish first.
      if (inQueue() && flushRun) await flushRun;
      if (inQueue()) {
        S.queue = S.queue.filter((q) => q.id !== op.id); saveQueue();
      } else {
        // Already in the sheet: the script takes it out straight away (not through the queue), or Undo says it couldn't.
        const row = sentRows[op.id];
        if (row == null) throw new Error('not sent here');
        const r = await backend.send({ id: uid(), op: 'remove', kind: op.kind, orig: Object.assign({ row }, op.entry) });
        // Take it out of what the phone keeps too (Отчет counts income and deposits as well), rows below move up.
        const list = listOf(op.kind);
        const at = typeof r === 'number' && r > 0 ? r : row, e = op.entry;
        const i = S[list].findIndex((x) => x.row === at && x.date === e.date && x.amount === e.amount && x.cat === e.cat);
        if (i >= 0) S[list].splice(i, 1);
        if (at > 0) S[list] = S[list].map((x) => (x.row > at ? Object.assign({}, x, { row: x.row - 1 }) : x));
        store.set(K('cache.' + list), S[list]);
        reloadEntries([op.kind]);
      }
    } catch (e) {
      toast(t(op.kind === 'expense' ? 'undoFailedExpense' : op.kind === 'income' ? 'undoFailedIncome' : 'undoFailedInvest'), UNDO_MS);
      renderSync();
      return;
    }
    delete sentRows[op.id];
    staleReport();
    if (formEmpty()) {
      const e = op.entry;
      S.mode = op.kind; S.amount = String(e.amount).replace('.', ','); S.cat = e.cat; S.note = e.note || '';
      S.date = e.date; S.datePicked = e.date !== todayIso(); touch();
      S.oneOff = !!e.oneOff; if (e.car) S.car = e.car;
    }
    toast(t('undone', { label }));
    renderSync(); renderSubtitle();
    if (S.view !== 'settings' && !S.editing) renderMain();
  }

  function openCategorySheet() {
    const choose = (name) => { S.cat = name; closeSheet(); renderMain(); };
    const body = [h('div', { class: 'grab' }), h('h2', { text: t(S.mode === 'expense' ? 'allCategories' : S.mode === 'income' ? 'source' : 'investType') })];
    if (S.mode === 'expense') {
      const groups = {};
      activeCats().forEach((c) => { (groups[c.group] = groups[c.group] || []).push(c.name); });
      for (const [g, names] of Object.entries(groups)) {
        body.push(h('div', { class: 'group-title', text: I.group(g) }));
        body.push(h('div', { class: 'grid2' }, names.map((n) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.cat === n), onclick: () => choose(n) }, n))));
      }
    } else {
      body.push(h('div', { class: 'grid2' }, currentChoices().map((n) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.cat === n), onclick: () => choose(n) }, n))));
    }
    openSheet(body);
  }

  function viewAdd() {
    if (!S.lists) {
      return h('div', { class: 'empty' }, navigator.onLine ? t('loadingCats') : t('catsNotLoaded'));
    }
    const { pick, more } = quickChoices();
    const kids = [];
    if (S.settings.modes) {
      const segBtn = (m, t) => h('button', { type: 'button', 'aria-pressed': String(S.mode === m), onclick: () => setMode(m) }, t);
      kids.push(h('div', { class: 'seg', role: 'group', 'aria-label': t('entryKind') }, segBtn('expense', t('expense')), segBtn('income', t('income')), segBtn('invest', t('invest'))));
    }
    kids.push(h('section', { class: 'amount', 'aria-label': t('amount') }, h('span', { id: 'amount-num', class: 'num' }, showAmt(S.amount)), h('span', { class: 'cur' }, '€')));

    // The date, right under the amount: ‹ date ›. Amber when it isn't today.
    S.date = clampDate(S.date);
    const maxDate = todayIso();
    const dateInput = h('input', { type: 'date', value: S.date, max: maxDate, tabindex: '-1', 'aria-hidden': 'true', onchange: (e) => setDate(e.target.value) });
    const dateBtn = h('div', { class: 'date-pick', role: 'button', tabindex: '0', 'aria-label': t('date') + ': ' + dateLine(S.date),
      onclick: () => openPicker(dateInput),
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openPicker(dateInput); } } },
      svg(ICON.cal), h('span', null, dateLine(S.date)), dateInput);
    kids.push(h('section', { class: 'dateline' + (S.date !== todayIso() ? ' past' : ''), 'aria-label': t('date') },
      h('button', { type: 'button', class: 'day-step', 'aria-label': t('prevDay'), onclick: () => setDate(addDays(S.date, -1)) }, svg(ICON.left)),
      dateBtn,
      h('button', { type: 'button', class: 'day-step', 'aria-label': t('nextDay'), disabled: S.date >= maxDate, onclick: () => setDate(addDays(S.date, 1)) }, svg(ICON.right))));

    kids.push(h('section', { class: 'block', 'aria-label': t('category') },
      h('div', { class: 'block-head' },
        h('span', { class: 'label', text: t(S.mode === 'expense' ? 'category' : S.mode === 'income' ? 'source' : 'type') }),
        S.cat ? h('button', { type: 'button', class: 'keep', 'aria-pressed': String(S.keepCat), 'aria-label': t('keepCat'), title: t('keepCat'),
          onclick: () => { S.keepCat = !S.keepCat; renderMain(); } }, svg(ICON.pin), t('keep')) : null),
      h('div', { class: 'chips' },
        pick.map((c) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.cat === c), title: c, onclick: () => { S.cat = c; renderMain(); } }, c)),
        more ? h('button', { type: 'button', class: 'chip more', onclick: openCategorySheet }, t('more')) : null)));

    const details = h('section', { class: 'block', style: 'padding-top:10px', 'aria-label': t('details') });
    if (S.mode === 'expense' && S.cat && isCarCat(S.cat) && S.lists.cars.length) {
      details.append(h('div', { class: 'row' }, h('span', { class: 'small muted', style: 'width:44px' }, t('car')),
        S.lists.cars.map((c) => h('button', { type: 'button', class: 'carpill', 'aria-pressed': String(S.car === c), onclick: () => { S.car = S.car === c ? '' : c; renderMain(); } }, c))));
    }
    // One-off and the note share a line, so the form fits without scrolling.
    details.append(h('div', { class: 'row nowrap' },
      S.mode === 'expense' ? h('button', { type: 'button', class: 'pill oneoff', 'aria-pressed': String(S.oneOff), onclick: () => { S.oneOff = !S.oneOff; renderMain(); } }, svg(ICON.spark), t('oneOff')) : null,
      h('label', { class: 'grow' }, h('span', { class: 'sr' }, t('note')),
        h('input', { class: 'input', type: 'text', placeholder: t('notePh'), value: S.note, maxlength: '120', oninput: (e) => { S.note = e.target.value; } }))));
    kids.push(details);

    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'];
    kids.push(h('section', { class: 'keys', 'aria-label': t('keypad') },
      keys.map((k) => h('button', { type: 'button', class: 'key', 'aria-label': k === 'del' ? t('delDigit') : k === ',' ? t('decimal') : k, onclick: () => pressKey(k) }, k === 'del' ? '⌫' : k === ',' ? dec() : k))));
    const btn = h('button', { id: 'save', type: 'button', class: 'btn', onclick: () => save() }, saveLabel());
    kids.push(h('div', { class: 'save-wrap' }, btn));
    const wrap = h('div', { class: 'add' }, kids);
    setTimeout(updateSaveBtn, 0);
    return wrap;
  }

  /* ----- Последни ----- */
  // Search: words typed in the box, all of which must appear in the note or the car (any order, any case).
  function searchWords() { return (S.recentQuery || '').toLocaleLowerCase().split(/\s+/).filter(Boolean); }
  // Lower-cased note and car per entry, worked out once rather than on every key press.
  const hayOf = new WeakMap();
  function matchesSearch(e, words) {
    let hay = hayOf.get(e);
    if (hay == null) { hay = (e.note || '').toLocaleLowerCase() + '\n' + (e.car || '').toLocaleLowerCase(); hayOf.set(e, hay); }
    return words.every((w) => hay.includes(w));
  }
  // A long result list is drawn 200 at a time: drawing thousands of rows takes too long on a phone.
  const PAGE = 200;
  // Text with every match of the search words in bold.
  function marked(text, words) {
    const low = text.toLocaleLowerCase();
    if (!words.length || low.length !== text.length) return [text];
    const hit = new Array(text.length).fill(false);
    words.forEach((w) => { for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + 1)) hit.fill(true, i, i + w.length); });
    const out = []; let i = 0;
    while (i < text.length) { let j = i; while (j < text.length && hit[j] === hit[i]) j++; out.push(hit[i] ? h('mark', null, text.slice(i, j)) : text.slice(i, j)); i = j; }
    return out;
  }
  function viewRecent() {
    if (!S.recentShown) S.recentShown = PAGE;
    const wrap = h('div', { class: 'scroll' });
    if (S.queue.length) {
      wrap.append(h('div', { class: 'notice' }, svg(ICON.wifiOff, 20),
        h('div', null, h('div', { class: 't' }, t(S.queue.length === 1 ? 'pending1' : 'pendingN', { n: S.queue.length })),
          h('div', { class: 'd' }, t('pendingHint'))),
        navigator.onLine ? h('button', { type: 'button', class: 'btn secondary', style: 'width:auto;padding:0 12px', onclick: () => flush() }, t('send')) : null));
    }
    // Разходи | Приходи | Инвестиции: switching keeps the month and the search, and clears the second picker
    // (its names differ per kind).
    const kind = S.recentKind;
    const sideBtn = (k, label) => h('button', { type: 'button', 'aria-pressed': String(kind === k),
      onclick: () => { if (k === kind) return; setRecentKind(k); S.recentCat = ''; S.recentShown = PAGE; render(); } }, label);
    wrap.prepend(h('div', { class: 'seg recent-side', role: 'group', 'aria-label': t('recentSide') },
      ...KINDS.map((k) => sideBtn(k, t(KIND_TEXT[k].side)))));
    const all = recentAll(kind);
    // The month choices are this year's; search and the category filter cover every year.
    const year = thisYear(), lastMonth = new Date().getMonth() + 1;
    const rm = S.recentMonth || 0, rc = S.recentCat || '';
    const setMonth = (m) => { S.recentMonth = m; S.recentShown = PAGE; render(); };
    const monthSel = h('select', { class: 'input', 'aria-label': t('month'), onchange: (ev) => setMonth(Number(ev.target.value)) },
      h('option', { value: '0', selected: rm === 0 ? 'selected' : null }, t(searchWords().length ? 'allYears' : 'latest')),
      Array.from({ length: lastMonth }, (_, i) => lastMonth - i).map((m) => h('option', { value: String(m), selected: rm === m ? 'selected' : null }, cap(MONTHS[m - 1]))));
    // The names used in this kind's entries, in Категории's order, then any old names.
    const usedCats = [...new Set(all.map((e) => e.cat).filter(Boolean))];
    const listed = kindNames(kind);
    const ordered = listed.filter((n) => usedCats.includes(n)).concat(usedCats.filter((n) => !listed.includes(n)));
    const catSel = h('select', { class: 'input', 'aria-label': t(KIND_TEXT[kind].picker), onchange: (ev) => { S.recentCat = ev.target.value; S.recentShown = PAGE; render(); } },
      h('option', { value: '', selected: rc === '' ? 'selected' : null }, t('allShort')),
      ordered.map((n) => h('option', { value: n, selected: rc === n ? 'selected' : null }, n)));
    const results = h('div', { class: 'results' });
    const clearBtn = h('button', { type: 'button', class: 'search-clear', 'aria-label': t('clearSearch'), hidden: !S.recentQuery || null }, svg(ICON.x));
    const box = h('input', { id: 'recent-search', class: 'input', type: 'search', enterkeyhint: 'search', autocomplete: 'off', spellcheck: 'false',
      placeholder: t(KIND_TEXT[kind].search), 'aria-label': t(KIND_TEXT[kind].search), value: S.recentQuery || '' });
    const onQuery = () => {
      S.recentQuery = box.value; S.recentShown = PAGE;
      clearBtn.hidden = !box.value;
      monthSel.options[0].text = t(searchWords().length ? 'allYears' : 'latest');
      renderSubtitle();
      fillRecentList(results, all, year, lastMonth);
    };
    box.addEventListener('input', onQuery);
    box.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); box.blur(); } });
    clearBtn.addEventListener('click', () => { box.value = ''; onQuery(); box.focus(); });
    // A finger scrolling the list puts the keyboard away.
    results.addEventListener('touchmove', () => { if (document.activeElement === box) box.blur(); }, { passive: true });
    wrap.append(h('div', { class: 'filters' },
      h('div', { class: 'search' }, svg(ICON.search), box, clearBtn),
      h('div', { class: 'filter-row' },
        monthSel,
        catSel)));
    fillRecentList(results, all, year, lastMonth);
    wrap.append(results, h('p', { class: 'tiny muted', style: 'margin:2px 4px 0' }, t('recentHint')));
    return wrap;
  }
  // The names Категории lists for a kind: categories, income sources or investment types.
  function kindNames(kind) {
    if (!S.lists) return [];
    return kind === 'income' ? S.lists.incomeSources : kind === 'invest' ? S.lists.investTypes : S.lists.cats.map((c) => c.name);
  }
  // One kind's entries: waiting ones first, then the sheet's, newest first.
  function recentAll(kind) {
    return queuedAdds(kind).map((q) => Object.assign({ pending: true }, q.entry))
      .concat(S[listOf(kind)].slice().sort((a, b) => (b.date === a.date ? b.row - a.row : b.date < a.date ? -1 : 1)));
  }
  // The list under the filters. Redrawn on its own while typing, so the search box keeps focus.
  function fillRecentList(box, all, year, lastMonth) {
    const rm = S.recentMonth || 0, rc = S.recentCat || '';
    const words = searchWords();
    const pref = rm ? year + '-' + String(rm).padStart(2, '0') : '';
    let items = all.filter((e) => (!pref || e.date.startsWith(pref)) && (!rc || e.cat === rc) && (!words.length || matchesSearch(e, words)));
    const limited = !rm && !rc && !words.length && items.length > 80;
    if (limited) items = items.slice(0, 80);
    if (!items.length) {
      if (!words.length) { box.replaceChildren(h('div', { class: 'empty' }, all.length ? t('noMatch') : t('noEntries'))); return; }
      box.replaceChildren(h('div', { class: 'empty' }, h('p', { style: 'margin:0' }, t('noSearchMatch', { q: S.recentQuery.trim() })),
        rm || rc ? h('button', { type: 'button', class: 'btn secondary', style: 'margin-top:12px', onclick: () => { S.recentMonth = 0; S.recentCat = ''; S.recentShown = PAGE; render(); } }, t('searchAllYears')) : null));
      return;
    }
    const out = [];
    if (rm || rc || words.length) {
      const sum = items.reduce((s, e) => s + e.amount, 0);
      out.push(h('div', { class: 'summary' }, h('span', null, t(items.length === 1 ? 'count1' : 'countN', { n: items.length })), h('b', null, money(sum))));
    }
    // Cut after S.recentShown entries, but finish the day so its total is right.
    const count = items.length;
    let cut = Math.min(count, S.recentShown);
    while (cut < count && items[cut].date === items[cut - 1].date) cut++;
    items = items.slice(0, cut);
    const byDay = [];
    items.forEach((e) => { const last = byDay[byDay.length - 1]; if (last && last.date === e.date) last.items.push(e); else byDay.push({ date: e.date, items: [e] }); });
    const kind = S.recentKind;
    const open = (e) => { if (document.activeElement && document.activeElement.id === 'recent-search') document.activeElement.blur(); openEdit(e, kind); };
    // Expenses are coloured by group; income and deposits have one colour each (sources have no groups).
    const toneOf = (e) => (kind === 'income' ? ['var(--accent-soft)', 'var(--accent-text)'] : kind === 'invest' ? ['var(--t-invest-bg)', 'var(--t-invest)'] : TONE[groupOf(e.cat)] || TONE['Други']);
    byDay.forEach((d) => {
      const total = d.items.reduce((s, e) => s + e.amount, 0);
      out.push(h('section', { style: 'display:flex;flex-direction:column;gap:6px' },
        h('div', { class: 'day-head' }, h('span', null, dayLabel(d.date)), h('span', null, money(total))),
        h('ul', { class: 'list' }, d.items.map((e) => {
          const tone = toneOf(e);
          const parts = [e.car ? marked(e.car, words) : null, e.oneOff ? t('oneOffLower') : '', e.note ? marked(e.note, words) : null, e.pending ? t('waitingConn') : ''].filter((p) => p && p.length);
          const sub = parts.length ? parts.flatMap((p, i) => (i ? [' · '].concat(p) : [].concat(p))) : [t('noNote')];
          return h('li', null, h('button', { type: 'button', class: 'item', disabled: e.pending || null, onclick: e.pending ? null : () => open(e) },
            h('span', { class: 'badge', 'aria-hidden': 'true', style: 'background:' + tone[0] + ';color:' + tone[1] }, (e.cat || '?').charAt(0).toUpperCase()),
            h('span', { class: 'mid' }, h('span', { class: 'cat' }, e.cat), h('span', { class: 'sub' }, sub)),
            kind === 'income' ? h('span', { class: 'amt plus' }, '+' + money(e.amount)) : h('span', { class: 'amt' }, money(e.amount))));
        }))));
    });
    if (count > cut) {
      out.push(h('button', { type: 'button', class: 'btn secondary', onclick: () => { S.recentShown = cut + PAGE; fillRecentList(box, all, year, lastMonth); } }, t('showMore', { n: Math.min(PAGE, count - cut), left: count - cut })));
    }
    if (limited) out.push(h('button', { type: 'button', class: 'btn secondary', onclick: () => { S.recentMonth = lastMonth; S.recentShown = PAGE; render(); } }, t('olderPick')));
    box.replaceChildren(...out);
  }

  function openEdit(e, kind) {
    S.editing = Object.assign({}, e); S.editingOrig = Object.assign({}, e); S.editingKind = kind; S.confirmDelete = false;
    renderEdit();
  }
  function renderEdit() {
    if (S.editingKind !== 'expense') { renderEditOther(); return; }
    const e = S.editing, orig = S.editingOrig;
    // Active categories and cars, plus the entry's own even if retired: opening and saving never changes them.
    const catNames = activeCats().map((c) => c.name);
    if (orig.cat && !catNames.includes(orig.cat)) catNames.push(orig.cat);
    const carNames = S.lists.cars.slice();
    if (orig.car && !carNames.includes(orig.car)) carNames.push(orig.car);
    const catSel = h('select', { class: 'input', 'aria-label': t('category'), onchange: (ev) => { e.cat = ev.target.value; if (!isCarCat(e.cat)) e.car = ''; renderEdit(); } },
      catNames.map((n) => h('option', { value: n, selected: n === e.cat ? 'selected' : null }, n)));
    const body = [
      h('div', { class: 'grab' }),
      h('h2', { text: t('editEntry') }),
      h('div', { class: 'grid2' },
        h('label', { class: 'field' }, t('amountEur'), h('input', { class: 'input', type: 'text', inputmode: 'decimal', value: Number(e.amount).toFixed(2).replace('.', dec()), oninput: (ev) => { e.amount = parseAmount(ev.target.value); } })),
        h('label', { class: 'field' }, t('date'), h('input', { class: 'input', type: 'date', value: e.date, max: todayIso(), onchange: (ev) => { e.date = ev.target.value || e.date; }, onclick: (ev) => openPicker(ev.target) }))),
      h('label', { class: 'field' }, t('category'), catSel),
    ];
    if (isCarCat(e.cat)) {
      body.push(h('label', { class: 'field' }, t('car'), h('select', { class: 'input', onchange: (ev) => { e.car = ev.target.value; } },
        h('option', { value: '' }, '—'), carNames.map((c) => h('option', { value: c, selected: c === e.car ? 'selected' : null }, c)))));
    }
    body.push(
      h('label', { class: 'setting', style: 'padding:4px 0;border:0' }, h('span', { class: 'mid' }, h('span', { class: 't' }, t('oneOff'))),
        h('input', { type: 'checkbox', checked: e.oneOff, onchange: (ev) => { e.oneOff = ev.target.checked; } })),
      h('label', { class: 'field' }, t('note'), h('input', { class: 'input', type: 'text', value: e.note, maxlength: '120', oninput: (ev) => { e.note = ev.target.value; } })),
      h('button', { type: 'button', class: 'btn', onclick: () => saveEdit() }, t('saveChanges')),
      h('div', { class: 'grid2' },
        h('button', { type: 'button', class: 'btn secondary', onclick: closeSheet }, t('cancel')),
        h('button', { type: 'button', class: 'btn danger', onclick: deleteEdit }, S.confirmDelete ? t('sure') : t('del'))));
    openSheet(body);
  }
  // Income or a deposit: amount, date, source (or type) and note. The kind itself can't be changed.
  function renderEditOther() {
    const e = S.editing, orig = S.editingOrig, kind = S.editingKind;
    // Every name Категории lists for this kind, plus the entry's own if it's no longer there: saving never changes it.
    const names = kindNames(kind).slice();
    if (orig.cat && !names.includes(orig.cat)) names.push(orig.cat);
    openSheet([
      h('div', { class: 'grab' }),
      h('h2', { text: t('editEntry') }),
      h('div', { class: 'grid2' },
        h('label', { class: 'field' }, t('amountEur'), h('input', { class: 'input', type: 'text', inputmode: 'decimal', value: Number(e.amount).toFixed(2).replace('.', dec()), oninput: (ev) => { e.amount = parseAmount(ev.target.value); } })),
        h('label', { class: 'field' }, t('date'), h('input', { class: 'input', type: 'date', value: e.date, max: todayIso(), onchange: (ev) => { e.date = ev.target.value || e.date; }, onclick: (ev) => openPicker(ev.target) }))),
      h('label', { class: 'field' }, t(KIND_TEXT[kind].picker), h('select', { class: 'input', onchange: (ev) => { e.cat = ev.target.value; } },
        names.map((n) => h('option', { value: n, selected: n === e.cat ? 'selected' : null }, n)))),
      h('label', { class: 'field' }, t('note'), h('input', { class: 'input', type: 'text', value: e.note, maxlength: '120', oninput: (ev) => { e.note = ev.target.value; } })),
      h('button', { type: 'button', class: 'btn', onclick: () => saveEdit() }, t('saveChanges')),
      h('div', { class: 'grid2' },
        h('button', { type: 'button', class: 'btn secondary', onclick: closeSheet }, t('cancel')),
        h('button', { type: 'button', class: 'btn danger', onclick: deleteEdit }, S.confirmDelete ? t('sure') : t('del'))),
    ]);
  }
  // olderOk: the date was moved to an earlier year and the question answered.
  async function saveEdit(olderOk) {
    const e = S.editing;
    if (!(e.amount > 0)) { toast(t('enterAmount')); return; }
    e.date = clampDate(e.date || S.editingOrig.date); // no dates after today (a typed date can pass the picker's limit)
    if (olderOk !== true && e.date !== S.editingOrig.date && yearOfIso(e.date) < thisYear()) {
      // The question takes the sheet's place for a moment; Cancel goes back to the form as it was.
      const edit = S.editing, orig = S.editingOrig, kind = S.editingKind;
      const back = () => { S.editing = edit; S.editingOrig = orig; S.editingKind = kind; renderEdit(); };
      askOlderYear(e.date, () => { back(); saveEdit(true); }, back);
      return;
    }
    queueChange('update', S.editingKind === 'expense'
      ? { date: e.date, amount: e.amount, cat: e.cat, car: e.car || '', oneOff: !!e.oneOff, note: e.note || '' }
      : { date: e.date, amount: e.amount, cat: e.cat, note: e.note || '' });
    closeSheet(); toast(t('changed'));
  }
  function deleteEdit() {
    if (!S.confirmDelete) { S.confirmDelete = true; renderEdit(); return; }
    queueChange('remove');
    closeSheet(); toast(t('deleted'));
  }
  // An edit or delete on Последни: shown at once, and sent behind in the queue after anything already waiting.
  function queueChange(op, entry) {
    const kind = S.editingKind, list = listOf(kind);
    const q = { id: uid(), op, kind, orig: Object.assign({}, S.editingOrig) };
    if (entry) q.entry = entry;
    delete q.orig.pending;
    S.queue.push(q); saveQueue();
    S[list] = changeLocally(S[list], q); store.set(K('cache.' + list), S[list]);
    staleReport(); render();
    flush();
  }

  /* ----- Отчет: Месец | Година ----- */
  // Calculated on the phone from the entries (Записи, Приходи, Инвестиции, waiting ones included) and the groups in
  // Категории (docs/specs/report-from-entries.md). When online, Отчет reads the sheet again and compares the
  // sheet's Баланс with the app's own numbers. Every year is in the one file (docs/specs/one-file-all-years.md).
  // The counting itself is in report-calc.js, shared with the email report's Apps Script.
  const { UNKNOWN, calcYear, sourceTotals } = ReportCalc;
  // The entries as the phone has them, every year: the sheet's plus the ones still waiting to be sent.
  function phoneData() {
    const q = (k) => queuedAdds(k).map((x) => x.entry);
    return { entries: S.entries.concat(q('expense')), income: S.income.concat(q('income')), invest: S.invest.concat(q('invest')) };
  }
  // The first month and figure where the sheet's Баланс differs from the same entries counted by the app.
  // Баланс shows the year in its cell B1, whichever the author picked there.
  function selfCheck(d) {
    const year = d.balance.year;
    const mine = calcYear(d, d.lists.cats, 0, year);
    for (let i = 0; i < 12; i++) {
      for (const k of ['income', 'spend', 'oneOff', 'invested']) {
        const there = d.balance.months[i][k], here = mine[i][k];
        if (Math.abs(there - here) > 0.01) return { year, month: i + 1, there, here };
      }
    }
    return null;
  }
  // Something changed (an entry sent, another sheet, signed in): read again next time Отчет shows.
  // Each change counts up, so a read that started before it isn't taken as fresh (it may lack an entry just sent).
  let reportGen = 0;
  function staleReport() { S.balFresh = false; S.reportError = null; S.reportBlocked = null; reportGen++; }
  // The calendar year: which month is running, which are finished.
  function reportYear() {
    const y = thisYear(), cm = new Date().getMonth() + 1;
    return { y, lastMonth: cm, finished: cm - 1, running: cm };
  }

  let reportLoading = null;
  function loadReport() {
    if (reportLoading) return reportLoading;
    if (!demo && !navigator.onLine) { S.reportBlocked = 'offline'; return null; }
    if (!demo && !backend.ready) { S.reportBlocked = 'noaccess'; return null; }
    const gen = reportGen;
    reportLoading = (async () => {
      S.reportError = null;
      let data;
      try { data = await backend.loadAll({ balance: true }); } catch (e) {
        if (gen !== reportGen) return; // something changed meanwhile: the next showing reads again
        if (e && e.code === 'offline') S.reportBlocked = 'offline';
        else if (e && e.code === 'no-access') S.reportBlocked = 'noaccess';
        else S.reportError = (e && e.message) || t('somethingWrong');
        renderSync();
        return;
      }
      if (gen !== reportGen) return;
      if (data.oldLayout) { markLayout(false); return; }
      markLayout(true);
      keepSheet(data);
      S.balFresh = true; S.reportBlocked = null;
    })().finally(() => { reportLoading = null; renderSubtitle(); if (S.view === 'month') renderMain(); });
    return reportLoading;
  }
  // After a failure, wait for the person (or reconnecting) instead of asking the script again at once.
  const retry = () => h('button', { type: 'button', class: 'btn secondary', style: 'width:auto;padding:0 14px', onclick: () => { staleReport(); renderMain(); } }, t('tryAgain'));
  const note = (text) => h('div', { class: 'notice', role: 'note' }, h('div', { class: 'd' }, text));
  // 1 240 €, or with cents when whole euros would hide the difference.
  const checkMoney = (a, b) => (Math.round(a) === Math.round(b) ? money(a) : money0(a));

  function viewMonth() {
    const wrap = h('div', { class: 'scroll' });
    const ry = reportYear();
    if (S.month > ry.lastMonth) S.month = ry.lastMonth;
    const sw = (v, label) => h('button', { type: 'button', 'aria-pressed': String(S.report === v), onclick: () => { S.report = v; renderMain(); } }, label);
    wrap.append(h('div', { class: 'seg two', role: 'group', 'aria-label': t('reportKind') }, sw('month', t('monthSide')), sw('year', t('yearSide'))));
    if (S.report === 'month') {
      const sel = h('select', { class: 'input', 'aria-label': t('month'), onchange: (ev) => { S.month = Number(ev.target.value); if (S.reportError) staleReport(); renderMain(); } },
        Array.from({ length: ry.lastMonth }, (_, i) => i + 1).map((m) => h('option', { value: String(m), selected: S.month === m ? 'selected' : null }, cap(MONTHS[m - 1]))));
      wrap.append(h('div', { class: 'month-pick' }, sel, h('span', { class: 'small muted' }, S.month === ry.running ? t('toDate') : t('wholeMonth'))));
    }
    if (!S.balFresh && !S.reportError && !S.reportBlocked) loadReport();
    // Nothing read from the sheet yet: there are no categories to group by.
    if (!S.lists) {
      const msg = S.reportError || (S.reportBlocked === 'offline' ? t(S.report === 'year' ? 'yearNeedsNet' : 'monthNeedsNet')
        : S.reportBlocked === 'noaccess' ? t('badKey') : t('loading'));
      wrap.append(h('div', { class: 'empty' }, msg));
      if (S.reportError || S.reportBlocked) wrap.append(retry());
      return wrap;
    }
    // A failed read: the phone's numbers still show; say so, with Try again (reading again waits for the person).
    if (S.reportError) wrap.append(h('div', { class: 'notice', role: 'alert' }, h('div', { class: 'd' }, S.reportError), retry()));
    const data = phoneData();
    const months = calcYear(data, S.lists.cats, ry.finished, ry.y);
    let unknown;
    if (S.report === 'year') {
      viewYear(wrap, months, ry, data);
      unknown = months.slice(0, ry.lastMonth).reduce((a, m) => a + m.unknown, 0);
    } else {
      viewMonthStatement(wrap, months[S.month - 1]);
      unknown = months[S.month - 1].unknown;
    }
    if (unknown) wrap.append(note(t(unknown === 1 ? 'unknown1' : 'unknownN', { n: unknown })));
    if (S.check) wrap.append(note(t('balanceDiffers', { month: MONTHS[S.check.month - 1] + (S.check.year !== ry.y ? ' ' + S.check.year : ''), there: checkMoney(S.check.there, S.check.here), here: checkMoney(S.check.here, S.check.there) })));
    wrap.append(h('p', { class: 'tiny muted', style: 'margin:0 4px' }, t('fromEntries')));
    return wrap;
  }

  function viewMonthStatement(wrap, d) {
    // Month statement: income, minus spending (regular / one-off), what's left.
    const line = (label, v, cls, extra) => h('div', { class: 'st-row' + (extra ? ' ' + extra : '') }, h('span', null, label), h('span', { class: cls || '' }, v));
    const keptPct = d.income > 0 ? Math.round(d.left / d.income * 100) : null;
    const foot = [keptPct != null ? t('keptPct', { p: keptPct }) : '', d.invested ? t('investedN', { sum: money0(d.invested) }) : ''].filter(Boolean).join(' · ');
    wrap.append(h('section', { class: 'card statement', 'aria-label': t('statement') },
      line(t('incomeL'), '+' + money0(d.income), 'pos'),
      line(t('spendL'), '−' + money0(d.spend).replace('−', ''), 'neg'),
      line(t('regular'), money0(d.regular), '', 'sub'),
      line(t('oneOffs'), money0(d.oneOff), d.oneOff ? 'warn' : '', 'sub'),
      h('div', { class: 'st-rule' }),
      h('div', { class: 'st-row total' }, h('span', null, t('left')), h('span', { class: d.left < 0 ? 'neg' : 'pos' }, money0(d.left))),
      foot ? h('div', { class: 'small muted' }, foot) : null));
    const groups = d.groups.slice().sort((a, b) => b.amount - a.amount);
    const name = (g) => (g.name === UNKNOWN ? t('unknownGroup') : I.group(g.name));
    wrap.append(barCard(t('byGroup'), groups, name, { overColour: true }));
    // Приходи по източници (docs/specs/income-report.md): largest first; at 0 the higher average first. No "over" colour.
    if (d.sources.length) {
      const sources = d.sources.slice().sort((a, b) => b.amount - a.amount || (b.avg || 0) - (a.avg || 0));
      wrap.append(barCard(t('byIncomeSource'), sources, (x) => x.name || t('noSource'), { overColour: false }));
    }
  }

  // A card of bars with their average marks: Разходи по групи, Приходи по източници.
  function barCard(title, rows, name, { overColour }) {
    const max = Math.max(1, ...rows.map((g) => Math.max(g.amount, g.avg || 0)));
    return h('section', { class: 'card', 'aria-label': title },
      h('div', { style: 'display:flex;justify-content:space-between;align-items:baseline' }, h('h2', { text: title }),
        rows.some((g) => g.avg != null) ? h('span', { class: 'tiny muted', style: 'display:flex;align-items:center;gap:6px' }, h('span', { 'aria-hidden': 'true', style: 'width:2px;height:12px;background:var(--ink)' }), t('avgMonth')) : null),
      rows.map((g) => h('div', { class: 'bar-row' },
        h('div', { class: 'bar-top' }, h('span', { style: 'font-weight:500' }, name(g)),
          h('span', null, h('b', { style: 'font-weight:600' }, money0(g.amount)), g.avg != null ? h('span', { class: 'muted' }, ' / ' + money0(g.avg)) : null)),
        h('div', { class: 'bar', role: 'img', 'aria-label': name(g) + ': ' + money0(g.amount) + (g.avg != null ? ', ' + t('avg') + ' ' + money0(g.avg) : '') },
          h('div', { class: 'fill' + (overColour && g.avg != null && g.amount > g.avg ? ' over' : ''), style: 'width:' + Math.max(g.amount > 0 ? 1.5 : 0, g.amount / max * 100).toFixed(1) + '%' }),
          g.avg != null ? h('div', { class: 'mark', style: 'left:' + Math.min(99.5, g.avg / max * 100).toFixed(1) + '%' }) : null))));
  }

  // Година: a bar per month (regular, one-off on top), the average of finished months, last year's month as a mark.
  // Last year comes from the same file; with no entries in it there are no marks. The Разходи | Приходи switch shows
  // income the same way, as one plain bar per month, with the totals per source (docs/specs/income-report.md).
  function viewYear(wrap, months, ry, data) {
    const hasLast = [data.entries, data.income, data.invest].some((xs) => xs.some((e) => yearOfIso(e.date) === ry.y - 1));
    const prev = hasLast ? calcYear(data, S.lists.cats, 12, ry.y - 1) : null;
    const income = S.yearChart === 'income';
    const val = (x) => (income ? x.income : x.spend);
    const sum = (arr, n) => arr.slice(0, n).reduce((a, x) => a + val(x), 0);
    const total = sum(months, ry.lastMonth);
    const avg = ry.finished ? sum(months, ry.finished) / ry.finished : null;
    const max = Math.max(1, ...months.slice(0, ry.lastMonth).map(val), ...(prev ? prev.map(val) : []), avg || 0) * 1.05;
    const pct = (v) => (v / max * 100).toFixed(1);
    // More spending is red, more income is green.
    const change = (a, b) => {
      const p = b > 0 ? Math.round((a - b) / b * 100) : null;
      return p == null ? null : h('span', null, ' · ', h('span', { class: (income ? p < 0 : p > 0) ? 'neg' : p ? 'pos' : '' }, (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%'));
    };
    const side = (v, label) => h('button', { type: 'button', 'aria-pressed': String(S.yearChart === v), onclick: () => { S.yearChart = v; renderMain(); } }, label);
    const kind = h('div', { class: 'seg two', role: 'group', 'aria-label': t('yearChartKind') }, side('spend', t('spendL')), side('income', t('incomeL')));
    const head = h('div', { class: 'y-head' }, h('h2', { text: t(income ? 'incomeYear' : 'spendYear', { year: ry.y }) }),
      ry.running && ry.y === new Date().getFullYear() ? h('span', { class: 'small muted' }, t('upTo', { date: shortDate(todayIso()) })) : null);
    let compare = null;
    if (prev && ry.finished) {
      const b = sum(prev, ry.finished);
      compare = h('div', { class: 'small muted y-compare' }, t('lastYearSame', { sum: money0(b) }), change(sum(months, ry.finished), b));
    }
    const cols = [];
    for (let m = 1; m <= 12; m++) {
      const x = months[m - 1], pv = prev ? val(prev[m - 1]) : null;
      const bar = h('div', { class: 'y-bar' });
      if (m <= ry.lastMonth) {
        const one = income ? 0 : Math.min(Math.max(0, x.oneOff), x.spend);
        bar.append(h('div', { class: 'y-stack' + (m === ry.running ? ' running' : ''), style: 'height:' + pct(val(x)) + '%' },
          one > 0 ? h('div', { class: 'y-one', style: 'height:' + (one / (x.spend || 1) * 100).toFixed(1) + '%' }) : null,
          h('div', { class: 'y-reg' })));
      }
      if (pv != null) bar.append(h('div', { class: 'y-mark', style: 'bottom:' + pct(pv) + '%' }));
      const initial = h('span', { class: 'y-ini', 'aria-hidden': 'true' }, MONTHS_SHORT[m - 1].charAt(0).toUpperCase());
      if (m <= ry.lastMonth) {
        const label = (income ? t('yearIncomeBar', { month: cap(MONTHS[m - 1]), sum: money0(x.income) })
          : t('yearBar', { month: cap(MONTHS[m - 1]), sum: money0(x.spend), oneOff: money0(x.oneOff) }))
          + (pv != null ? ', ' + t('yearBarPrev', { year: ry.y - 1, sum: money0(pv) }) : '');
        cols.push(h('button', { type: 'button', class: 'y-col', 'aria-label': label, onclick: () => { S.report = 'month'; S.month = m; renderMain(); window.scrollTo(0, 0); } }, bar, initial));
      } else {
        cols.push(h('div', { class: 'y-col', 'aria-hidden': 'true' }, bar, initial));
      }
    }
    const plot = h('div', { class: 'y-plot' }, cols);
    // The plot is 150px of bars above 20px of month initials (styles.css .y-plot).
    if (avg != null) plot.append(h('div', { class: 'y-avg', style: 'bottom:' + (20 + avg / max * 150).toFixed(1) + 'px' },
      h('span', null, t('avgShort', { sum: money0(avg) }))));
    const sw = (cls, label) => h('span', null, h('i', { class: cls, 'aria-hidden': 'true' }), label);
    const legend = h('div', { class: 'y-legend tiny muted' },
      income ? sw('k-reg', t('incomeLegend')) : [sw('k-reg', t('regular')), sw('k-one', t('oneOffs'))],
      prev ? sw('k-mark', String(ry.y - 1)) : null, avg != null ? sw('k-avg', t('avgFinished')) : null);
    wrap.append(h('section', { class: 'card year', 'aria-label': t(income ? 'yearIncomeSummary' : 'yearSummary') }, kind, head,
      h('div', { class: 'y-total' }, money0(total)), compare, plot, legend, income ? bySource(ry, data, !!(prev && ry.finished), change) : null));
  }

  // По източници: each source's total this year, and with last year its same finished months and the change.
  function bySource(ry, data, withLastYear, change) {
    const now = sourceTotals(data.income, ry.y, ry.lastMonth);
    const same = withLastYear ? sourceTotals(data.income, ry.y, ry.finished) : new Map(); // this year's finished months
    const before = withLastYear ? sourceTotals(data.income, ry.y - 1, ry.finished) : new Map();
    const names = [...new Set([...now.keys(), ...before.keys()])].filter((s) => now.get(s) || before.get(s));
    if (!names.length) return null;
    names.sort((a, b) => (now.get(b) || 0) - (now.get(a) || 0) || (before.get(b) || 0) - (before.get(a) || 0));
    return h('div', { class: 'y-sources' }, h('h3', { text: t('bySourceYear') }),
      h('ul', { 'aria-label': t('bySourceYear') }, names.map((s) => h('li', null,
        h('div', { class: 'bar-top' }, h('span', { style: 'font-weight:500' }, s || t('noSource')), h('b', { style: 'font-weight:600' }, money0(now.get(s) || 0))),
        before.get(s) ? h('div', { class: 'small muted y-compare' }, t('sourcePrev', { year: ry.y - 1, sum: money0(before.get(s)) }), change(same.get(s) || 0, before.get(s))) : null))));
  }

  /* ----- Настройки ----- */
  function viewSettings() {
    const wrap = h('div', { class: 'scroll' });

    const langBtn = (l, label) => h('button', { type: 'button', 'aria-pressed': String(I.lang === l), lang: l,
      onclick: () => { if (I.lang !== l) { I.setLang(l); render(); } } }, label);
    const themeBtn = (v, label) => h('button', { type: 'button', 'aria-pressed': String(Theme.get() === v), onclick: () => { Theme.set(v); renderMain(); } }, label);
    wrap.append(h('section', { class: 'card' }, h('span', { class: 'label', text: t('theme') }),
      h('div', { class: 'seg', role: 'group', 'aria-label': t('theme') }, themeBtn('auto', t('themeAuto')), themeBtn('light', t('themeLight')), themeBtn('dark', t('themeDark'))),
      h('p', { class: 'tiny muted', style: 'margin:0' }, t('themeHint'))));
    wrap.append(h('section', { class: 'card' }, h('span', { class: 'label', text: t('language') }),
      h('div', { class: 'seg', role: 'group', 'aria-label': t('language') }, langBtn('bg', 'Български'), langBtn('en', 'English')),
      h('p', { class: 'tiny muted', style: 'margin:0' }, t('dataNote'))));

    // Връзка: the script the phone talks to. Connected: its file's name and Прекъсни връзката; otherwise (or when the
    // script refused the key) the link and key fields.
    const conn = h('section', { class: 'card', 'aria-label': t('connection') }, h('span', { class: 'label', text: t('connection') }));
    if (demo) {
      conn.append(h('div', { style: 'font-size:15px;font-weight:600' }, backend.sheetName),
        h('a', { class: 'btn secondary', href: './', style: 'display:flex;align-items:center;justify-content:center;text-decoration:none' }, t('exitDemo')));
    } else if (backend.ready) {
      conn.append(h('div', null, h('div', { style: 'font-size:15px;font-weight:600' }, t('connectedTo', { name: backend.sheetName })),
          h('div', { class: 'tiny muted' }, t('writesTo'))),
        h('button', { type: 'button', class: 'btn danger', onclick: disconnect }, t('disconnect')));
    } else {
      if (backend.noAccess) conn.append(h('p', { class: 'small', style: 'margin:0;color:var(--neg)' }, t('badKey')));
      conn.append(...connectFields());
      if (backend.hasSheet) conn.append(h('button', { type: 'button', class: 'btn danger', onclick: disconnect }, t('disconnect')));
    }
    wrap.append(conn);

    const toggle = (key, title, desc) => h('label', { class: 'setting' },
      h('span', { class: 'mid' }, h('span', { class: 't' }, title), h('span', { class: 'tiny muted' }, desc)),
      h('input', { type: 'checkbox', checked: S.settings[key], onchange: (e) => { S.settings[key] = e.target.checked; store.set(K('settings'), S.settings); if (key === 'modes' && !e.target.checked) S.mode = 'expense'; } }));
    wrap.append(h('section', { class: 'card', style: 'padding:4px 16px' },
      h('div', { class: 'setting' },
        h('span', { class: 'mid' }, h('span', { class: 't' }, t('categories')), h('span', { class: 'tiny muted' }, t('catsFrom', { n: activeCats().length }))),
        h('button', { type: 'button', class: 'btn secondary', style: 'width:auto;height:36px;padding:0 12px', onclick: async () => { await refresh(); if (backend.ready && navigator.onLine) toast(t('refreshed')); } }, t('refresh'))),
      toggle('quick', t('quickT'), t('quickD')),
      toggle('modes', t('modesT'), t('modesD')),
      haptics.supported ? toggle('haptics', t('hapticsT'), t('hapticsD')) : null));

    wrap.append(h('section', { class: 'card' }, h('span', { class: 'label', text: t('security') }),
      h('div', { class: 'row', style: 'flex-wrap:nowrap;align-items:flex-start' }, svg(ICON.lock, 18), h('span', { class: 'small', style: 'color:var(--ink-2)' }, t('secScript'))),
      h('div', { class: 'row', style: 'flex-wrap:nowrap;align-items:flex-start' }, svg(ICON.refresh, 18), h('span', { class: 'small', style: 'color:var(--ink-2)' }, t('secOffline')))));

    const standalone = window.matchMedia('(display-mode: standalone)').matches;
    if (!standalone) {
      wrap.append(h('section', { class: 'card' }, h('span', { class: 'label', text: t('install') }),
        S.installEvent
          ? h('button', { type: 'button', class: 'btn', onclick: async () => { S.installEvent.prompt(); await S.installEvent.userChoice; S.installEvent = null; renderMain(); } }, t('installBtn'))
          : h('p', { class: 'small', style: 'margin:0;color:var(--ink-2)' }, t('installHint'))));
    }
    // version.js; tools/bump.js raises it with every change to what the app serves.
    wrap.append(h('p', { class: 'tiny muted app-version', style: 'margin:0;text-align:center' }, t('appVersion', { n: window.APP_VERSION })));
    return wrap;
  }

  /* ---------- bottom sheet ---------- */
  function openSheet(children) {
    const sh = $('#sheet');
    sh.replaceChildren(...children); sh.hidden = false; $('#sheet-backdrop').hidden = false;
  }
  function closeSheet() { $('#sheet').hidden = true; $('#sheet-backdrop').hidden = true; S.editing = null; S.editingOrig = null; S.confirmDelete = false; }
  $('#sheet-backdrop').addEventListener('click', closeSheet);

  /* ---------- wiring ---------- */
  document.querySelectorAll('.tab').forEach((tb) => tb.addEventListener('click', () => {
    S.view = tb.dataset.view;
    if (S.view === 'month') staleReport();
    closeSheet(); render(); window.scrollTo(0, 0);
  }));
  window.addEventListener('online', () => { renderSync(); flush(); staleReport(); if (S.view === 'month') renderMain(); });
  window.addEventListener('offline', renderSync);
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.installEvent = e; if (S.view === 'settings') renderMain(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    checkKeptDate(); renderSync(); refresh({ quiet: true });
  });
  // Using the New screen keeps a chosen date (checked before the tap is handled).
  ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, () => { if (S.view === 'add') { checkKeptDate(); touch(); } }, true));
  /* ---------- tap feedback (a short vibration on every button) ---------- */
  // Android: the Vibration API. iPhone (iOS 18+) has no Vibration API, but Safari gives a light
  // tick when a switch-style checkbox is toggled, so a hidden one is clicked instead.
  const haptics = (() => {
    const vibrate = typeof navigator.vibrate === 'function';
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const touch = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    function iosTick() {
      const label = document.createElement('label'); label.setAttribute('aria-hidden', 'true'); label.style.display = 'none';
      const input = document.createElement('input'); input.type = 'checkbox'; input.setAttribute('switch', '');
      label.appendChild(input); document.head.appendChild(label);
      try { label.click(); } finally { label.remove(); }
    }
    return {
      supported: touch && (vibrate || ios),
      tap() {
        if (!S.settings.haptics) return;
        try { if (vibrate) navigator.vibrate(10); else if (ios) iosTick(); } catch (_) {}
      },
    };
  })();
  const TAPPABLE = 'button, [role="button"], a.btn, input[type="checkbox"], input[type="radio"]';
  document.addEventListener('click', (e) => {
    const el = e.target instanceof Element && e.target.closest(TAPPABLE);
    if (el && !el.disabled && !el.closest('head')) haptics.tap();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (S.view !== 'add' || !$('#sheet').hidden) return;
    const tag = (document.activeElement && document.activeElement.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (/^[0-9]$/.test(e.key)) pressKey(e.key);
    else if (e.key === ',' || e.key === '.') pressKey(',');
    else if (e.key === 'Backspace') pressKey('del');
    else if (e.key === 'Enter') { const b = $('#save'); if (b && !b.disabled) save(); }
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  render();
  if (backend.hasSheet) refresh();
})();
