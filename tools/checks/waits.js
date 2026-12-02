#!/usr/bin/env node
// Ratchet on fixed waits in the tests: the count may go down, never up.
//
// A fixed wait (page.waitForTimeout, a setTimeout promise) passes on a fast machine and fails on a
// slow one. New steps wait for a condition instead (await expect(...), expect.poll), and move the
// phone's clock with phone.laterBy(ms). When you remove fixed waits, lower BASELINE to the new
// count in the same pull request.
const fs = require('fs');
const path = require('path');

const BASELINE = 4;
const dir = path.join(__dirname, '..', '..', 'tests');
const pat = /waitForTimeout\(|new Promise\(\s*\(?\w*\)?\s*=>\s*setTimeout\(/g;
let n = 0;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.spec.js'))) {
  n += (fs.readFileSync(path.join(dir, f), 'utf8').match(pat) || []).length;
}
if (n > BASELINE) {
  console.error(`check waits: ${n} fixed waits in tests/*.spec.js, the limit is ${BASELINE}. Wait for a condition instead (tests/README.md, "Determinism").`);
  process.exit(1);
}
console.log(`check waits: ok (${n} of ${BASELINE})${n < BASELINE ? `; lower BASELINE to ${n}` : ''}`);
