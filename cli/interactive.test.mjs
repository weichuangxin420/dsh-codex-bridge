import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { promisify } from 'node:util'

const bin = fileURLToPath(new URL('./vps-codex.mjs', import.meta.url))
const execFileAsync = promisify(execFile)

function peerSource({ delay = 1200, steerUnsupported = false, steerAmbiguous = false } = {}) {
  return `
    const api = require('node:readline').createInterface({ input: process.stdin })
    const send = object => console.log(JSON.stringify(object))
    const threadId = 's'
    let turnSeq = 0
    let current = null
    let timer = null
    const finish = () => {
      if (timer) { clearTimeout(timer); timer = null }
      if (!current) return
      const turn = current
      current = null
      send({ method: 'turn/completed', params: { threadId, turn: { id: turn.id, status: 'completed' } } })
    }
    api.on('line', line => {
      const { method, id, params } = JSON.parse(line)
      if (method === 'initialize') return send({ id, result: {} })
      if (method === 'account/rateLimits/read' || method === 'account/read') {
        return send({ id, error: { code: -32601, message: 'unsupported' } })
      }
      if (method === 'thread/start' || method === 'thread/resume') {
        return send({ id, result: { thread: { id: threadId } } })
      }
      if (method === 'turn/start') {
        turnSeq += 1
        const turnId = 't' + turnSeq
        current = { id: turnId, input: params.input?.[0]?.text ?? '' }
        send({ id, result: { turn: { id: turnId } } })
        send({ method: 'item/agentMessage/delta', params: {
          threadId, turnId, itemId: 'm', delta: 'GOT[' + current.input + ']',
        } })
        timer = setTimeout(finish, ${delay})
        return
      }
      if (method === 'turn/steer') {
        if (${steerUnsupported}) return send({ id, error: { code: -32601, message: 'Unsupported method' } })
        if (${steerAmbiguous}) return send({ id, error: { message: 'unknown receipt' } })
        send({ id, result: {} })
        if (current) {
          send({ method: 'item/agentMessage/delta', params: {
            threadId, turnId: current.id, itemId: 'm2',
            delta: 'STEER[' + (params.input?.[0]?.text ?? '') + ']',
          } })
          finish()
        }
        return
      }
      if (method === 'turn/interrupt') {
        finish()
        return send({ id, result: {} })
      }
      if (method && id !== undefined) send({ id, error: { code: -32601, message: 'unsupported' } })
    })
  `
}

function localJobPeerSource({ delay = 3000 } = {}) {
  return `
    const api = require('node:readline').createInterface({ input: process.stdin })
    const send = object => console.log(JSON.stringify(object))
    const threadId = 's'
    const turnId = 't'
    const command = process.platform === 'win32'
      ? "Write-Output 'JOB-OUTPUT-LINE'; Start-Sleep -Seconds 30"
      : 'echo JOB-OUTPUT-LINE; sleep 30'
    let timer = null
    const finish = () => {
      if (timer) { clearTimeout(timer); timer = null }
      send({ method: 'turn/completed', params: { threadId, turn: { id: turnId, status: 'completed' } } })
    }
    api.on('line', line => {
      const { method, id, params, result } = JSON.parse(line)
      if (method === 'initialize') return send({ id, result: {} })
      if (method === 'account/rateLimits/read' || method === 'account/read') {
        return send({ id, error: { code: -32601, message: 'unsupported' } })
      }
      if (method === 'thread/start' || method === 'thread/resume') {
        return send({ id, result: { thread: { id: threadId } } })
      }
      if (method === 'turn/start') {
        send({ id, result: { turn: { id: turnId } } })
        send({ id: 'tool', method: 'item/tool/call', params: {
          threadId, turnId, tool: 'mac_exec', arguments: { command, background: true },
        } })
        return
      }
      if (id === 'tool' && !method) {
        const job = JSON.parse(result.contentItems?.[0]?.text ?? '{}')
        send({ method: 'item/agentMessage/delta', params: {
          threadId, turnId, itemId: 'm', delta: 'JOB:' + job.id,
        } })
        timer = setTimeout(finish, ${delay})
        return
      }
      if (method === 'turn/interrupt') {
        finish()
        return send({ id, result: {} })
      }
    })
  `
}

