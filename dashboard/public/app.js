{
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const demo = document.querySelector('meta[name=data-source]').content === 'demo', store = demo ? demoStore() : liveStore;
const GOALS = [
  { title: 'One small, ugly version you can play', text: 'Is the main thing fun? If not, change the idea now.', dates: 'Jan 1 to 7' },
  { title: 'The full game, start to finish', text: 'Every part is there, and all of it is still rough.', dates: 'Jan 8 to 14' },
  { title: 'Make it good', text: 'Looks, sound and 30 minutes of play. Somebody new tries it.', dates: 'Jan 15 to 21' },
  { title: 'Finish and hand it in', text: 'No new features. Fix bugs, make the trailer, and hand it in a day or two early.', dates: 'Jan 22 to 28' },
];
const LANES = [['todo', 'To do', 'Picked for this week'], ['doing', 'Doing', 'Someone is on it now'], ['look', 'Needs a look', 'Ready for the others to try'], ['done', 'Done', 'It works in the game']];
const TABS = [['board', 'Board'], ['check-in', 'Daily check-in'], ['ideas', 'Ideas'], ['pick', 'Pick next week']];
const laneName = s => LANES.find(l => l[0] === s)[1];
const dayNo = () => Math.round((Date.parse(localDay()) - Date.parse('2026-12-31')) / 864e5); // Jan 1 is day 1
const thisWeek = () => Math.min(4, Math.max(1, Math.ceil(dayNo() / 7)));
let S = null, week = thisWeek(), who = null, stuckOnly = false, tab = 'board', open = null, draft = {}, busy = 0, toastT, last = '';
try { draft = JSON.parse(localStorage.getItem('checkin-draft')) || {}; } catch {}
if (draft.date !== localDay()) draft = {};

const person = l => S.people.find(p => p.login === l) || { login: l, name: l };
const face = l => { if (!l) return '<span class="face none" title="Nobody yet">?</span>'; const i = S.people.findIndex(p => p.login === l), n = person(l).name.replace(/^dr\.?\s+/i, ''); return `<span class="face c${i < 0 ? 9 : i % 4}" title="${esc(person(l).name)}">${esc(n[0].toUpperCase())}</span>`; };
const inWeek = n => S.tasks.filter(t => t.week === n && !t.idea);
const options = (list, v) => list.map(([k, n]) => `<option value="${esc(k)}"${String(k) === String(v ?? '') ? ' selected' : ''}>${esc(n)}</option>`).join('');

function toast(text, undo) { const el = $('toast'); el.textContent = text; if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = () => { el.hidden = true; undo(); }; el.append(b); } el.hidden = false; if (el.showPopover) { try { el.hidePopover(); } catch {} el.showPopover(); } clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 6500); }
function problem(e) {
  if (e.status === 401) { $('note').innerHTML = '<div class="wrap">You are signed out. <a href="/login">Sign in with GitHub</a> to carry on.</div>'; $('note').hidden = false; }
  else toast(e.message);
}
// Show the change at once, then save it. Put it back if GitHub refuses.
async function change(n, patch, msg, undoable = true) {
  const t = S.tasks.find(t => t.n === n), was = {}; for (const k in patch) was[k] = t[k];
  Object.assign(t, patch); draw(); busy++;
  try { await store.update(n, patch); toast(msg, undoable && (() => change(n, was, 'Put back', false))); }
  catch (e) { Object.assign(t, was); draw(); problem(e); } finally { busy--; }
}
async function refresh(first) {
  if (!first && (busy || document.hidden || $('dlg').open)) return;
  try {
    const d = await store.load(); if (busy && !first) return;
    const key = JSON.stringify(d); $('note').hidden = true;
    if (key === last) return; last = key; S = d;
    if (first || !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) draw(); else drawTop();
  } catch (e) {
    if (e.status === 401 && first) $('view').innerHTML = '<div class="panel"><h2>Sign in to see your tasks</h2><p style="margin:8px 0 16px">Use the GitHub account that has access to the game.</p><a class="btn main" href="/login">Sign in with GitHub</a></div>';
    else if (first) $('view').innerHTML = `<div class="panel"><p>${esc(e.message)}</p>${e.setup ? '' : '<button class="btn" data-retry style="margin-top:14px">Try again</button>'}</div>`;
    else problem(e);
  }
}

