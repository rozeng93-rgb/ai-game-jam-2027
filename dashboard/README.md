# Dashboard

Where the team designs the game and plans the work. Game tasks and design notes are GitHub issues, so agents can build from them. Everything else stays in the dashboard's own private storage. Changes on GitHub show up here within about 20 seconds.

- **On GitHub, which is public:** game tasks, design notes, and the first and last day of each sprint.
- **Only in the dashboard:** team to-dos, ideas, sprint names and goals, check-ins, and comments on any of those. `src/private.js` keeps them in a Cloudflare D1 database, bound as `DB`. Set it up once with `schema.sql`.
- A to-do or idea goes to GitHub only when somebody turns it into a game task. Its comments still stay private.

- `public/` is the page. `src/worker.js` is its small server on Cloudflare Workers. `src/map.js` turns issues into tasks and back.
- People sign in with their own GitHub account, and only the usernames in `TEAM` who are also invited to the repo get in. This is checked on every request. Issues and comments from anyone else never show up here. Tokens stay in an encrypted cookie that page code cannot read.
- To try the page without signing in, change `content="live"` to `content="demo"` in `public/index.html` and serve `public/`. It starts empty, or from `public/sample.json` if you make one. That file is ignored by git because it may hold private to-dos.
- `public/motion.js` and `motion.css` hold all the animations. They turn off for people who ask their device for less motion.
- A sprint is a milestone that holds only dates. A game task is an issue, and a design note is an issue labelled `design` plus `design: <section>`, and `decided` once agreed.
- The open issue labelled `design: pitch` is the page that says what the game is. Its title is the game in one sentence, and the dashboard rewrites its text from the design notes.
- Tasks follow the work: `npm run task N doing` when an agent starts, and a pull request with `Task: #N` in its text moves the task to "Needs a look" when it merges (`.github/workflows/task-follows-work.yml`).
- Removing something closes its issue as "not planned". Removing a sprint deletes the milestone and keeps its tasks.
- Tests: `npm test`. No packages to install.

Settings live in `wrangler.jsonc`: `REPO` and `PLAY_URL` (the game's playable link). Secrets, never in this repo: `SESSION_KEY`, `SETUP_KEY`. The `CONFIG` KV namespace holds the encrypted GitHub sign-in keys.
