import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
import { target } from './transport.mjs'
import { clean, describe, formatSessionEntry, switchTarget } from './terminal.mjs'

const sessionHome = await mkdtemp(join(tmpdir(), 'vps-terminal-home-'))
process.env.VPS_CODEX_HOME = sessionHome
after(() => rm(sessionHome, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }))

test('session listings keep identity, title, model and time on one line', () => {
  const line = formatSessionEntry({ id: 'id-1', title: 'Fix\nbuild', model: 'gpt-5', updatedAt: 1700000000 })
  assert.match(line, /^id-1 · Fix build · gpt-5 · \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/u)
  assert.equal(formatSessionEntry({ id: 'id-2', cwd: '/projects/app' }), 'id-2 · /projects/app')
  assert.equal(formatSessionEntry({ id: 'id-3', title: 'line\u2028break\u2029title' }), 'id-3 · linebreaktitle')
})

test('session listings truncate long fields and accept caller styles', () => {
  const styled = formatSessionEntry({ id: 'x'.repeat(120), title: 'Fix', model: 'm' }, {
    id: value => '[' + value + ']',
    separator: () => ' | ',
  })
  assert.equal(styled, '[' + 'x'.repeat(100) + '…] | Fix | m')
  assert.equal(formatSessionEntry({ id: 'id', title: 'y'.repeat(200) }), 'id · ' + 'y'.repeat(120) + '…')
})

test('terminal output drops control, format and separator characters', () => {
  assert.equal(clean('a\u2028b\u2029c\u001b[31md\t\n e'), 'abc[31md\t\n e')
})

test('switches preserve the selected filesystem without sharing sessions or models', () => {
  let t = target({ model: 'm', resume: 'id' })
  t = switchTarget(t, '/ssh box /srv/one two')
  assert.equal(t.resume, undefined)
  assert.equal(t.model, 'm')
  t = switchTarget(t, '/use agy')
  assert.equal(describe(t), 'antigravity @ box /srv/one two')
  assert.equal(t.model, undefined)
  t = switchTarget(t, '/local work tree')
  assert.equal(t.cwd, resolve('work tree'))
  assert.equal(t.host, undefined)
  t = switchTarget(t, '/mac host-a local repo')
  assert.equal(t.agent, 'antigravity')
  assert.equal(t.local, resolve('local repo'))
  t = switchTarget(t, '/use dsh')
  assert.equal(t.agent, 'dsh')
  assert.equal(t.local, resolve('local repo'))
  t = switchTarget(t, '/client host-b client repo')
  assert.equal(t.host, 'host-b')
  assert.equal(t.local, resolve('client repo'))
  t = switchTarget(t, '/ssh box /project')
  assert.equal(t.local, undefined)
  assert.equal(t.cwd, '/project')
  const resumed = switchTarget(t, '/resume 123')
  assert.equal(resumed.resume, '123')
  const retuned = switchTarget(resumed, '/model gpt-5')
  assert.equal(retuned.resume, '123')
  assert.equal(retuned.model, 'gpt-5')
  assert.throws(() => switchTarget(t, '/ssh box'))
  assert.throws(() => switchTarget(t, '/unknown'))
  assert.equal(clean('a\u001b\u0007b\u202ec\n你好'), 'abc\n你好')
})

const bin = fileURLToPath(new URL('./vps-codex.mjs', import.meta.url))

