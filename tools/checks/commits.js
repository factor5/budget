#!/usr/bin/env node
// Commit hygiene for a branch: linear history and the repository's subject style.
//
// Usage: node tools/checks/commits.js [BASE]   (BASE defaults to origin/main)
//
// Checks every commit in BASE..HEAD:
// - no merge commits (main is linear; PRs merge by rebase),
// - no fixup!/squash!/WIP commits left over,
// - the subject starts with a capital letter (Latin or Cyrillic) or a digit, or with docs:, tests: or ci:,
//   as in "Add Undo after saving", "Последни: drop the month arrows", "docs: search spec".
// Exit 1 on failure.
const path = require('path');
const { execFileSync } = require('child_process');

const R = path.join(__dirname, '..', '..');
const base = process.argv[2] || 'origin/main';
let out;
try {
  out = execFileSync('git', ['-C', R, 'log', '--format=%h%x00%p%x00%s', `${base}..HEAD`], { encoding: 'utf8' });
} catch (_) {
  console.error(`check commits: base ${base} not found; run: git fetch origin main`); process.exit(1);
}
const bad = [];
for (const line of out.split('\n').filter(Boolean)) {
  const [sha, parents, subj] = line.split('\0');
  if (parents.split(' ').length > 1) bad.push(`${sha} is a merge commit: rebase onto ${base} instead`);
  if (/^(fixup!|squash!|amend!|wip\b)/i.test(subj)) bad.push(`${sha} "${subj}": squash it before pushing`);
  else if (!/^(\p{Lu}|\d|(docs|tests|ci): \S)/u.test(subj)) bad.push(`${sha} "${subj}": start with a capital letter or docs:/tests:/ci:`);
}
for (const b of bad) console.log('check commits: ' + b);
if (bad.length) process.exit(1);
console.log(`check commits: ok (${out.split('\n').filter(Boolean).length} commit(s))`);