function editTurnPeerSource({ command }) {
  return `
    const api = require('node:readline').createInterface({ input: process.stdin })
    const send = object => console.log(JSON.stringify(object))
    const threadId = 's'
    const turnId = 't'
    api.on('line', line => {
      const { method, id, params } = JSON.parse(line)
      if (method === 'initialize') return send({ id, result: {} })
      if (method === 'account/rateLimits/read' || method === 'account/read') {
        return send({ id, error: { code: -32601, message: 'unsupported' } })
      }
      if (method === 'thread/start' || method === 'thread/resume') {
        return send({ id, result: { thread: { id: threadId } } })
      }
      if (method === 'turn/start') {
        send({ id, result: { turn: { id: turnId } } })
        send({ id: 'edit', method: 'item/tool/call', params: {
          threadId, turnId, tool: 'mac_edit',
          arguments: { path: 'app.js', before: 'old\\n', after: 'new\\n' },
        } })
        return
      }
      if (id === 'edit' && !method) {
        send({ id: 'test', method: 'item/tool/call', params: {
          threadId, turnId, tool: 'mac_exec',
          arguments: { command: ${JSON.stringify(command)}, path: '.', timeoutSeconds: 60 },
        } })
        return
      }
      if (id === 'test' && !method) {
        send({ method: 'item/agentMessage/delta', params: {
          threadId, turnId, itemId: 'm', delta: 'DONE',
        } })
        send({ method: 'turn/completed', params: { threadId, turn: { id: turnId, status: 'completed' } } })
        return
      }
    })
  `
}

function preload({ delay, steerUnsupported, steerAmbiguous, peer: peerOverride }) {
  const peer = peerOverride ?? peerSource({ delay, steerUnsupported, steerAmbiguous })
  return 'data:text/javascript,' + encodeURIComponent(`
    import cp from 'node:child_process'
    import { syncBuiltinESMExports } from 'node:module'
    Object.defineProperty(process.stdin, 'isTTY', { value: true })
    Object.defineProperty(process.stdout, 'isTTY', { value: true })
    Object.defineProperty(process.stderr, 'isTTY', { value: true })
    Object.defineProperty(process.stderr, 'columns', { value: 100 })
    Object.defineProperty(process.stdout, 'columns', { value: 100 })
    process.stdin.setRawMode = () => process.stdin
    const spawn = cp.spawn
    cp.spawn = (file, args, opts) => {
      if (file === 'ssh') return spawn(process.execPath, ['-e', ${JSON.stringify(peer)}], opts)
      return spawn(file, args, opts)
    }
    syncBuiltinESMExports()
  `)
}

async function session(t, { delay, steerUnsupported, steerAmbiguous, args, peer } = {}) {
  const home = await mkdtemp(join(tmpdir(), 'vps-interactive-'))
  const cliArgs = args ?? ['codex', '-H', 'demo', '-C', '/srv/app']
  const child = spawn(process.execPath, [
    '--import', preload({ delay, steerUnsupported, steerAmbiguous, peer }), bin, ...cliArgs,
  ], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      VPS_CODEX_HOME: home,
      VPS_CODEX_DSH_JS: '',
      NO_COLOR: '1',
      TERM: 'xterm-256color',
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  let stdout = ''
  let stderr = ''
  child.stdout.on('data', bytes => { stdout += bytes })
  child.stderr.on('data', bytes => { stderr += bytes })
  const closed = new Promise(resolve => child.on('close', resolve))
  t.after(async () => {
    if (child.exitCode === null) child.kill()
    await rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
  })
  const waitFor = async (predicate, label, timeout = 6000) => {
    const started = Date.now()
    while (Date.now() - started < timeout) {
      if (predicate({ stdout, stderr })) return
      await new Promise(resolve => setTimeout(resolve, 25))
    }
    throw new Error('timed out waiting for ' + label + '\n--- stdout ---\n' + stdout
      + '\n--- stderr (plain) ---\n' + stderr.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/gu, ''))
  }
  const write = value => child.stdin.write(value)
  const exit = async () => {
    write('/exit\r')
    const code = await Promise.race([
      closed,
      new Promise(resolve => setTimeout(() => resolve('TIMEOUT'), 5000)),
    ])
    if (code === 'TIMEOUT') {
      child.kill()
      throw new Error('interactive CLI did not exit\n' + stderr.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/gu, ''))
    }
    return code
  }
  return { child, home, write, waitFor, exit, get stdout() { return stdout }, get stderr() { return stderr } }
}