const ISLES = [[140, 128, .78], [430, 150, .95], [735, 122, 1.08], [1050, 142, 1.16]];
const DECOR = [
  '<path d="M-8-34h22v20h-22z" fill="var(--sand2)"/><path d="M-13-32 3-48l16 16z" fill="var(--hot)"/>',
  '<path d="M-34-30h16v18h-16zM6-44h20v32H6z" fill="var(--sand2)"/><path d="M-38-29l12-13 12 13zM2-43l14-15 14 15z" fill="var(--go)"/><path d="M-18-14H6" stroke="var(--ink)" stroke-width="4" stroke-dasharray="5 4"/>',
  '<g fill="none" stroke="var(--sand2)" stroke-width="6" stroke-linecap="round"><path d="M-30-14q-2-20 6-36M24-14q4-16-2-30"/></g><g fill="var(--land2)"><path d="M-24-50q-22-10-28 8 14-6 28-8 20-16 30 6-14-4-30-6-4-20 12-22-2 12-12 22z"/><path d="M22-44q-20-8-24 8 12-6 24-8 18-12 26 6-12-4-26-6-2-16 12-18-2 10-12 18z"/></g>',
  '<path transform="scale(.86)" d="M-30-14v-34h10v8h10v-8h14v8h10v-8h10v34z" fill="var(--sand2)"/><path d="M-4-14v-14q6-8 12 0v14z" fill="var(--ink)"/><path d="M22-41v-15" stroke="var(--ink)" stroke-width="3"/><path d="M22-57l18 6-18 6z" fill="var(--hot)"/>',
];
function drawMap() {
  const d = dayNo(), pts = []; // four stops of seven days each, along one route
  const at = k => { const f = (k - 4) / 7, i = Math.max(0, Math.min(2, Math.floor(f))), u = Math.max(-.36, Math.min(1.36, f - i)), a = ISLES[i], b = ISLES[i + 1]; return [a[0] + (b[0] - a[0]) * u, a[1] + 44 + (b[1] - a[1]) * u + Math.sin(k * .9) * 7]; };
  for (let k = 1; k <= 28; k++) pts.push(at(k));
  const now = at(Math.min(28, Math.max(1, d)));
  $('map').innerHTML = `<svg viewBox="0 0 1200 250" role="group" aria-label="The four weeks"><g fill="none" stroke="var(--foam)" stroke-width="5" stroke-linecap="round"><path d="M270 50q12-9 24 0t24 0M560 44q12-9 24 0t24 0M890 38q12-9 24 0t24 0M262 226q12-9 24 0t24 0M585 232q12-9 24 0t24 0M30 40q12-9 24 0t24 0"/></g>` +
    ISLES.map(([x, y, s], i) => { const all = S ? inWeek(i + 1) : [], done = all.filter(t => t.status === 'done').length, w = S?.weeks.find(w => w.n === i + 1);
      return `<g class="isle" tabindex="0" role="button" data-week="${i + 1}" aria-pressed="${week === i + 1}" aria-label="Week ${i + 1}, ${GOALS[i].dates}, ${done} of ${all.length} done"><g transform="translate(${x} ${y}) scale(${s})"><ellipse class="ring" cy="6" rx="132" ry="58"/><ellipse cy="12" rx="116" ry="44" fill="var(--foam)"/><path d="M-104 8q-4-28 44-32 20-16 62-12 44-6 64 14 42 6 38 32-6 30-60 30-40 12-90 2-52 0-58-34z" fill="var(--sand2)"/><path d="M-104 2q-4-28 44-32 20-16 62-12 44-6 64 14 42 6 38 32-6 26-60 26-40 12-90 2-52 0-58-30z" fill="var(--sand)"/><path d="M-76-4q0-22 42-24 20-14 54-8 34-2 46 12 26 10 10 24-20 12-60 8-40 8-62 0-26 0-30-12z" fill="var(--land)"/>${DECOR[i]}</g><text x="${x}" y="${y - 74 * s}" text-anchor="middle" font-size="23">Week ${i + 1}</text><text x="${x}" y="${Math.min(244, y + 96 * s)}" text-anchor="middle" font-size="16">${w?.done ? 'Goal reached' : all.length ? `${done} of ${all.length} done` : GOALS[i].dates}</text></g>`; }).join('') +
    `<g style="pointer-events:none">${pts.map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="5.5" fill="${k + 1 < d ? 'var(--ink)' : 'var(--bg)'}" stroke="var(--ink)" stroke-width="2.5"/>`).join('')}${d >= 1 && d <= 28 ? `<g transform="translate(${now[0]} ${now[1]})"><g class="pin"><path d="M0-6C-20-30-19-52 0-52S20-30 0-6z" fill="var(--hot)" stroke="var(--ink)" stroke-width="3"/><circle cy="-34" r="7" fill="var(--bg)"/></g></g>` : ''}</g></svg>`;
}
function drawTop() {
  const keep = $('map').scrollLeft; drawMap(); $('map').scrollLeft = keep;
  const g = GOALS[week - 1], all = inWeek(week), done = all.filter(t => t.status === 'done').length, w = S.weeks.find(w => w.n === week), left = 28 - dayNo();
  $('goal').innerHTML = `<div><h2>${g.title}</h2><p>${g.text}</p></div><div class="meter">${all.length ? `${done} of ${all.length} tasks done` : 'No tasks picked yet'}<i><b style="width:${all.length ? done / all.length * 100 : 0}%"></b></i></div><button class="btn" data-goal>${w?.done ? 'Goal reached. Reopen it' : 'We reached this goal'}</button>`;
  const ideas = S.tasks.filter(t => t.idea && t.status !== 'done').length;
  $('tabs').innerHTML = TABS.map(([k, n]) => `<a href="#${k}"${tab === k ? ' aria-current="page"' : ''}>${n}${k === 'ideas' && ideas ? `<small>${ideas}</small>` : ''}</a>`).join('');
  const safe = /^https:\/\//.test(S.playUrl || ''); $('play').hidden = !safe; if (safe) $('play').href = S.playUrl;
  $('foot').innerHTML = (left >= 0 && left < 28 ? `${left === 0 ? 'Last day.' : `${left} day${left === 1 ? '' : 's'} left until Jan 28.`} ` : '') + (demo ? 'These are sample tasks. Changes here are not saved.' : `Everything here is saved as issues on GitHub.${/^https:\/\//.test(S.repoUrl) ? ` <a href="${esc(S.repoUrl)}" target="_blank" rel="noopener" style="color:inherit">Open GitHub</a>` : ''} <form method="post" action="/logout" data-real style="display:inline"><button class="btn plain">Sign out</button></form>`);
}
const card = t => { const i = LANES.findIndex(l => l[0] === t.status), nx = LANES[i + 1];
  return `<article class="card" draggable="true" data-n="${t.n}"><h4><button data-open="${t.n}">${esc(t.title)}</button></h4><div class="meta">${face(t.owner)}${t.stuck && t.status !== 'done' ? '<span class="stuck">Stuck</span>' : ''}${(t.tags || []).slice(0, 2).map(g => `<span>${esc(g)}</span>`).join('')}${t.comments ? `<span>${t.comments} note${t.comments > 1 ? 's' : ''}</span>` : ''}${nx ? `<button class="next" data-move="${t.n}" data-to="${nx[0]}" aria-label="Move ${esc(t.title)} to ${nx[1]}">${{ doing: 'Start', look: 'Ready to try', done: 'Done' }[nx[0]]}</button>` : ''}</div></article>`; };
