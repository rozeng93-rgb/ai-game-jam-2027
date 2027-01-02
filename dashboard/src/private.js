// The dashboard's own storage, for everything that is not the game: team to-dos, ideas, sprint names and goals, check-ins.
// To-dos are numbered from a million up, so they can never be mistaken for a GitHub issue.
export const BASE = 1e6, isPrivate = n => +n > BASE;
const BLANK = { title: '', notes: '', owner: null, sprint: null, status: 'todo', stuck: false, idea: false, must: false, kind: '', folder: '', design: null, by: null, gone: false };
export function privateStore(db) {
  const run = (sql, ...v) => db.prepare(sql).bind(...v), rows = async (sql, ...v) => (await run(sql, ...v).all()).results;
  const shape = r => r && { ...BLANK, ...JSON.parse(r.data), n: BASE + r.id, team: true, url: '', tags: [], work: null, comments: r.c || 0 };
  const SEE = 'SELECT t.id, t.data, (SELECT COUNT(*) FROM comments c WHERE c.n = t.id + 1000000) AS c FROM todos t';
  const keep = t => JSON.stringify(Object.fromEntries(Object.keys(BLANK).filter(k => k in t).map(k => [k, t[k]])));
  const one = async n => shape((await rows(`${SEE} WHERE t.id = ?`, n - BASE))[0]);
  return {
    todos: async () => (await rows(SEE)).map(shape).filter(t => !t.gone), one,
    add: async t => one(BASE + (await rows('INSERT INTO todos (data) VALUES (?) RETURNING id', keep({ ...BLANK, ...t })))[0].id),
    // json_patch changes only the named fields, so two people editing different ones do not undo each other.
    change: async (n, p) => { await run('UPDATE todos SET data = json_patch(data, ?) WHERE id = ?', keep(p), n - BASE).run(); return one(n); },
    comments: n => rows('SELECT id, login, text, at FROM comments WHERE n = ? ORDER BY at, id', +n),
    counts: async () => Object.fromEntries((await rows('SELECT n, COUNT(*) AS c FROM comments GROUP BY n')).map(r => [r.n, r.c])),
    comment: async (n, login, text, at = new Date().toISOString()) => (await rows('INSERT INTO comments (n, login, text, at) VALUES (?, ?, ?, ?) RETURNING id, login, text, at', +n, login, text, at))[0],
    moveComments: (from, to) => run('UPDATE comments SET n = ? WHERE n = ?', to, from).run(),
    sprints: async () => Object.fromEntries((await rows('SELECT n, name, goal FROM sprints')).map(r => [r.n, { name: r.name, goal: r.goal }])),
    sprint: (n, s) => run('INSERT INTO sprints (n, name, goal) VALUES (?, ?, ?) ON CONFLICT (n) DO UPDATE SET name = excluded.name, goal = excluded.goal', n, s.name, s.goal).run(),
    dropSprint: n => db.batch([run('DELETE FROM sprints WHERE n = ?', n), run("UPDATE todos SET data = json_remove(data, '$.sprint') WHERE json_extract(data, '$.sprint') = ?", n)]),
    checkins: () => rows('SELECT login || date AS id, login, date, did, next, block, at FROM checkins ORDER BY at DESC'),
    checkin: async (login, c) => (await rows('INSERT INTO checkins (login, date, did, next, block, at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (login, date) DO UPDATE SET did = excluded.did, next = excluded.next, block = excluded.block, at = excluded.at RETURNING login || date AS id, login, date, did, next, block, at', login, c.date, c.did, c.next, c.block, new Date().toISOString()))[0],
  };
}
