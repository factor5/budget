// Shared by tools/bump.js and tools/checks: the app version and offline file list in sw.js.
const VERSION_RE = /const VERSION = 'razhodi-v(\d+)';/;
const SHELL_RE = /const SHELL = (\[[^\]]*\]);/;

function version(src) {
  const m = VERSION_RE.exec(src);
  if (!m) throw new Error("sw.js: no line like const VERSION = 'razhodi-vN';");
  return Number(m[1]);
}

function shell(src) {
  const m = SHELL_RE.exec(src);
  if (!m) throw new Error('sw.js: no line like const SHELL = [...];');
  return JSON.parse(m[1].replace(/'/g, '"'));
}

module.exports = { VERSION_RE, version, shell };
