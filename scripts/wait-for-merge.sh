#!/bin/bash
# Waits for a pull request to merge, for up to five minutes. Usage: bash scripts/wait-for-merge.sh NUMBER
slug=$(git remote get-url origin | sed -E 's#\.git$##; s#.*[/:]([^/:]+/[^/]+)$#\1#')
for try in $(seq "${TRIES:-30}"); do
  [ "$try" -gt 1 ] && sleep 10
  IFS='|' read -r merged state clean sha < <(gh api "repos/$slug/pulls/$1" --jq '"\(.merged)|\(.state)|\(.mergeable_state)|\(.head.sha)"' 2>/dev/null)
  [ "$merged" = true ] && echo "merged" && exit 0
  [ "$state" = closed ] && echo "closed" && exit 1
  [ "$clean" = dirty ] && echo "clash" && exit 1
  result=$(gh api "repos/$slug/commits/$sha/check-runs?check_name=boot-check" --jq '.check_runs[0].conclusion' 2>/dev/null)
  [ "$result" = failure ] && echo "check failed" && exit 1
done
echo "still waiting"
exit 1
