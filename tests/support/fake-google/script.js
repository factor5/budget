// The sheet's Apps Script web app (apps-script/web-app.js), deployed on one fake spreadsheet.
// It runs the real script code: only the Apps Script services around it are fakes here, shaped like Google's
// (SpreadsheetApp's tabs and ranges over Spreadsheet, Script Properties, the script cache and lock).

const crypto = require('crypto');

// The two Apps Script enums web-app.js uses, as Google's reference names them.
global.SpreadsheetApp = global.SpreadsheetApp || { Dimension: { ROWS: 'ROWS' }, CopyPasteType: { PASTE_FORMAT: 'PASTE_FORMAT' } };
const { WebApp } = require('../../../apps-script/web-app');

const EPOCH = Date.UTC(1899, 11, 30);
const isEmpty = (v) => v === undefined || v === null || v === '';
const sha256 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

// A tab as Apps Script's Sheet shows it. Like the real one, getValues() gives '' for empty cells and a Date for a
// cell shown as a date; row and column numbers start at 1.
class SheetTab {
  constructor(spreadsheet, tab) { this.s = spreadsheet; this.tab = tab; }
  getLastRow() { return this.tab.usedRows; }
  getRange(r, c, nr = 1, nc = 1) { return new Range(this, r, c, nr, nc); }
  deleteRow(r) { this.tab.spliceRows(r - 1, 1); }
}
class Range {
  constructor(sheet, r, c, nr, nc) { Object.assign(this, { sheet, tab: sheet.tab, r, c, nr, nc }); }
  each(f) { for (let i = 0; i < this.nr; i++) for (let j = 0; j < this.nc; j++) f(this.r - 1 + i, this.c - 1 + j, i, j); }
  getValues() {
    const out = Array.from({ length: this.nr }, () => new Array(this.nc));
    this.each((r, c, i, j) => {
      const v = this.tab.get(r, c), f = this.tab.getFormat(r, c);
      out[i][j] = isEmpty(v) ? '' : typeof v === 'number' && f && f.type === 'DATE' ? new Date(EPOCH + v * 864e5) : v;
    });
    return out;
  }
  setValues(values) { this.each((r, c, i, j) => this.tab.set(r, c, values[i][j])); return this; }
  setNumberFormat(pattern) { this.each((r, c) => this.tab.setFormat(r, c, { type: /y/.test(pattern) ? 'DATE' : 'NUMBER', pattern })); return this; }
  // Shifts these columns' cells (values and formats) down from this row; the other columns stay.
  insertCells(dim) {
    if (dim !== 'ROWS') throw new Error('fake: only ROWS');
    const last = Math.max(this.tab.usedRows, this.tab.formats.length);
    for (let c = this.c - 1; c < this.c - 1 + this.nc; c++) {
      for (let r = last - 1; r >= this.r - 1; r--) { this.tab.set(r + this.nr, c, this.tab.get(r, c)); this.tab.setFormat(r + this.nr, c, this.tab.getFormat(r, c)); }
      for (let r = this.r - 1; r < this.r - 1 + this.nr; r++) { this.tab.set(r, c, undefined); this.tab.setFormat(r, c, undefined); }
    }
    return this;
  }
  // Only number formats are modelled (not colours, checkboxes or dropdowns).
  copyTo(dest, type, transposed) {
    if (type !== 'PASTE_FORMAT' || transposed) throw new Error('fake: only PASTE_FORMAT');
    const copied = [];
    this.each((r, c, i, j) => copied.push([i, j, this.tab.getFormat(r, c)]));
    copied.forEach(([i, j, f]) => dest.tab.setFormat(dest.r - 1 + i, dest.c - 1 + j, f));
  }
}

// The spreadsheet as SpreadsheetApp.getActiveSpreadsheet() gives it to the script.
function book(spreadsheet) {
  return {
    getName: () => spreadsheet.title,
    getSheetByName: (name) => {
      const tab = spreadsheet.tabs.find((t) => t.title === name);
      if (!tab) return null;
      if (spreadsheet.beforeRead) spreadsheet.beforeRead(); // cells that work like formulas (tests/support/budget.js)
      return new SheetTab(spreadsheet, tab);
    },
  };
}

class FakeScript {
  constructor(spreadsheet, n) {
    this.file = spreadsheet;
    this.url = 'https://script.google.com/macros/s/AKfycbFake' + n + '/exec';
    const props = new Map(), cache = new Map();
    this.props = { getProperty: (k) => (props.has(k) ? props.get(k) : null), setProperty(k, v) { props.set(k, String(v)); return this; }, deleteProperty(k) { props.delete(k); return this; }, getProperties: () => Object.fromEntries(props) };
    this.cache = { get: (k) => (cache.has(k) ? cache.get(k) : null), put: (k, v) => { cache.set(k, v); } };
    this.keys = new Map(); // phone name → key, as the person copied it from Разходи → Нов телефон
  }

  /** Разходи → Нов телефон: a new key for this phone name. */
  addPhone(name) {
    const key = crypto.randomBytes(32).toString('hex');
    WebApp.addPhone(this.props, name, sha256(key));
    this.keys.set(name, key);
    return key;
  }

  /** Разходи → Премахни телефон: that phone's key stops working. */
  removePhone(name) {
    const p = WebApp.listPhones(this.props).find((x) => x.name === name);
    if (!p) throw new Error('No phone named ' + name);
    WebApp.removePhone(this.props, p.id);
  }

  /** The script's doPost with this body, on the phones' fixed day. */
  answer(body, today) {
    const lock = { waitLock() {}, releaseLock() {} }; // one call at a time here anyway
    return WebApp.handle({ book: book(this.file), props: this.props, cache: this.cache, lock, today, hash: sha256, isoOfDate: (d) => d.toISOString().slice(0, 10) }, body);
  }
}

module.exports = { FakeScript };
