// A fake Google for one test: spreadsheets in Drive, each with the sheet's Apps Script web app deployed on it.
// Every phone (browser context) in the test talks to the same fake, like real phones talking to the same scripts.

const { Spreadsheet } = require('./spreadsheet');
const { FakeScript } = require('./script');

// Apps Script web apps that anyone may call answer every origin.
const CORS = { 'Access-Control-Allow-Origin': '*' };
const SCRIPT_URL = /^https:\/\/script\.google\.com\/macros\/s\/([^/]+)\/exec$/;

class FakeGoogle {
  constructor() {
    this.files = new Map(); // id → Spreadsheet
    this.scripts = new Map(); // url → FakeScript
    this.nextId = 1;
    this.requests = []; // every call to a script: { method, path: 'script <op>', op, phone }
    this.failures = []; // queued error messages the next calls answer with
    this.beforeWriteHooks = [];
  }

  /* ---------- what tests set up ---------- */

  /** A new, empty spreadsheet in My Drive. */
  createSpreadsheet(title) {
    const s = new Spreadsheet('sheet-' + this.nextId++, title);
    this.files.set(s.id, s);
    return s;
  }

  file(title) {
    const f = [...this.files.values()].find((x) => x.title === title);
    if (!f) throw new Error('No file named ' + title + ' in the fake Drive');
    return f;
  }

  /** The web app of the Apps Script in this file (a Budget or a Spreadsheet), deployed the first time it's asked for. */
  script(file) {
    const s = file.s || file;
    let script = [...this.scripts.values()].find((x) => x.file === s);
    if (!script) { script = new FakeScript(s, this.nextId++); this.scripts.set(script.url, script); }
    return script;
  }

  /** The next call to a script fails inside it (a Sheets error); the script answers with this message. */
  failNextRequest(message) { this.failures.push(message || 'fake failure'); }

  /** Every call fails like that until stopFailing(). */
  failAllRequests(message) { this.alwaysFail = message || 'fake failure'; }

  /** Reading one file's entries through its script (loadAll, loadEntries) fails like that; hello and writes still go
   *  through, so a phone can still connect to it. */
  failReadsOf(file, message) { (this.readFailures = this.readFailures || new Map()).set(file.s || file, message || 'fake failure'); }
  stopFailing() { this.alwaysFail = null; this.failures = []; this.readFailures = null; }

  /** Calls get no answer at all (Wi-Fi without internet, a script that hangs) until answerAgain(). */
  stopAnswering() { this.silent = true; this.unanswered = this.unanswered || []; }
  answerAgain() { this.silent = false; for (const r of this.unanswered || []) r.abort('timedout').catch(() => {}); this.unanswered = []; }

  /** The next write's answer is lost on the way back (it did reach the sheet): the phone gets no answer. */
  loseNextAnswer() { this.loseAnswer = true; }

  /** Runs fn just before the next write reaches the sheet: as if another phone was a moment faster. */
  beforeNextWrite(fn) { this.beforeWriteHooks.push(fn); }

  /** The calls to scripts, or those whose 'script <op>' contains filter. */
  apiCalls(filter) { return this.requests.filter((r) => !filter || r.path.includes(filter)); }

  /* ---------- wiring into a browser context ---------- */

  async attach(context, phone) {
    await context.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) => route.fulfill({ contentType: 'text/css', body: '' }));
    await context.route(/^https:\/\/script\.google\.com\//, (route) => this.handleScript(route, phone));
  }

  async handleScript(route, phone) {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 403, body: 'Apps Script answers no CORS preflight' });
    if (phone.offline) return route.abort('internetdisconnected');
    const script = SCRIPT_URL.test(req.url()) && this.scripts.get(req.url());
    if (!script) return route.fulfill({ status: 404, contentType: 'text/html', body: '<html>Sorry, unable to open the file at this time.</html>' });
    if (req.method() !== 'POST') return route.fulfill({ status: 405, contentType: 'text/html', body: '<html>Script function not found: doGet</html>' });
    if (!/^text\/plain/.test(req.headers()['content-type'] || '')) throw new Error('fake: the phone must send text/plain (no preflight)');
    const body = req.postData() || '';
    let op = '';
    try { op = JSON.parse(body).op || ''; } catch (e) { /* the script answers bad-request */ }
    this.requests.push({ method: 'POST', path: 'script ' + op, op, phone: phone.name });
    if (this.silent) { this.unanswered.push(route); return undefined; }
    const writes = ['append', 'update', 'remove'].includes(op);
    const failure = this.failures.shift() || this.alwaysFail || (/^load/.test(op) && this.readFailures && this.readFailures.get(script.file));
    let answer;
    if (failure) answer = { ok: false, code: 'error', message: failure };
    else {
      if (writes) { const hooks = this.beforeWriteHooks.splice(0); for (const fn of hooks) await fn(); }
      answer = script.answer(body, phone.today());
    }
    if (writes && this.loseAnswer) { this.loseAnswer = false; return route.abort('connectionreset'); }
    return route.fulfill({ status: 200, headers: Object.assign({ 'Content-Type': 'application/json' }, CORS), body: JSON.stringify(answer) });
  }
}

module.exports = { FakeGoogle };
