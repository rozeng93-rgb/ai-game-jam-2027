// Moves a task on the dashboard, which reads these labels from GitHub.
//   npm run task list          every open task and who has it
//   npm run task new           makes a task from text piped in, see newTask below
//   npm run task 12 doing      puts your name on it, and stops if somebody else has it. Also: todo, blocked, look, done
// .github/workflows/task-follows-work.yml runs it with "from-event" when a pull request opens or merges.
const { execFileSync } = require('node:child_process'), fs = require('node:fs');
const LABELS = { todo: ['status: to do'], doing: ['status: doing'], blocked: ['status: doing', 'status: blocked'], look: ['status: ready to check'], done: [] };
const repo = () => process.env.GITHUB_REPOSITORY || /([^/:]+\/[^/]+?)(?:\.git)?$/.exec(execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim())[1];
const api = (method, path, body) => JSON.parse(execFileSync('gh', ['api', '-X', method, path, ...(body ? ['--input', '-'] : [])], { input: body && JSON.stringify(body), encoding: 'utf8' }) || 'null');
const gh = (method, path, body) => api(method, `repos/${repo()}/${path}`, body), me = () => api('GET', 'user').login;
const AREAS = ['gameplay', 'art', 'sound', 'contest', 'setup'], who = i => i.assignees.map(a => a.login).join(', ');
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

// Anyone can open an issue on a public repo, so only the team's own count.
function list() {
  const label = i => { const l = i.labels.map(x => x.name); return l.includes('status: blocked') ? 'stuck' : l.includes('status: doing') ? 'being built' : l.includes('status: ready to check') ? 'needs a look' : 'to do'; };
  const tasks = gh('GET', 'issues?state=open&per_page=100').filter(i => !i.pull_request && ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(i.author_association));
  console.log(tasks.map(i => `- #${i.number} ${i.title} (${label(i)}, ${who(i) || 'nobody yet'})`).join('\n') || '- none');
}

// Text in: "title:", "folder:", "area:", and if needed "for: USERNAME" and "must: yes". Then an empty line, then the details.
function newTask(text) {
  const [head, ...rest] = text.replace(/\r/g, '').trim().split(/\n\s*\n/), notes = rest.join('\n\n').trim(), f = {};
  for (const line of head.split('\n')) { const m = /^(title|folder|area|for|must):\s*(.*)$/i.exec(line.trim()); if (!m) throw new Error(`Cannot read this line: ${line}`); f[m[1].toLowerCase()] = m[2].trim(); }
  if (!f.title || !f.folder || !notes) throw new Error('A task needs a title, a folder and details.');
  if (!AREAS.includes(f.area)) throw new Error(`The area must be one of: ${AREAS.join(', ')}.`);
  const owner = f.for || me(), today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  if (!gh('GET', 'assignees?per_page=100').some(p => same(p.login, owner))) throw new Error(`${owner} is not in this repo.`);
  const sprint = gh('GET', 'milestones?state=open&per_page=100').filter(m => m.due_on && m.due_on.slice(0, 10) >= today).sort((a, b) => a.due_on.localeCompare(b.due_on))[0];
  const i = gh('POST', 'issues', { title: f.title, body: `**Folder:** \`${f.folder}\`\n\n${notes}`, labels: [...(/^yes$/i.test(f.must || '') ? ['must have'] : []), `area: ${f.area}`, 'status: to do'], assignees: [owner], ...(sprint && { milestone: sprint.number }) });
  console.log(`Made task #${i.number} for ${owner}: ${f.title}`);
}

function claim(n) {
  const has = who(gh('GET', `issues/${n}`)), my = me();
  if (has && !has.split(', ').some(l => same(l, my))) throw new Error(`#${n} belongs to ${has}. Talk to them first.`);
  if (!has) gh('POST', `issues/${n}/assignees`, { assignees: [my] });
  move(n, 'doing');
}

function move(n, to, when = () => true) {
  const issue = gh('GET', `issues/${n}`), names = issue.labels.map(l => l.name);
  if (issue.pull_request || names.some(l => ['design', 'check-in', 'weekly session'].includes(l))) return console.log(`#${n} is not a task.`);
  if (!when(issue, names)) return console.log(`#${n} stays where it is.`);
  gh('PATCH', `issues/${n}`, { labels: [...names.filter(l => !l.startsWith('status: ') && l !== 'idea'), ...LABELS[to]], ...(to === 'done' ? { state: 'closed', state_reason: 'completed' } : { state: 'open' }) });
  console.log(`#${n} is now: ${to}.`);
}
const [a, to] = process.argv.slice(2);
if (a === 'from-event') {
  const { action, pull_request: pr } = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  // "Task: #12" means people still try it. "Closes #12" lets GitHub finish it by itself.
  const tasks = [...new Set([...(pr.body || '').matchAll(/\b(?:task|close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#(\d+)\b/gi)].map(m => m[1]))].slice(0, 20), closes = n => new RegExp(`\\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\\s+#${n}\\b`, 'i').test(pr.body);
  for (const n of tasks) try {
    if (pr.merged) { if (action === 'closed' && !closes(n)) move(n, 'look', i => i.state === 'open'); }
    else if (pr.state === 'open') move(n, 'doing', (i, l) => i.state === 'open' && !l.some(x => ['status: doing', 'status: ready to check', 'status: blocked'].includes(x)));
  } catch (e) { console.log(`#${n}: ${e.message}`); }
} else try {
  if (a === 'list') list();
  else if (a === 'new') newTask(fs.readFileSync(0, 'utf8'));
  else if (/^\d+$/.test(a) && to === 'doing') claim(a);
  else if (/^\d+$/.test(a) && LABELS[to]) move(a, to);
  else throw new Error('Use: npm run task list, npm run task new, or npm run task 12 doing   (or todo, blocked, look, done)');
} catch (e) { console.log(e.message); process.exitCode = 1; }
