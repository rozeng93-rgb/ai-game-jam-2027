// Moves a task on the dashboard, which reads these labels from GitHub.
//   npm run task 12 doing      also: todo, blocked, look, done
// .github/workflows/task-follows-work.yml runs it with "from-event" when a pull request opens or merges.
const { execFileSync } = require('node:child_process'), fs = require('node:fs');
const LABELS = { todo: ['status: to do'], doing: ['status: doing'], blocked: ['status: doing', 'status: blocked'], look: ['status: ready to check'], done: [] };
const repo = () => process.env.GITHUB_REPOSITORY || /([^/:]+\/[^/]+?)(?:\.git)?$/.exec(execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim())[1];
const gh = (method, path, body) => JSON.parse(execFileSync('gh', ['api', '-X', method, `repos/${repo()}/${path}`, ...(body ? ['--input', '-'] : [])], { input: body && JSON.stringify(body), encoding: 'utf8' }) || 'null');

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
} else if (/^\d+$/.test(a) && LABELS[to]) move(a, to);
else { console.log('Use: npm run task 12 doing   (or todo, blocked, look, done)'); process.exitCode = 1; }
