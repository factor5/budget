#!/usr/bin/env node
// PreToolUse hook for Bash: enforce the git rules in CLAUDE.md before a command runs.
//
// Blocks (exit 2, reason on stderr, which Claude sees):
// - force pushes of any kind, remote branch deletions, and pushes to main,
// - commits made while on main,
// - merges and pulls that could create a merge commit (main is linear, PRs merge by rebase).
const { execFileSync } = require('child_process');

function block(why) {
  process.stderr.write(`Blocked by .claude/hooks/guard_bash.js: ${why} See CLAUDE.md, "Git and pull requests".\n`);
  process.exit(2);
}

// Split one shell command into words, honouring single and double quotes.
function words(s) {
  const out = []; let cur = ''; let q = null; let any = false;
  for (const ch of s) {
    if (q) { if (ch === q) q = null; else cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; any = true; continue; }
    if (/\s/.test(ch)) { if (cur || any) out.push(cur); cur = ''; any = false; continue; }
    cur += ch;
  }
  if (cur || any) out.push(cur);
  return out;
}

let input = '';
process.stdin.on('data', (d) => { input += d; });
process.stdin.on('end', () => {
  let cmd = '';
  try { cmd = (JSON.parse(input).tool_input || {}).command || ''; } catch (_) { process.exit(0); }
  let branch = '';
  try { branch = execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch (_) {}

  for (const part of cmd.split(/&&|\|\||;|\||\n/)) {
    let w = words(part);
    while (w.length && (/^\w+=/.test(w[0]) || ['sudo', 'env', 'command', 'time'].includes(w[0]))) w = w.slice(1);
    if (w.length < 2 || w[0] !== 'git') continue;
    let i = 1;
    while (i < w.length && w[i].startsWith('-')) i += (w[i] === '-C' || w[i] === '-c') ? 2 : 1; // git -C dir, git -c k=v
    if (i >= w.length) continue;
    const sub = w[i]; const args = w.slice(i + 1);
    if (sub === 'push') {
      if (args.some((a) => ['-f', '--force', '--force-if-includes', '--mirror', '--delete', '-d'].includes(a) || a.startsWith('--force-with-lease'))
          || args.some((a) => !a.startsWith('-') && (a.startsWith('+') || a.startsWith(':')))) {
        block('no force pushes or remote branch deletions; if a push is rejected, stop and ask the author.');
      }
      const refs = args.filter((a) => !a.startsWith('-')).slice(1);
      if (refs.some((r) => ['main', 'refs/heads/main'].includes(r.split(':').pop())) || (!refs.length && branch === 'main')) {
        block('never push to main; push a new branch and open a pull request.');
      }
    } else if (sub === 'commit' && branch === 'main') {
      block('do not commit on main; start a new branch from origin/main first (git switch -c <name> origin/main).');
    } else if (sub === 'merge' && !args.some((a) => ['--ff-only', '--abort', '--continue', '--quit'].includes(a))) {
      block('no merge commits; use git rebase origin/main, or git merge --ff-only.');
    } else if (sub === 'pull' && !args.some((a) => ['--ff-only', '--rebase', '-r'].includes(a))) {
      block('git pull may create a merge commit; use git pull --ff-only or git pull --rebase.');
    }
  }
  process.exit(0);
});
