---
description: Send this session's work to the live game
---
Ship the work on this branch. Do every step yourself and explain each one in a single plain sentence. Never push to master directly and never force-push.

1. If you are on `master`, create a branch named after the work first. Commit everything that belongs to this work. Check that no passwords, keys or private details are in it, because the repo is public.
2. If `git rev-parse --is-shallow-repository` prints `true`, run `git fetch --unshallow origin`. Then `git fetch origin master` and `git merge origin/master`. If there are conflicts, keep both people's work. Ask only when the two versions cannot both be kept.
3. Run `npm run boot` (run `npm ci` first if `playwright` is missing). If it fails, fix the game and repeat. Do not ship a game that does not start, and never weaken the check to get past it.
4. Push the branch and open a pull request into `master`. The title is one plain sentence saying what changed in the game. If it is for a task, put `Task: #N` in the description. That moves the task to "Needs a look" on the dashboard once it merges, so the others can try it. Do not write `Closes #N`, which skips that.
5. Turn on auto-merge with squash. In a Claude cloud session: `gh api -X PUT repos/OWNER/REPO/pulls/N/ccr/auto_merge -f merge_method=squash`. On a person's own computer: `gh pr merge N --auto --squash`. If GitHub answers "clean status", the boot check has already passed, so squash-merge the pull request directly (`gh api -X PUT repos/OWNER/REPO/pulls/N/merge -f merge_method=squash`). If it is refused for any other reason, say so and give the pull request link.
6. Run `git fetch origin master` and `git switch -c next-TIMESTAMP origin/master` with the current time, so the old branch is not used again.
7. Finish with exactly: "Shipped! Start a new session for the next thing." Add the pull request link, and say it goes live once the boot check passes.
