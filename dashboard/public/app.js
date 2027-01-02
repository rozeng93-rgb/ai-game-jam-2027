{
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const demo = document.querySelector('meta[name=data-source]').content === 'demo', store = demo ? demoStore() : liveStore;
const LANES = [['todo', 'To do'], ['doing', 'Doing'], ['look', 'Needs a look'], ['done', 'Done']];
const TABS = [['board', 'Board'], ['design', 'Design'], ['sprints', 'Sprints'], ['ideas', 'Ideas'], ['check-in', 'Check-in']];
const SECTIONS = { 'the idea': 'What is the game, and why play it?', 'how it plays': 'What do you do, over and over?', 'look and sound': 'What should it look, sound and feel like?', 'story and world': 'Who are you, and where?', 'levels and goals': 'How does it start, get harder and end?', 'questions to settle': 'What do we still need to decide?' };
const KINDS = ['gameplay', 'art', 'sound', 'setup', 'contest'], CLOSES = '2027-01-28';
const laneName = s => LANES.find(l => l[0] === s)[1], cap = t => t ? t[0].toUpperCase() + t.slice(1) : '';
const noon = d => Date.parse(d + 'T12:00:00Z'), between = (a, b) => Math.round((noon(b) - noon(a)) / 864e5), plus = (d, k) => new Date(noon(d) + k * 864e5).toISOString().slice(0, 10);
const md = (d, o) => new Date(d + 'T12:00').toLocaleDateString('en-US', o || { month: 'short', day: 'numeric' });
const dates = s => !s.end ? 'No dates yet' : s.start === s.end ? md(s.end) : `${md(s.start)} to ${s.start.slice(0, 7) === s.end.slice(0, 7) ? +s.end.slice(8) : md(s.end)}`;
const shortName = s => { const t = s.name.split(':')[0].trim() || s.name; return t.length > 20 ? t.slice(0, 19).trim() + '…' : t; };
const sprintNow = () => { const d = localDay(), l = S.sprints.filter(s => s.end); return l.find(s => s.start <= d && d <= s.end) || l.find(s => s.end >= d) || l.at(-1) || S.sprints[0]; };
let S = null, sprint = null, who = null, stuckOnly = false, tab = 'board', open = null, dirty = false, draft = {}, busy = 0, toastT, last = '';
try { draft = JSON.parse(localStorage.getItem('checkin-draft')) || {}; } catch {}
if (draft.date !== localDay()) draft = {};

const person = l => S.people.find(p => p.login === l) || { login: l, name: l };
const face = l => { if (!l) return '<span class="face none" title="Nobody yet">?</span>'; const i = S.people.findIndex(p => p.login === l), n = person(l).name.replace(/^dr\.?\s+/i, ''); return `<span class="face c${i < 0 ? 9 : i % 4}" title="${esc(person(l).name)}">${esc(n[0].toUpperCase())}</span>`; };
const tasks = () => S.tasks.filter(t => !t.gone), notes = () => S.design.filter(d => !d.gone), inSprint = n => tasks().sort((a, b) => a.n - b.n).filter(t => t.sprint === n && !t.idea), spr = n => S.sprints.find(s => s.n === n);
const late = s => s?.end && s.end < localDay();
const sortSprints = () => S.sprints.sort((a, b) => (a.end || '9').localeCompare(b.end || '9') || a.n - b.n);
const noteBy = n => S.design.find(d => d.n === n), pitch = () => notes().filter(d => d.section === 'pitch').sort((a, b) => a.n - b.n)[0];
const links = t => esc(t).replace(/\[([^\]\n]+)\]\((https:\/\/[^\s<>()]+)\)|(https:\/\/[^\s<>&]+(?:&#38;[^\s<>&]+)*)/g, (_, name, to, bare) => `<a href="${to || bare}" target="_blank" rel="noopener noreferrer">${name || bare}</a>`).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/`([^`\n]+)`/g, '<code>$1</code>');
const TICK = /^(\s*[-*] \[)([ xX])(\] )(.*)$/;
const ticks = t => { const l = (t || '').split('\n').map(x => TICK.exec(x)).filter(Boolean); return l.length ? [l.filter(m => m[2] !== ' ').length, l.length] : null; };
const rich = t => t.split('\n').map((x, i) => { const m = TICK.exec(x); return m ? `<label class="tick"><input type="checkbox" data-tick="${i}"${m[2] !== ' ' ? ' checked' : ''}><span>${links(m[4])}</span></label>` : /^\s*[-*] /.test(x) ? `<p class="li">${links(x.replace(/^\s*[-*] /, ''))}</p>` : x.trim() ? `<p>${links(x)}</p>` : ''; }).join('');
const count = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
const options = (list, v) => list.map(([k, n]) => `<option value="${esc(k)}"${String(k) === String(v ?? '') ? ' selected' : ''}>${esc(n)}</option>`).join('');

function toast(text, undo) { const el = $('toast'); el.textContent = text; if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = () => { el.hidden = true; undo(); }; el.append(b); } el.hidden = false; if (el.showPopover) { try { el.hidePopover(); } catch {} el.showPopover(); } clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 6500); }
function problem(e) {
  if (e.status === 401) { $('note').innerHTML = '<div class="wrap">You are signed out. <a href="/login">Sign in with GitHub</a> to carry on.</div>'; $('note').hidden = false; }
  else toast(e.message);
}
// Show the change at once, then save it. Put it back if GitHub refuses.
async function change(n, patch, msg, undoable = true) {
  const list = S.tasks.some(t => t.n === n) ? 'tasks' : 'design', t = S[list].find(t => t.n === n), was = {}; for (const k in patch) was[k] = t[k] ?? false;
  const keeps = !('team' in patch) || patch.team === t.team; Object.assign(t, patch); draw(); busy++;
  try { Object.assign(t, await store.update(list, n, patch)); draw(); toast(msg, undoable && keeps && (() => change(t.n, was, 'Put back', false))); return true; }
  catch (e) { Object.assign(t, was); draw(); problem(e); } finally { busy--; }
}
// Saving from a window waits for GitHub, so nobody loses what they wrote.
async function save(btn, work, msg) {
  btn.disabled = true; busy++;
  try { await work(); dirty = false; $('dlg').close(); draw(); toast(msg); } catch (e) { problem(e); btn.disabled = false; } finally { busy--; }
}
async function refresh(first) {
  if (!first && (busy || document.hidden || $('dlg').open)) return;
  try {
    const d = await store.load(); if (busy && !first) return;
    const key = JSON.stringify(d); $('note').hidden = true;
    if (key === last) return; last = key; S = d; if (!spr(sprint)) sprint = sprintNow()?.n ?? null;
    if (first || !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) draw(); else drawTop();
  } catch (e) {
    if (e.status === 401 && first) $('view').innerHTML = '<div class="panel"><h2>Sign in to see your tasks</h2><p>Use the GitHub account that was invited to the game.</p><a class="btn main" href="/login">Sign in with GitHub</a></div>';
    else if (first) $('view').innerHTML = `<div class="panel"><p>${esc(e.message)}</p>${e.setup ? '' : '<button class="btn" data-retry style="margin-top:14px">Try again</button>'}</div>`;
    else problem(e);
  }
}

const ICON = { board: 'M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v11h-4z', design: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3', sprints: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', ideas: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V15h7v-1.1A6 6 0 0 0 12 3z', 'check-in': 'M4 5h16v11H10l-4 4v-4H4zM8.5 10.5l2.5 2.5 4.5-4.5' };
const WORDS = { design: ['Design', 'What the game is, and what we agreed on. Only the three of you see this.'], sprints: ['Sprints', 'Drag a task to the week it belongs in.'], ideas: ['Ideas', 'Anything we might want later. Only the three of you see this list.'], 'check-in': ['Check-in', 'Three lines a day, so everyone knows what is going on.'] };
// The calendar: one block per sprint, one box per day. Click a block to open its board, or drop a task on it.
function drawStrip() {
  const d = localDay(); $('strip').hidden = !S.sprints.length || !['board', 'sprints'].includes(tab);
  $('strip').innerHTML = S.sprints.map(s => { const all = inSprint(s.n), done = all.filter(t => t.status === 'done').length, n = s.end ? between(s.start, s.end) + 1 : 0;
    return `<button class="seg" data-sprint="${s.n}" style="flex:${Math.max(4, Math.min(n, 14))} 0 0" aria-pressed="${tab === 'board' && sprint === s.n}" aria-label="${esc(s.name)}, ${dates(s)}, ${count(all.length, 'task')}${done ? `, ${done} done` : ''}"><span><b>${esc(shortName(s))}</b><small>${s.done ? 'Goal reached' : !all.length ? 'No tasks' : done === all.length ? 'All done' : done ? `${count(all.length - done, 'task')} left` : count(all.length, 'task')}</small></span><i class="days">${Array.from({ length: Math.min(n, 31) }, (_, k) => { const x = plus(s.start, k); return `<i class="${x < d ? 'past' : x === d ? 'today' : ''}${x === CLOSES ? ' end' : ''}">${n <= 14 ? +x.slice(8) : ''}</i>`; }).join('')}</i></button>`; }).join('');
}
function drawTop() {
  const w = spr(sprint), all = w ? inSprint(w.n) : [], done = all.filter(t => t.status === 'done').length, left = between(localDay(), CLOSES), board = tab === 'board', top = pitch();
  const safe = /^https:\/\//.test(S.playUrl || ''), keep = $('strip').scrollLeft; drawStrip(); $('strip').scrollLeft = keep;
  const [h, p] = WORDS[tab] || (w ? [w.name, w.goal] : ['Board', 'A sprint is a short stretch of days with one goal.']);
  $('head').innerHTML = `<div class="ttl"><h1>${esc(h)}</h1><p>${esc(p)}</p></div><div class="pair">${safe && top ? `<a class="btn" href="${esc(S.playUrl)}" target="_blank" rel="noopener">Play the game</a>` : ''}${tab === 'ideas' ? '' : '<button class="btn main" id="new">Add a task</button>'}</div>`;
  $('goal').hidden = !board;
  $('goal').innerHTML = !board ? '' : w ? `<div class="meter"><span>${!all.length ? 'No tasks in this sprint yet' : done ? `${done} of ${all.length} tasks finished` : `${count(all.length, 'task')}, none finished yet`}</span><i><b style="width:${all.length ? done / all.length * 100 : 0}%"></b></i></div><span class="when">${dates(w)}</span><button class="btn plain" data-goal>${w.done ? 'Goal reached. Reopen it' : 'Mark goal as reached'}</button><button class="btn plain" data-sprint-edit="${w.n}">Change sprint</button>` : '<button class="btn main" data-sprint-new>Add the first sprint</button>';
  const ideas = tasks().filter(t => t.idea && t.status !== 'done').length;
  $('tabs').innerHTML = TABS.map(([k, n]) => `<a href="#${k}"${tab === k ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg>${n}${k === 'ideas' && ideas ? `<small>${ideas}</small>` : ''}</a>`).join('');
  $('game').innerHTML = `<small>Our game</small><b>${top ? esc(top.title) : 'No game picked yet'}</b>`; $('game').hidden = false;
  $('crew').innerHTML = `<h2>Who is on what</h2>` + [...S.people].sort((a, b) => (b.login === S.me) - (a.login === S.me)).map(p => { const on = tasks().filter(t => t.owner === p.login && t.status === 'doing'), next = tasks().filter(t => t.owner === p.login && t.status === 'todo' && !t.idea).length;
    return `<button data-who="${esc(p.login)}" aria-pressed="${board && who === p.login}">${face(p.login)}<span><b>${esc(p.name)}</b><small>${on.length ? esc(on[0].title) + (on.length > 1 ? ` and ${on.length - 1} more` : '') : next ? `${next} to start` : 'Nothing yet'}</small></span></button>`; }).join('');
  $('left').innerHTML = left < 0 ? 'The contest has closed' : left === 0 ? '<b>Today</b> is the last day' : `<b>${left}</b> day${left === 1 ? '' : 's'} <span>until the contest closes</span><span class="short">left</span>`;
  $('foot').innerHTML = $('end').innerHTML = demo ? 'Preview. Changes here are not saved.' : `Signed in as ${esc(person(S.me).name)}. <form method="post" action="/logout" data-real><button class="link">Sign out</button></form>`;
}
const people = () => [['', 'Nobody yet'], ...S.people.map(p => [p.login, p.name])];
const spots = () => [...S.sprints.map(s => [s.n, `${s.name} (${dates(s)})`]), ['', 'Not in a sprint'], ['idea', 'Ideas list']];
const spot = v => v === 'idea' ? { idea: true, team: true, sprint: null } : { idea: false, sprint: +v || null };
const spotName = v => v === 'idea' ? 'the ideas list' : +v ? shortName(spr(+v)) : 'no sprint';
const assign = t => `<label class="over-sel" title="Who is on it: ${esc(t.owner ? person(t.owner).name : 'nobody yet')}">${face(t.owner)}<span>${esc(t.owner ? person(t.owner).name : 'Nobody yet')}</span><select data-assign="${t.n}" aria-label="Who is on ${esc(t.title)}">${options(people(), t.owner)}</select></label>`;
const mover = t => `<label class="over-sel next">Move<select data-spot="${t.n}" aria-label="Move ${esc(t.title)} to">${options(spots(), t.idea ? 'idea' : t.sprint)}</select></label>`;
const card = (t, plan) => { const nx = t.team && t.status === 'doing' ? LANES[3] : LANES[LANES.findIndex(l => l[0] === t.status) + 1], tag = (c, x) => `<span class="${c}">${esc(x)}</span>`;
  const tags = [!t.idea && tag(t.team ? 'kind' : 'kind game', t.team ? 'Team to-do' : 'Game task'), t.stuck && t.status !== 'done' && tag('stuck', 'Stuck'), t.work === 'open' ? tag('work', 'Agent is on it') : t.work === 'live' && t.status !== 'done' && tag('ok', 'In the game'), t.must && tag('must', 'Must have'), t.idea && tag('', 'Idea'), !t.team && t.kind && tag('', cap(t.kind)), ...(t.tags || []).slice(0, 2).map(g => tag('', g)), ticks(t.notes)?.[0] > 0 && tag('', ticks(t.notes).join(' of ') + ' steps done'), t.comments && tag('', `${t.comments} comment${t.comments > 1 ? 's' : ''}`)].filter(Boolean);
  return `<article class="card" draggable="true" data-n="${t.n}"><h4><button data-open="${t.n}">${esc(t.title)}</button></h4>${tags.length ? `<div class="meta">${tags.join('')}</div>` : ''}<div class="meta on">${t.idea ? '' : assign(t)}${plan ? mover(t) : nx ? `<button class="next" data-move="${t.n}" data-to="${nx[0]}" aria-label="Move ${esc(t.title)} to ${nx[1]}">${{ doing: 'Start', look: 'Ready to try', done: 'Done' }[nx[0]]}</button>` : ''}</div></article>`; };
const quickTask = key => `<form class="qa" data-quick="${esc(key)}"><input aria-label="Add a task" placeholder="Add a task" maxlength="200" required autocomplete="off"><div><button class="btn" data-team="1">Team to-do</button><button class="btn" data-team="">Game task</button></div></form>`;
const quickAdd = (key, label, hint = label) => `<form class="qa" data-quick="${esc(key)}"><input aria-label="${esc(label)}" placeholder="${esc(hint)}" maxlength="200" required autocomplete="off"><button class="btn">Add</button></form>`;
const play = () => /^https:\/\//.test(S.playUrl || '') ? `<a class="play" href="${esc(S.playUrl)}" target="_blank" rel="noopener">Play it now</a>` : '';
function boardView() {
  const list = (sprint ? inSprint(sprint) : tasks().filter(t => !t.sprint && !t.idea)).filter(t => (!who || t.owner === who) && (!stuckOnly || t.stuck)), now = sprintNow();
  const left = now && sprint === now.n ? tasks().filter(t => t.sprint && t.sprint !== now.n && late(spr(t.sprint)) && t.status !== 'done' && !t.idea) : [], loose = tasks().filter(t => !t.sprint && !t.idea && t.status !== 'done').length;
  return `<div class="bar"><span class="whos">${S.people.map(p => `<button class="chip" data-who="${esc(p.login)}" aria-pressed="${who === p.login}">${face(p.login)}${esc(p.name)}</button>`).join('')}</span>${who ? `<button class="chip t only" data-who="${esc(who)}" aria-pressed="true">Only ${esc(person(who).name)}. Show everyone</button>` : ''}${stuckOnly || tasks().some(t => t.stuck && t.status !== 'done') ? `<button class="chip t" data-stuck aria-pressed="${stuckOnly}">Only stuck</button>` : ''}${loose && sprint ? `<a class="loose" href="#sprints">${loose} task${loose > 1 ? 's are' : ' is'} not in a sprint</a>` : ''}</div>` +
    (left.length ? `<div class="wait"><span>${left.length} unfinished task${left.length > 1 ? 's' : ''} left over from an earlier sprint.</span><button class="btn plain" data-late>Move ${left.length > 1 ? 'them' : 'it'} to this sprint</button></div>` : '') +
    `<div class="board">${LANES.map(([k, n]) => { const c = list.filter(t => t.status === k); return `<section class="lane" data-lane="${k}"><h3><span><i class="dot ${k}"></i>${n}</span><span>${c.length}</span></h3>${k === 'look' && c.length ? play() : ''}${c.map(t => card(t)).join('') || (k === 'todo' ? '' : `<p class="none">${{ doing: 'Nobody has started anything yet.', look: 'Finished work waits here until one of you tries it.', done: 'Nothing finished yet.' }[k]}</p>`)}${k === 'todo' ? quickTask('task') : ''}</section>`; }).join('')}</div>`;
}
function sprintsView() {
  const loose = tasks().filter(t => !t.sprint && t.status !== 'done').sort((a, b) => a.idea - b.idea), now = sprintNow();
  const lane = (key, head, sub, list, more, extra = '') => `<section class="lane" data-spot="${key}">${head}<p>${sub}</p>${list.map(t => card(t, true)).join('')}${extra}${more}</section>`;
  const waiting = lane('', '<h3><span>Waiting</span></h3>', loose.length ? 'Not in a sprint yet' : 'Every task is in a sprint.', loose, quickTask('loose'));
  return '<div class="board plan">' + (loose.length ? waiting : '') +
    S.sprints.map(s => { const all = inSprint(s.n), todo = all.filter(t => t.status !== 'done'), d = all.length - todo.length; return lane(s.n, `<h3><span>${esc(s.name)}</span><button class="next" data-sprint-edit="${s.n}" aria-label="Change ${esc(s.name)}">Change</button></h3>`, `<b>${dates(s)}${now?.n === s.n && !late(s) && s.start <= localDay() ? ', now' : ''}</b>${s.goal ? `<br>${esc(s.goal)}` : ''}`, todo, quickTask('s' + s.n), d ? `<p class="fine">${d} finished</p>` : ''); }).join('') +
    (loose.length ? '' : waiting) + '<button class="add tall" data-sprint-new>Add a sprint</button></div>';
}
function designView() {
  const top = pitch(), list = notes().filter(d => d.section !== 'pitch'), custom = [...new Set(list.map(d => d.section))].filter(k => !(k in SECTIONS)), done = list.filter(d => d.decided).length;
  const noteCard = d => { const made = tasks().filter(t => t.design === d.n), fin = made.filter(t => t.status === 'done').length;
    return `<article class="card note${d.decided ? ' set' : ''}" draggable="true" data-n="${d.n}"><h4><button data-note="${d.n}">${esc(d.title)}</button></h4>${d.text ? `<p class="text">${links(d.text)}</p>` : ''}<div class="meta">${face(d.by)}${d.decided ? '<span class="ok">Decided</span>' : ''}${made.length ? `<span>${fin} of ${made.length} task${made.length > 1 ? 's' : ''} done</span>` : ''}${d.comments ? `<span>${d.comments} comment${d.comments > 1 ? 's' : ''}</span>` : ''}<button class="next" data-totask="${d.n}" aria-label="Make a task from ${esc(d.title)}">Make a task</button></div></article>`; };
  return `<section class="pitch${top ? '' : ' ask'}">${top ? `<h2>${esc(top.title)}</h2><div class="acts">${list.length ? `<span>${done} of ${list.length} note${list.length > 1 ? 's' : ''} decided</span>` : ''}<button class="btn" data-pitch>Change it</button></div>` : `<h2>What is our game?</h2><p>One sentence is enough. You can change it any time.</p><form class="quick" data-quick="pitch"><input aria-label="Our game in one sentence" placeholder="Our game is about…" maxlength="200" required autocomplete="off"><button class="btn main">Save</button></form>`}</section>` +
    `<div class="sections">${[...Object.keys(SECTIONS), ...custom].map(k => { const here = list.filter(d => d.section === k); return `<section class="lane" data-section="${esc(k)}"><h3><span>${esc(cap(k))}</span>${here.length ? `<span>${here.length}</span>` : ''}</h3>${SECTIONS[k] ? `<p>${SECTIONS[k]}</p>` : ''}${here.map(noteCard).join('')}${quickAdd('d' + k, 'Add a note')}</section>`; }).join('')}</div>`;
}
const niceDay = s => { const a = localDay(), y = new Date(); y.setDate(y.getDate() - 1); return s === a ? 'Today' : s === localDay(y) ? 'Yesterday' : new Date(s + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); };
function checkView() {
  const today = localDay(), mine = S.checkins.find(c => c.login === S.me && c.date === today), v = { ...(mine || {}), ...draft }, days = [...new Set(S.checkins.map(c => c.date))].sort().reverse();
  const core = S.people.filter(p => !/^ed\b/i.test(p.name)), miss = core.filter(p => !S.checkins.some(c => c.login === p.login && c.date === today));
  return `<div class="two"><form id="ci"><h2>${mine ? 'Update your check-in' : 'Your check-in for today'}</h2>
    <label>What I did<input id="ci-did" name="did" maxlength="400" required autocomplete="off" value="${esc(v.did)}"></label><label>What's next<input id="ci-next" name="next" maxlength="400" required autocomplete="off" value="${esc(v.next)}"></label><label>What's blocking me<small>Leave it empty if nothing is.</small><input id="ci-block" name="block" maxlength="400" autocomplete="off" value="${esc(v.block)}"></label><button class="btn main">${mine ? 'Update check-in' : 'Send check-in'}</button></form>
    <div>${core.length ? `<div class="wait">${miss.length ? `Still to check in today: ${miss.map(p => `<span style="display:inline-flex;gap:8px;align-items:center">${face(p.login)}${esc(p.name)}</span>`).join('')}` : 'Everyone has checked in today.'}</div>` : ''}${days.slice(0, 14).map(d => `<h3 class="day">${niceDay(d)}</h3>${S.checkins.filter(c => c.date === d).map(c => `<div class="say">${face(c.login)}<div><strong>${esc(person(c.login).name)}</strong><dl><dt>Did</dt><dd>${esc(c.did)}</dd><dt>Next</dt><dd>${esc(c.next)}</dd><dt>Blocking</dt><dd class="${c.block ? 'hot' : ''}">${esc(c.block || 'Nothing')}</dd></dl></div></div>`).join('')}`).join('') || '<p class="empty">No check-ins yet. Send the first one.</p>'}</div></div>`;
}
const row = (t, btn) => `<div class="row"><div><button class="t" data-open="${t.n}">${esc(t.title)}</button><p>${`Idea from ${esc(person(t.by).name || 'the team')}`}</p></div>${btn}</div>`;
function ideasView() {
  const list = tasks().filter(t => t.idea && t.status !== 'done');
  return `<div class="narrow"><form class="quick" id="qi"><input id="qi-t" aria-label="New idea" placeholder="Write down an idea" maxlength="200" required autocomplete="off"><button class="btn main">Add idea</button></form>${list.map(t => row(t, `${mover(t).replace('next', 'btn')}<button class="btn plain" data-drop="${t.n}">Let it go</button>`)).join('') || '<p class="empty">No ideas yet.</p>'}</div>`;
}
function draw() { if (!S) return; drawTop(); const x = document.querySelector('.board')?.scrollLeft; $('view').innerHTML = { design: designView, board: boardView, sprints: sprintsView, 'check-in': checkView, ideas: ideasView }[tab](); if (x) document.querySelector('.board')?.scrollTo(x, 0); }

const show = (item, html) => { const d = $('dlg'); open = item; dirty = false; d.innerHTML = html; if (!d.open) d.showModal(); };
const acts = (main, t, more = '') => `<div class="acts"><button class="btn main">${main}</button><button type="button" class="btn" data-close>Close</button>${more}</div>${/^https:\/\//.test(t.url || '') ? `<p class="fine">Number ${t.n}. <a href="${esc(t.url)}" target="_blank" rel="noopener">Open on GitHub</a></p>` : ''}`;
const talk = open => `<section class="talk"><h3 style="margin-bottom:10px">Comments</h3><div id="cl">Loading comments.</div><form class="quick" id="cf" style="margin:0"><input id="c-t" aria-label="Write a comment" placeholder="${open ? 'Write a comment. It goes on GitHub too' : 'Write a comment for the team'}" maxlength="5000" required autocomplete="off"><button class="btn">Send</button></form></section>`;
function edit(t, set = {}) {
  const isNew = !t.n, was = t; t = { ...t, ...set }; const from = t.design && noteBy(t.design);
  show(was, `<form id="ef"><h2 id="dt">${isNew ? 'Add a task' : t.idea ? 'Idea' : 'Task'}</h2><label>What needs to happen?<input id="e-title" maxlength="200" required autocomplete="off" value="${esc(t.title)}"></label>
  <fieldset id="e-type"${t.idea ? ' hidden' : ''}><legend>What kind is it?</legend>${[['game', 'Game task', 'Something to build into the game. It goes on GitHub, where anyone can read it. An agent builds it from what you write here, and cannot see your design notes.'], ['team', 'Team to-do', 'Something for the three of you. It stays in this dashboard, and nobody else can see it.']].map(([k, name, w]) => `<label><input type="radio" name="type" value="${k}"${t.idea ? '' : ' required'}${!t.idea && t.team === (k === 'team') ? ' checked' : ''}><span>${name}<small>${w}</small></span></label>`).join('')}</fieldset>
  ${t.notes ? `<div id="e-show" class="rich">${rich(t.notes)}<button type="button" class="link" data-words>Edit the text</button></div>` : ''}<label id="e-words"${t.notes ? ' hidden' : ''}>Details<small>How will you know it is finished?</small><textarea id="e-notes" rows="${t.notes ? 12 : 4}" maxlength="20000">${esc(t.notes)}</textarea></label>${from ? `<p class="from">From the design note <button type="button" class="link" data-note="${from.n}">${esc(from.title)}</button></p>` : ''}
  <div class="grid2"><label>Who is on it<select id="e-owner">${options(people(), t.owner)}</select></label><label>When<select id="e-spot">${options(spots(), t.idea ? 'idea' : t.sprint)}</select></label>
  <label>Progress<select id="e-status">${options(LANES, t.status)}</select></label><label>Kind of work<select id="e-kind">${options([['', 'Not set'], ...[...new Set([...KINDS, ...S.tasks.map(t => t.kind).filter(Boolean)])].map(k => [k, cap(k)])], t.kind)}</select></label></div>
  <div class="grid2"><label class="check"><input type="checkbox" id="e-must"${t.must ? ' checked' : ''}>Must have</label><label class="check"><input type="checkbox" id="e-stuck"${t.stuck ? ' checked' : ''}>We are stuck on this</label></div>
  <details id="e-agent"${t.folder ? ' open' : ''}${t.team === false ? '' : ' hidden'}><summary>For your agent</summary><label>Game folder<small>Where this part of the game lives. You can leave it empty.</small><input id="e-folder" maxlength="120" autocomplete="off" placeholder="game/features/player" value="${esc(t.folder)}"></label></details>
  ${acts(isNew ? 'Add task' : 'Save changes', t, isNew ? '' : '<button type="button" class="btn plain" data-remove>Remove</button>')}</form>${isNew ? '' : talk(!t.team)}`);
  if (Object.keys(set).length) dirty = true; if (isNew) $('e-title').focus(); else loadNotes(t.n);
}
function editNote(d) {
  const made = tasks().filter(t => t.design === d.n), all = [...new Set([...Object.keys(SECTIONS), ...notes().map(x => x.section)])].filter(k => k !== 'pitch');
  show(d, `<form id="df"><h2 id="dt">Design note</h2><label>In a few words<input id="d-title" maxlength="200" required autocomplete="off" value="${esc(d.title)}"></label>
  <label>Say more<small>How it works, why you like it, links to things like it.</small><textarea id="d-text" rows="7" maxlength="20000">${esc(d.text)}</textarea></label>
  <div class="grid2"><label>Section<select id="d-section">${options([...all.map(k => [k, cap(k)]), ['+', 'A new section']], d.section)}</select></label><label id="d-new" hidden>Name the section<input id="d-name" maxlength="40" autocomplete="off"></label></div>
  <label class="check"><input type="checkbox" id="d-decided"${d.decided ? ' checked' : ''}>We agreed on this</label>
  ${made.length ? `<p class="from">Tasks from this note: ${made.map(t => `<button type="button" class="link" data-open="${t.n}">${esc(t.title)}</button> (${laneName(t.status).toLowerCase()})`).join(', ')}</p>` : ''}
  ${acts('Save changes', d, `<button type="button" class="btn" data-totask="${d.n}">Make a task</button><button type="button" class="btn plain" data-remove>Remove</button>`)}</form>${talk()}`); loadNotes(d.n);
}
function editPitch() { const d = pitch(); show(d, `<form id="pf"><h2 id="dt">Our game in one sentence</h2><label>What is the game?<input id="p-title" maxlength="200" required autocomplete="off" value="${esc(d.title)}"></label>${acts('Save', d)}</form>${talk()}`); loadNotes(d.n); }
function editSprint(s) {
  const isNew = !s.n, all = isNew ? [] : inSprint(s.n), other = S.sprints.filter(x => x.n !== s.n);
  show(s, `<form id="sf"><h2 id="dt">${isNew ? 'Add a sprint' : 'Change sprint'}</h2><label>Name<input id="s-name" maxlength="200" required autocomplete="off" value="${esc(s.name)}"></label><label>Goal<small>What should be true when it ends?</small><textarea id="s-goal" rows="2" maxlength="2000">${esc(s.goal)}</textarea></label>
  <div class="grid2"><label>First day<input type="date" id="s-start" required value="${esc(s.start)}"></label><label>Last day<input type="date" id="s-end" required value="${esc(s.end)}"></label></div><p class="fine" id="s-hint"></p>
  <div class="acts"><button class="btn main">${isNew ? 'Add sprint' : 'Save changes'}</button><button type="button" class="btn" data-close>Close</button>${isNew ? '' : '<button type="button" class="btn plain" data-ask>Remove sprint</button>'}</div>
  <div id="s-gone" class="wait" hidden><label style="margin:0;flex:1 1 220px">${all.length ? `Move its ${all.length} task${all.length > 1 ? 's' : ''} to` : 'It has no tasks.'}${all.length ? `<select id="s-to">${options([...other.map(x => [x.n, x.name]), ['', 'Not in a sprint']], '')}</select>` : ''}</label><button type="button" class="btn" data-sprint-gone>Remove it for good</button></div></form>`); hint();
}
function hint() { const a = $('s-start')?.value, b = $('s-end')?.value; if (!$('s-hint')) return; const clash = a && b && S.sprints.find(x => x.n !== open.n && x.end && x.start <= b && a <= x.end); $('s-hint').textContent = !a || !b ? '' : a > b ? 'The last day is before the first day.' : `${between(a, b) + 1} day${a === b ? '' : 's'}.${clash ? ` It overlaps ${clash.name}.` : ''}${b > CLOSES ? ' The contest closes on Jan 28.' : ''}`; }
const newSprint = () => { const end = S.sprints.filter(s => s.end).at(-1)?.end, start = end && end >= localDay() ? plus(end, 1) : localDay(); editSprint({ name: '', goal: '', start, end: plus(start, 6) }); };
async function loadNotes(n) {
  try { const c = await store.comments(n); if (open?.n !== n || !$('cl')) return; $('cl').innerHTML = c.map(x => `<div><strong>${esc(person(x.login).name)}</strong> <span style="color:var(--soft)">${new Date(x.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</span><p>${links(x.text)}</p></div>`).join('') || '<p class="empty" style="padding:0">No comments yet.</p>'; }
  catch (e) { if ($('cl')) $('cl').textContent = e.message; }
}
const newTask = (x = {}) => S && edit({ title: '', notes: '', owner: null, sprint: tab === 'ideas' ? null : sprint, status: 'todo', folder: '', kind: '', idea: tab === 'ideas', ...x });
async function create(kind, t, msg, btn) { btn.disabled = true; busy++; try { const k = await store.create(kind, t); S[kind].push(k); if (kind === 'sprints') sortSprints(); draw(); toast(msg); return k; } catch (e) { problem(e); } finally { busy--; btn.disabled = false; } }
function close() { if (dirty) { dirty = false; toast('You have changes that are not saved. Press Close again to drop them.'); } else $('dlg').close(); }
const differs = (v, was) => Object.fromEntries(Object.entries(v).filter(([k, x]) => (x ?? '') !== (was[k] ?? '') && !(x === false && !was[k])));

addEventListener('submit', async ev => {
  if (ev.target.matches('[data-real]')) return;
  ev.preventDefault(); const f = ev.target, btn = ev.submitter || f.querySelector('button');
  const edited = (kind, v, text, msg) => { const was = open, p = differs(v, was); if (!Object.keys(p).length) { dirty = false; return $('dlg').close(); } if (text && text in p) p.before = was[text] || ''; return save(btn, async () => Object.assign(S[kind].find(x => x.n === was.n) || {}, await store.update(kind, was.n, p)), msg); };
  if (f.id === 'ef') {
    const v = { title: $('e-title').value.trim(), notes: $('e-notes').value.trim(), owner: $('e-owner').value || null, team: f.type.value === 'team', ...spot($('e-spot').value), status: $('e-status').value, folder: $('e-folder').value.trim(), stuck: $('e-stuck').checked, must: $('e-must').checked, kind: $('e-kind').value };
    if (!v.title) return;
    if (!open.n) { if (await create('tasks', { ...v, design: open.design || null }, v.idea ? 'Idea added' : `${v.team ? 'To-do' : 'Game task'} added to ${spotName(v.sprint)}`, btn)) { dirty = false; $('dlg').close(); } } else edited('tasks', v, 'notes', 'Changes saved');
  } else if (f.id === 'df') {
    const k = $('d-section').value, v = { title: $('d-title').value.trim(), text: $('d-text').value.trim(), section: k === '+' ? $('d-name').value.trim().replace(/[,\s]+/g, ' ') : k, decided: $('d-decided').checked };
    if (!v.section || /^pitch$/i.test(v.section)) { toast('Give the new section a name.'); return; } if (v.title) edited('design', v, 'text', 'Changes saved');
  } else if (f.id === 'pf') { const title = $('p-title').value.trim(); if (title) edited('design', { title }, null, 'Saved'); }
  else if (f.id === 'sf') {
    const v = { name: $('s-name').value.trim(), goal: $('s-goal').value.trim(), start: $('s-start').value, end: $('s-end').value }; if (!v.name) return; if (v.start > v.end) return toast('The last day is before the first day.');
    if (!open.n) { const k = await create('sprints', v, 'Sprint added', btn); if (k) { sprint = k.n; dirty = false; $('dlg').close(); draw(); } }
    else { const n = open.n; await save(btn, async () => { Object.assign(spr(n), await store.update('sprints', n, v)); sortSprints(); }, 'Sprint saved'); }
  } else if (f.dataset.quick) {
    const i = f.querySelector('input'), title = i.value.trim(), q = f.dataset.quick; if (!title) return;
    const ok = q === 'pitch' ? await create('design', { title, section: 'pitch' }, 'Saved', btn) : q[0] === 'd' ? await create('design', { title, section: q.slice(1) }, 'Note added. Open it to say more', btn) : await create('tasks', { title, team: !!btn.dataset.team, sprint: q === 'task' ? sprint : +q.slice(1) || null }, btn.dataset.team ? 'To-do added' : 'Game task added. An agent can pick it up', btn);
    if (ok) document.querySelector(`[data-quick="${CSS.escape(q)}"] input`)?.focus();
  } else if (f.id === 'cf') {
    const i = $('c-t'), n = open.n; btn.disabled = true;
    try { await store.comment(n, i.value.trim()); i.value = ''; [...S.tasks, ...S.design].find(t => t.n === n).comments++; await loadNotes(n); } catch (e) { problem(e); } btn.disabled = false;
  } else if (f.id === 'qi') { const i = $('qi-t'); if (i.value.trim() && await create('tasks', { title: i.value.trim(), idea: true }, 'Idea added', btn)) $('qi-t').focus(); }
  else if (f.id === 'ci') {
    btn.disabled = true; busy++;
    try { const c = await store.checkin({ date: localDay(), did: f.did.value.trim(), next: f.next.value.trim(), block: f.block.value.trim() }); S.checkins = [c, ...S.checkins.filter(x => !(x.login === c.login && x.date === c.date))]; draft = {}; try { localStorage.removeItem('checkin-draft'); } catch {} draw(); toast('Check-in sent'); }
    catch (e) { problem(e); btn.disabled = false; } finally { busy--; }
  }
});
addEventListener('input', e => {
  if (e.target.dataset.tick) { const l = $('e-notes').value.split('\n'), i = +e.target.dataset.tick; l[i] = l[i].replace(TICK, `$1${e.target.checked ? 'x' : ' '}$3$4`); $('e-notes').value = l.join('\n'); }
  if (e.target.closest('#ef,#df,#pf,#sf')) dirty = true; if (e.target.type === 'date') hint(); if (e.target.id === 'd-section') { const on = e.target.value === '+'; $('d-new').hidden = !on; $('d-name').required = on; if (on) $('d-name').focus(); } if (e.target.form?.id === 'ci') { draft = { ...draft, date: localDay(), [e.target.name]: e.target.value }; try { localStorage.setItem('checkin-draft', JSON.stringify(draft)); } catch {} } });
addEventListener('change', e => {
  const a = e.target.dataset.assign, m = e.target.matches('select[data-spot]') && e.target.dataset.spot, v = e.target.value;
  if (a) change(+a, { owner: v || null }, v ? `${person(v).name} is on it` : 'Nobody is on it now'); else if (m) place(+m, v);
  else if (e.target.id === 'e-spot') { const idea = v === 'idea'; $('e-type').hidden = idea; document.getElementsByName('type').forEach(x => x.required = !idea); }
  else if (e.target.name === 'type') $('e-agent').hidden = v !== 'game';
});
// An idea that gets picked for a sprint needs one answer first: is it for the game, or for us?
const place = (n, to) => { const t = S.tasks.find(t => t.n === n); if (t.idea && to !== 'idea') { draw(); edit(t, { ...spot(to), team: undefined }); } else change(n, spot(to), `Moved to ${spotName(to)}`); };
$('dlg').addEventListener('cancel', e => { if (dirty) { e.preventDefault(); close(); } });
addEventListener('click', async e => {
  const q = s => e.target.closest?.(s), by = n => S.tasks.find(t => t.n === +n); let b;
  if (b = q('[data-retry]')) return refresh(true);
  if (!S) return;
  if ((b = q('[data-open],[data-note],[data-totask]')) && $('dlg').open && dirty) { dirty = false; toast('You have changes that are not saved. Save them first, or press again to drop them.'); }
  else if (b = q('[data-open]')) edit(by(b.dataset.open));
  else if (b = q('[data-note]')) editNote(noteBy(+b.dataset.note));
  else if (b = q('[data-totask]')) { const d = noteBy(+b.dataset.totask); newTask({ title: d.title, notes: d.text, design: d.n, idea: false, sprint: sprintNow()?.n ?? null }); }
  else if (q('[data-pitch]')) editPitch();
  else if (q('[data-words]')) { $('e-show').hidden = true; $('e-words').hidden = false; $('e-notes').focus(); }
  else if (q('[data-sprint-new]')) newSprint();
  else if (b = q('[data-sprint-edit]')) editSprint(spr(+b.dataset.sprintEdit));
  else if (q('[data-ask]')) { $('s-gone').hidden = false; $('s-gone').scrollIntoView({ block: 'nearest' }); }
  else if (b = q('[data-sprint-gone]')) {
    const n = open.n, to = +$('s-to')?.value || null, move = tasks().filter(t => t.sprint === n);
    await save(b, async () => { for (const t of move) { await store.update('tasks', t.n, { sprint: to }); t.sprint = to; } await store.remove('sprints', n); S.sprints = S.sprints.filter(x => x.n !== n); if (sprint === n) sprint = sprintNow()?.n ?? null; }, 'Sprint removed. Its tasks are safe');
  }
  else if (q('[data-remove]')) { const n = open.n; dirty = false; $('dlg').close(); change(n, { gone: true }, 'Removed'); }
  else if (b = q('[data-move]')) change(+b.dataset.move, { status: b.dataset.to, ...(b.dataset.to === 'done' ? { stuck: false } : {}), ...(b.dataset.to === 'doing' && !by(b.dataset.move).owner && S.people.some(p => p.login === S.me) ? { owner: S.me } : {}) }, `Moved to ${laneName(b.dataset.to)}`);
  else if (q('#new')) newTask();
  else if (q('[data-close]')) close();
  else if (b = q('[data-who]')) { who = who === b.dataset.who && tab === 'board' ? null : b.dataset.who; if (tab !== 'board') location.hash = 'board'; else draw(); }
  else if (q('[data-stuck]')) { stuckOnly = !stuckOnly; draw(); }
  else if (b = q('.seg')) goTo(+b.dataset.sprint);
  else if (b = q('[data-drop]')) change(+b.dataset.drop, { gone: true }, 'Idea let go');
  else if (q('[data-late]')) { for (const t of tasks().filter(t => t.sprint && t.sprint !== sprint && late(spr(t.sprint)) && t.status !== 'done' && !t.idea)) await change(t.n, { sprint }, 'Moved to this sprint', false); }
  else if (q('[data-goal]')) { const w = spr(sprint); busy++; w.done = !w.done; draw(); try { await store.update('sprints', w.n, { done: w.done }); toast(w.done ? 'Goal reached' : 'Goal reopened'); } catch (x) { w.done = !w.done; draw(); problem(x); } finally { busy--; } }
});
const goTo = n => { sprint = n; if (tab !== 'board') location.hash = 'board'; else draw(); };
// Drag a task to a column, a sprint or a block on the calendar. Drag a design note to another section.
let held = null; const isNote = () => S.design.some(d => d.n === held);
const target = e => { const l = e.target.closest?.('.lane,.seg'); return l && held && isNote() === 'section' in l.dataset ? l : null; };
addEventListener('dragstart', e => { const c = e.target.closest?.('.card'); if (c) { held = +c.dataset.n; c.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.dataset.n); } });
addEventListener('dragend', () => { held = null; document.querySelectorAll('.drag,.over').forEach(x => x.classList.remove('drag', 'over')); });
addEventListener('dragover', e => { const l = target(e); document.querySelectorAll('.over').forEach(x => x !== l && x.classList.remove('over')); if (l) { e.preventDefault(); l.classList.add('over'); } });
addEventListener('drop', e => {
  const l = target(e); if (!l) return; e.preventDefault(); const n = held, t = [...S.tasks, ...S.design].find(t => t.n === n), d = l.dataset;
  if ('section' in d) { if (t.section !== d.section) change(n, { section: d.section }, `Moved to ${cap(d.section)}`); }
  else if ('lane' in d) { if (t.status !== d.lane) change(n, { status: d.lane, ...(d.lane === 'done' ? { stuck: false } : {}) }, `Moved to ${laneName(d.lane)}`); }
  else { const to = d.sprint || d.spot; if (to ? t.sprint !== +to || t.idea : t.sprint) place(n, to); }
});
const goHash = () => { const h = location.hash.slice(1); tab = TABS.some(t => t[0] === h) ? h : 'board'; draw(); scrollTo(0, 0); };
addEventListener('hashchange', goHash); document.addEventListener('visibilitychange', () => refresh());
goHash(); refresh(true).then(() => document.querySelector('.seg[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' }));
if (!demo) setInterval(refresh, 20000);
}
