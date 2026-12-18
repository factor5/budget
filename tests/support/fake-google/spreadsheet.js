// An in-memory Google spreadsheet: tabs of cells with their number formats. The sheet's script reads and writes it
// through script.js; it knows nothing about budgets (tests/support/budget.js describes the budget layout).

const isEmpty = (v) => v === undefined || v === null || v === '';

class Tab {
  constructor(title, sheetId) { this.title = title; this.sheetId = sheetId; this.rows = []; this.formats = []; }
  get(r, c) { const row = this.rows[r]; return row ? row[c] : undefined; }
  set(r, c, v) { while (this.rows.length <= r) this.rows.push([]); this.rows[r][c] = v; }
  /** A cell's number format ({ type, pattern }), or undefined for none: what Sheets shows depends on it. */
  getFormat(r, c) { const row = this.formats[r]; return row ? row[c] : undefined; }
  setFormat(r, c, f) { while (this.formats.length <= r) this.formats.push([]); this.formats[r][c] = f; }
  /** Inserts or deletes whole rows of values and formats together, like a person doing it in Sheets. */
  spliceRows(start, deleteCount, ...rows) {
    while (this.formats.length < start) this.formats.push([]);
    this.rows.splice(start, deleteCount, ...rows);
    this.formats.splice(start, deleteCount, ...rows.map(() => []));
  }
  /** Number of rows up to the last one that has any value. */
  get usedRows() { for (let r = this.rows.length - 1; r >= 0; r--) if ((this.rows[r] || []).some((v) => !isEmpty(v))) return r + 1; return 0; }
}

class Spreadsheet {
  constructor(id, title) {
    this.id = id; this.title = title; this.tabs = []; this.nextSheetId = 100;
  }

  addTab(title) { const t = new Tab(title, this.nextSheetId++); this.tabs.push(t); return t; }
  tab(title) { const t = this.tabs.find((x) => x.title === title); if (!t) throw new Error('No tab ' + title + ' in ' + this.title); return t; }
}

module.exports = { Spreadsheet, Tab };
