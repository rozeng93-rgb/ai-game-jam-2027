// The dashboard's server. It signs people in with their own GitHub account and talks to GitHub for them.
// No GitHub token ever reaches the page: each person's token lives encrypted in an HttpOnly cookie.
import { LABEL, WEEKS, isTask, toTask, toIssuePatch, joinBody, labelsFor, milestoneFor, weekOfMilestone, checkinBody, parseCheckin } from './map.js';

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
const page = (title, body, status = 200) => new Response(`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title><link rel="stylesheet" href="/style.css"><body class="sea"><main class="wrap" style="max-width:640px;padding-top:10vh"><div style="background:var(--bg);border-radius:18px;padding:28px"><h1 style="font-size:28px;margin-bottom:12px">${esc(title)}</h1>${body}</div></main>`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });

async function gh(token, method, path, body) {
  const r = await fetch(path.startsWith('https://') ? path : 'https://api.github.com' + path, { method, headers: { ...(token && { authorization: 'Bearer ' + token }), accept: 'application/vnd.github+json', 'user-agent': 'game-jam-dashboard', 'x-github-api-version': '2022-11-28', ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
  if (r.ok) return r.status === 204 ? null : r.json();
  const msg = (await r.json().catch(() => ({}))).message || '';
  console.error(JSON.stringify({ event: 'github_error', method, path: path.split('?')[0].replace(/app-manifests\/.*/, 'app-manifests'), status: r.status, msg }));
  if (r.status === 401) throw fail(401, 'You are signed out.');
  if (r.status === 429 || (r.status === 403 && /rate limit/i.test(msg))) throw fail(429, 'GitHub asked us to slow down. Wait a minute and try again.');
  if (r.status === 403 || r.status === 404) throw fail(403, 'GitHub did not allow that. Check that you have been invited to the game and accepted.');
  if (r.status === 422) throw fail(422, 'GitHub could not save that. Check the person and the week, then try again.');
  throw fail(502, 'GitHub is not answering right now. Try again in a minute.');
}
async function all(token, path) { const out = []; for (let p = 1; p <= 10; p++) { const d = await gh(token, 'GET', `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${p}`); out.push(...d); if (d.length < 100) break; } return out; }

const names = new Map(); // public profile names only
const profile = async (token, login) => { if (!names.has(login)) names.set(login, (await gh(token, 'GET', '/users/' + encodeURIComponent(login)).catch(() => null))?.name || login); return { login, name: names.get(login) }; };

// The allowlist: GitHub usernames in TEAM, the owner first. Nobody gets in when it is empty.
const allowed = env => String(env.TEAM || '').toLowerCase().split(/[\s,]+/).filter(Boolean);
const onList = (env, login) => allowed(env).includes(String(login || '').toLowerCase());

// Who may use the dashboard: people who can push to the game's repo. This matters on a public repo, where anyone can open issues.
async function canUse(token, repo, login) {
  const r = await gh(token, 'GET', `/repos/${repo}`).catch(e => { if (e.status === 403) return null; throw e; }); if (!r || r.permissions?.push) return !!r;
  const c = await gh(token, 'GET', `/repos/${repo}/collaborators/${login}/permission`).catch(e => { if (e.status === 403) return null; throw e; });
  return ['admin', 'write'].includes(c?.permission);
}

const str = (v, max, name) => { if (typeof v !== 'string' || v.length > max) throw fail(400, `Check the ${name} and try again.`); return v.trim(); };
export function cleanTask(b) {
  const o = {};
  if ('title' in b) { o.title = str(b.title, 200, 'title'); if (!o.title) throw fail(400, 'Give the task a title.'); }
  if ('notes' in b) o.notes = str(b.notes, 20000, 'details');
  if ('folder' in b) { o.folder = str(b.folder, 120, 'game folder'); if (/[`\n]/.test(o.folder)) throw fail(400, 'Check the game folder and try again.'); }
  if ('owner' in b) { if (b.owner !== null && !/^[A-Za-z0-9-]{1,39}$/.test(b.owner)) throw fail(400, 'Check who the task is for.'); o.owner = b.owner; }
  if ('week' in b) { if (b.week !== null && ![1, 2, 3, 4].includes(b.week)) throw fail(400, 'Pick one of the four weeks.'); o.week = b.week; }
  if ('status' in b) { if (!['todo', 'doing', 'look', 'done'].includes(b.status)) throw fail(400, 'Pick one of the four columns.'); o.status = b.status; }
  for (const k of ['stuck', 'idea']) if (k in b) o[k] = b[k] === true;
  return o;
}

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
  const milestones = () => gh(token, 'GET', `${R}/milestones?state=all&per_page=100`);
  const checkIssues = async () => (await all(token, `${R}/issues?state=all&labels=${encodeURIComponent(LABEL.checkins)}`)).filter(i => !i.pull_request && ours(i));
  const readCheckins = async issues => (await Promise.all(issues.filter(i => i.comments).map(i => all(token, `${R}/issues/${i.number}/comments`)))).flat().filter(ours).map(parseCheckin).filter(Boolean);
  const oneTask = async n => { const i = await gh(token, 'GET', `${R}/issues/${n}`); if (!isTask(i) || !ours(i)) throw fail(404, 'That task is not on the board.'); return i; };

  if (m === 'GET' && path === 'state') {
    const [every, ms] = await Promise.all([all(token, `${R}/issues?state=all`), milestones()]), issues = every.filter(ours);
    const checkins = await readCheckins(issues.filter(i => !i.pull_request && i.labels.some(l => l.name === LABEL.checkins)));
    return json({ me: login, people: await Promise.all(team.map(p => profile(token, p.login))), tasks: issues.filter(isTask).map(toTask), weeks: WEEKS.map(w => { const x = ms.find(k => weekOfMilestone(k) === w.n); return { n: w.n, done: x?.state === 'closed' }; }), checkins: checkins.sort((a, b) => b.at.localeCompare(a.at)), playUrl: env.PLAY_URL || '', repoUrl: `https://github.com/${env.REPO}/issues` });
  }
  if (m === 'POST' && path === 'tasks') {
    const t = { notes: '', folder: '', owner: null, week: null, status: 'todo', stuck: false, idea: false, ...cleanTask(body) };
    if (!t.title) throw fail(400, 'Give the task a title.');
    let i = await gh(token, 'POST', `${R}/issues`, { title: t.title, body: joinBody(t.notes, t.folder), labels: labelsFor(t), ...(t.owner && { assignees: [t.owner] }), ...(t.week && { milestone: milestoneFor(t.week, await milestones()) }) });
    if (t.status === 'done') i = await gh(token, 'PATCH', `${R}/issues/${i.number}`, { state: 'closed' });
    return json(toTask(i), 201);
  }
  let hit;
  if (hit = /^tasks\/(\d+)$/.exec(path)) if (m === 'PATCH') {
    const patch = cleanTask(body); if (!Object.keys(patch).length) throw fail(400, 'Nothing to change.');
    const [i, ms] = await Promise.all([oneTask(hit[1]), patch.week ? milestones() : []]);
    return json(toTask(await gh(token, 'PATCH', `${R}/issues/${hit[1]}`, toIssuePatch(i, patch, ms))));
  }
  if (hit = /^tasks\/(\d+)\/comments$/.exec(path)) {
    const shape = c => ({ id: c.id, login: c.user?.login, text: c.body, at: c.created_at });
    if (m === 'GET') { await oneTask(hit[1]); return json((await all(token, `${R}/issues/${hit[1]}/comments`)).filter(ours).map(shape)); }
    if (m === 'POST') { const text = str(body.text, 5000, 'note'); if (!text) throw fail(400, 'Write the note first.'); await oneTask(hit[1]); return json(shape(await gh(token, 'POST', `${R}/issues/${hit[1]}/comments`, { body: text })), 201); }
  }
  if (m === 'POST' && path === 'checkins') {
    const c = { date: str(body.date, 10, 'date'), did: str(body.did, 400, 'first line'), next: str(body.next, 400, 'second line'), block: str(body.block, 400, 'third line') };
    const wk = WEEKS.find(w => c.date >= w.from && c.date <= w.to); if (!/^\d{4}-\d\d-\d\d$/.test(c.date) || !wk) throw fail(400, 'Check-ins run from Jan 1 to Jan 28.');
    if (!c.did || !c.next) throw fail(400, 'Fill in what you did and what is next.');
    const issue = (await checkIssues()).find(i => weekOfMilestone(i.milestone) === wk.n); if (!issue) throw fail(409, `GitHub has no check-in issue for week ${wk.n}.`);
    const mine = (await readCheckins([issue])).find(x => x.login === login && x.date === c.date);
    return json(parseCheckin(await (mine ? gh(token, 'PATCH', `${R}/issues/comments/${mine.id}`, { body: checkinBody(c) }) : gh(token, 'POST', `${R}/issues/${issue.number}/comments`, { body: checkinBody(c) }))), 201);
  }
  if ((hit = /^weeks\/([1-4])$/.exec(path)) && m === 'PATCH') { await gh(token, 'PATCH', `${R}/milestones/${milestoneFor(+hit[1], await milestones())}`, { state: body.done === true ? 'closed' : 'open' }); return json({}); }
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
  'strict-transport-security': 'max-age=31536000', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'permissions-policy': 'camera=(), microphone=(), geolocation=()', 'cross-origin-opener-policy': 'same-origin',
};
export default { async fetch(req, env) { const r = await answer(req, env), out = new Response(r.body, r); for (const k in GUARD) out.headers.set(k, GUARD[k]); return out; } };
async function answer(req, env) {
  try { return await handle(req, env); } catch (e) {
    if (!e.status) console.error(JSON.stringify({ event: 'error', message: e.message, stack: e.stack }));
    const status = e.status || 500, msg = e.status ? e.message : 'Something went wrong. Try again.';
    return new URL(req.url).pathname.startsWith('/api/') ? json({ error: msg, ...e.extra }, status) : page('Something went wrong', `<p>${esc(msg)}</p>`, status);
  }
}
