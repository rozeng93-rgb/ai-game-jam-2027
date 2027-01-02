// The dashboard's server. It signs people in with their own GitHub account and talks to GitHub for them.
// No GitHub token ever reaches the page: each person's token lives encrypted in an HttpOnly cookie.
import { LABEL, isTask, isNote, isGone, isDay, toTask, toIssuePatch, toNote, toNotePatch, noteLabels, gamePage, workOn, toSprints, sprintBody, joinBody, splitBody, labelsFor, extrasFor } from './map.js';
import { privateStore, isPrivate } from './private.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const aes = async secret => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(secret)), 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function seal(data, secret, use) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64(iv) + '.' + b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(use) }, await aes(secret), enc.encode(JSON.stringify(data)))); }
export async function unseal(s, secret, use) { try { const [iv, ct] = s.split('.'); const d = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: enc.encode(use) }, await aes(secret), unb64(ct)))); return d.exp > Date.now() ? d : null; } catch { return null; } }
async function same(a, b) { const [x, y] = await Promise.all([a, b].map(v => crypto.subtle.digest('SHA-256', enc.encode(v || '')))); return crypto.subtle.timingSafeEqual ? crypto.subtle.timingSafeEqual(x, y) : b64(x) === b64(y); }

const cookie = (req, name) => (req.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(name + '='))?.slice(name.length + 1);
const setCookie = (name, v, age) => `__Host-${name}=${v}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`;
const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const fail = (status, message, extra) => Object.assign(new Error(message), { status, extra });
const go = (to, ...cookies) => { const h = new Headers({ location: to, 'cache-control': 'no-store' }); cookies.forEach(c => h.append('set-cookie', c)); return new Response(null, { status: 302, headers: h }); };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const page = (title, body, status = 200) => new Response(`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title><link rel="stylesheet" href="/style.css"><body class="gate"><main class="panel"><h1>${esc(title)}</h1>${body}</main>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

async function gh(token, method, path, body) {
  const r = await fetch(path.startsWith('https://') ? path : 'https://api.github.com' + path, { method, headers: { ...(token && { authorization: 'Bearer ' + token }), accept: 'application/vnd.github+json', 'user-agent': 'game-jam-dashboard', 'x-github-api-version': '2022-11-28', ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
  if (r.ok) return r.status === 204 ? null : r.json();
  const msg = (await r.json().catch(() => ({}))).message || '';
  console.error(JSON.stringify({ event: 'github_error', method, path: path.split('?')[0].replace(/app-manifests\/.*/, 'app-manifests'), status: r.status, msg }));
  if (r.status === 401) throw fail(401, 'You are signed out.');
  if (r.status === 429 || (r.status === 403 && /rate limit/i.test(msg))) throw fail(429, 'GitHub asked us to slow down. Wait a minute and try again.');
  if (r.status === 403 || r.status === 404) throw fail(403, 'GitHub did not allow that. Check that you have been invited to the game and accepted.');
  if (r.status === 422) throw fail(422, 'GitHub could not save that. Check the person and the sprint, then try again.');
  throw fail(502, 'GitHub is not answering right now. Try again in a minute.');
}
async function all(token, path) { const out = []; for (let p = 1; p <= 10; p++) { const d = await gh(token, 'GET', `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${p}`); out.push(...d); if (d.length < 100) break; } return out; }

// The allowlist: TEAM is "username=Name, username=Name", the owner first. Nobody gets in when it is empty.
const teamList = env => String(env.TEAM || '').split(',').map(x => x.split('=').map(v => v.trim())).filter(x => x[0]);
const allowed = env => teamList(env).map(x => x[0].toLowerCase());
const nameOf = (env, login) => teamList(env).find(x => x[0].toLowerCase() === login.toLowerCase())?.[1];
const onList = (env, login) => allowed(env).includes(String(login || '').toLowerCase());

// Who may use the dashboard: people who can push to the game's repo. This matters on a public repo, where anyone can open issues.
async function canUse(token, repo, login) {
  const r = await gh(token, 'GET', `/repos/${repo}`).catch(e => { if (e.status === 403) return null; throw e; }); if (!r || r.permissions?.push) return !!r;
  const c = await gh(token, 'GET', `/repos/${repo}/collaborators/${login}/permission`).catch(e => { if (e.status === 403) return null; throw e; });
  return ['admin', 'write'].includes(c?.permission);
}

const str = (v, max, name) => { if (typeof v !== 'string' || v.length > max) throw fail(400, `Check the ${name} and try again.`); return v.trim(); };
const words = (b, o, key, name) => { if (key in b) { o[key] = str(b[key], 200, name); if (!o[key]) throw fail(400, `Fill in the ${name}.`); } };
export function cleanTask(b) {
  const o = {}; words(b, o, 'title', 'title');
  if ('notes' in b) o.notes = str(b.notes, 20000, 'details');
  if ('folder' in b) { o.folder = str(b.folder, 120, 'game folder'); if (/[`\n]/.test(o.folder)) throw fail(400, 'Check the game folder and try again.'); }
  if ('owner' in b) { if (b.owner !== null && !/^[A-Za-z0-9-]{1,39}$/.test(b.owner)) throw fail(400, 'Check who the task is for.'); o.owner = b.owner; }
  for (const k of ['sprint', 'design']) if (k in b) { if (b[k] !== null && !(Number.isInteger(b[k]) && b[k] > 0)) throw fail(400, `Check the ${k} and try again.`); o[k] = b[k]; }
  if ('status' in b) { if (!['todo', 'doing', 'look', 'done'].includes(b.status)) throw fail(400, 'Pick one of the four columns.'); o.status = b.status; }
  if ('kind' in b) { o.kind = str(b.kind, 30, 'kind of work'); if (!/^[a-z0-9 -]*$/i.test(o.kind)) throw fail(400, 'Check the kind of work and try again.'); }
  for (const k of ['stuck', 'idea', 'must', 'gone', 'team']) if (k in b) o[k] = b[k] === true;
  if (o.idea) o.team = true; // ideas always stay in the dashboard
  return o;
}
export function cleanNote(b) {
  const o = {}; words(b, o, 'title', 'title');
  if ('text' in b) o.text = str(b.text, 20000, 'details');
  if ('section' in b) { o.section = str(b.section, 40, 'section name'); if (!o.section || /[,\n\r]/.test(o.section)) throw fail(400, 'Use a short section name without commas.'); }
  for (const k of ['decided', 'gone']) if (k in b) o[k] = b[k] === true;
  return o;
}
export function cleanSprint(b) {
  const o = {}; words(b, o, 'name', 'sprint name');
  if ('goal' in b) o.goal = str(b.goal, 2000, 'goal');
  for (const k of ['start', 'end']) if (k in b) { if (!isDay(b[k])) throw fail(400, 'Check the dates and try again.'); o[k] = b[k]; }
  if ('done' in b) o.done = b.done === true;
  return o;
}
// Two people may have the same text open. Refuse to save over words the writer has not seen.
const unseen = (b, now) => { if (typeof b.before === 'string' && b.before.trim() !== now.trim()) throw fail(409, 'Someone else changed this text while you were writing. Copy yours, close this, and open it again to add it.'); };

