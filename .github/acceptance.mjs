import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const tasks = JSON.parse(readFileSync(new URL('tasks.json', import.meta.url)))
const context = 'Prism task acceptance'

function section(text, header) {
  const parts = text.replaceAll('\r', '').split('## ' + header + '\n')
  return parts.length === 2 ? parts[1].split('\n## ')[0].trim() : ''
}

export function evaluate({ pr, task, seedText, files, comment, permission }) {
  if (pr.draft) return 'Draft'
  if (pr.head.ref !== task.branch || pr.head.repo?.full_name !== pr.base.repo.full_name)
    return 'Unexpected task branch'
  if (pr.head.sha === task.seed || !files.some(f => !f.filename.startsWith('docs/acceptance/')))
    return 'Push the completed work beyond the acceptance document'
  const criteria = section(seedText, 'Acceptance scenarios').split('\n')
  if (criteria.length !== 3 || !criteria.every(c => c.startsWith('- ')))
    throw new Error('Cannot read original task criteria')
  const checked = criteria.map(c => '- [x] ' + c.slice(2)).join('\n')
  if (section(pr.body ?? '', 'Acceptance').replaceAll('[X]', '[x]') !== checked)
    return 'Check all three original acceptance items in the PR'
  if (!['admin', 'maintain', 'write'].includes(permission) || comment?.user.type !== 'User')
    return 'Awaiting verification by a repository writer'
  const [command, ...lines] = comment.body.trim().split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  if (command !== '/accept ' + pr.head.sha)
    return 'Verification must name the full current head SHA'
  if (!criteria.every((_, i) => lines[i]?.startsWith((i + 1) + '. ') && lines[i].slice(3).trim()))
    return 'Include numbered evidence for each of the three scenarios'
  return null
}

const repo = process.env.GITHUB_REPOSITORY
function api(path, ...args) {
  const data = execFileSync('gh', ['api', 'repos/' + repo + '/' + path, ...args],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
  return JSON.parse(data)
}

function pages(path) {
  const items = []
  const separator = path.includes('?') ? '&' : '?'
  for (let page = 1; ; page++) {
    const batch = api(path + separator + 'per_page=100&page=' + page)
    items.push(...batch)
    if (batch.length < 100) return items
  }
}

// GitHub refuses to queue drafts. Arm native auto-merge while the required
// acceptance status is still pending. Never call a direct merge endpoint.
export function arm(pr, run = execFileSync) {
  if (pr.auto_merge) return
  if (pr.draft || pr.state !== 'open' || pr.base.ref !== 'main' ||
      pr.head.repo?.full_name !== pr.base.repo.full_name ||
      tasks[pr.number]?.branch !== pr.head.ref || tasks[pr.number]?.seed === pr.head.sha)
    throw new Error('Unexpected auto-merge target')
  run('gh', ['api', 'graphql',
    '-f', 'query=mutation($id:ID!, $sha:GitObjectID!) {enablePullRequestAutoMerge(input:{pullRequestId:$id,mergeMethod:SQUASH,expectedHeadOid:$sha}){pullRequest{number}}}',
    '-f', 'id=' + pr.node_id, '-f', 'sha=' + pr.head.sha])
}

function main() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH))
  if (process.env.GITHUB_EVENT_NAME === 'workflow_dispatch') {
    // One read-only inventory for operators. Never grants acceptance.
    const open = pages('pulls?base=main&state=open')
    const tracked = open.filter(p => tasks[p.number])
    const seeds = tracked.filter(p => p.head.sha === tasks[p.number].seed)
    console.log('Open tasks:', tracked.length, 'drafts:', tracked.filter(p => p.draft).length,
      'starter heads:', seeds.length, 'auto-merge:', tracked.filter(p => p.auto_merge).length)
    return
  }
  const number = event.number ?? event.issue.number
  const pr = api('pulls/' + number)
  if (pr.state !== 'open' || pr.base.ref !== 'main') return
  const task = tasks[number]
  const sha = pr.head.sha
  const target = process.env.GITHUB_SERVER_URL + '/' + repo + '/actions/runs/' + process.env.GITHUB_RUN_ID
  const post = (state, description, url = target) => {
    console.log(number, sha, state, description)
    api('statuses/' + sha, '-f', 'context=' + context, '-f', 'state=' + state,
      '-f', 'description=' + description, '-f', 'target_url=' + url)
  }
  const outsideTasks = () => {
    if (Object.values(tasks).some(t => t.branch === pr.head.ref)) return
    // Commit statuses are shared by all PRs pointing to the same revision.
    if (pages('pulls?state=open').some(p => tasks[p.number] && p.head.sha === sha)) return
    post('success', 'Outside the migration task list')
  }
  if (event.comment) {
    if (process.env.GITHUB_RUN_ATTEMPT !== '1') return
    const permission = api('collaborators/' + encodeURIComponent(event.sender.login) + '/permission').permission
    if (!['admin', 'maintain', 'write'].includes(permission)) return
    if (event.comment.user.id !== event.sender.id || event.comment.user.type !== 'User') return
    if (event.comment.body.trim() === '/hold') return post('pending', 'Held for further work')
    if (event.comment.body.trim().split(/\s+/)[1] !== sha) {
      console.log('Ignoring verification for a different commit')
      return
    }
    if (!task) {
      if (pr.head.repo?.full_name !== repo) outsideTasks()
      return
    }
    const path = 'docs/acceptance/' + task.branch.slice('migration/'.length) + '.md'
    const seedText = Buffer.from(api('contents/' + path + '?ref=' + task.seed).content, 'base64').toString()
    const files = pages('pulls/' + number + '/files')
    const reason = evaluate({ pr, task, seedText, files, comment: event.comment, permission })
    const latest = api('pulls/' + number)
    if (latest.head.sha !== sha || latest.body !== pr.body || latest.draft !== pr.draft ||
        latest.state !== 'open' || latest.base.ref !== 'main') return
    if (reason) return post('pending', reason)
    arm(latest)
    return post('success', 'Three scenarios verified by ' + event.sender.login, event.comment.html_url)
  }
  if (!task) return outsideTasks()
  if (event.action === 'edited' && !event.changes?.body && !event.changes?.base) return
  if (event.pull_request.head.sha === sha)
    post('pending', pr.draft ? 'Draft' : 'Awaiting /accept with current SHA and evidence for all three scenarios')
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main()
