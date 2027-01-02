---
description: Undo a change that broke the game
---
Undo a bad ship. History stays, so nothing is lost. Never force-push or reset master.

1. `git fetch origin master` (add `--unshallow` if the copy is shallow) and show the last five ships in plain words. If the person already said which one is bad, use it. If not, ask which one.
2. `git switch -c oops-TIMESTAMP origin/master`, then `git revert --no-edit COMMIT`. If that conflicts, later work was built on top of the bad ship:
   - Stop. Do not choose, blend or push anything. Say whose later work is in the way (`git log COMMIT..origin/master -- FILE` shows them), and show in plain words what the undo would take out and what the later work needs. If the game does not start right now, say that first, because it is the urgent part.
   - Finish with "Go talk to NAME and decide together, then tell me what you picked." This is a normal part of making something together, so never make it sound like a mistake.
   - Once they have picked, settle it the way they agreed and run `git -c core.editor=true revert --continue`. If they would rather keep the ship and fix it, run `git revert --abort` and make the fix a normal `/ship`.

   Then use `git commit --amend` to change the first line of the commit message to "Undo: <the original title>", without the `(#N)`, and keep the rest. GitHub shows that line in "Latest ships".
3. Run `npm run boot` (run `npm ci` first if a package such as `playwright` or `yazl` is missing) to confirm the game starts.
4. Push, open a pull request with that same "Undo: ..." title, and turn on auto-merge the way step 5 of `/ship` describes. Then wait for it to merge the way step 6 describes.
5. Say what was undone, in one sentence, with the link. Do not say it is undone until it has merged.
