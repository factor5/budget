#!/usr/bin/env bash
# The one way to verify a change. CI, the agent Stop hook and people all run this.
#   tools/check.sh          everything: fast checks, then every behaviour test
#   tools/check.sh fast     browser-free checks, the merge tool's and the Apps Script's tests only (seconds)
# BASE=<ref> compares the branch with another base (default origin/main).
set -euo pipefail
cd "$(dirname "$0")/.."
mode="${1:-all}"; base="${BASE:-origin/main}"
step() { printf '\n== %s\n' "$1"; }

step 'Repository checks (texts, offline list, tests)'; node tools/checks/repo.js
step 'No new fixed waits in tests';                   node tools/checks/waits.js
step 'Merge tool tests (tools/merge)';                node --test tools/merge/*.test.js
step 'Apps Script tests (apps-script)';                 node --test apps-script/*.test.js
if git rev-parse -q --verify "$base" >/dev/null; then
  step "Version bump against $base";                  node tools/checks/bump.js "$base"
  step "Commits since $base";                         node tools/checks/commits.js "$base"
else
  echo "warning: $base not found, skipping bump and commit checks (git fetch origin main)" >&2
fi
[ "$mode" = fast ] && exit 0

step 'Behaviour tests';                               npx playwright test
