import assert from 'node:assert/strict'
import processes from 'node:child_process'
import { EventEmitter, once } from 'node:events'
import { syncBuiltinESMExports } from 'node:module'
import { resolve } from 'node:path'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import { command, connect, localWorkspaceCwd, target } from './transport.mjs'

const host = 'build-mac.2'
const cwd = "/Users/me/Mac's 项目 ($HOME)"

test('all three engines use the same protocol locally and over SSH', () => {
  for (const [agent, file, ...args] of [
    ['codex', 'codex', '-c', 'model_reasoning_summary=auto', 'app-server', '--listen', 'stdio://'],
    ['dsh', 'dsh', 'acp'],
    ['antigravity', 'agy', 'acp'],
  ]) {
    assert.deepEqual(command(target({ agent, cwd: 'a b' }), {}), { file, args, cwd: resolve('a b') })
    const remote = command(target({ agent, host, cwd, model: 'private-model', resume: 'private-session' }))
    assert.equal(remote.file, 'ssh')
    assert.equal(remote.args.at(-2), host)
    assert.equal(remote.args.at(-1), "cd '/Users/me/Mac'\\''s 项目 ($HOME)' && exec '" + [file, ...args].join("' '") + "'")
    for (const option of ['-T', 'BatchMode=yes', 'StrictHostKeyChecking=yes', 'ClearAllForwardings=yes', 'ForwardAgent=no']) {
      assert.ok(remote.args.includes(option))
    }
    assert.doesNotMatch(remote.args.join(' '), /private-/)
  }
  assert.equal(target().agent, 'codex')
  assert.equal(target({ agent: 'agy' }).agent, 'antigravity')
})

test('a DSH source build runs under the local Node process and stays local', () => {
  const entry = resolve('source build/apps/cli/lib/bin.js')
  const env = { VPS_CODEX_DSH_JS: entry }
  assert.deepEqual(command(target({ agent: 'dsh' }), env), {
    file: process.execPath, args: [entry, 'acp'], cwd: resolve('.'),
  })
  assert.throws(() => command(target({ agent: 'dsh' }), { VPS_CODEX_DSH_JS: 'relative.js' }))
  const remote = command(target({ agent: 'dsh', host, cwd }), env)
  assert.ok(remote.args.at(-1).endsWith("exec 'dsh' 'acp'"))
  assert.ok(!remote.args.join(' ').includes(entry))
})

test('rejects ambiguous hosts, directories and incompatible local workspaces', () => {
  for (const alias of ['', '-V', 'a b', 'a@b', 'a:2222', 'a;id', 'x\n', 'x'.repeat(254)]) {
    assert.throws(() => target({ host: alias, cwd }))
  }
  for (const options of [
    { agent: 'other' }, { host, cwd: './project' }, { cwd: '' }, { cwd: '/a\nb' },
    { mac: '.' }, { host, mac: '' }, { host, cwd, mac: '.', agent: 'dsh' }, { host, cwd, mac: '.' },
    { host, local: 'a', mac: 'b' }, { host, local: '/a\nb' },
  ]) assert.throws(() => target(options))
  const implicit = target({ host })
  assert.equal(implicit.local, resolve('.'))
  assert.equal(implicit.cwd, undefined)
  const t = target({ host, local: 'private-project' })
  assert.equal(t.local, resolve('private-project'))
  assert.equal(target({ host, mac: 'legacy-project' }).local, resolve('legacy-project'))
  assert.equal(target({ agent: 'dsh', host, local: '.' }).agent, 'dsh')
  assert.doesNotMatch(command(t).args.join(' '), /private-project/)
  const dshLocal = command(target({ agent: 'dsh', host, local: 'private-project' }))
  const dshCwd = localWorkspaceCwd(resolve('private-project'))
  assert.match(dshCwd, /^\/tmp\/vps-codex-local-[0-9a-f]{16}$/u)
  assert.equal(localWorkspaceCwd(resolve('other-project')) === dshCwd, false)
  assert.doesNotMatch(dshCwd, /private-project/u)
  assert.ok(!dshLocal.args.includes('features.shell_tool=false'))
  assert.doesNotMatch(dshLocal.args.join(' '), /private-project/)
  assert.ok(dshLocal.args.at(-1).includes("mkdir -p '" + dshCwd + "' || exit 1"))
  assert.ok(dshLocal.args.at(-1).indexOf('mkdir -p') < dshLocal.args.at(-1).indexOf('dsh --profile acp'))
  assert.match(dshLocal.args.at(-1), /dsh --profile acp --patch "\$tmp"/u)
  assert.match(dshLocal.args.at(-1), /- id: tool-bash\n  disabled: true/u)
  assert.match(dshLocal.args.at(-1), /- id: tool-fs\n  disabled: true/u)
})

