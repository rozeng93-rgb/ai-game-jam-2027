// Turns GitHub issues, milestones and comments into what the dashboard shows, and back.
export const LABEL = { todo: 'status: to do', doing: 'status: doing', look: 'status: ready to check', stuck: 'status: blocked', idea: 'idea', checkins: 'check-in', session: 'weekly session' };
export const WEEKS = [
  { n: 1, from: '2027-01-01', to: '2027-01-07' },
  { n: 2, from: '2027-01-08', to: '2027-01-14' },
  { n: 3, from: '2027-01-15', to: '2027-01-21' },
  { n: 4, from: '2027-01-22', to: '2027-01-28' },
];
const OURS = [LABEL.todo, LABEL.doing, LABEL.look, LABEL.stuck, LABEL.idea];
// Check-in and weekly session issues hold conversations, so they never appear as tasks.
export const isTask = i => !i.pull_request && !has(i, LABEL.checkins) && !has(i, LABEL.session);
const has = (issue, name) => issue.labels.some(l => (l.name || l).toLowerCase() === name);
const FOLDER = /^\s*(?:[-*]\s*)?\**Folder:?\**:?[ \t]*`?([^`\n]*?)`?[ \t]*$/im;

// GitHub keeps due dates as a moment near the day, so match the closest week end.
export function weekOfMilestone(m) {
  if (!m) return null;
  if (m.due_on) {
    const t = Date.parse(m.due_on);
    const near = WEEKS.map(w => [Math.abs(Date.parse(w.to + 'T12:00:00Z') - t), w.n]).sort((a, b) => a[0] - b[0])[0];
    if (near[0] <= 2 * 864e5) return near[1];
  }
  const hit = /week\s*([1-4])/i.exec(m.title || '');
  return hit ? +hit[1] : null;
}
export function splitBody(body) {
  const text = (body || '').replace(/\r/g, ''), hit = FOLDER.exec(text);
  return { folder: hit ? hit[1].trim() : '', notes: (hit ? text.replace(hit[0], '') : text).replace(/\n{3,}/g, '\n\n').trim() };
}
export const joinBody = (notes, folder) => [folder && `**Folder:** \`${folder}\``, (notes || '').trim()].filter(Boolean).join('\n\n');

export function toTask(issue) {
  const status = issue.state === 'closed' ? 'done' : has(issue, LABEL.look) ? 'look' : has(issue, LABEL.doing) || (has(issue, LABEL.stuck) && !has(issue, LABEL.todo)) ? 'doing' : 'todo';
  return {
    n: issue.number, title: issue.title, ...splitBody(issue.body),
    owner: issue.assignees?.[0]?.login || null, week: weekOfMilestone(issue.milestone), status,
    stuck: has(issue, LABEL.stuck), idea: has(issue, LABEL.idea), tags: issue.labels.map(l => l.name || l).filter(l => !OURS.includes(l.toLowerCase())).map(l => l.replace(/^area: /, '')), by: issue.user?.login || null,
    comments: issue.comments || 0, url: issue.html_url, updated: issue.updated_at, closed: issue.closed_at || null,
  };
}
// The PATCH body for an issue, keeping every label the dashboard does not manage.
export function toIssuePatch(issue, patch, milestones) {
  const now = { ...toTask(issue), ...patch }, out = {};
  if ('title' in patch) out.title = patch.title;
  if ('notes' in patch || 'folder' in patch) out.body = joinBody(now.notes, now.folder);
  if ('owner' in patch) out.assignees = patch.owner ? [patch.owner] : [];
  if ('week' in patch) out.milestone = patch.week ? milestoneFor(patch.week, milestones) : null;
  if ('status' in patch) { out.state = patch.status === 'done' ? 'closed' : 'open'; out.state_reason = patch.status === 'done' ? 'completed' : null; if (out.state === 'open' && issue.state === 'open') delete out.state_reason; }
  if ('status' in patch || 'stuck' in patch || 'idea' in patch) {
    const keep = issue.labels.map(l => l.name || l).filter(l => !OURS.includes(l.toLowerCase()));
    out.labels = [...keep, ...labelsFor(now)];
  }
  return out;
}
export const labelsFor = t => [t.status === 'todo' && !t.idea && LABEL.todo, t.status === 'doing' && LABEL.doing, t.status === 'look' && LABEL.look, t.stuck && t.status !== 'done' && LABEL.stuck, t.idea && LABEL.idea].filter(Boolean);
export function milestoneFor(week, milestones) {
  const m = milestones.find(m => weekOfMilestone(m) === week);
  if (!m) throw Object.assign(new Error(`Week ${week} has no milestone on GitHub yet.`), { status: 409 });
  return m.number;
}

const line = s => String(s || '').replace(/\s+/g, ' ').trim();
export const checkinBody = c => `<!-- check-in ${c.date} -->\nDid: ${line(c.did)}\nNext: ${line(c.next)}\nBlocked: ${line(c.block) || 'nothing'}`;
// Also reads check-ins typed straight into GitHub. Those carry no date marker, so use the day in US Central, the jam's time zone.
const centralDay = at => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date(at));
export function parseCheckin(comment) {
  const b = (comment.body || '').replace(/\r/g, ''), get = k => new RegExp(`^[\\s*_>-]*${k}[*_]*:[*_]*[ \\t]*(.*)$`, 'im').exec(b)?.[1].trim();
  const did = get('Did'), next = get('Next'), block = get('Blocked') || '';
  if (did === undefined && next === undefined) return null;
  return { id: comment.id, login: comment.user?.login, date: /<!-- check-in (\d{4}-\d\d-\d\d) -->/.exec(b)?.[1] || centralDay(comment.created_at), did: did || '', next: next || '', block: /^(nothing|none|no|nope|n\/a|-)?[.!]?$/i.test(block) ? '' : block, at: comment.created_at };
}
