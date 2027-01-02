// Where the data comes from. Live talks to this site's own server, which talks to GitHub.
// Demo starts from sample.json if there is one (it is never saved to GitHub), and keeps changes in memory so the screens can be tried without signing in.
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
  const EMPTY = { me: 'you', people: [{ login: 'you', name: 'You' }], tasks: [], design: [], sprints: [], checkins: [], playUrl: '', repoUrl: '' };
  let s; const notes = {};
  let next = 9000; const copy = x => JSON.parse(JSON.stringify(x));
  return {
    load: async () => copy(s ||= await fetch('sample.json').then(r => r.json()).catch(() => EMPTY)),
    create: async (k, x) => { const base = { tasks: { notes: '', folder: '', design: null, owner: null, sprint: null, status: 'todo', stuck: false, idea: false, team: false, must: false, kind: '' }, design: { text: '', decided: false }, sprints: { goal: '', done: false } }[k], y = { n: next++, by: s.me, comments: 0, url: '', ...base, ...x }; s[k].push(y); return copy(y); },
    update: async (k, n, { before, ...p }) => copy(Object.assign(s[k].find(x => x.n === n), p)),
    remove: async (k, n) => { s[k] = s[k].filter(x => x.n !== n); return {}; },
    comments: async n => copy(notes[n] || []),
    comment: async (n, text) => { const c = { id: Date.now(), login: s.me, text, at: new Date().toISOString() }; (notes[n] ||= []).push(c); [...s.tasks, ...s.design].find(k => k.n === n).comments++; return copy(c); },
    checkin: async c => { s.checkins = s.checkins.filter(x => !(x.login === s.me && x.date === c.date)); const x = { id: Date.now(), login: s.me, ...c }; s.checkins.unshift(x); return copy(x); },
  };
};
function localDay(x = new Date()) { return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; }
