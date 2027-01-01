import test from 'node:test'; import assert from 'node:assert/strict';
import worker, { seal, unseal } from '../src/worker.js';
const O = 'https://dash.test', KEY = 'k'.repeat(40), REPO = 'o/r';
function world({ push = true } = {}) {
  const ms = [1, 2, 3, 4].map(i => ({ number: i, title: `Week ${i}: x`, state: 'open', due_on: `2027-01-${String(i * 7).padStart(2, '0')}T08:00:00Z` }));
  const mk = (number, title, labels, milestone, x = {}) => ({ number, title, body: '', state: 'open', labels: labels.map(name => ({ name })), assignees: [], milestone, comments: 0, user: { login: 'hux' }, html_url: 'https://github.com/o/r/issues/' + number, ...x });
  const w = { issues: [mk(1, 'Walk', ['area: gameplay', 'status: to do'], ms[0]), mk(2, 'Daily check-ins: week 1', ['check-in'], ms[0]), mk(3, 'Boss', ['idea'], null), { ...mk(4, 'PR', [], null), pull_request: {} }], comments: {}, calls: [], kv: new Map() };
  globalThis.fetch = async (u, o = {}) => {
    const url = new URL(u), m = o.method || 'GET', b = o.body ? JSON.parse(o.body) : null, p = url.pathname.replace('/repos/o/r', ''), J = (d, s = 200) => Response.json(d, { status: s }); w.calls.push([m, url.host + url.pathname, b, o.headers]);
    if (url.pathname === '/login/oauth/access_token') return J({ access_token: 'ghu_secret', expires_in: 28800 });
    if (url.pathname === '/user') return J({ login: w.who || 'hux' });
    if (url.pathname.startsWith('/app-manifests/')) return J({ client_id: 'cid', client_secret: 'csec', slug: 'jam', pem: 'PEM', owner: { login: w.appOwner || 'hux' } }, 201);
    if (p === '') return J({ permissions: { push } });
    if (url.pathname.startsWith('/users/')) return J({ name: 'Hux H' });
    if (p === '/assignees') return J([{ login: 'hux', type: 'User' }, { login: 'extra', type: 'User' }]); if (p === '/milestones') return J(ms);
    if (/^\/milestones\/\d$/.test(p)) { Object.assign(ms[p.slice(-1) - 1], b); return J({}); }
    const apply = (i, b) => { for (const k in b) if (k === 'labels') i.labels = b.labels.map(name => ({ name })); else if (k === 'milestone') i.milestone = ms.find(x => x.number === b.milestone) || null; else if (k === 'assignees') i.assignees = b.assignees.map(login => ({ login })); else i[k] = b[k]; return i; };
    if (p === '/issues' && m === 'POST') { const i = apply(mk(9, '', [], null), b); w.issues.push(i); return J(i, 201); }
    if (p === '/issues') { const l = url.searchParams.get('labels'); return J(w.issues.filter(i => !l || i.labels.some(x => x.name === l))); }
    let h; if (h = /^\/issues\/comments\/(\d+)$/.exec(p)) { const c = Object.values(w.comments).flat().find(c => c.id == h[1]); c.body = b.body; return J(c); }
    if (h = /^\/issues\/(\d+)\/comments$/.exec(p)) { const l = w.comments[h[1]] ||= []; if (m === 'GET') return J(l); const c = { id: l.length + 1, user: { login: 'hux' }, body: b.body, created_at: new Date().toISOString() }; l.push(c); w.issues.find(i => i.number == h[1]).comments++; return J(c, 201); }
    if (h = /^\/issues\/(\d+)$/.exec(p)) { const i = w.issues.find(i => i.number == h[1]); return m === 'PATCH' ? J(apply(i, b)) : J(i); }
    return J({ message: 'Not Found' }, 404);
  };
  w.env = { REPO, TEAM: 'Hux=Hux H, owner-x', SESSION_KEY: KEY, SETUP_KEY: 'setup-secret', CONFIG: { get: async k => w.kv.get(k) ?? null, put: async (k, v) => void w.kv.set(k, v) }, ASSETS: { fetch: async () => new Response('page') } };
  return w;
}
const ready = async o => { const w = world(o); w.kv.set('app', await seal({ client_id: 'cid', client_secret: 'csec', slug: 'jam', exp: 8e15 }, KEY, 'app')); w.cookie = '__Host-session=' + await seal({ token: 'ghu_secret', login: 'hux', exp: Date.now() + 1e6 }, KEY, 'session'); return w; };
const call = (w, m, p, b, h = {}) => worker.fetch(new Request(O + p, { method: m, headers: { cookie: w.cookie || '', ...(b && { origin: O, 'content-type': 'application/json' }), ...h }, body: b && JSON.stringify(b) }), w.env);