function boardView() {
  const list = inWeek(week).filter(t => (!who || t.owner === who) && (!stuckOnly || t.stuck));
  const late = week > 1 ? S.tasks.filter(t => t.week && t.week < week && t.week < thisWeek() && t.status !== 'done' && !t.idea) : [];
  return `<div class="bar">${S.people.map(p => `<button class="chip" data-who="${esc(p.login)}" aria-pressed="${who === p.login}">${face(p.login)}${esc(p.name)}</button>`).join('')}<button class="chip t" data-stuck aria-pressed="${stuckOnly}">Only stuck</button></div>` +
    (late.length && week === thisWeek() ? `<div class="wait"><span>${late.length} unfinished task${late.length > 1 ? 's' : ''} left over from an earlier week.</span><button class="btn plain" data-late>Move ${late.length > 1 ? 'them' : 'it'} to this week</button></div>` : '') +
    `<div class="board">${LANES.map(([k, n, h]) => { const c = list.filter(t => t.status === k); return `<section class="lane" data-lane="${k}"><h3><span>${n}</span><span>${c.length}</span></h3><p>${h}</p>${c.map(card).join('')}${k === 'todo' ? '<button class="add" data-new>Add a task</button>' : ''}</section>`; }).join('')}</div>`;
}
const niceDay = s => { const a = localDay(), y = new Date(); y.setDate(y.getDate() - 1); return s === a ? 'Today' : s === localDay(y) ? 'Yesterday' : new Date(s + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); };
function checkView() {
  const today = localDay(), mine = S.checkins.find(c => c.login === S.me && c.date === today), v = { ...(mine || {}), ...draft }, days = [...new Set(S.checkins.map(c => c.date))].sort().reverse();
  const core = S.people.filter(p => !/^ed\b/i.test(p.name)), miss = core.filter(p => !S.checkins.some(c => c.login === p.login && c.date === today));
  return `<div class="two"><form id="ci"><h2>${mine ? 'Update your check-in' : 'Your check-in for today'}</h2><p class="lead">Three short lines, once a day.</p>
    <label>What I did<input id="ci-did" name="did" maxlength="400" required autocomplete="off" value="${esc(v.did)}"></label><label>What's next<input id="ci-next" name="next" maxlength="400" required autocomplete="off" value="${esc(v.next)}"></label><label>What's blocking me<small>Leave it empty if nothing is.</small><input id="ci-block" name="block" maxlength="400" autocomplete="off" value="${esc(v.block)}"></label><button class="btn main">${mine ? 'Update check-in' : 'Send check-in'}</button></form>
    <div>${core.length ? `<div class="wait">${miss.length ? `Still to check in today: ${miss.map(p => `<span style="display:inline-flex;gap:8px;align-items:center">${face(p.login)}${esc(p.name)}</span>`).join('')}` : 'Everyone has checked in today.'}</div>` : ''}${days.slice(0, 14).map(d => `<h3 class="day">${niceDay(d)}</h3>${S.checkins.filter(c => c.date === d).map(c => `<div class="say">${face(c.login)}<div><strong>${esc(person(c.login).name)}</strong><dl><dt>Did</dt><dd>${esc(c.did)}</dd><dt>Next</dt><dd>${esc(c.next)}</dd><dt>Blocking</dt><dd class="${c.block ? 'hot' : ''}">${esc(c.block || 'Nothing')}</dd></dl></div></div>`).join('')}`).join('') || '<p class="empty">No check-ins yet. Send the first one.</p>'}</div></div>`;
}
const row = (t, btn) => `<div class="row">${t.idea ? '' : face(t.owner)}<div><button class="t" data-open="${t.n}">${esc(t.title)}</button><p>${t.idea ? `Idea from ${esc(person(t.by).name || 'the team')}` : t.week ? (t.week < thisWeek() ? `Left over from week ${t.week}` : `Planned for week ${t.week}`) : 'Not in any week yet'}</p></div>${btn}</div>`;
function ideasView() {
  const list = S.tasks.filter(t => t.idea && t.status !== 'done');
  return `<div style="max-width:800px"><div class="two" style="display:block"><h2>Ideas</h2><p class="lead">New ideas wait here and stay out of the game until you pick them in the weekly session.</p></div><form class="quick" id="qi"><input id="qi-t" aria-label="New idea" placeholder="Write down an idea" maxlength="200" required autocomplete="off"><button class="btn main">Add idea</button></form>${list.map(t => row(t, `<button class="btn plain" data-drop="${t.n}">Let it go</button>`)).join('') || '<p class="empty">No ideas yet. Add the first one above.</p>'}</div>`;
}
const pickWeek = () => Math.min(4, Math.max(week, thisWeek()) === thisWeek() ? thisWeek() + 1 : week);
function pickView() {
  const w = pickWeek(), picks = inWeek(w), pool = S.tasks.filter(t => t.status !== 'done' && !picks.includes(t) && (t.idea || !t.week || t.week < w));
  pool.sort((a, b) => a.idea - b.idea);
  return `<div class="two" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr))"><div><h2>What you could pick</h2><p class="lead">Play the game together first. Then choose the few things that would help most.</p>${pool.map(t => row(t, `<button class="btn" data-pick="${t.n}">Pick</button>`)).join('') || '<p class="empty">Nothing is waiting. Add a task or an idea first.</p>'}</div>
    <div class="panel"><h2>Week ${w} picks</h2><p class="lead">${GOALS[w - 1].title}. ${GOALS[w - 1].dates}.</p>${w === 4 ? '<p style="margin-bottom:12px"><strong>No new features this week.</strong> Pick bug fixes, the trailer and the hand-in.</p>' : ''}${picks.map(t => `<div class="row">${face(t.owner)}<div><button class="t" data-open="${t.n}">${esc(t.title)}</button><p>${t.owner ? esc(person(t.owner).name) : 'Nobody has taken this yet'}</p></div><button class="btn plain" data-unpick="${t.n}">Take out</button></div>`).join('') || '<p class="empty">Nothing picked yet.</p>'}${picks.length > 8 ? `<p class="empty">That is ${picks.length} tasks. Two people usually finish fewer than that in a week.</p>` : ''}</div></div>`;
}
function draw() { if (!S) return; drawTop(); const x = document.querySelector('.board')?.scrollLeft; $('view').innerHTML = { board: boardView, 'check-in': checkView, ideas: ideasView, pick: pickView }[tab](); if (x) document.querySelector('.board')?.scrollTo(x, 0); }

