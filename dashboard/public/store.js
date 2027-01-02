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
    load: () => call('GET', 'state'), create: (k, t) => call('POST', k, t), update: (k, n, p) => call('PATCH', `${k}/${n}`, p), remove: (k, n) => call('DELETE', `${k}/${n}`, {}),
    comments: n => call('GET', `tasks/${n}/comments`), comment: (n, text) => call('POST', `tasks/${n}/comments`, { text }), checkin: c => call('POST', 'checkins', c),
  };
})();
const demoStore = () => {
  const t = (title, sprint, status, owner, x = {}) => ({ title, sprint, status, owner, notes: '', folder: '', design: null, kind: '', must: false, stuck: false, idea: false, by: 'duv', comments: 0, ...x });
  const tasks = [
    t('Choose the one game idea we will try first', 1, 'done', 'duv', { notes: 'Pick the idea we can explain in one sentence.' }),
    t('Show a character on the screen', 1, 'done', 'hux', { kind: 'art' }),
    t('Make the character move with the arrow keys', 1, 'look', 'hux', { kind: 'gameplay', must: true, work: 'live', notes: 'It counts as done when both of us have tried it in the browser.' }),
    t('Add one thing that can hurt you', 1, 'doing', 'duv', { kind: 'gameplay', design: 103, work: 'open' }),
    t('Make the game restart after you lose', 1, 'doing', 'hux', { kind: 'gameplay', stuck: true }),
    t('Play it together and decide: is it fun?', 1, 'todo', null, { notes: 'If it is not fun, change the idea now.' }),
    t('Keep score', 1, 'todo', 'duv', { kind: 'gameplay' }),
    t('Build a start screen', 2, 'todo', null, { kind: 'art' }), t('Add an ending', 2, 'todo', null, {}),
    t('Find somebody new to test it', 3, 'todo', null), t('Record the trailer', 4, 'todo', null), t('Draw the island background', null, 'todo', null, { kind: 'art' }),
    t('A boss at the end', null, 'todo', null, { idea: true, by: 'hux' }), t('Two-player mode', null, 'todo', null, { idea: true }),
    t('Secret level for fast players', null, 'todo', null, { idea: true, by: 'hux' }), t('Music that speeds up when you are in danger', null, 'todo', null, { idea: true }),
  ].map((x, i) => ({ n: i + 1, url: '', ...x }));
  const d = k => { const x = new Date(); x.setDate(x.getDate() - k); return localDay(x); };
  const s = {
    me: 'duv', people: [{ login: 'duv', name: 'Duv' }, { login: 'hux', name: 'Hux' }, { login: 'ed', name: 'Ed' }], tasks,
    sprints: [[1, 'Week 1: Small, ugly, playable', 'One small, ugly version you can play. Is the main thing fun?', 1, 7], [2, 'Week 2: Start to finish, rough', 'The full game from start to finish, still rough.', 8, 14], [3, 'Week 3: Make it good', 'Looks and sound. Somebody new tries it.', 15, 21], [4, 'Week 4: Fix, trailer, hand in', 'Fix bugs, make the trailer, and hand it in early.', 22, 28]].map(([n, name, goal, a, b]) => ({ n, name, goal, start: `2027-01-${String(a).padStart(2, '0')}`, end: `2027-01-${String(b).padStart(2, '0')}`, done: false })),
    design: [[100, 'Hop between tiny islands before the tide swallows them.', 'pitch', ''], [101, 'You only ever have one button', 'how it plays', 'Press to jump. Hold it to jump further.\n\nThat way anyone can play in five seconds.', true], [102, 'The water rises all the time', 'how it plays', 'Standing still is never safe.', true], [103, 'Crabs push you off the edge', 'how it plays', 'They walk back and forth. You can jump over them.'], [104, 'Bright, chunky, like a toy', 'look and sound', 'Big shapes and few colors, so it reads well on a stream.', true], [105, 'You are a lighthouse keeper', 'story and world', 'Your light went out and the boats are lost.'], [106, 'How long is one run?', 'questions to settle', 'The contest needs at least 15 minutes of play in total.']].map(([n, title, section, text, decided = false]) => ({ n, title, section, text, decided, by: n % 2 ? 'hux' : 'duv', comments: 0, url: '' })), playUrl: 'https://rozeng93-rgb.github.io/ai-game-jam-2027/', repoUrl: '',
    checkins: [{ id: 1, login: 'hux', date: d(0), did: 'Got the character moving.', next: 'Restart after you lose.', block: 'The game freezes when you lose.' }, { id: 2, login: 'duv', date: d(1), did: 'Wrote down three ideas and picked one.', next: 'Add something that can hurt you.', block: '' }, { id: 3, login: 'hux', date: d(1), did: 'Put a character on the screen.', next: 'Make it move.', block: '' }],
  };
  const notes = { 5: [{ id: 1, login: 'hux', text: 'It freezes on the last frame. Ed, have you seen this before?', at: new Date().toISOString() }] }; tasks[4].comments = 1;
  let next = 200; const copy = x => JSON.parse(JSON.stringify(x));
  return {
    load: async () => copy(s),
    create: async (k, x) => { const base = { tasks: { notes: '', folder: '', design: null, owner: null, sprint: null, status: 'todo', stuck: false, idea: false, must: false, kind: '' }, design: { text: '', decided: false }, sprints: { goal: '', done: false } }[k], y = { n: next++, by: s.me, comments: 0, url: '', ...base, ...x }; s[k].push(y); return copy(y); },
    update: async (k, n, { before, ...p }) => copy(Object.assign(s[k].find(x => x.n === n), p)),
    remove: async (k, n) => { s[k] = s[k].filter(x => x.n !== n); return {}; },
    comments: async n => copy(notes[n] || []),
    comment: async (n, text) => { const c = { id: Date.now(), login: s.me, text, at: new Date().toISOString() }; (notes[n] ||= []).push(c); [...s.tasks, ...s.design].find(k => k.n === n).comments++; return copy(c); },
    checkin: async c => { s.checkins = s.checkins.filter(x => !(x.login === s.me && x.date === c.date)); const x = { id: Date.now(), login: s.me, ...c }; s.checkins.unshift(x); return copy(x); },
  };
};
function localDay(x = new Date()) { return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }
