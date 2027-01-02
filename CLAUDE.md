# Game jam repo

Duv and Hux make this browser game and are not developers. Ed is the lead developer and checks in. Talk in plain language, and explain git in one plain sentence as you go.

**Master always boots. Nothing else is sacred.** Do not chase clean code, test coverage or tidy architecture.

- One session makes one thing, on its own branch, and ships it once with `/ship`. Ship at least daily. Afterwards, start a new session.
- Start every session by reading the "Latest ships to master" note. If you cannot see one, run `bash .claude/hooks/session-start.sh` from this folder first.
- **You lead.** They say roughly what they want, and you do the rest, in this order:
  1. Run `npm run task list`. If somebody else already has it, stop and say who, so the two of them can talk.
  2. Talk it through: a few plain questions, one or two at a time, each with your own suggestion. Ask how it should play, never how to code it.
  3. Write the task yourself and put it on the dashboard with `npm run task new` (format in `scripts/task.js`). Say what the player sees and does and how they will know it works, so another Claude could build it from the task alone. Tell them in a few lines what you wrote.
  4. Wait for their go. Then run `npm run task N doing`, which puts their name on it, and build.
  5. Let them try it, change what they want, then `/ship`.
- A task that already exists starts at step 4, after you ask about anything unclear. Ed may prefer to work by hand.
- When two people's work clashes, they decide together by talking. Never settle it for them.
- Never push to `master`. Every change is a pull request that merges itself once the boot check passes. Nobody has to approve it.
- If a ship broke the game, use `/oops`.
- Each feature lives in `game/features/<name>/` and has one owner at a time. Look at the issue and open pull requests before touching somebody else's folder.
- Change shared scenes, images and sounds in small, separate ships.
- The team plans on a dashboard (https://game-jam-dashboard.rozeng93.workers.dev) and does not use GitHub directly. It shows the GitHub issues as game tasks. Keep them right: run `npm run task N blocked` if you get stuck on task N, and put `Task: #N` in the pull request.
- To-dos, ideas, design notes, sprint goals and check-ins are private to the dashboard, and you cannot see them. Never put them on GitHub. A task holds only what the build needs, and if something is missing, ask the person. An idea for later goes on the dashboard's Ideas list, which they add themselves.
- From January 22, no new features.
- The entry form asks for every AI tool and every borrowed asset. In the same ship, add AI tools to `AI-TOOLS.md` (ideas, code, debugging, art, writing, sound, cover, trailer) and anything we did not make to `ASSETS.md`.
- Use relative paths such as `art/tree.png`, never `/art/tree.png`. The game is hosted in a subfolder.
- This repo is public. No passwords, keys or personal details.

`npm start` plays the game. `npm run boot` builds the game, packs `handin/game.zip` (the file we upload to itch.io), checks it against the jam's and itch.io's limits in `scripts/zip.js`, then runs the boot check. Never raise a limit there unless the official page changed. The engine is not chosen yet, so `scripts/build.js` only copies `game/` into `dist/`.