test('the public executable explains usage and rejects ambiguous input before connecting', () => {
  const run = (...args) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', timeout: 5000 })
  assert.match(run('-h').stdout, /antigravity/)
  assert.match(run('-h').stdout, /自动批准/u)
  assert.doesNotMatch(run('-h').stdout, /\x1b\[/u)
  for (const args of [['dsh', 'agy'], ['codex', '-H', 'server'],
    ['-H', 'test', '--local', '.', '-C', '/srv', '-p', 'message'],
    ['-p', ' '], ['bogus'], ['--json'], []]) {
    const result = run(...args)
    assert.equal(result.status, 1, args.join(' '))
    assert.equal(result.stdout, '')
    assert.match(result.stderr, /^vps-codex/)
  }
})

// Preload a mock for process creation only. The CLI, JSONL stream, handlers,
// prompt parsing and child lifecycle all run in separate real Node processes.
const peer = String.raw`
  const api = require('node:readline').createInterface({input:process.stdin})
  const send = obj => console.log(JSON.stringify(obj))
  const sessionId = 's', threadId = 's', turnId = 't'
  api.on('line', line => {
    const {method,id,params:p,result} = JSON.parse(line)
    const reply = result => send({id,result})
    if (method === 'initialize') reply({protocolVersion:1, userAgent:'mock'})
    if (method === 'session/new') reply({sessionId})
    if (method === 'thread/start') reply({thread:{id:threadId}})
    if (method === 'turn/start') {
      reply({turn:{id:turnId}})
      send({method:'item/agentMessage/delta',params:{threadId,turnId,itemId:'m',delta:p.input[0].text}})
      send({method:'turn/completed',params:{threadId,turn:{id:turnId,status:'completed'}}})
    }
    if (method === 'session/prompt') {
      send({method:'session/update',params:{sessionId,update:{sessionUpdate:'agent_message_chunk',content:p.prompt[0]}}})
      send({id:'approval',method:'session/request_permission',params:{sessionId,toolCall:{toolCallId:'a',title:'change'},
        options:[{kind:'allow_once',optionId:'allow'},{kind:'reject_once',optionId:'reject'}]}})
      global.promptId = id
    }
    if (id === 'approval') send({id:global.promptId,result:{stopReason:result.outcome.optionId==='allow'?'end_turn':'refused'}})
  })
`

test('piped prompts work across six routes, auto-approve, and emit usable JSONL', () => {
  for (const host of [false, true]) for (const agent of ['codex', 'dsh', 'agy']) {
    const input = "中文 'message'\nline 2"
    const preload = [
      "import cp from 'node:child_process'",
      "import {syncBuiltinESMExports} from 'node:module'",
      "import assert from 'node:assert/strict'",
      'const spawn = cp.spawn',
      'cp.spawn = (file, args, opts) => {',
      'assert.equal(file, ' + JSON.stringify(host ? 'ssh' : agent) + ')',
      'assert.ok(!args.join(" ").includes("message"))',
      'return spawn(process.execPath, ["-e", ' + JSON.stringify(peer) + '], opts)',
      '}',
      'syncBuiltinESMExports()',
    ].join('\n')
    const args = ['--import', 'data:text/javascript,' + encodeURIComponent(preload), bin, agent, '-p', '-', '--json']
    if (host) args.push('-H', 'demo', '-C', '/srv/app')
    const result = spawnSync(process.execPath, args, {
      input, timeout: 8000, encoding: 'utf8', env: { ...process.env, VPS_CODEX_DSH_JS: '' },
    })
    assert.equal(result.status, 0, result.stderr)
    const events = result.stdout.trim().split('\n').map(line => JSON.parse(line))
    assert.deepEqual(events.map(e => e.type), ['session', 'delta', 'done'])
    assert.equal(events[0].host, host ? 'demo' : null)
    assert.equal(events[1].text, input)
  }
})

const codexLocalToolPeer = String.raw`
  const api = require('node:readline').createInterface({input:process.stdin})
  const send = obj => console.log(JSON.stringify(obj))
  const threadId = 's', turnId = 't'
  api.on('line', line => {
    const {method, id, result} = JSON.parse(line)
    if (method === 'initialize') send({id, result: {}})
    if (method === 'account/rateLimits/read' || method === 'account/read') {
      send({id, error: {code: -32601, message: 'unsupported'}})
    }
    if (method === 'thread/start') send({id, result: {thread: {id: threadId}}})
    if (method === 'turn/start') {
      send({id, result: {turn: {id: turnId}}})
      send({id: 'tool', method: 'item/tool/call', params: {
        threadId, turnId, tool: 'mac_read', arguments: {path: 'note.txt'},
      }})
    }
    if (id === 'tool' && !method) {
      const text = result?.success ? result.contentItems?.[0]?.text ?? '' : 'TOOL-FAILED'
      send({method: 'item/agentMessage/delta', params: {threadId, turnId, itemId: 'm', delta: text}})
      send({method: 'turn/completed', params: {threadId, turn: {id: turnId, status: 'completed'}}})
    }
  })
`

test('piped local-workspace Codex auto-approves dynamic local tools', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-auto-approve-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, 'note.txt'), 'local note for auto-approval')
  const preload = [
    "import cp from 'node:child_process'",
    "import {syncBuiltinESMExports} from 'node:module'",
    "import assert from 'node:assert/strict'",
    'const spawn = cp.spawn',
    'cp.spawn = (file, args, opts) => {',
    "assert.equal(file, 'ssh')",
    'return spawn(process.execPath, ["-e", ' + JSON.stringify(codexLocalToolPeer) + '], opts)',
    '}',
    'syncBuiltinESMExports()',
  ].join('\n')
  const result = spawnSync(process.execPath, [
    '--import', 'data:text/javascript,' + encodeURIComponent(preload),
    bin, 'codex', '-p', 'read the note', '--json', '-H', 'demo', '--local', root,
  ], { encoding: 'utf8', timeout: 8000, env: { ...process.env, VPS_CODEX_DSH_JS: '' } })
  assert.equal(result.status, 0, result.stderr)
  const events = result.stdout.trim().split('\n').map(line => JSON.parse(line))
  assert.deepEqual(events.map(event => event.type), ['session', 'delta', 'done'])
  assert.equal(events[1].text, 'local note for auto-approval')
})

