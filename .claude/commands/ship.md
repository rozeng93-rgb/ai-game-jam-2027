---
description: Send this session's work to the live game
---
Ship the work on this branch. Do every step yourself and explain each one in a single plain sentence. Never push to master directly and never force-push.

1. If you are on `master`, create a branch named after the work first. Commit everything that belongs to this work. Make the first line of the commit message one plain sentence saying what changed in the game: when a branch has only one commit, GitHub shows that line in "Latest ships" instead of the pull request title. Check that no passwords, keys or private details are in it, because the repo is public.
2. If `git rev-parse --is-shallow-repository` prints `true`, run `git fetch --unshallow origin`. Then `git fetch origin master` and `git merge origin/master`. If there are conflicts:
   - Only `AI-TOOLS.md` clashes, and both people just added lines: keep every line, say so, and carry on.
   - Anything else: stop. Do not choose, blend or push anything. Say whose work clashed (`git log HEAD..origin/master -- FILE` shows the other person), show both versions side by side in plain words, and finish with "Go talk to NAME and decide together, then tell me what you picked." This is a normal part of making something together, so never make it sound like a mistake. Carry on only when the person says what the two of them agreed.
   - Once they have picked, settle the clash on this branch the way they agreed. If they also want to undo something that already shipped, that is a separate job: suggest a new session that uses `/oops`. If what shipped broke the game, do that `/oops` first, then come back and ship this.
   - If `git diff origin/master` is then empty, there is nothing left to ship. Say "Nothing left to ship: the live game already has what you agreed on.", skip steps 3 to 7 and step 9, and do step 8.
3. Run `npm run boot` (run `npm ci` first if a package such as `playwright` or `yazl` is missing). If it fails, fix the game and repeat. Do not ship a game that does not start, and never weaken the check to get past it.
4. Push the branch and open a pull request into `master`. The title is one plain sentence saying what changed in the game, the same as the commit message if there is only one commit. If it is for a task, put `Task: #N` in the description. That moves the task to "Needs a look" on the dashboard once it merges, so the others can try it. Do not write `Closes #N`, which skips that.
5. Turn on auto-merge with squash. In a Claude cloud session: `gh api -X PUT repos/OWNER/REPO/pulls/N/ccr/auto_merge -f merge_method=squash`. On a person's own computer: `gh pr merge N --auto --squash`. If GitHub answers "clean status", the boot check has already passed, so squash-merge the pull request directly (`gh api -X PUT repos/OWNER/REPO/pulls/N/merge -f merge_method=squash`). If it is refused for any other reason, say so and give the pull request link.
6. Wait until it has really merged. This looks for up to five minutes (give the command a six-minute timeout), and prints `merged`, `clash`, `closed`, `check failed` or `still waiting`:

   ```
   bash scripts/wait-for-merge.sh N
   ```

   - `merged`: go on to step 7.
   - `clash`: somebody else shipped first. Go back to step 2, then push again.
   - `check failed`: the game did not start. Go back to step 3, then push again.
   - `closed` or `still waiting`: say plainly that it has not shipped yet, give the pull request link, and stop here.
7. If it was for a task, it moves to "Needs a look" by itself. Say who should try it: the other person, who marks it done when they are happy.
8. Run `git fetch origin master` and `git switch -c next-TIMESTAMP origin/master` with the current time, so the old branch is not used again.
9. Finish with exactly: "Shipped! Start a new session for the next thing." Add the pull request link, and say the playable page updates in a minute or two. Never say "Shipped" before step 6 printed `merged`.
