#!/usr/bin/env node
// A branch that changes what the app serves must raise the app version (node tools/bump.js).
//
// Usage: node tools/checks/bump.js [BASE]      (BASE defaults to origin/main)
//
// Compares the working tree (committed, staged, unstaged and untracked files) with the merge base
// of BASE. Served files are sw.js, everything in its SHELL list, and icons/. If any changed,
// VERSION in sw.js must be higher than at the merge base. Exit 1 on failure.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { version, shell } = require('../sw-version');

const R = path.join(__dirname, '..', '..');
const git = (...a) => execFileSync('git', ['-C', R, ...a], { encoding: 'utf8' });
const base = process.argv[2] || 'origin/main';

let mb;
try { mb = git('merge-base', base, 'HEAD').trim(); } catch (_) {
  console.error(`check bump: base ${base} not found; run: git fetch origin main`); process.exit(1);
}
const changed = new Set([
  ...git('diff', '--name-only', mb).split('\n'),
  ...git('ls-files', '--others', '--exclude-standard').split('\n'),
].filter(Boolean));

const swNow = fs.readFileSync(path.join(R, 'sw.js'), 'utf8');
const swThen = git('show', `${mb}:sw.js`);
const servedList = new Set(['sw.js', ...shell(swNow), ...shell(swThen)].filter((f) => f !== './'));
const served = [...changed].filter((f) => servedList.has(f) || f.startsWith('icons/')).sort();

const old = version(swThen), now = version(swNow);
// sw.js changing only its VERSION is the bump itself, not a change that needs one
if (served.length && now <= old) {
  console.log(`check bump: these served files changed but the app version is still ${now}:`);
  for (const f of served) console.log('  ' + f);
  console.error('Run node tools/bump.js (once per pull request) and commit the result.');
  process.exit(1);
}
console.log(`check bump: ok (${served.length} served file(s) changed, version ${old} -> ${now})`);