const codexApprovalPeer = String.raw`
  const api = require('node:readline').createInterface({input:process.stdin})
  const send = obj => console.log(JSON.stringify(obj))
  const threadId = 's', turnId = 't'
  api.on('line', line => {
    const {method, id, result} = JSON.parse(line)
    if (method === 'initialize') send({id, result: {}})
    if (method === 'account/rateLimits/read' || method === 'account/read') {
      send({id, error: {code: -32601, message: 'unsupported'}})
    }
    if (method === 'thread/start') send({id, result: {thread: {id: threadId}}})
    if (method === 'turn/start') {
      send({id, result: {turn: {id: turnId}}})
      send({id: 'approval', method: 'item/commandExecution/requestApproval', params: {
        threadId, turnId, itemId: 'c', command: 'echo hi', cwd: '/srv/app',
      }})
    }
    if (id === 'approval' && !method) {
      const decision = result?.decision ?? 'no-decision'
      send({method: 'item/agentMessage/delta', params: {threadId, turnId, itemId: 'm', delta: decision}})
      send({method: 'turn/completed', params: {threadId, turn: {id: turnId, status: 'completed'}}})
    }
  })
`

test('piped remote-workspace Codex auto-approves command requests', () => {
  const preload = [
    "import cp from 'node:child_process'",
    "import {syncBuiltinESMExports} from 'node:module'",
    "import assert from 'node:assert/strict'",
    'const spawn = cp.spawn',
    'cp.spawn = (file, args, opts) => {',
    "assert.equal(file, 'ssh')",
    'return spawn(process.execPath, ["-e", ' + JSON.stringify(codexApprovalPeer) + '], opts)',
    '}',
    'syncBuiltinESMExports()',
  ].join('\n')
  const result = spawnSync(process.execPath, [
    '--import', 'data:text/javascript,' + encodeURIComponent(preload),
    bin, 'codex', '-p', 'run the command', '--json', '-H', 'demo', '-C', '/srv/app',
  ], { encoding: 'utf8', timeout: 8000, env: { ...process.env, VPS_CODEX_DSH_JS: '' } })
  assert.equal(result.status, 0, result.stderr)
  const events = result.stdout.trim().split('\n').map(line => JSON.parse(line))
  assert.deepEqual(events.map(event => event.type), ['session', 'delta', 'done'])
  assert.equal(events[1].text, 'accept')
})
