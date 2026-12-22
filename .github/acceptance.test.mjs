import assert from 'node:assert/strict'
import test from 'node:test'
import { evaluate } from './acceptance.mjs'

function fixture() {
  const repo = { full_name: 'example/project' }
  const sha = 'a'.repeat(40)
  const seedText = '## Acceptance scenarios\n\n- One\n- Two\n- Three\n\n## Evidence for review\n'
  return {
    task: { branch: 'migration/test', seed: 'b'.repeat(40) },
    pr: { base: { repo }, head: { ref: 'migration/test', repo, sha }, draft: false,
      body: '## Acceptance\n\n- [x] One\n- [x] Two\n- [X] Three\n\n## Review evidence\n' },
    files: [{ filename: 'src/app.mjs' }], seedText, permission: 'write',
    comment: { user: { type: 'User' }, body: '/accept ' + sha + '\n1. build log\n2. demo\n3. recovery log' }
  }
}

test('accepts the checked original list and three results for this commit', () => {
  assert.equal(evaluate(fixture()), null)
})
for (const [name, change] of Object.entries({
  draft: f => { f.pr.draft = true },
  fork: f => { f.pr.head.repo = { full_name: 'other/project' } },
  seed: f => { f.pr.head.sha = f.task.seed },
  'instructions alone': f => { f.files = [{ filename: 'docs/acceptance/test.md' }] },
  unchecked: f => { f.pr.body = f.pr.body.replace('[x]', '[ ]') },
  substituted: f => { f.pr.body = f.pr.body.replace('Two', 'Easier') },
  removed: f => { f.pr.body = '' },
  stale: f => { f.pr.head.sha = 'c'.repeat(40) },
  commenter: f => { f.permission = 'read' },
  bot: f => { f.comment.user.type = 'Bot' },
  'missing evidence': f => { f.comment.body = f.comment.body.split('3.')[0] }
})) {
  test('blocks ' + name, () => {
    const input = fixture()
    change(input)
    assert.ok(evaluate(input))
  })
}