async function api(req, env, url, ses) {
  const { token, login } = ses, R = `/repos/${env.REPO}`, path = url.pathname.slice(5), m = req.method;
  let body = {};
  if (m !== 'GET') {
    if (req.headers.get('origin') !== url.origin || !/^application\/json/.test(req.headers.get('content-type') || '')) throw fail(403, 'That request did not come from the dashboard.');
    if (+req.headers.get('content-length') > 100000) throw fail(413, 'That is too long to save.');
    body = await req.json().catch(() => null); if (!body || typeof body !== 'object') throw fail(400, 'Something was missing. Try again.');
  }
  // Checked on every request, so someone removed from the repo loses access at once.
  // Strangers can open issues and comment on a public repo, so only what the team wrote counts.
  const team = (await all(token, `${R}/assignees`)).filter(p => onList(env, p.login)), ours = x => team.some(p => p.login === x.user?.login);
  if (!team.some(p => p.login === login)) throw fail(403, 'Only people invited to the game can use this dashboard.');
  const own = privateStore(env.DB);
  const sprints = async () => { const [list, mine] = await Promise.all([all(token, `${R}/milestones?state=all`), own.sprints()]); return toSprints(list).map(s => ({ ...s, ...mine[s.n] })); };
  const one = async (n, kind) => { if (isPrivate(n)) { const t = await own.one(n); if (!t) throw fail(404, 'That is not on the dashboard.'); return t; }
    const i = await gh(token, 'GET', `${R}/issues/${n}`); if (!kind(i) || !ours(i)) throw fail(404, 'That is not on the dashboard.'); return i; }, either = i => isTask(i) || isNote(i);

  // The one-sentence note doubles as the page that says what the game is, so people and their agents can read it all in one place.
  const rewritePage = async changed => {
    try {
      const notes = (await all(token, `${R}/issues?state=open&labels=design`)).filter(i => isNote(i) && ours(i) && i.number !== changed.n).map(toNote); if (!changed.gone) notes.push(changed);
      const top = notes.filter(d => d.section === 'pitch').sort((a, b) => a.n - b.n)[0]; if (!top) return;
      const text = gamePage(notes); if (text !== top.text) await gh(token, 'PATCH', `${R}/issues/${top.n}`, { body: text });
    } catch (e) { console.error(JSON.stringify({ event: 'game_page', message: e.message })); }
  };

  if (m === 'GET' && path === 'state') {
    const [every, list, todos, checkins, extra] = await Promise.all([all(token, `${R}/issues?state=all`), sprints(), own.todos(), own.checkins(), own.counts()]), issues = every.filter(ours), shown = issues.filter(i => !isGone(i)), work = workOn(issues.filter(i => i.pull_request));
    const counted = x => ({ ...x, comments: x.comments + (extra[x.n] || 0) });
    return json({ me: login, people: team.map(p => ({ login: p.login, name: nameOf(env, p.login) || p.login })), tasks: [...shown.filter(isTask).map(i => counted({ ...toTask(i), team: false, work: work[i.number] || null })), ...todos], design: shown.filter(isNote).map(toNote), sprints: list, checkins, playUrl: env.PLAY_URL || '', repoUrl: `https://github.com/${env.REPO}/issues` });
  }
  // A game task becomes a GitHub issue, which anyone can read and agents build from. A to-do or an idea never leaves the dashboard.
  const addGame = async t => {
    let i = await gh(token, 'POST', `${R}/issues`, { title: t.title, body: joinBody(t.notes, t.folder, t.design), labels: [...extrasFor(t), ...labelsFor(t)], ...(t.owner && { assignees: [t.owner] }), ...(t.sprint && { milestone: t.sprint }) });
    if (t.status === 'done') i = await gh(token, 'PATCH', `${R}/issues/${i.number}`, { state: 'closed', state_reason: 'completed' });
    return { ...toTask(i), team: false };
  };
  if (m === 'POST' && path === 'tasks') {
    const t = { notes: '', folder: '', design: null, owner: null, sprint: null, status: 'todo', stuck: false, idea: false, must: false, kind: '', ...cleanTask(body) };
    if (!t.title) throw fail(400, 'Give the task a title.');
    if (typeof body.team !== 'boolean' && !t.idea) throw fail(400, 'Choose game task or team to-do.');
    return json(t.team ? await own.add({ ...t, by: login }) : await addGame(t), 201);
  }
  if (m === 'POST' && path === 'design') {
    const d = { text: '', section: 'the idea', decided: false, ...cleanNote(body) }; if (!d.title) throw fail(400, 'Write the note first.');
    const note = toNote(await gh(token, 'POST', `${R}/issues`, { title: d.title, body: d.text, labels: noteLabels(d) })); await rewritePage(note); return json(note, 201);
  }
  let hit;
  if ((hit = /^(tasks|design)\/(\d+)$/.exec(path)) && m === 'PATCH') {
    const task = hit[1] === 'tasks', patch = (task ? cleanTask : cleanNote)(body); if (!Object.keys(patch).length) throw fail(400, 'Nothing to change.');
    const i = await one(hit[2], task ? isTask : isNote), old = isPrivate(hit[2]) ? i : task ? { ...toTask(i), team: false } : toNote(i); unseen(body, task ? old.notes : old.text);
    if (task && old.team) {
      if (patch.team !== false) return json(await own.change(old.n, patch));
      const t = await addGame({ ...old, ...patch, idea: false }); await own.moveComments(old.n, t.n); await own.change(old.n, { gone: true });
      return json({ ...t, comments: old.comments }); // comments written in private stay private
    }
    if (task && patch.team) {
      const t = await own.add({ ...old, ...patch, by: old.by }); for (const c of await all(token, `${R}/issues/${old.n}/comments`)) if (ours(c)) await own.comment(t.n, c.user.login, c.body, c.created_at);
      await own.moveComments(old.n, t.n); await gh(token, 'PATCH', `${R}/issues/${old.n}`, { state: 'closed', state_reason: 'not_planned' }); return json(await own.one(t.n));
    }
    const saved = await gh(token, 'PATCH', `${R}/issues/${hit[2]}`, (task ? toIssuePatch : toNotePatch)(i, patch));
    if (!task) await rewritePage(toNote(saved));
    return json(task ? { ...toTask(saved), team: false } : toNote(saved));
  }
  if (hit = /^(?:tasks|design)\/(\d+)\/comments$/.exec(path)) {
    const shape = c => ({ id: c.id, login: c.user?.login, text: c.body, at: c.created_at });
    if (m === 'GET') { await one(hit[1], either); const mine = (await own.comments(hit[1])).map(c => ({ ...c, id: 'p' + c.id })); return json(isPrivate(hit[1]) ? mine : [...mine, ...(await all(token, `${R}/issues/${hit[1]}/comments`)).filter(ours).map(shape)]); }
    if (m === 'POST') { const text = str(body.text, 5000, 'comment'); if (!text) throw fail(400, 'Write the comment first.'); await one(hit[1], either); if (isPrivate(hit[1])) return json(await own.comment(hit[1], login, text), 201); return json(shape(await gh(token, 'POST', `${R}/issues/${hit[1]}/comments`, { body: text })), 201); }
  }
  if (m === 'POST' && path === 'sprints') {
    const s = { goal: '', ...cleanSprint(body) }; if (!s.name || !s.start || !s.end) throw fail(400, 'Give the sprint a name, a first day and a last day.');
    if (s.start > s.end) throw fail(400, 'The last day is before the first day.');
    const made = toSprints([await gh(token, 'POST', `${R}/milestones`, sprintBody(s))])[0]; await own.sprint(made.n, s); return json({ ...made, name: s.name, goal: s.goal }, 201);
  }
  if (hit = /^sprints\/(\d+)$/.exec(path)) {
    const old = (await sprints()).find(s => s.n === +hit[1]); if (!old) throw fail(404, 'That sprint was removed.');
    if (m === 'DELETE') { await gh(token, 'DELETE', `${R}/milestones/${old.n}`); await own.dropSprint(old.n); return json({}); } // its tasks stay, outside any sprint
    if (m === 'PATCH') {
      const p = cleanSprint(body), s = { ...old, ...p }; if (!Object.keys(p).length) throw fail(400, 'Nothing to change.');
      if (s.start && s.end && s.start > s.end) throw fail(400, 'The last day is before the first day.');
const days = 'start' in p || 'end' in p, send = { ...(days && sprintBody(s)), ...('done' in p && { state: p.done ? 'closed' : 'open' }) };
      if ('name' in p || 'goal' in p) await own.sprint(old.n, s);
      if (Object.keys(send).length) await gh(token, 'PATCH', `${R}/milestones/${old.n}`, send); return json(s);
    }
  }
  if (m === 'POST' && path === 'checkins') {
    const c = { date: str(body.date, 10, 'date'), did: str(body.did, 400, 'first line'), next: str(body.next, 400, 'second line'), block: str(body.block, 400, 'third line') };
    if (!isDay(c.date)) throw fail(400, 'Check the date and try again.');
    if (!c.did || !c.next) throw fail(400, 'Fill in what you did and what is next.');
    return json(await own.checkin(login, c), 201);
  }
  throw fail(404, 'That page does not exist.');
}