test('interactive bracketed paste sends one multiline message', async t => {
  const cli = await session(t, { delay: 900 })
  await cli.waitFor(({ stderr }) => stderr.includes('❯'), 'startup prompt')
  cli.write('\x1b[200~第一行\n第二行\n第三行\x1b[201~\r')
  await cli.waitFor(({ stdout }) => stdout.includes('GOT[第一行\n第二行\n第三行]'), 'pasted message')
  assert.match(cli.stderr, /› 第一行/u)
  assert.equal(await cli.exit(), 0)
})

test('interactive input attempts turn/steer while a turn is running', async t => {
  const cli = await session(t, { delay: 1500 })
  await cli.waitFor(({ stderr }) => stderr.includes('❯'), 'startup prompt')
  cli.write('start\r')
  await cli.waitFor(({ stdout }) => stdout.includes('GOT[start]'), 'first turn')
  cli.write('steer me\r')
  await cli.waitFor(({ stdout }) => stdout.includes('STEER[steer me]'), 'steered answer')
  await cli.waitFor(({ stderr }) => stderr.includes('引导'), 'steering receipt')
  assert.doesNotMatch(cli.stdout, /GOT\[steer me\]/u)
  assert.equal(await cli.exit(), 0)
})

test('interactive fallback queues input, shows status and drains after the turn', async t => {
  const cli = await session(t, { delay: 1100, steerUnsupported: true })
  await cli.waitFor(({ stderr }) => stderr.includes('❯'), 'startup prompt')
  cli.write('first\r')
  await cli.waitFor(({ stdout }) => stdout.includes('GOT[first]'), 'first turn')
  cli.write('/status\r')
  await cli.waitFor(({ stderr }) => stderr.includes('正在执行当前回合'), 'status while running')
  cli.write('follow up\r')
  await cli.waitFor(({ stderr }) => /已排队/u.test(stderr), 'queued receipt')
  await cli.waitFor(({ stdout }) => stdout.includes('GOT[follow up]'), 'queued turn')
  assert.match(cli.stderr, /不支持回合内引导/u)
  assert.doesNotMatch(cli.stdout, /STEER\[/u)
  assert.equal(await cli.exit(), 0)
})

test('interactive Shift+Enter and Ctrl+J insert newlines', async t => {
  const cli = await session(t, { delay: 900 })
  await cli.waitFor(({ stderr }) => stderr.includes('❯'), 'startup prompt')
  cli.write('第一行\x1b[13;2u第二行\n第三行\r')
  await cli.waitFor(({ stdout }) => stdout.includes('GOT[第一行\n第二行\n第三行]'), 'newline message')
  assert.equal(await cli.exit(), 0)
})

test('Esc interrupts the current turn and keeps the draft for the next turn', async t => {
  const cli = await session(t, { delay: 4000 })
  await cli.waitFor(({ stderr }) => stderr.includes('❯'), 'startup prompt')
  cli.write('long task\r')
  await cli.waitFor(({ stdout }) => stdout.includes('GOT[long task]'), 'long turn')
  cli.write('unfinished draft')
  cli.write('\x1b')
  await cli.waitFor(({ stderr }) => stderr.includes('已中断当前回合'), 'interrupt receipt')
  await new Promise(resolve => setTimeout(resolve, 100))
  cli.write('\r')
  await cli.waitFor(({ stdout }) => stdout.includes('GOT[unfinished draft]'), 'draft turn')
  assert.equal(await cli.exit(), 0)
})

test('queue commands list, drop and take back queued messages', async t => {
  const cli = await session(t, { delay: 5000, steerUnsupported: true })
  await cli.waitFor(({ stderr }) => stderr.includes('❯'), 'startup prompt')
  cli.write('first task\r')
  await cli.waitFor(({ stdout }) => stdout.includes('GOT[first task]'), 'first turn')
  cli.write('queued one\r')
  cli.write('queued two\r')
  await cli.waitFor(({ stderr }) => /已排队 2 条/u.test(stderr), 'two queued messages')
  cli.write('/queue\r')
  await cli.waitFor(({ stderr }) => stderr.includes('排队消息'), 'queue listing')
  cli.write('/queue drop 2\r')
  await cli.waitFor(({ stderr }) => stderr.includes('已撤销第 2 条排队消息'), 'queue drop')
  cli.write('/queue edit 1\r')
  await cli.waitFor(({ stderr }) => stderr.includes('已将排队消息取回输入'), 'queue edit')
  cli.write('\x15')
  await new Promise(resolve => setTimeout(resolve, 100))
  assert.equal(await cli.exit(), 0)
})

test('drafts stay with their project target across workspace switches', async t => {
  const cli = await session(t, { delay: 900 })
  await cli.waitFor(({ stderr }) => stderr.includes('❯'), 'startup prompt')
  cli.write('draft for codex\n')
  cli.write('/use agy\r')
  await cli.waitFor(({ stderr }) => stderr.includes('antigravity @ demo /srv/app'), 'switched target')
  assert.doesNotMatch(cli.stdout, /GOT\[draft for codex\]/u)
  const beforeSwitchBack = cli.stderr.length
  cli.write('/use codex\r')
  await cli.waitFor(({ stderr }) => stderr.slice(beforeSwitchBack).includes('❯ draft for codex'), 'restored draft prompt')
  cli.write('\r')
  await cli.waitFor(({ stdout }) => stdout.includes('GOT[draft for codex]'), 'restored draft')
  assert.equal(await cli.exit(), 0)
})

test('ambiguous steering receipts are not queued or resubmitted', async t => {
  const cli = await session(t, { delay: 1500, steerAmbiguous: true })
  await cli.waitFor(({ stderr }) => stderr.includes('❯'), 'startup prompt')
  cli.write('first\r')
  await cli.waitFor(({ stdout }) => stdout.includes('GOT[first]'), 'first turn')
  cli.write('maybe steered\r')
  await cli.waitFor(({ stderr }) => stderr.includes('引导结果不确定'), 'ambiguous warning')
  assert.match(cli.stderr, /未自动排队或重发/u)
  cli.write('/queue\r')
  await cli.waitFor(({ stderr }) => stderr.includes('当前项目没有排队消息'), 'empty queue')
  assert.doesNotMatch(cli.stdout, /GOT\[maybe steered\]/u)
  assert.equal(await cli.exit(), 0)
})

test('interactive Tab completes commands and /jobs reports its local-only scope', async t => {
  const cli = await session(t, { delay: 300 })
  await cli.waitFor(({ stderr }) => stderr.includes('❯'), 'startup prompt')
  const mark = cli.stderr.length
  cli.write('/sta\t\r')
  await cli.waitFor(({ stderr }) => stderr.slice(mark).includes('目标'), 'completed /status')
  cli.write('/jobs\r')
  await cli.waitFor(({ stderr }) => stderr.includes('当前会话尚未启动'), '/jobs before session')
  assert.equal(await cli.exit(), 0)
})

test('interactive /jobs lists a local workspace background command', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-interactive-local-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const cli = await session(t, {
    args: ['codex', '-H', 'demo', '--local', root],
    peer: localJobPeerSource({ delay: 3000 }),
  })
  await cli.waitFor(({ stderr }) => stderr.includes('❯'), 'startup prompt')
  const mark = cli.stderr.length
  cli.write('start background job\r')
  await cli.waitFor(({ stdout }) => stdout.includes('JOB:'), 'job delta')
  const jobId = /JOB:([0-9a-f-]+)/u.exec(cli.stdout)?.[1]
  assert.ok(jobId, 'expected a background job ID')
  cli.write('/jobs\r')
  await cli.waitFor(({ stderr }) => stderr.slice(mark).includes('本地后台任务'), '/jobs header')
  await cli.waitFor(({ stderr }) => stderr.includes(jobId.slice(0, 8)), '/jobs job id')
  assert.match(cli.stderr.slice(mark), /running/u)
  cli.write('/logs\r')
  await cli.waitFor(({ stderr }) => stderr.includes('后台任务日志'), '/logs header')
  await cli.waitFor(({ stderr }) => stderr.includes('JOB-OUTPUT-LINE'), '/logs output')
  cli.write('/stop ' + jobId.slice(0, 8) + '\r')
  await cli.waitFor(({ stderr }) => stderr.includes('已停止任务'), '/stop receipt')
  assert.match(cli.stderr, /cancelled/u)
  assert.equal(await cli.exit(), 0)
})

