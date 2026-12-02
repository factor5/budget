#!/usr/bin/env node
// PreToolUse hook for Edit/Write: files that are never edited by hand.
const path = require('path');
const PROTECTED = {
  'config.js': "it holds the author's real Google values (README step 3); ask the author if it must change",
  'package-lock.json': 'it is written by npm; change versions in package.json in their own PR and run npm install',
};
let input = '';
process.stdin.on('data', (d) => { input += d; });
process.stdin.on('end', () => {
  let p = '';
  try { const t = JSON.parse(input).tool_input || {}; p = t.file_path || t.notebook_path || ''; } catch (_) { process.exit(0); }
  if (!p) process.exit(0);
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const rel = path.relative(root, path.resolve(p)).split(path.sep).join('/');
  if (PROTECTED[rel]) {
    process.stderr.write(`Blocked by .claude/hooks/guard_edit.js: ${rel} is not edited by hand; ${PROTECTED[rel]}.\n`);
    process.exit(2);
  }
  process.exit(0);
});
