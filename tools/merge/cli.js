#!/usr/bin/env node
// node tools/merge/cli.js <years.json> [decisions.json]
// years.json: { "today": "YYYY-MM-DD", "files": [{ "year": 2025, "tabs": { "Записи": [[...], ...], ... } }, ...] },
// the yearly files' cells read unformatted (see sheet.js readYear). Prints the report; writes merged.json next to
// years.json with the ranges and the note to write into a fresh copy of the template. Exit 2 when the author decides.
const fs = require('fs');
const path = require('path');
const { merge, describe, MergeStop } = require('./merge');
const { readYear, toSheet } = require('./sheet');

const [input, decisionsFile] = process.argv.slice(2);
if (!input) { console.error('usage: node tools/merge/cli.js <years.json> [decisions.json]'); process.exit(1); }
const { today, files } = JSON.parse(fs.readFileSync(input, 'utf8'));
const decisions = decisionsFile ? JSON.parse(fs.readFileSync(decisionsFile, 'utf8')) : {};
try {
  const years = files.map(readYear);
  const result = merge(years, { today, decisions });
  const current = Math.max(...years.map((f) => f.year));
  const out = path.join(path.dirname(input), 'merged.json');
  fs.writeFileSync(out, JSON.stringify({ ...toSheet(result, { year: current }), report: result.report }, null, 1));
  console.log(describe(result));
  console.log(`\nWrote ${out}`);
} catch (e) {
  if (!(e instanceof MergeStop)) throw e;
  console.error(e.message);
  process.exit(2);
}
