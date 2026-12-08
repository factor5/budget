#!/usr/bin/env node
// Repository checks that need no browser. Exit 1 on failure, with one line per problem.
//
// 1. Texts: i18n.js has the same keys in bg and en, with the same {placeholders}, and every
//    literal t('key') / T('key') in app.js and backend.js exists (a missing key shows its name on screen).
// 2. Offline: every file index.html loads, and every file in sw.js SHELL, exists, and index.html's
//    files are all in SHELL (otherwise the installed app breaks without internet). version.js matches sw.js.
// 3. Tests: no test.only, and no test.skip / test.fixme (known bugs use test.fail(), see tests/README.md).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { shell, version, appVersion } = require('../sw-version');

const R = path.join(__dirname, '..', '..');
const read = (f) => fs.readFileSync(path.join(R, f), 'utf8');
const problems = [];
const bad = (msg) => problems.push(msg);

// 1. Texts
const src = read('i18n.js').replace('const D = {', 'const D = window.__D = {');
const sandbox = { window: {}, document: { documentElement: {} }, localStorage: { getItem: () => null } };
vm.runInNewContext(src, sandbox, { filename: 'i18n.js' });
const D = sandbox.window.__D;
if (!D || !D.bg || !D.en) bad('i18n.js: expected `const D = { bg: {...}, en: {...} }`');
else {
  const holes = (v) => JSON.stringify((typeof v === 'string' ? v.match(/\{\w+\}/g) || [] : []).sort());
  for (const [a, b] of [['bg', 'en'], ['en', 'bg']]) {
    for (const k of Object.keys(D[a])) if (!(k in D[b])) bad(`i18n.js: '${k}' is in ${a} but not in ${b}`);
  }
  for (const k of Object.keys(D.bg)) {
    if (k in D.en && holes(D.bg[k]) !== holes(D.en[k])) bad(`i18n.js: '${k}' has placeholders ${holes(D.bg[k])} in bg but ${holes(D.en[k])} in en`);
  }
  for (const f of ['app.js', 'backend.js']) {
    for (const m of read(f).matchAll(/\b[tT]\(\s*'([\w]+)'/g)) {
      if (!(m[1] in D.bg)) bad(`${f}: t('${m[1]}') has no text in i18n.js`);
    }
  }
}

// 2. Offline
const html = read('index.html');
const loaded = [...html.matchAll(/(?:src|href)="([^"#?:]+)(?:\?[^"]*)?"/g)].map((m) => m[1]).filter((f) => !f.startsWith('//'));
const list = shell(read('sw.js'));
for (const f of new Set([...loaded, ...list])) {
  if (f !== './' && !fs.existsSync(path.join(R, f))) bad(`missing file: ${f} (loaded by index.html or listed in sw.js SHELL)`);
}
for (const f of loaded) if (!list.includes(f)) bad(`sw.js: index.html loads ${f}, but it is not in SHELL, so the app breaks offline`);
// The version Settings shows is the one the offline copy is named after (tools/bump.js raises both).
if (appVersion(read('version.js')) !== version(read('sw.js'))) bad(`version.js says ${appVersion(read('version.js'))} but sw.js VERSION is ${version(read('sw.js'))}; use node tools/bump.js`);

// 3. Tests
for (const f of fs.readdirSync(path.join(R, 'tests')).filter((f) => f.endsWith('.spec.js'))) {
  read(`tests/${f}`).split('\n').forEach((line, i) => {
    if (/\b(test|describe)\.only\(/.test(line)) bad(`tests/${f}:${i + 1}: remove .only`);
    if (/\b(test|describe)\.(skip|fixme)\(/.test(line)) bad(`tests/${f}:${i + 1}: no skipped tests; a known bug uses test.fail() with a comment`);
  });
}

for (const p of problems) console.log('check repo: ' + p);
if (problems.length) process.exit(1);
console.log(`check repo: ok (${D ? Object.keys(D.bg).length : 0} texts in bg and en, ${list.length} offline files)`);