test('interactive exit reports local background jobs it terminates', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-interactive-local-exit-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const cli = await session(t, {
    args: ['codex', '-H', 'demo', '--local', root],
    peer: localJobPeerSource({ delay: 3000 }),
  })
  await cli.waitFor(({ stderr }) => stderr.includes('❯'), 'startup prompt')
  cli.write('start background job\r')
  await cli.waitFor(({ stdout }) => stdout.includes('JOB:'), 'job delta')
  const jobId = /JOB:([0-9a-f-]+)/u.exec(cli.stdout)?.[1]
  assert.ok(jobId)
  const mark = cli.stderr.length
  assert.equal(await cli.exit(), 0)
  assert.match(cli.stderr.slice(mark), /已终止本地后台任务/u)
  assert.match(cli.stderr.slice(mark), new RegExp(jobId.slice(0, 8), 'u'))
})

test('interactive review reports no reviewable content without calling the model', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-interactive-review-'))
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }))
  try {
    await execFileAsync('git', ['init', '-q'], { cwd: root })
  } catch {
    t.skip('git is unavailable')
    return
  }
  await writeFile(join(root, 'base.txt'), 'clean\n')
  await execFileAsync('git', ['-C', root, 'add', 'base.txt'])
  await execFileAsync('git', [
    '-C', root, '-c', 'user.name=Review Test', '-c', 'user.email=review@example.invalid',
    'commit', '-qm', 'init',
  ])
  const cli = await session(t, {
    args: ['codex', '-H', 'demo', '--local', root],
    peer: localJobPeerSource({ delay: 3000 }),
  })
  await cli.waitFor(({ stderr }) => stderr.includes('❯'), 'startup prompt')
  cli.write('/review\r')
  await cli.waitFor(({ stderr }) => stderr.includes('没有可审查内容'), 'empty review summary')
  assert.match(cli.stderr, /审查材料/u)
  assert.doesNotMatch(cli.stdout, /JOB:/u)
  assert.equal(await cli.exit(), 0)
})

