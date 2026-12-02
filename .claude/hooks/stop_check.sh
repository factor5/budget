#!/usr/bin/env bash
# Stop hook: a session does not finish while the fast checks fail on a branch with changes.
# The behaviour tests are left to tools/check.sh and CI, since they take a couple of minutes.
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0
input="$(cat)"
# second stop in a row: Claude already saw the failure once; let it end and report instead of looping
case "$input" in *'"stop_hook_active":true'*|*'"stop_hook_active": true'*) exit 0 ;; esac
# nothing changed against main and nothing uncommitted: nothing to check
if [ -z "$(git status --porcelain 2>/dev/null)" ] && [ -z "$(git log --oneline origin/main..HEAD 2>/dev/null)" ]; then exit 0; fi
if ! out="$(tools/check.sh fast 2>&1)"; then
  { echo 'tools/check.sh fast fails. Fix it before finishing, or tell the author why it cannot pass:'; echo "$out" | tail -25; } >&2
  exit 2
fi
exit 0