// One-time setup: GitHub creates the sign-in app from a form we fill in, and hands its keys straight to this server.
async function setup(req, env, url) {
  if (await env.CONFIG.get('app')) return page('Already set up', '<p>The dashboard is connected to GitHub.</p><p style="margin-top:16px"><a class="btn main" href="/">Open the dashboard</a></p>');
  if (url.pathname === '/setup') {
    if (!env.SETUP_KEY || !await same(url.searchParams.get('key'), env.SETUP_KEY)) return page('Setup link needed', '<p>Open the full setup link you were given.</p>', 403);
    const state = b64(crypto.getRandomValues(new Uint8Array(24)));
    const manifest = { name: `Jam dashboard ${state.replace(/[^a-z0-9]/gi, '').slice(0, 6)}`, url: url.origin, redirect_url: url.origin + '/setup/done', callback_urls: [url.origin + '/callback'], setup_url: url.origin + '/', description: 'Lets the game jam dashboard read and update tasks.', public: true, default_permissions: { issues: 'write', metadata: 'read' } };
    const r = page('Connect to GitHub', `<p>This creates the sign-in for your dashboard. GitHub shows one green button. Press it, then pick the game's repo on the next page.</p><form method="post" action="https://github.com/settings/apps/new?state=${state}" style="margin-top:18px"><input type="hidden" name="manifest" value="${esc(JSON.stringify(manifest))}"><button class="btn main">Continue to GitHub</button></form>`);
    r.headers.append('set-cookie', setCookie('setup', await seal({ state, exp: Date.now() + 36e5 }, env.SESSION_KEY, 'setup'), 3600)); return r;
  }
  if (url.pathname === '/setup/done') {
    const s = await unseal(cookie(req, '__Host-setup') || '', env.SESSION_KEY, 'setup'), code = url.searchParams.get('code') || '';
    if (!s || !await same(s.state, url.searchParams.get('state')) || !/^[\w-]+$/.test(code)) return page('That link expired', '<p>Open the setup link again and start over.</p>', 400);
    const a = await gh(null, 'POST', `/app-manifests/${code}/conversions`);
    if (!allowed(env)[0] || a.owner?.login?.toLowerCase() !== allowed(env)[0]) return page('Wrong GitHub account', '<p>Only the owner of the game can set this up. Sign in to GitHub as the owner, then open the setup link again.</p>', 403);
    await env.CONFIG.put('app', await seal({ client_id: a.client_id, client_secret: a.client_secret, slug: a.slug, exp: 8e15 }, env.SESSION_KEY, 'app'));
    return go(`https://github.com/apps/${encodeURIComponent(a.slug)}/installations/new`, setCookie('setup', '', 0));
  }
  return page('Not found', '<p>That page does not exist.</p>', 404);
}