test('interactive turn summaries support diff and undo', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-interactive-turn-'))
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }))
  try {
    await execFileAsync('git', ['init', '-q'], { cwd: root })
  } catch {
    t.skip('git is unavailable')
    return
  }
  await writeFile(join(root, 'app.js'), 'old\n')
  await writeFile(join(root, 'fake-test.mjs'), [
    "console.log('ℹ tests 1')",
    "console.log('ℹ pass 1')",
    "console.log('ℹ fail 0')",
    '',
  ].join('\n'))
  await writeFile(join(root, 'package.json'), JSON.stringify({
    private: true, scripts: { test: 'node fake-test.mjs' },
  }))
  await execFileAsync('git', ['-C', root, 'add', 'app.js', 'fake-test.mjs', 'package.json'])
  await execFileAsync('git', [
    '-C', root, '-c', 'user.name=Turn Test', '-c', 'user.email=turn@example.invalid',
    'commit', '-qm', 'init',
  ])
  const cli = await session(t, {
    args: ['codex', '-H', 'demo', '--local', root],
    peer: editTurnPeerSource({ command: 'npm test' }),
  })
  await cli.waitFor(({ stderr }) => stderr.includes('❯'), 'startup prompt')
  cli.write('edit and test\r')
  await cli.waitFor(({ stderr }) => stderr.includes('本轮变更') && stderr.includes('1/1'), 'turn summary', 12000)
  assert.match(cli.stderr, /app\.js/u)
  assert.match(cli.stderr, /\/diff 查看本轮改动/u)
  assert.match(cli.stderr, /\/undo 撤销本轮/u)
  assert.match(cli.stderr, /测试/u)
  assert.equal(await readFile(join(root, 'app.js'), 'utf8'), 'new\n')
  cli.write('/diff\r')
  await cli.waitFor(({ stderr }) => stderr.includes('    -old') && stderr.includes('    +new'), '/diff output')
  assert.match(cli.stderr, /本轮改动/u)
  cli.write('/undo\r')
  await cli.waitFor(({ stderr }) => stderr.includes('已撤销本轮改动'), '/undo receipt')
  assert.equal(await readFile(join(root, 'app.js'), 'utf8'), 'old\n')
  cli.write('/diff\r')
  await cli.waitFor(({ stderr }) => stderr.includes('还没有可查看的本地回合改动'), '/diff after undo')
  cli.write('/undo\r')
  await cli.waitFor(({ stderr }) => stderr.includes('没有可撤销的本地回合'), '/undo after undo')
  assert.equal(await cli.exit(), 0)
})
