# Game jam repo

Duv and Hux make this browser game and are not developers. Ed is the lead developer and checks in. Talk in plain language, and explain git in one plain sentence as you go.

**Master always boots. Nothing else is sacred.** Do not chase clean code, test coverage or tidy architecture.

- One session makes one thing, on its own branch, and ships it once with `/ship`. Ship at least daily. Afterwards, start a new session.
- Start every session by reading the "Latest ships to master" note. If you cannot see one, run `bash .claude/hooks/session-start.sh` from this folder first.
- Before building, find the task for the work. If somebody else already has it, stop and say who, so the two of them can talk. Otherwise claim it: assign the issue to the person you are working with (`gh api user --jq .login`) and run `npm run task N doing`. If there is no task, offer to make one.
- When two people's work clashes, they decide together by talking. Never settle it for them.
- Never push to `master`. Every change is a pull request that merges itself once the boot check passes. Nobody has to approve it.
- If a ship broke the game, use `/oops`.
- Each feature lives in `game/features/<name>/` and has one owner at a time. Look at the issue and open pull requests before touching somebody else's folder.
- Change shared scenes, images and sounds in small, separate ships.
- The team plans on a dashboard, and does not use GitHub directly. GitHub holds the game and the tasks that build it. Team to-dos, ideas, design notes, sprint goals and check-ins live only in the dashboard, which you cannot see: never put them on GitHub. You keep GitHub right for them: run `npm run task N blocked` if you get stuck on task N, and put `Task: #N` in the pull request.
- What the game is: the design notes are private, so build from what the game task says and from the game itself. If something you need is missing, ask the person. Put only what the build needs on GitHub, and never the rest of what they tell you about the design.
- Work comes from the GitHub issues in the current sprint's milestone. New ideas go on the Ideas list in the dashboard. Tell the person to add it there, and build it only once it is a game task.
- From January 22, no new features.
- The entry form asks for every AI tool and every borrowed asset. In the same ship, add AI tools to `AI-TOOLS.md` (ideas, code, debugging, art, writing, sound, cover, trailer) and anything we did not make to `ASSETS.md`.
- Use relative paths such as `art/tree.png`, never `/art/tree.png`. The game is hosted in a subfolder.
- This repo is public. No passwords, keys or personal details.

`npm start` plays the game. `npm run boot` builds the game, packs `handin/game.zip` (the file we upload to itch.io), checks it against the jam's and itch.io's limits in `scripts/zip.js`, then runs the boot check. Never raise a limit there unless the official page changed. The engine is not chosen yet, so `scripts/build.js` only copies `game/` into `dist/`.
