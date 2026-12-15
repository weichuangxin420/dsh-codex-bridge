import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { promisify } from 'node:util'
import { beginTurn, finishTurn, undoTurn } from './changes.mjs'

const execFileAsync = promisify(execFile)

async function git(root, ...args) {
  return execFileAsync('git', ['-C', root, '-c', 'user.name=Turn Test', '-c', 'user.email=turn@example.invalid', ...args])
}

async function repository(t, files = {}) {
  const root = await mkdtemp(join(tmpdir(), 'vps-changes-'))
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }))
  try {
    await git(root, 'init', '-q')
    await git(root, 'commit', '--allow-empty', '-qm', 'init')
  } catch {
    t.skip('git is unavailable')
    return null
  }
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true })
    await writeFile(join(root, path), content)
    await git(root, 'add', path)
  }
  if (Object.keys(files).length) await git(root, 'commit', '-qm', 'files')
  return root
}

test('turn summary isolates changes from pre-existing user changes and undo restores baseline', async t => {
  const root = await repository(t, {
    'clean.txt': 'clean\n',
    'dirty.txt': 'base\n',
    'delete-me.txt': 'gone\n',
  })
  if (!root) return
  await writeFile(join(root, 'dirty.txt'), 'user pre\n')
  await writeFile(join(root, 'untracked.txt'), 'old untracked\n')
  const baseline = await beginTurn(root)
  assert.ok(baseline)
  await writeFile(join(root, 'clean.txt'), 'turn clean\n')
  await writeFile(join(root, 'dirty.txt'), 'user pre\nturn added\n')
  await writeFile(join(root, 'untracked.txt'), 'new untracked\n')
  await writeFile(join(root, 'new.txt'), 'brand new\n')
  await rm(join(root, 'delete-me.txt'))
  const { summary, undo } = await finishTurn(baseline, {
    executions: [
      {
        command: 'npm test', exitCode: 0, timedOut: false, stdout: 'ℹ tests 74\nℹ pass 74\nℹ fail 0\n', stderr: '',
      },
      { command: 'npm run build', exitCode: 0, timedOut: false, stdout: 'built\n', stderr: '' },
      { command: 'ls', exitCode: 0, timedOut: false, stdout: 'clean.txt\n', stderr: '' },
      { command: 'npm run lint', exitCode: 1, timedOut: false, stdout: '', stderr: 'lint failed\n' },
      {
        command: 'node --test', exitCode: 1, timedOut: false,
        stdout: '✖ broken test\nError: expected 1\nℹ tests 1\nℹ fail 1\n', stderr: '',
      },
    ],
  })
  assert.equal(summary.hasChanges, true)
  const byPath = new Map(summary.files.map(file => [file.path, file]))
  assert.deepEqual([...byPath.keys()].sort(), [
    'clean.txt', 'delete-me.txt', 'dirty.txt', 'new.txt', 'untracked.txt',
  ])
  assert.equal(byPath.get('clean.txt').status, 'M')
  assert.equal(byPath.get('clean.txt').preExisting, false)
  assert.equal(byPath.get('dirty.txt').preExisting, true)
  assert.equal(byPath.get('untracked.txt').preExisting, true)
  assert.equal(byPath.get('new.txt').status, 'A')
  assert.equal(byPath.get('delete-me.txt').status, 'D')
  assert.equal(summary.preExistingCount, 2)
  assert.ok(summary.additions > 0)
  assert.ok(summary.deletions > 0)
  assert.match(summary.diff, /\+turn clean/u)
  assert.match(summary.diff, /\+turn added/u)
  assert.match(summary.diff, /\+brand new/u)
  assert.match(summary.diff, /-gone/u)
  assert.doesNotMatch(summary.diff, /\+user pre/u)
  assert.match(summary.diff, /diff --git a\/new\.txt b\/new\.txt/u)
  const testCommand = summary.commands.find(command => command.command === 'npm test')
  assert.equal(testCommand.kind, 'test')
  assert.equal(testCommand.status, 'passed')
  assert.equal(testCommand.summary, '74/74')
  assert.equal(summary.commands.find(command => command.command === 'npm run build').kind, 'build')
  assert.equal(summary.commands.find(command => command.command === 'ls'), undefined)
  const lint = summary.commands.find(command => command.command === 'npm run lint')
  assert.equal(lint.status, 'failed')
  assert.match(lint.detail, /lint failed/u)
  const failedTest = summary.commands.find(command => command.command === 'node --test')
  assert.equal(failedTest.status, 'failed')
  assert.match(failedTest.detail, /✖ broken test/u)
  assert.match(failedTest.detail, /Error: expected 1/u)
  assert.equal(summary.undoable, true)

  await writeFile(join(root, 'clean.txt'), 'turn clean\nmore\n')
  await assert.rejects(undoTurn(undo), /又被修改/u)
  await writeFile(join(root, 'clean.txt'), 'turn clean\n')
  const result = await undoTurn(undo)
  assert.deepEqual(result.files.sort(), ['clean.txt', 'delete-me.txt', 'dirty.txt', 'new.txt', 'untracked.txt'])
  assert.equal(await readFile(join(root, 'clean.txt'), 'utf8'), 'clean\n')
  assert.equal(await readFile(join(root, 'dirty.txt'), 'utf8'), 'user pre\n')
  assert.equal(await readFile(join(root, 'untracked.txt'), 'utf8'), 'old untracked\n')
  assert.equal(await readFile(join(root, 'delete-me.txt'), 'utf8'), 'gone\n')
  await assert.rejects(readFile(join(root, 'new.txt'), 'utf8'), /ENOENT/u)
})

