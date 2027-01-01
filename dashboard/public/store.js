// Where the data comes from. Live talks to this site's own server, which talks to GitHub.
// Demo keeps sample tasks in memory so the screens can be tried without signing in.
const liveStore = (() => {
  const call = async (method, path, body) => {
    let r;
    try { r = await fetch('/api/' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) }); }
    catch { throw Object.assign(new Error("Can't reach the dashboard. Check your internet connection."), { status: 0 }); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Try again.'), { status: r.status, setup: data.setup });
    return data;
  };
  return {
    load: () => call('GET', 'state'), create: t => call('POST', 'tasks', t), update: (n, p) => call('PATCH', 'tasks/' + n, p),
    comments: n => call('GET', `tasks/${n}/comments`), comment: (n, text) => call('POST', `tasks/${n}/comments`, { text }),
    checkin: c => call('POST', 'checkins', c), week: (n, done) => call('PATCH', 'weeks/' + n, { done }),
  };
})();
const demoStore = () => {
  const t = (title, week, status, owner, x = {}) => ({ title, week, status, owner, notes: '', folder: '', stuck: false, idea: false, by: 'gilerman', comments: 0, ...x });
  const tasks = [
    t('Choose the one game idea we will try first', 1, 'done', 'gilerman', { notes: 'Pick the idea we can explain in one sentence.' }),
    t('Show a character on the screen', 1, 'done', 'hux', { folder: 'features/player' }),
    t('Make the character move with the arrow keys', 1, 'look', 'hux', { folder: 'features/player', notes: 'It counts as done when both of us have tried it in the browser.' }),
    t('Add one thing that can hurt you', 1, 'doing', 'gilerman', { folder: 'features/enemy' }),
    t('Make the game restart after you lose', 1, 'doing', 'hux', { folder: 'features/game-over', stuck: true }),
    t('Play it together and decide: is it fun?', 1, 'todo', null, { notes: 'If it is not fun, change the idea now.' }),
    t('Keep score', 1, 'todo', 'gilerman', { folder: 'features/score' }),
    t('Build a start screen', 2, 'todo', null, { folder: 'features/menu' }), t('Add an ending', 2, 'todo', null, { folder: 'features/ending' }),
    t('Find somebody new to test it', 3, 'todo', null), t('Record the trailer', 4, 'todo', null),
    t('A boss at the end', null, 'todo', null, { idea: true, by: 'hux' }), t('Two-player mode', null, 'todo', null, { idea: true }),
    t('Secret level for fast players', null, 'todo', null, { idea: true, by: 'hux' }), t('Music that speeds up when you are in danger', null, 'todo', null, { idea: true }),
  ].map((x, i) => ({ n: i + 1, url: '', ...x }));
  const d = k => { const x = new Date(); x.setDate(x.getDate() - k); return localDay(x); };
  const s = {
    me: 'gilerman', people: [{ login: 'gilerman', name: 'Dr Gilerman' }, { login: 'hux', name: 'Hux' }, { login: 'ed', name: 'Ed' }], tasks,
    weeks: [1, 2, 3, 4].map(n => ({ n, done: false })), playUrl: '', repoUrl: '',
    checkins: [{ id: 1, login: 'hux', date: d(0), did: 'Got the character moving.', next: 'Restart after you lose.', block: 'The game freezes when you lose.' }, { id: 2, login: 'gilerman', date: d(1), did: 'Wrote down three ideas and picked one.', next: 'Add something that can hurt you.', block: '' }, { id: 3, login: 'hux', date: d(1), did: 'Put a character on the screen.', next: 'Make it move.', block: '' }],
  };
  const notes = { 5: [{ id: 1, login: 'hux', text: 'It freezes on the last frame. Ed, have you seen this before?', at: new Date().toISOString() }] }; tasks[4].comments = 1;
  const copy = x => JSON.parse(JSON.stringify(x));
  return {
    load: async () => copy(s),
    create: async x => { const k = { n: s.tasks.length + 1, notes: '', folder: '', owner: null, week: null, status: 'todo', stuck: false, idea: false, by: s.me, comments: 0, url: '', ...x }; s.tasks.push(k); return copy(k); },
    update: async (n, p) => copy(Object.assign(s.tasks.find(k => k.n === n), p)),
    comments: async n => copy(notes[n] || []),
    comment: async (n, text) => { const c = { id: Date.now(), login: s.me, text, at: new Date().toISOString() }; (notes[n] ||= []).push(c); s.tasks.find(k => k.n === n).comments++; return copy(c); },
    checkin: async c => { s.checkins = s.checkins.filter(x => !(x.login === s.me && x.date === c.date)); const x = { id: Date.now(), login: s.me, ...c }; s.checkins.unshift(x); return copy(x); },
    week: async (n, done) => { s.weeks[n - 1].done = done; return {}; },
  };
};
function localDay(x = new Date()) { return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }
