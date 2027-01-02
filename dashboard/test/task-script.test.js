import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync, spawnSync } from 'node:child_process';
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

// The same, but answering each address, and keeping what was sent.
import { toTask } from '../src/map.js';
const talk = (args, answers, input = '') => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'task-')); fs.writeFileSync(d + '/answers.json', JSON.stringify(answers));
  fs.writeFileSync(d + '/gh', `#!${process.execPath}\nconst fs=require('fs'),[,,,,m,p]=process.argv,k=p.replace('repos/o/r/','').split('?')[0];if(m!=='GET')fs.appendFileSync('${d}/sent',JSON.stringify([m,k,JSON.parse(fs.readFileSync(0,'utf8'))])+'\\n');console.log(JSON.stringify(m==='GET'?JSON.parse(fs.readFileSync('${d}/answers.json'))[k]:{number:9}))`, { mode: 0o755 });
  const r = spawnSync(process.execPath, [new URL('../../scripts/task.js', import.meta.url).pathname, ...args], { input, encoding: 'utf8', env: { ...process.env, PATH: d + ':' + process.env.PATH, GITHUB_REPOSITORY: 'o/r' } });
  return { out: r.stdout, code: r.status, sent: fs.existsSync(d + '/sent') ? fs.readFileSync(d + '/sent', 'utf8').trim().split('\n').map(l => JSON.parse(l)) : [] };
};
const team = { user: { login: 'duv' }, assignees: [{ login: 'duv' }, { login: 'Hux' }], milestones: [{ number: 2, due_on: '2999-01-14T00:00:00Z' }, { number: 1, due_on: '2999-01-07T00:00:00Z' }, { number: 0, due_on: '2000-01-07T00:00:00Z' }] };
test('a new task has everything the dashboard shows', () => {
  const { sent } = talk(['new'], team, 'title: A door\nfolder: game/features/door\narea: gameplay\nfor: hux\nmust: yes\n\nOpens with a key.\n\nDone when: it opens.');
  const b = sent[0][2], t = toTask({ ...b, number: 9, state: 'open', labels: b.labels.map(name => ({ name })), assignees: [{ login: b.assignees[0] }], milestone: { number: b.milestone } });
  assert.deepEqual([t.title, t.folder, t.notes, t.owner, t.sprint, t.status, t.kind, t.must], ['A door', 'game/features/door', 'Opens with a key.\n\nDone when: it opens.', 'hux', 1, 'todo', 'gameplay', true]);
});
test('a half-written task, or one for a stranger, is not made', () => { for (const x of ['title: A door\nfolder: a\narea: gameplay', 'title: A\nfolder: a\narea: doors\n\nx', 'title: A\nfolder: a\narea: art\nfor: bob\n\nx']) { const r = talk(['new'], team, x); assert.deepEqual([r.code, r.sent], [1, []]); } });
test('starting a task claims it, unless somebody else has it', () => {
  const on = login => ({ ...team, 'issues/5': { ...task(['status: to do']), assignees: login ? [{ login }] : [] } });
  assert.deepEqual(talk(['5', 'doing'], on()).sent.map(s => s[1]), ['issues/5/assignees', 'issues/5']); assert.equal(talk(['5', 'doing'], on('Duv')).sent.length, 1);
  const r = talk(['5', 'doing'], on('Hux')); assert.deepEqual([r.code, r.sent], [1, []]); assert.match(r.out, /belongs to Hux/);
});
test('the list shows who has what, and leaves strangers out', () => assert.equal(talk(['list'], { issues: [{ number: 1, title: 'A', author_association: 'OWNER', ...task(['status: doing']), assignees: [{ login: 'Hux' }] }, { number: 2, title: 'B', author_association: 'NONE', ...task([]), assignees: [] }] }).out, '- #1 A (being built, Hux)\n'));
