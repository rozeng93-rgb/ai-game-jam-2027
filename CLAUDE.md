# Game jam repo

Duv and Hux make this browser game and are not developers. Ed is the lead developer and checks in. Talk in plain language, and explain git in one plain sentence as you go.

**Master always boots. Nothing else is sacred.** Do not chase clean code, test coverage or tidy architecture.

- One session makes one thing, on its own branch, and ships it once with `/ship`. Ship at least daily. Afterwards, start a new session.
- Never push to `master`. Every change is a pull request that merges itself once the boot check passes. Nobody has to approve it.
- If a ship broke the game, use `/oops`.
- Each feature lives in `game/features/<name>/` and has one owner at a time. Look at the issue and open pull requests before touching somebody else's folder.
- Change shared scenes, images and sounds in small, separate ships.
- The team plans on a dashboard that shows the GitHub issues, and does not use GitHub directly. You keep GitHub right for them: run `npm run task N doing` when you start on task N (`blocked` if you get stuck), and put `Task: #N` in the pull request.
- What the game is: read the open issue labelled `design: pitch` first. It lists everything decided. Notes labelled `design` without `decided` are still being discussed, so do not build them.
- Work comes from the GitHub issues in the current sprint's milestone. New ideas become an issue labelled `idea`, and are not built until picked at the weekly session.
- From January 22, no new features.
- Add every AI tool used for code, art, writing or sound to `AI-TOOLS.md` in the same ship.
- This repo is public. No passwords, keys or personal details.

`npm start` plays the game. `npm run boot` runs the boot check. The engine is not chosen yet, so `scripts/build.js` only copies `game/` into `dist/`.
