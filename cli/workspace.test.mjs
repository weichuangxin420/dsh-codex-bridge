import assert from 'node:assert/strict'
import { link, mkdir, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { openWorkspace } from './workspace.mjs'

const yes = async () => true
const edit = { path: 'src/file', before: 'old', after: 'new' }

async function fixture(t, text = 'old') {
  const root = await mkdtemp(join(tmpdir(), 'vps-workspace-'))
  let workspace
  t.after(async () => {
    await workspace?.close?.()
    await rm(root, { recursive: true, force: true })
  })
  const src = join(root, 'src')
  const file = join(src, 'file')
  await mkdir(src)
  await writeFile(file, text)
  workspace = await openWorkspace(root)
  return {
    root, src, file, call: workspace.call, close: workspace.close, listJobs: workspace.listJobs,
    jobLog: workspace.jobLog, cancelJob: workspace.cancelJob,
  }
}

test('each local operation requires explicit approval', async t => {
  const { call, file } = await fixture(t)
  for (const [name, args] of [['mac_read', { path: edit.path }], ['mac_list', { path: '.' }], ['mac_edit', edit]]) {
    await assert.rejects(call(name, args), /declined/)
    await assert.rejects(call(name, args, async () => 'yes'), /declined/)
  }
  assert.equal(await readFile(file, 'utf8'), 'old')
})

test('listing filters hidden and sensitive names and caps output', async t => {
  const { call, root, src } = await fixture(t)
  for (const filename of ['.env', 'KEY.pem', 'credentials.json', 'id_ed25519']) await writeFile(join(root, filename), '')
  assert.equal(await call('mac_list', { path: '.' }, yes), 'src/')
  await Promise.all(Array.from({ length: 200 }, (_, i) => writeFile(join(src, String(i)), '')))
  const names = await call('mac_list', { path: 'src' }, yes)
  assert.equal(names.split('\n').length, 201)
  assert.match(names, /truncated/)
})

test('edits preview the exact change, escape controls and preserve other bytes', async t => {
  const { call, file } = await fixture(t, '\uFEFF甲\r\nold\r\n')
  const after = '$&\x1b\u202E\n乙'
  await call('mac_edit', { ...edit, after }, async preview => {
    assert.match(preview, /src\/file.*line 2\n- "old"\n\+ "\$&\\u001b\\u\{202e\}\\n乙"/)
    return true
  })
  const expected = '\uFEFF甲\r\n' + after + '\r\n'
  assert.equal(await readFile(file, 'utf8'), expected)
  assert.equal(await call('mac_read', { path: edit.path }, yes), expected)
})

test('new files are exclusive and matching includes overlapping occurrences', async t => {
  const { call, src } = await fixture(t, 'aaa')
  for (const before of ['aa', 'absent']) await assert.rejects(call('mac_edit', { ...edit, before }, yes), /one match/)
  const create = { path: 'src/new', before: '', after: 'original' }
  await call('mac_edit', create, yes)
  await assert.rejects(call('mac_edit', { ...create, after: 'overwrite' }, yes), { code: 'EEXIST' })
  assert.equal(await readFile(join(src, 'new'), 'utf8'), 'original')
  assert.deepEqual((await readdir(src)).sort(), ['file', 'new'])
})

test('unknown tools, malformed input and protected paths fail closed', async t => {
  const { call } = await fixture(t)
  await assert.rejects(call('shell', {}, yes))
  await assert.rejects(call('mac_edit', { path: 'src/file', after: '' }, yes))
  for (const path of ['../out', '/tmp/a', 'C:/secret', 'a\\b', 'src/\x1b', 'src/.git/index',
    'src/.ENV.local', 'src/private.KEY', 'src/id_rsa', 'src/CREdentials.yml', 'src/../file']) {
    await assert.rejects(call('mac_read', { path }, yes), /project-relative/)
  }
})

test('hard links, non-text and oversized files cannot be read or edited', async t => {
  const { call, file, src } = await fixture(t)
  for (const data of ['old\0', Buffer.from([0xff]), 'a'.repeat(131073)]) {
    await writeFile(file, data)
    await assert.rejects(call('mac_read', { path: edit.path }, yes))
    await assert.rejects(call('mac_edit', edit, yes))
  }
  await writeFile(file, 'old')
  await link(file, join(src, 'alias'))
  await assert.rejects(call('mac_read', { path: edit.path }, yes), /regular files/)
  await assert.rejects(call('mac_edit', edit, yes), /regular files/)
})

test('approval cannot commit over newer changes or after cancellation', async t => {
  const { call, file } = await fixture(t)
  const abort = new AbortController()
  await assert.rejects(call('mac_edit', edit, async () => {
    abort.abort()
    return true
  }, abort.signal), { name: 'AbortError' })
  assert.equal(await readFile(file, 'utf8'), 'old')
  await assert.rejects(call('mac_edit', edit, async () => {
    await writeFile(file, 'concurrent')
    return true
  }), /changed/)
  assert.equal(await readFile(file, 'utf8'), 'concurrent')
})

test('cancellation releases a pending prompt and filesystem errors omit local paths', async t => {
  const { call, root } = await fixture(t)
  const abort = new AbortController()
  const pending = call('mac_list', { path: '.' }, async () => {
    abort.abort()
    return new Promise(() => {})
  }, abort.signal)
  await assert.rejects(pending, { name: 'AbortError' })
  await assert.rejects(call('mac_read', { path: 'missing' }, yes),
    error => error.code === 'ENOENT' && !error.message.includes(root))
})

test('a parent directory replaced by a link during approval is rejected', async t => {
  const { call, src, root } = await fixture(t)
  const moved = join(root, 'moved')
  await assert.rejects(call('mac_edit', edit, async () => {
    await rename(src, moved)
    await symlink(moved, src, 'junction')
    return true
  }), /directory/)
  await assert.rejects(call('mac_read', { path: edit.path }, yes), /directory/)
  assert.equal(await readFile(join(moved, 'file'), 'utf8'), 'old')
})

const nodeCommand = code => 'node -e ' + JSON.stringify(code)

test('mac_exec previews the exact command, directory and timeout, then returns its result', async t => {
  const { call, src } = await fixture(t)
  const command = nodeCommand("process.stdout.write('exec-ok');process.stderr.write('exec-err');process.exitCode=3")
  let preview
  const output = await call('mac_exec', { command, path: 'src' }, async value => {
    preview = value
    return true
  })
  assert.match(preview, /^Run command in "src" \(no timeout, background after 40s\)\n\$ /)
  assert.match(preview, /exec-ok/)
  const result = JSON.parse(output)
  assert.equal(result.exitCode, 3)
  assert.equal(result.stdout, 'exec-ok')
  assert.equal(result.stderr, 'exec-err')
  assert.equal(result.timedOut, false)
  const cwdResult = JSON.parse(await call('mac_exec', {
    command: nodeCommand('process.stdout.write(process.cwd())'), path: 'src',
  }, yes))
  assert.ok(cwdResult.stdout.endsWith('src'))
})

test('mac_exec requires approval and rejects unsafe or malformed arguments', async t => {
  const { call } = await fixture(t)
  const command = nodeCommand("process.stdout.write('unexpected')")
  await assert.rejects(call('mac_exec', { command }, async () => false), /declined/)
  await assert.rejects(call('mac_exec', { command }, async () => 'yes'), /declined/)
  for (const args of [
    { command: '' },
    { command: ' ', path: '.' },
    { command, extra: 'x' },
    { command, path: '..' },
    { command, path: '/tmp' },
    { command, timeoutSeconds: 0 },
    { command, timeoutSeconds: 604801 },
    { command, timeoutSeconds: '60' },
    { command, waitSeconds: 0 },
    { command, waitSeconds: 46 },
    { command, waitSeconds: '5' },
    { command: 'echo \u001b[31m' },
  ]) {
    await assert.rejects(call('mac_exec', args, yes), `arguments ${JSON.stringify(args)}`)
  }
})

test('background commands return a job and can be polled to completion', async t => {
  const { call, root, listJobs } = await fixture(t)
  const command = nodeCommand(
    "const fs=require('fs');const i=setInterval(()=>{if(fs.existsSync('go.txt')){clearInterval(i);process.stdout.write('bg-done')}},50)",
  )
  let preview
  const started = JSON.parse(await call('mac_exec', { command, background: true }, async value => {
    preview = value
    return true
  }))
  assert.match(preview, /in background/u)
  assert.equal(started.status, 'running')
  assert.equal(typeof started.id, 'string')
  assert.equal(JSON.parse(await call('mac_job_status', { id: started.id })).status, 'running')
  const running = listJobs()
  assert.equal(running.length, 1)
  assert.equal(running[0].id, started.id)
  assert.equal(running[0].status, 'running')
  assert.equal(running[0].command, command)
  assert.ok(running[0].elapsedMs >= 0)
  await writeFile(join(root, 'go.txt'), '')
  const done = JSON.parse(await call('mac_job_status', { id: started.id, waitSeconds: 5 }))
  assert.equal(done.status, 'completed')
  assert.equal(done.stdout, 'bg-done')
  assert.equal(done.exitCode, 0)
  const finished = listJobs()
  assert.equal(finished.length, 1)
  assert.equal(finished[0].status, 'completed')
  assert.equal(finished[0].exitCode, 0)
  assert.ok(finished[0].elapsedMs >= 0)
})

test('background job logs stay readable while running and short IDs can stop them', async t => {
  const { call, listJobs, jobLog, cancelJob } = await fixture(t)
  const command = nodeCommand(
    "const fs=require('fs');const nl=String.fromCharCode(10);"
    + "process.stdout.write('BEGIN'+nl+'x'.repeat(20000)+nl+'FINAL-LOG-LINE'+nl);"
    + "const i=setInterval(()=>{if(fs.existsSync('stop.txt'))clearInterval(i)},50)",
  )
  const started = JSON.parse(await call('mac_exec', { command, background: true }, yes))
  const shortId = started.id.slice(0, 8)
  let log
  for (let attempt = 0; attempt < 60; attempt += 1) {
    log = jobLog(shortId)
    if (log.stdout.includes('FINAL-LOG-LINE')) break
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  assert.match(log.stdout, /^BEGIN\n/u)
  assert.match(log.stdout, /FINAL-LOG-LINE\n$/u)
  assert.equal(log.command, command)
  assert.equal(log.status, 'running')
  assert.equal(log.stdoutTruncated, false)
  assert.equal(listJobs().find(job => job.id === started.id).status, 'running')
  const cancelled = JSON.parse(await cancelJob(shortId))
  assert.equal(cancelled.status, 'cancelled')
  assert.equal(jobLog(started.id).status, 'cancelled')
  assert.throws(() => jobLog('missing'), /Unknown background command/u)
})

test('background commands can be cancelled and reject unknown jobs or invalid waits', async t => {
  const { call } = await fixture(t)
  const started = JSON.parse(await call('mac_exec', {
    command: nodeCommand('setInterval(() => {}, 1000)'), background: true,
  }, yes))
  const cancelled = JSON.parse(await call('mac_job_cancel', { id: started.id }))
  assert.equal(cancelled.status, 'cancelled')
  assert.equal(JSON.parse(await call('mac_job_status', { id: started.id })).status, 'cancelled')
  await assert.rejects(call('mac_job_status', { id: 'missing' }), /Unknown background command/u)
  await assert.rejects(call('mac_job_cancel', { id: 'missing' }), /Unknown background command/u)
  await assert.rejects(call('mac_job_status', { id: started.id, waitSeconds: 46 }), /0 to 45/u)
  await assert.rejects(call('mac_job_status', { id: started.id, waitSeconds: -1 }), /0 to 45/u)
  await assert.rejects(call('mac_exec', { command: 'echo x', background: 'yes' }, yes),
    /Invalid local tool or arguments/u)
})

test('background commands enforce their own timeout without blocking the poller', async t => {
  const { call } = await fixture(t)
  const started = JSON.parse(await call('mac_exec', {
    command: nodeCommand('setTimeout(() => {}, 5000)'), background: true, timeoutSeconds: 1,
  }, yes))
  const result = JSON.parse(await call('mac_job_status', { id: started.id, waitSeconds: 5 }))
  assert.equal(result.status, 'timedOut')
  assert.equal(result.timedOut, true)
})

test('foreground commands continue as background jobs after their wait window', async t => {
  const { call, root } = await fixture(t)
  const command = nodeCommand(
    "const fs=require('fs');const i=setInterval(()=>{if(fs.existsSync('go.txt')){clearInterval(i);process.stdout.write('fg-bg-done')}},50)",
  )
  const started = JSON.parse(await call('mac_exec', { command, waitSeconds: 1 }, yes))
  assert.equal(started.status, 'running')
  assert.equal(typeof started.id, 'string')
  assert.match(started.message, /job status/u)
  await writeFile(join(root, 'go.txt'), '')
  const done = JSON.parse(await call('mac_job_status', { id: started.id, waitSeconds: 5 }))
  assert.equal(done.status, 'completed')
  assert.equal(done.stdout, 'fg-bg-done')
})

test('job status waits respect cancellation without stopping the background job', async t => {
  const { call } = await fixture(t)
  const started = JSON.parse(await call('mac_exec', {
    command: nodeCommand('setInterval(() => {}, 1000)'), background: true,
  }, yes))
  const controller = new AbortController()
  const waiting = call('mac_job_status', { id: started.id, waitSeconds: 5 }, yes, controller.signal)
  setTimeout(() => controller.abort(), 100)
  await assert.rejects(waiting)
  assert.equal(JSON.parse(await call('mac_job_status', { id: started.id })).status, 'running')
  await call('mac_job_cancel', { id: started.id })
})
