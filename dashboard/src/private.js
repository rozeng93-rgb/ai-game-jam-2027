// The dashboard's own storage, for everything that is not the game: team to-dos, ideas, design notes, sprint names and goals, check-ins.
// To-dos are numbered from a million up and design notes from two million, so neither can be mistaken for a GitHub issue.
const TODO = 1e6, NOTE = 2e6;
export const isPrivate = n => +n > TODO, isNoteNumber = n => +n > NOTE;
const BLANK = { todos: { title: '', notes: '', owner: null, sprint: null, status: 'todo', stuck: false, idea: false, must: false, kind: '', folder: '', design: null, by: null, gone: false }, notes: { title: '', text: '', section: 'the idea', decided: false, by: null, gone: false } };
export function privateStore(db) {
  const run = (sql, ...v) => db.prepare(sql).bind(...v), rows = async (sql, ...v) => (await run(sql, ...v).all()).results;
  const list = (table, base, extra) => {
    const shape = r => r && { ...BLANK[table], ...JSON.parse(r.data), n: base + r.id, url: '', comments: r.c || 0, ...extra };
    const see = `SELECT t.id, t.data, (SELECT COUNT(*) FROM comments c WHERE c.n = t.id + ${base}) AS c FROM ${table} t`;
    const keep = t => JSON.stringify(Object.fromEntries(Object.keys(BLANK[table]).filter(k => k in t).map(k => [k, t[k]])));
    const one = async n => shape((await rows(`${see} WHERE t.id = ?`, n - base))[0]);
    return {
      all: async () => (await rows(see)).map(shape).filter(t => !t.gone), one,
      add: async t => one(base + (await rows(`INSERT INTO ${table} (data) VALUES (?) RETURNING id`, keep({ ...BLANK[table], ...t })))[0].id),
      // json_patch changes only the named fields, so two people editing different ones do not undo each other.
      change: async (n, p) => { await run(`UPDATE ${table} SET data = json_patch(data, ?) WHERE id = ?`, keep(p), n - base).run(); return one(n); },
    };
  };
  return {
    todos: list('todos', TODO, { team: true, tags: [], work: null }), notes: list('notes', NOTE, {}),
    links: async () => Object.fromEntries((await rows('SELECT n, design FROM links')).map(r => [r.n, r.design])),
    link: (n, design) => run('INSERT INTO links (n, design) VALUES (?, ?) ON CONFLICT (n) DO UPDATE SET design = excluded.design', n, design).run(),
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
