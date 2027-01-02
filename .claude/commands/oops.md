---
description: Undo a change that broke the game
---
Undo a bad ship. History stays, so nothing is lost. Never force-push or reset master.

1. `git fetch origin master` (add `--unshallow` if the copy is shallow) and show the last five ships in plain words. If the person already said which one is bad, use it. If not, ask which one.
2. `git switch -c oops-TIMESTAMP origin/master`, then `git revert --no-edit COMMIT`. If that conflicts with later work, keep the later work.
3. Run `npm run boot` to confirm the game starts.
4. Push, open a pull request titled "Undo: <the original title>", and turn on auto-merge the way step 5 of `/ship` describes. Then wait for it to merge the way step 6 describes.
5. Say what was undone, in one sentence, with the link. Do not say it is undone until it has merged.