function edit(t) {
  const isNew = !t.n; open = t; const d = $('dlg');
  d.innerHTML = `<form id="ef"><h2 id="dt">${isNew ? 'Add a task' : t.idea ? 'Idea' : 'Task'}</h2><label>What needs to happen?<input id="e-title" maxlength="200" required autocomplete="off" value="${esc(t.title)}"></label>
  <label>Details<small>How will you know it is finished?</small><textarea id="e-notes" rows="3" maxlength="20000">${esc(t.notes)}</textarea></label>
  <div class="grid2"><label>Who<select id="e-owner">${options([['', 'Nobody yet'], ...S.people.map(p => [p.login, p.name])], t.owner)}</select></label><label>When<select id="e-week">${options([...GOALS.map((g, i) => [i + 1, `Week ${i + 1}, ${g.dates}`]), ['', 'Not in any week yet'], ['idea', 'Ideas list']], t.idea ? 'idea' : t.week)}</select></label>
  <label>Progress<select id="e-status">${options(LANES, t.status)}</select></label><label>Game folder<input id="e-folder" maxlength="120" autocomplete="off" placeholder="features/player" value="${esc(t.folder)}"></label></div>
  <label class="check"><input type="checkbox" id="e-stuck"${t.stuck ? ' checked' : ''}>We are stuck on this</label>
  <div class="acts"><button class="btn main">${isNew ? 'Add task' : 'Save changes'}</button><button type="button" class="btn" data-close>Close</button>${/^https:\/\//.test(t.url || '') ? `<a class="btn plain" href="${esc(t.url)}" target="_blank" rel="noopener">See it on GitHub</a>` : ''}</div></form>${isNew ? '' : '<section class="talk"><h3 style="margin-bottom:10px">Notes</h3><div id="cl">Loading notes.</div><form class="quick" id="cf" style="margin:0"><input id="c-t" aria-label="Write a note" placeholder="Write a note for the team" maxlength="5000" required autocomplete="off"><button class="btn">Add note</button></form></section>'}`;
  d.showModal(); if (isNew) $('e-title').focus(); else loadNotes(t.n);
}
async function loadNotes(n) {
  try { const c = await store.comments(n); if (open?.n !== n || !$('cl')) return; $('cl').innerHTML = c.map(x => `<div><strong>${esc(person(x.login).name)}</strong> <span style="color:var(--soft)">${new Date(x.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span><p>${esc(x.text)}</p></div>`).join('') || '<p class="empty" style="padding:0">No notes yet.</p>'; }
  catch (e) { if ($('cl')) $('cl').textContent = e.message; }
}
const newTask = () => S && edit({ title: '', notes: '', owner: null, week: tab === 'ideas' ? null : tab === 'pick' ? pickWeek() : week, status: 'todo', folder: '', idea: tab === 'ideas' });
async function create(t, msg, btn) { btn.disabled = true; busy++; try { const k = await store.create(t); S.tasks.push(k); draw(); toast(msg); return true; } catch (e) { problem(e); } finally { busy--; btn.disabled = false; } }

