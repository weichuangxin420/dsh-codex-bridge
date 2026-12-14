import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { maxOutputBytes, runLocalCommand } from './exec.mjs'

const nodeCommand = code => 'node -e ' + JSON.stringify(code)

test('local commands capture stdout, stderr, exit code and working directory', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-exec-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const result = await runLocalCommand({
    command: nodeCommand("process.stdout.write('hello');process.stderr.write('oops');process.exitCode=3"),
    cwd: root,
  })
  assert.equal(result.exitCode, 3)
  assert.equal(result.signal, null)
  assert.equal(result.timedOut, false)
  assert.equal(result.truncated, false)
  assert.equal(result.stderr, 'oops')
  assert.equal(result.stdout, 'hello')
  assert.ok(result.durationMs >= 0)
  const cwdResult = await runLocalCommand({
    command: nodeCommand('process.stdout.write(process.cwd())'),
    cwd: root,
  })
  assert.equal(await realpath(cwdResult.stdout), await realpath(root))
})

test('local command output is capped and marked truncated', async () => {
  const result = await runLocalCommand({
    command: nodeCommand("process.stdout.write('x'.repeat(20000))"),
    cwd: process.cwd(),
  })
  assert.equal(result.exitCode, 0)
  assert.equal(result.truncated, true)
  assert.equal(result.stdout.length, maxOutputBytes)
  assert.match(result.stdout, /^x+$/)
})

test('a timed-out local command is terminated and keeps partial output', async () => {
  const started = Date.now()
  const result = await runLocalCommand({
    command: nodeCommand("process.stdout.write('started');setTimeout(()=>{}, 5000)"),
    cwd: process.cwd(),
    timeoutMs: 300,
  })
  assert.equal(result.timedOut, true)
  assert.equal(result.stdout, 'started')
  assert.ok(Date.now() - started < 4000)
})

test('aborting a local command rejects with the abort reason and kills it', async () => {
  const controller = new AbortController()
  const pending = runLocalCommand({
    command: nodeCommand('setTimeout(()=>{}, 5000)'),
    cwd: process.cwd(),
    signal: controller.signal,
  })
  setTimeout(() => controller.abort(), 150)
  await assert.rejects(pending, error => error.name === 'AbortError')
})

test('an already-aborted signal never spawns a command', async () => {
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(runLocalCommand({
    command: nodeCommand("process.stdout.write('unexpected')"),
    cwd: process.cwd(),
    signal: controller.signal,
  }), error => error.name === 'AbortError')
})