// Replace just spawn so the real transport still frames and decodes both streams.
function peer(t, handlers = {}) {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(),
  })
  const spawn = t.mock.method(processes, 'spawn', () => child)
  syncBuiltinESMExports()
  t.after(() => {
    spawn.mock.restore()
    syncBuiltinESMExports()
  })
  const sent = []
  child.stdin.on('data', bytes => sent.push(JSON.parse(bytes)))
  const rpc = connect(target({ host, cwd }), { close() {}, ...handlers })
  t.after(() => rpc.close())
  return { child, sent, rpc, argv: spawn.mock.calls[0].arguments[1] }
}

test('server calls sharing a pending ID do not complete the client request', async t => {
  const notes = []
  const { child, sent, rpc, argv } = peer(t, {
    request: (method, params) => [method, params],
    notify: (method, params) => notes.push([method, params]),
  })
  const result = rpc.request('prompt', { text: 'private-prompt' })
  assert.doesNotMatch(argv.join(' '), /private-prompt/)
  const { id } = sent[0]
  const reply = once(child.stdin, 'data')
  const bytes = Buffer.from(JSON.stringify({ id, method: 'tool', params: '你好' }) + '\n{"method":"notice","params":42}\n')
  const split = bytes.indexOf('你') + 1
  child.stdout.write(bytes.subarray(0, split))
  child.stdout.write(bytes.subarray(split))
  await reply
  assert.deepEqual(notes, [['notice', 42]])
  assert.deepEqual(sent[1], { jsonrpc: '2.0', id, result: ['tool', '你好'] })
  child.stdout.write(JSON.stringify({ id, result: 'done' }) + '\n')
  assert.equal(await result, 'done')
})

test('disconnect rejects all outstanding and subsequent requests exactly once', async t => {
  const close = t.mock.fn()
  const { child, rpc } = peer(t, { close })
  const pending = ['a', 'b'].map(method => assert.rejects(rpc.request(method), /23/))
  child.emit('close', 23)
  await Promise.all(pending)
  await assert.rejects(rpc.request('late'), /23/)
  rpc.close()
  assert.ok(rpc.closed)
  assert.equal(close.mock.callCount(), 1)
})

test('local exceptions and malformed server lines stay out of error messages', async t => {
  const { child, sent, rpc } = peer(t, { request() { throw new Error('private-detail') } })
  const reply = once(child.stdin, 'data')
  child.stdout.write('{"id":1,"method":"tool"}\n')
  await reply
  assert.ok(sent[0].error)
  assert.doesNotMatch(JSON.stringify(sent[0]), /private-detail/)
  const pending = rpc.request('prompt', { text: 'private-prompt' })
  child.stdout.write('private-prompt\n')
  await assert.rejects(pending, e => !e.message.includes('private-prompt'))
})

test('RPC error codes are preserved for steering fallbacks', async t => {
  const { child, sent, rpc } = peer(t)
  const pending = rpc.request('turn/steer', {})
  const { id } = sent[0]
  child.stdout.write(JSON.stringify({
    id, error: { code: -32601, message: 'Unsupported method' },
  }) + '\n')
  await assert.rejects(pending, error => error.rpcCode === -32601 && /Unsupported/u.test(error.message))
})