// Cancels a person's key at GitHub, so a copied cookie is useless after signing out.
const revoke = (a, token) => fetch(`https://api.github.com/applications/${a.client_id}/token`, { method: 'DELETE', headers: { authorization: 'Basic ' + btoa(`${a.client_id}:${a.client_secret}`), accept: 'application/vnd.github+json', 'user-agent': 'game-jam-dashboard', 'content-type': 'application/json' }, body: JSON.stringify({ access_token: token }) }).catch(() => null);

export async function handle(req, env) {
  const url = new URL(req.url), p = url.pathname;
  if (p === '/setup' || p.startsWith('/setup/')) return setup(req, env, url);
  const app = async () => { const v = await env.CONFIG.get('app'); const a = v && await unseal(v, env.SESSION_KEY, 'app'); if (!a) throw fail(503, 'The dashboard is not connected to GitHub yet.', { setup: true }); return a; };
  if (p === '/login') {
    const a = await app(), state = b64(crypto.getRandomValues(new Uint8Array(24))), verifier = b64(crypto.getRandomValues(new Uint8Array(32)));
    return go('https://github.com/login/oauth/authorize?' + new URLSearchParams({ client_id: a.client_id, redirect_uri: url.origin + '/callback', state, code_challenge: b64(await crypto.subtle.digest('SHA-256', enc.encode(verifier))), code_challenge_method: 'S256' }), setCookie('login', await seal({ state, verifier, exp: Date.now() + 6e5 }, env.SESSION_KEY, 'login'), 600));
  }
  if (p === '/callback') {
    const a = await app(), s = await unseal(cookie(req, '__Host-login') || '', env.SESSION_KEY, 'login');
    if (!s || !url.searchParams.get('code') || !await same(s.state, url.searchParams.get('state'))) return page('Sign-in did not finish', '<p><a class="btn main" href="/login">Try again</a></p>', 400);
    const r = await fetch('https://github.com/login/oauth/access_token', { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'game-jam-dashboard' }, body: JSON.stringify({ client_id: a.client_id, client_secret: a.client_secret, code: url.searchParams.get('code'), redirect_uri: url.origin + '/callback', code_verifier: s.verifier }) });
    const t = await r.json().catch(() => ({})); if (!t.access_token) return page('Sign-in did not finish', '<p><a class="btn main" href="/login">Try again</a></p>', 400);
    const me = await gh(t.access_token, 'GET', '/user');
    if (!onList(env, me.login) || !await canUse(t.access_token, env.REPO, me.login)) { await revoke(a, t.access_token); return page('You are not on the team yet', `<p>You signed in as ${esc(me.login)}. Ask for an invite to the game on GitHub, accept it, then sign in again.</p><p style="margin-top:16px"><a class="btn main" href="/login">Sign in again</a></p>`, 403); }
    const life = Math.min(+t.expires_in || 28800, 28800) - 60;
    return go('/', setCookie('session', await seal({ token: t.access_token, login: me.login, exp: Date.now() + life * 1000 }, env.SESSION_KEY, 'session'), life), setCookie('login', '', 0));
  }
  if (p === '/logout') {
    if (req.method !== 'POST' || req.headers.get('origin') !== url.origin) throw fail(405, 'Use the sign out button on the dashboard.');
    const ses = await unseal(cookie(req, '__Host-session') || '', env.SESSION_KEY, 'session'); if (ses) await revoke(await app(), ses.token);
    return go('/', setCookie('session', '', 0));
  }
  if (p.startsWith('/api/')) {
    await app(); const ses = await unseal(cookie(req, '__Host-session') || '', env.SESSION_KEY, 'session');
    if (!ses) throw fail(401, 'You are signed out.');
    return api(req, env, url, ses);
  }
  return env.ASSETS.fetch(req);
}
const GUARD = {
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; form-action 'self' https://github.com; base-uri 'none'; frame-ancestors 'none'",
  'strict-transport-security': 'max-age=31536000', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin', 'permissions-policy': 'camera=(), microphone=(), geolocation=()', 'cross-origin-opener-policy': 'same-origin',
};
export default { async fetch(req, env) { const r = await answer(req, env), out = new Response(r.body, r); for (const k in GUARD) out.headers.set(k, GUARD[k]); return out; } };
async function answer(req, env) {
  try { return await handle(req, env); } catch (e) {
    if (!e.status) console.error(JSON.stringify({ event: 'error', message: e.message, stack: e.stack }));
    const status = e.status || 500, msg = e.status ? e.message : 'Something went wrong. Try again.';
    return new URL(req.url).pathname.startsWith('/api/') ? json({ error: msg, ...e.extra }, status) : page('Something went wrong', `<p>${esc(msg)}</p>`, status);
  }
}
