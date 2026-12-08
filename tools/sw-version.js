// Shared by tools/bump.js and tools/checks: the app version and offline file list in sw.js.
const VERSION_RE = /const VERSION = 'razhodi-v(\d+)';/;
const SHELL_RE = /const SHELL = (\[[^\]]*\]);/;
// version.js holds the same number for the app to show in Settings.
const APP_VERSION_RE = /window\.APP_VERSION = (\d+);/;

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

function appVersion(src) {
  const m = APP_VERSION_RE.exec(src);
  if (!m) throw new Error('version.js: no line like window.APP_VERSION = N;');
  return Number(m[1]);
}

module.exports = { VERSION_RE, APP_VERSION_RE, version, appVersion, shell };