addEventListener('submit', async ev => {
  if (ev.target.matches('[data-real]')) return;
  ev.preventDefault(); const f = ev.target, btn = ev.submitter || f.querySelector('button');
  if (f.id === 'ef') {
    const w = $('e-week').value, v = { title: $('e-title').value.trim(), notes: $('e-notes').value.trim(), owner: $('e-owner').value || null, week: +w || null, idea: w === 'idea', status: $('e-status').value, folder: $('e-folder').value.trim(), stuck: $('e-stuck').checked };
    if (!v.title) return;
    if (!open.n) { if (await create(v, v.idea ? 'Idea added' : 'Task added', btn)) $('dlg').close(); return; }
    const p = {}; for (const k in v) if ((v[k] ?? '') !== (open[k] ?? '')) p[k] = v[k];
    const n = open.n; $('dlg').close(); if (Object.keys(p).length) change(n, p, 'Changes saved');
  } else if (f.id === 'cf') {
    const i = $('c-t'), n = open.n; btn.disabled = true;
    try { await store.comment(n, i.value.trim()); i.value = ''; S.tasks.find(t => t.n === n).comments++; await loadNotes(n); } catch (e) { problem(e); } btn.disabled = false;
  } else if (f.id === 'qi') { const i = $('qi-t'); if (i.value.trim() && await create({ title: i.value.trim(), idea: true }, 'Idea added', btn)) $('qi-t').focus(); }
  else if (f.id === 'ci') {
    btn.disabled = true; busy++;
    try { const c = await store.checkin({ date: localDay(), did: f.did.value.trim(), next: f.next.value.trim(), block: f.block.value.trim() }); S.checkins = [c, ...S.checkins.filter(x => !(x.login === c.login && x.date === c.date))]; draft = {}; try { localStorage.removeItem('checkin-draft'); } catch {} draw(); toast('Check-in sent'); }
    catch (e) { problem(e); btn.disabled = false; } finally { busy--; }
  }
});
addEventListener('input', e => { if (e.target.form?.id === 'ci') { draft = { ...draft, date: localDay(), [e.target.name]: e.target.value }; try { localStorage.setItem('checkin-draft', JSON.stringify(draft)); } catch {} } });
addEventListener('click', async e => {
  const q = s => e.target.closest?.(s), by = n => S.tasks.find(t => t.n === +n); let b;
  if (b = q('[data-retry]')) return refresh(true);
  if (!S) return;
  if (b = q('[data-open]')) edit(by(b.dataset.open));
  else if (b = q('[data-move]')) change(+b.dataset.move, { status: b.dataset.to, ...(b.dataset.to === 'done' ? { stuck: false } : {}), ...(b.dataset.to === 'doing' && !by(b.dataset.move).owner && S.people.some(p => p.login === S.me) ? { owner: S.me } : {}) }, `Moved to ${laneName(b.dataset.to)}`);
  else if (q('[data-new],#new')) newTask();
  else if (q('[data-close]')) $('dlg').close();
  else if (b = q('[data-who]')) { who = who === b.dataset.who ? null : b.dataset.who; draw(); }
  else if (q('[data-stuck]')) { stuckOnly = !stuckOnly; draw(); }
  else if (b = q('.isle')) { week = +b.dataset.week; draw(); }
  else if (b = q('[data-pick]')) change(+b.dataset.pick, { week: pickWeek(), idea: false }, `Picked for week ${pickWeek()}`);
  else if (b = q('[data-unpick]')) change(+b.dataset.unpick, { week: null }, 'Taken out of the week');
  else if (b = q('[data-drop]')) change(+b.dataset.drop, { status: 'done' }, 'Idea let go');
  else if (q('[data-late]')) { for (const t of S.tasks.filter(t => t.week && t.week < week && t.status !== 'done' && !t.idea)) await change(t.n, { week }, 'Moved to this week', false); }
  else if (q('[data-goal]')) { const w = S.weeks.find(w => w.n === week); busy++; w.done = !w.done; draw(); try { await store.week(week, w.done); toast(w.done ? `Week ${week} goal reached` : `Week ${week} reopened`); } catch (x) { w.done = !w.done; draw(); problem(x); } finally { busy--; } }
});
addEventListener('keydown', e => { const b = e.target.closest?.('.isle'); if (b && /^(Enter| )$/.test(e.key)) { e.preventDefault(); week = +b.dataset.week; draw(); document.querySelector(`.isle[data-week="${week}"]`).focus(); } });
let held = null; const lane = e => e.target.closest?.('.lane');
addEventListener('dragstart', e => { const c = e.target.closest?.('.card'); if (c) { held = +c.dataset.n; c.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.dataset.n); } });
addEventListener('dragend', () => { held = null; document.querySelectorAll('.drag,.over').forEach(x => x.classList.remove('drag', 'over')); });
addEventListener('dragover', e => { const l = lane(e); document.querySelectorAll('.over').forEach(x => x !== l && x.classList.remove('over')); if (held && l) { e.preventDefault(); l.classList.add('over'); } });
addEventListener('drop', e => { const l = lane(e); if (!held || !l) return; e.preventDefault(); const to = l.dataset.lane, n = held; if (S.tasks.find(t => t.n === n).status !== to) change(n, { status: to, ...(to === 'done' ? { stuck: false } : {}) }, `Moved to ${laneName(to)}`); });
const route = () => { const h = location.hash.slice(1); tab = TABS.some(t => t[0] === h) ? h : 'board'; draw(); };
addEventListener('hashchange', route); document.addEventListener('visibilitychange', () => refresh());
route(); drawMap(); refresh(true).then(() => { const m = $('map'); m.scrollLeft = (ISLES[week - 1][0] / 1200) * m.scrollWidth - m.clientWidth / 2; });
if (!demo) setInterval(refresh, 20000);
}