test('state shows tasks without check-in issues or PRs, and no token', async () => { const w = await ready(), r = await call(w, 'GET', '/api/state'), t = await r.text(), s = JSON.parse(t); assert.deepEqual(s.tasks.map(t => t.n), [1, 3]); assert.equal(s.people[0].name, 'Hux H'); assert.ok(!t.includes('ghu_')); });
test('signed out, forged and expired sessions are refused', async () => { const w = await ready(); for (const c of ['', '__Host-session=a.b', '__Host-session=' + await seal({ token: 't', exp: 1 }, KEY, 'session'), '__Host-session=' + await seal({ token: 't', exp: 8e15 }, 'other', 'session'), '__Host-session=' + await seal({ token: 't', login: 'hux', exp: 8e15 }, KEY, 'login')]) { w.cookie = c; assert.equal((await call(w, 'GET', '/api/state')).status, 401); } });
test('writes from another site are refused', async () => { const w = await ready(); assert.equal((await call(w, 'PATCH', '/api/tasks/1', { status: 'done' }, { origin: 'https://evil.test' })).status, 403); assert.ok(!w.calls.some(c => c[0] === 'PATCH')); });
test('move, pick an idea, add a task', async () => { const w = await ready(); let t = await (await call(w, 'PATCH', '/api/tasks/1', { status: 'look' })).json(); assert.equal(t.status, 'look'); assert.deepEqual(w.issues[0].labels.map(l => l.name), ['area: gameplay', 'status: ready to check']); t = await (await call(w, 'PATCH', '/api/tasks/3', { week: 2, idea: false })).json(); assert.deepEqual([t.week, t.idea], [2, false]); const r = await call(w, 'POST', '/api/tasks', { title: 'Jump', week: 1, owner: 'hux', folder: 'features/player' }); assert.equal(r.status, 201); t = await r.json(); assert.deepEqual([t.owner, t.week, t.folder, t.status], ['hux', 1, 'features/player', 'todo']); });
test('bad values never reach GitHub', async () => { const w = await ready(); for (const b of [{ status: 'x' }, { week: 9 }, { owner: '../x' }, { title: '' }, {}]) assert.equal((await call(w, 'PATCH', '/api/tasks/1', b)).status, 400); assert.ok(!w.calls.some(c => c[0] === 'PATCH')); });
test('check-in issues cannot be edited as tasks', async () => { const w = await ready(); assert.equal((await call(w, 'PATCH', '/api/tasks/2', { status: 'done' })).status, 404); });
test('a second check-in on one day replaces the first', async () => { const w = await ready(), c = { date: '2027-01-02', did: 'a', next: 'b', block: '' }; await call(w, 'POST', '/api/checkins', c); await call(w, 'POST', '/api/checkins', { ...c, did: 'z' }); assert.equal(w.comments[2].length, 1); assert.match(w.comments[2][0].body, /^<!-- check-in 2027-01-02 -->\nDid: z\nNext: b\nBlocked: nothing$/); const s = await (await call(w, 'GET', '/api/state')).json(); assert.equal(s.checkins[0].did, 'z'); });
test('week goal closes its milestone', async () => { const w = await ready(); await call(w, 'PATCH', '/api/weeks/1', { done: true }); assert.equal((await (await call(w, 'GET', '/api/state')).json()).weeks[0].done, true); });
const signIn = async w => { const a = await call(w, 'GET', '/login'), st = new URL(a.headers.get('location')).searchParams.get('state'); w.cookie = a.headers.get('set-cookie').split(';')[0]; return [st, await call(w, 'GET', `/callback?code=abc&state=${st}`)]; };
test('sign-in works for the team and keeps the token hidden', async () => { const w = await ready(), [, r] = await signIn(w); assert.equal(r.status, 302); const c = r.headers.get('set-cookie'); assert.match(c, /HttpOnly/); assert.ok(!c.includes('ghu_')); });
test('someone who can only read a public repo is turned away', async () => { const w = await ready({ push: false }), [, r] = await signIn(w); assert.equal(r.status, 403); assert.equal(r.headers.get('set-cookie'), null); });
test('sign-in with the wrong state fails', async () => { const w = await ready(); await call(w, 'GET', '/login'); assert.equal((await call(w, 'GET', '/callback?code=abc&state=nope')).status, 400); });
test('setup needs its key, stores sealed keys, then locks', async () => { const w = world(); assert.equal((await call(w, 'GET', '/setup')).status, 403); assert.equal((await call(w, 'GET', '/api/state')).status, 503); const r = await call(w, 'GET', '/setup?key=setup-secret'), st = /state=([\w-]+)/.exec(await r.text())[1]; assert.equal((await call(w, 'GET', `/setup/done?code=c1&state=${st}`)).status, 400); w.cookie = r.headers.get('set-cookie').split(';')[0]; const d = await call(w, 'GET', `/setup/done?code=c1&state=${st}`); assert.equal(d.headers.get('location'), 'https://github.com/apps/jam/installations/new'); assert.ok(!w.kv.get('app').includes('csec')); assert.equal((await unseal(w.kv.get('app'), KEY, 'app')).client_secret, 'csec'); assert.match(await (await call(w, 'GET', '/setup?key=setup-secret')).text(), /Already set up/); });
test('strangers on a public repo cannot put anything on the dashboard', async () => {
  const w = await ready(), bad = { login: 'stranger' }, at = '2027-01-02T12:00:00Z';
  w.issues.push({ ...w.issues[0], number: 50, title: 'SPAM', user: bad }, { ...w.issues[1], number: 51, user: bad, comments: 0 });
  w.comments[2] = [{ id: 90, user: bad, body: 'Did: SPAM\nNext: SPAM\nBlocked: no', created_at: at }]; w.issues[1].comments = 1;
  w.comments[1] = [{ id: 91, user: bad, body: 'SPAM', created_at: at }, { id: 92, user: { login: 'hux' }, body: 'ok', created_at: at }];
  const t = await (await call(w, 'GET', '/api/state')).text(); assert.ok(!t.includes('SPAM')); assert.equal(JSON.parse(t).checkins.length, 0);
  assert.deepEqual((await (await call(w, 'GET', '/api/tasks/1/comments')).json()).map(c => c.text), ['ok']);
  for (const [m, p, b] of [['GET', '/api/tasks/50/comments'], ['PATCH', '/api/tasks/50', { title: 'x' }], ['POST', '/api/tasks/50/comments', { text: 'x' }]]) assert.equal((await call(w, m, p, b)).status, 404);
});
test('a signed-in person who is not on the team sees and changes nothing', async () => {
  const w = await ready(); w.cookie = '__Host-session=' + await seal({ token: 't', login: 'stranger', exp: Date.now() + 1e6 }, KEY, 'session');
  for (const [m, p, b] of [['GET', '/api/state'], ['GET', '/api/tasks/1/comments'], ['POST', '/api/tasks', { title: 'x' }], ['PATCH', '/api/tasks/1', { status: 'done' }], ['POST', '/api/tasks/1/comments', { text: 'x' }], ['POST', '/api/checkins', { date: '2027-01-02', did: 'a', next: 'b', block: '' }], ['PATCH', '/api/weeks/1', { done: true }]]) assert.equal((await call(w, m, p, b)).status, 403);
  assert.ok(w.calls.every(c => c[0] === 'GET'));
});
test('a repo collaborator who is not on the list is refused, and their key is cancelled', async () => { const w = await ready(); w.who = 'extra'; const [, r] = await signIn(w); assert.equal(r.status, 403); assert.equal(r.headers.get('set-cookie'), null); assert.ok(w.calls.some(c => c[0] === 'DELETE' && c[1] === 'api.github.com/applications/cid/token')); w.cookie = '__Host-session=' + await seal({ token: 't', login: 'extra', exp: Date.now() + 1e6 }, KEY, 'session'); assert.equal((await call(w, 'GET', '/api/state')).status, 403); });
test('someone on the list who left the repo is refused at once', async () => { const w = await ready(); w.cookie = '__Host-session=' + await seal({ token: 't', login: 'owner-x', exp: Date.now() + 1e6 }, KEY, 'session'); assert.equal((await call(w, 'GET', '/api/state')).status, 403); });
test('an empty list lets nobody in', async () => { const w = await ready(); w.env.TEAM = ''; assert.equal((await call(w, 'GET', '/api/state')).status, 403); assert.equal((await signIn(w))[1].status, 403); });
test('only the owner can finish setup', async () => { const w = world(); w.appOwner = 'owner-x'; const r = await call(w, 'GET', '/setup?key=setup-secret'), st = /state=([\w-]+)/.exec(await r.text())[1]; w.cookie = r.headers.get('set-cookie').split(';')[0]; assert.equal((await call(w, 'GET', `/setup/done?code=c1&state=${st}`)).status, 403); assert.equal(w.kv.get('app'), undefined); });
test('sign-in uses a one-time proof', async () => { const w = await ready(); await signIn(w); const b = w.calls.find(c => c[1].endsWith('/access_token'))[2]; assert.ok(b.code_verifier.length >= 43); });
test('signing out cancels the key and cannot be triggered by another site', async () => { const w = await ready(); assert.equal((await call(w, 'GET', '/logout')).status, 405); assert.equal((await call(w, 'POST', '/logout', {}, { origin: 'https://evil.test' })).status, 405); assert.ok(!w.calls.length); const r = await call(w, 'POST', '/logout', {}); assert.match(r.headers.get('set-cookie'), /Max-Age=0/); assert.equal(w.calls[0][0], 'DELETE'); });
test('every answer carries the browser protections', async () => { const w = await ready(); for (const p of ['/', '/api/state', '/setup', '/login']) { const r = await call(w, 'GET', p); assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); } });
