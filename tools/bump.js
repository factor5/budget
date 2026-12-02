#!/usr/bin/env node
// Raises the app version in sw.js by one, so installed phones replace their offline copy.
// Run once per pull request that changes anything the app serves (see CLAUDE.md, "Every app change").
const fs = require('fs');
const path = require('path');
const { VERSION_RE, version } = require('./sw-version');

const file = path.join(__dirname, '..', 'sw.js');
const src = fs.readFileSync(file, 'utf8');
const old = version(src);
fs.writeFileSync(file, src.replace(VERSION_RE, `const VERSION = 'razhodi-v${old + 1}';`));
console.log(`App version ${old} -> ${old + 1} (sw.js). Commit it with the change, or as "Bump app version to ${old + 1} (<why>)".`);
