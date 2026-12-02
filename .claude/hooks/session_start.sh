#!/usr/bin/env bash
# SessionStart hook: start every session from the same state. What it prints is added to Claude's context.
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0
# cloud sessions: make sure the pinned test stack is installed (a quick no-op when it already is)
if [ "${CLAUDE_CODE_REMOTE:-}" = true ]; then
  want="$(node -p "require('./package.json').devDependencies['@playwright/test']" 2>/dev/null)"
  have="$(node -p "require('@playwright/test/package.json').version" 2>/dev/null)"
  if [ -z "$have" ] || [ "$want" != "$have" ]; then
    npm ci --no-audit --no-fund >/dev/null 2>&1 || echo 'warning: npm ci failed; run it by hand before testing.'
  fi
fi
git fetch -q origin main 2>/dev/null || echo 'warning: git fetch origin main failed; origin/main may be stale.'
branch="$(git branch --show-current)"
echo "Repository state: branch '${branch:-detached}', $(git rev-list --count HEAD..origin/main 2>/dev/null || echo '?') commit(s) behind origin/main, $(git status --porcelain | wc -l) uncommitted file(s)."
echo 'Rules: CLAUDE.md. Each new task starts on a new branch from origin/main (skill /new-task). Verify with tools/check.sh.'
