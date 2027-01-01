# Dashboard

A friendly board for the game's GitHub issues. Changes here update GitHub, and changes on GitHub show up here within about 20 seconds.

- `public/` is the page. `src/worker.js` is its small server on Cloudflare Workers. `src/map.js` turns issues into tasks and back.
- People sign in with their own GitHub account, and only the usernames in `TEAM` who are also invited to the repo get in. This is checked on every request. Issues and comments from anyone else never show up here. Tokens stay in an encrypted cookie that page code cannot read.
- To try the page with sample tasks, change `content="live"` to `content="demo"` in `public/index.html` and serve `public/`.
- `public/motion.js` and `motion.css` hold all the animations. They turn off for people who ask their device for less motion.
- Tests: `npm test`. No packages to install.

Settings live in `wrangler.jsonc`: `REPO` and `PLAY_URL` (the game's playable link). Secrets, never in this repo: `SESSION_KEY`, `SETUP_KEY`. The `CONFIG` KV namespace holds the encrypted GitHub sign-in keys.
