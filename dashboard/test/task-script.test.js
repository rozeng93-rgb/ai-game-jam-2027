import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
// Runs scripts/task.js against a stand-in for the gh command.
const run = (issue, event, args = ['from-event']) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'task-')); fs.writeFileSync(d + '/issue.json', JSON.stringify(issue)); fs.writeFileSync(d + '/event.json', JSON.stringify(event || {}));
  fs.writeFileSync(d + '/gh', `#!/bin/sh\nif [ "$3" = PATCH ]; then cat > ${d}/out.json; echo '{}'; else cat ${d}/issue.json; fi\n`, { mode: 0o755 });
  execFileSync(process.execPath, [new URL('../../scripts/task.js', import.meta.url).pathname, ...args], { env: { ...process.env, PATH: d + ':' + process.env.PATH, GITHUB_REPOSITORY: 'o/r', GITHUB_EVENT_PATH: d + '/event.json' } });
  return fs.existsSync(d + '/out.json') ? JSON.parse(fs.readFileSync(d + '/out.json')) : null;
};
const task = (labels, state = 'open') => ({ state, labels: labels.map(name => ({ name })) }), pr = (action, o) => ({ action, pull_request: { state: 'open', merged: false, body: 'Task: #5', ...o } });
test('an opened pull request starts the task', () => assert.deepEqual(run(task(['area: art', 'status: to do']), pr('opened')).labels, ['area: art', 'status: doing']));
test('a merged one asks for a look', () => assert.deepEqual(run(task(['status: doing']), pr('closed', { state: 'closed', merged: true })), { labels: ['status: ready to check'], state: 'open' }));
test('abandoned, finished, already moved and unrelated work changes nothing', () => { assert.equal(run(task(['status: doing']), pr('closed', { state: 'closed' })), null); assert.equal(run(task([], 'closed'), pr('closed', { state: 'closed', merged: true })), null); assert.equal(run(task(['status: ready to check']), pr('edited')), null); assert.equal(run(task(['design']), pr('opened')), null); assert.equal(run(task(['status: to do']), pr('opened', { body: 'see #5' })), null); });
test('by hand', () => assert.deepEqual(run(task(['idea']), null, ['5', 'blocked']).labels, ['status: doing', 'status: blocked']));
