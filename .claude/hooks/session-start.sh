#!/bin/bash
# Tells Claude what changed on master and what is open. Never blocks a session.
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}" || exit 0
if ! git fetch -q origin master 2>/dev/null; then
  echo "Could not reach GitHub, so this copy of the game may be out of date."
  exit 0
fi
echo "Current branch: $(git branch --show-current)"
echo "On master but not on this branch yet:"
new=$(git log --format='- %s (%an, %ar)' -20 HEAD..FETCH_HEAD)
echo "${new:-- nothing, this branch is up to date}"
echo "Latest ships to master:"
git log --format='- %s (%an, %ar)' -5 FETCH_HEAD
slug=$(git remote get-url origin | sed -E 's#\.git$##; s#.*[/:]([^/:]+/[^/]+)$#\1#')
echo "Open pull requests:"
if prs=$(gh api "repos/$slug/pulls?state=open&per_page=20" --jq '.[] | "- #\(.number) \(.title) (\(.user.login), branch \(.head.ref))"' 2>/dev/null); then
  echo "${prs:-- none}"
else
  echo "- could not check"
fi
echo "Open tasks, and who has them:"
node scripts/task.js list 2>/dev/null || echo "- could not check"
exit 0