test('turn summary is empty without net changes and non-git workspaces have no baseline', async t => {
  const root = await repository(t, { 'a.txt': 'a\n' })
  if (!root) return
  const baseline = await beginTurn(root)
  const { summary, undo } = await finishTurn(baseline, {
    executions: [{
      command: 'node --test', exitCode: 0, timedOut: false,
      stdout: 'ℹ tests 3\nℹ pass 3\nℹ fail 0\n', stderr: '',
    }],
  })
  assert.equal(summary.hasChanges, false)
  assert.deepEqual(summary.files, [])
  assert.equal(summary.diff, '')
  assert.equal(summary.preExistingCount, 0)
  assert.equal(summary.commands.find(command => command.kind === 'test').summary, '3/3')
  assert.deepEqual(undo.files, [])
  const plain = await mkdtemp(join(tmpdir(), 'vps-changes-plain-'))
  t.after(() => rm(plain, { recursive: true, force: true }))
  assert.equal(await beginTurn(plain), null)
})

test('turn changes resolve inside a repository subdirectory', async t => {
  const root = await repository(t, { 'sub/a.txt': 'a\n' })
  if (!root) return
  const cwd = join(root, 'sub')
  const baseline = await beginTurn(cwd)
  await writeFile(join(cwd, 'a.txt'), 'b\n')
  const { summary, undo } = await finishTurn(baseline)
  assert.equal(summary.hasChanges, true)
  assert.deepEqual(summary.files.map(file => file.path), ['a.txt'])
  assert.match(summary.diff, /diff --git a\/a\.txt b\/a\.txt/u)
  await undoTurn(undo)
  assert.equal(await readFile(join(cwd, 'a.txt'), 'utf8'), 'a\n')
})

test('binary turn changes are marked and can be undone', async t => {
  const root = await repository(t, { 'data.bin': Buffer.from([0, 1, 2]) })
  if (!root) return
  const baseline = await beginTurn(root)
  await writeFile(join(root, 'data.bin'), Buffer.from([0, 1, 3]))
  const { summary, undo } = await finishTurn(baseline)
  assert.equal(summary.files[0].binary, true)
  assert.equal(summary.files[0].additions, 0)
  assert.match(summary.diff, /Binary files/u)
  await undoTurn(undo)
  assert.deepEqual(await readFile(join(root, 'data.bin')), Buffer.from([0, 1, 2]))
})
