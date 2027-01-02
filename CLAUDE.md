# Game jam repo

Dr Gilerman and Hux make this browser game and are not developers. Ed is the lead developer and checks in. Talk in plain language, and explain git in one plain sentence as you go.

**Master always boots. Nothing else is sacred.** Do not chase clean code, test coverage or tidy architecture.

- One session makes one thing, on its own branch, and ships it once with `/ship`. Ship at least daily. Afterwards, start a new session.
- Start every session by reading the "Latest ships to master" note. If you cannot see one, run `bash .claude/hooks/session-start.sh` from this folder first.
- Before building, find the issue for the work and claim it: assign it to the person you are working with (`gh api user --jq .login`) and swap `status: to do` for `status: doing`. If somebody else already has it, stop and say who, so the two of them can talk. If there is no issue, offer to make one.
- When two people's work clashes, they decide together by talking. Never settle it for them.
- Never push to `master`. Every change is a pull request that merges itself once the boot check passes. Nobody has to approve it.
- If a ship broke the game, use `/oops`.
- Each feature lives in `game/features/<name>/` and has one owner at a time. Look at the issue and open pull requests before touching somebody else's folder.
- Change shared scenes, images and sounds in small, separate ships.
- Work comes from the GitHub issues in this week's milestone. New ideas become an issue labelled `idea`, and are not built until picked at the weekly session.
- From January 22, no new features.
- Add every AI tool used for code, art, writing or sound to `AI-TOOLS.md` in the same ship.
- This repo is public. No passwords, keys or personal details.

`npm start` plays the game. `npm run boot` runs the boot check. The engine is not chosen yet, so `scripts/build.js` only copies `game/` into `dist/`.
