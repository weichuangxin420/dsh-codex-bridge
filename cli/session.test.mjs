import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { afterEach, beforeEach } from 'node:test'
import { promisify } from 'node:util'
import { listSessionsForTarget, openSession } from './session.mjs'
import { listProjectSessions, recordSession } from './sessions.mjs'
import { localWorkspaceCwd } from './transport.mjs'

const execFileAsync = promisify(execFile)

let indexHome
beforeEach(async () => {
  indexHome = await mkdtemp(join(tmpdir(), 'vps-session-index-'))
  process.env.VPS_CODEX_HOME = indexHome
})
afterEach(async () => {
  if (indexHome) await rm(indexHome, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
})

// Hold ACP prompts open until the test completes the turn. Codex finishes by event.
async function conversation(t, options, replies = {}, openTunnel) {
  const calls = [], stream = [], approvals = [], tools = [], outputs = [], thoughts = [], reviewSummaries = []
  const prompt = Promise.withResolvers()
  let server
  const peer = {
    async request(method, params) {
      calls.push([method, params])
      if (method === 'session/prompt') return prompt.promise
      if (method === 'turn/start') return { turn: { id: 'turn' } }
      if (Object.hasOwn(replies, method)) {
        if (replies[method] instanceof Error) throw replies[method]
        return replies[method]
      }
      throw new Error('Unexpected request ' + method)
    },
    notify(method, params) { calls.push([method, params]) },
    close(reason) {
      if (this.closed) return
      this.closed = true
      server.close(reason)
    },
  }
  const session = await openSession({ cwd: '/project', ...options }, {
    delta: chunk => stream.push(chunk),
    thought: chunk => thoughts.push(chunk),
    tool: label => tools.push(label),
    toolOutput: (label, output, status) => outputs.push({ label, output, status }),
    approve: async preview => { approvals.push(preview); return true },
    reviewSummary: value => reviewSummaries.push(value),
  }, undefined, (_, handlers) => { server = handlers; return peer }, openTunnel)
  t.after(() => session.close())
  return { session, calls, server, peer, prompt, stream, approvals, tools, outputs, thoughts, reviewSummaries }
}

test('DSH prefers resume and selects a grouped model by its unique label', async t => {
  const { calls, session } = await conversation(t, { agent: 'dsh', resume: 's', model: 'Fast' }, {
    initialize: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } } },
    'session/resume': { configOptions: [{
      category: 'model', id: 'engine', options: [{ options: [{ name: 'Fast', value: 'm1' }] }],
    }] },
    'session/set_config_option': { configOptions: [] },
  })
  assert.equal(session.id, 's')
  assert.equal(calls[0][1].protocolVersion, 1)
  assert.deepEqual(calls.slice(1), [
    ['session/resume', { cwd: '/project', mcpServers: [], sessionId: 's' }],
    ['session/set_config_option', { sessionId: 's', configId: 'engine', value: 'm1' }],
  ])
})

test('Antigravity falls back to load and legacy models, then cancels an active prompt', async t => {
  const { session, calls } = await conversation(t, { agent: 'antigravity', resume: 's', model: 'm2' }, {
    initialize: { protocolVersion: 1, agentCapabilities: { loadSession: true } },
    'session/load': { models: { availableModels: [{ modelId: 'm2' }] } },
    'session/set_model': {},
  })
  assert.deepEqual(calls[1], ['session/load', { sessionId: 's', cwd: '/project', mcpServers: [] }])
  assert.deepEqual(calls[2], ['session/set_model', { sessionId: 's', modelId: 'm2' }])
  const controller = new AbortController()
  const pending = session.ask('cancel me', controller.signal)
  controller.abort()
  await assert.rejects(pending)
  assert.deepEqual(calls.at(-1), ['session/cancel', { sessionId: 's' }])
  assert.ok(session.closed)
})

test('ACP only streams and approves the current session, with one-time consent', async t => {
  const { session, calls, server, stream, approvals, prompt } = await conversation(t, { agent: 'dsh' }, {
    initialize: { protocolVersion: 1 }, 'session/new': { sessionId: 's' },
  })
  const pending = session.ask('review')
  assert.deepEqual(calls.at(-1), ['session/prompt', { sessionId: 's', prompt: [{ type: 'text', text: 'review' }] }])
  const update = (sessionId, update) => server.notify('session/update', { sessionId, update })
  for (const id of ['other', 's']) update(id, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: id } })
  update('s', { sessionUpdate: 'tool_call', toolCallId: 'a', title: 'Read', rawInput: { path: 'notes.md' } })
  const always = { optionId: 'all', kind: 'allow_always' }
  const ask = (sessionId, options) => server.request('session/request_permission', { sessionId, options, toolCall: { toolCallId: 'a' } })
  const choices = [always, { optionId: 'once', kind: 'allow_once' }, { optionId: 'no', kind: 'reject_once' }]
  assert.equal((await ask('other', choices)).outcome.optionId, 'no')
  assert.equal((await ask('s', [always])).outcome.outcome, 'cancelled')
  assert.equal((await ask('s', choices)).outcome.optionId, 'once')
  prompt.resolve({ stopReason: 'end_turn' })
  await pending
  assert.equal((await ask('s', choices)).outcome.optionId, 'no')
  assert.equal(approvals.length, 1)
  assert.match(approvals[0], /notes\.md/)
  assert.deepEqual(stream, ['s'])
})

const active = { threadId: 'thread', turnId: 'turn' }
const command = 'item/commandExecution/requestApproval'

test('Codex local workspace mode registers local tools, shares an approved file and declines remote commands', async t => {
  const mac = await mkdtemp(join(tmpdir(), 'vps-session-'))
  t.after(() => rm(mac, { recursive: true, force: true }))
  await writeFile(join(mac, 'notes.md'), 'Mac 内容')
  await writeFile(join(mac, 'AGENTS.md'), 'Local project rule: mention the local note.')
  const { session, server, calls, approvals } = await conversation(t, { agent: 'codex', host: 'dev', local: mac, cwd: undefined }, {
    initialize: {}, 'thread/start': { thread: { id: 'thread' } },
  })
  const config = calls.find(([method]) => method === 'thread/start')[1]
  assert.equal(config.sandbox, 'read-only')
  assert.ok(config.dynamicTools.every(tool => tool.type === 'function'))
  assert.match(config.developerInstructions, /mac_exec/)
  assert.match(config.developerInstructions, /Local project rule: mention the local note\./u)
  assert.match(config.developerInstructions, /Local workspace root:/u)
  assert.match(session.context, /Local project rule: mention the local note\./u)
  assert.deepEqual(session.jobs(), [])
  assert.deepEqual(config.dynamicTools.map(tool => tool.name).sort(),
    ['mac_edit', 'mac_exec', 'mac_job_cancel', 'mac_job_status', 'mac_list', 'mac_read'])
  const pending = session.ask('read')
  await Promise.resolve()
  const read = { ...active, tool: 'mac_read', arguments: { path: 'notes.md' } }
  assert.equal((await server.request('item/tool/call', { ...read, threadId: 'other' })).success, false)
  assert.equal((await server.request(command, { ...active, command: 'pwd' })).decision, 'decline')
  assert.deepEqual(await server.request('item/tool/call', read), {
    success: true, contentItems: [{ type: 'inputText', text: 'Mac 内容' }],
  })
  const jobCommand = process.platform === 'win32'
    ? 'ping -n 30 127.0.0.1 | Out-Null'
    : 'sleep 30'
  const started = await server.request('item/tool/call', {
    ...active, tool: 'mac_exec', arguments: { command: jobCommand, background: true },
  })
  assert.equal(started.success, true)
  const job = JSON.parse(started.contentItems[0].text)
  assert.equal(job.status, 'running')
  const jobs = session.jobs()
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].id, job.id)
  assert.equal(jobs[0].status, 'running')
  assert.equal(jobs[0].command, jobCommand)
  assert.equal(approvals.length, 2)
  assert.match(approvals[0], /notes\.md/)
  assert.match(approvals[1], /ping|sleep/u)
  const cancelled = await server.request('item/tool/call', {
    ...active, tool: 'mac_job_cancel', arguments: { id: job.id },
  })
  assert.equal(cancelled.success, true)
  assert.equal(session.jobs()[0].status, 'cancelled')
  server.notify('turn/completed', { threadId: 'thread', turn: { id: 'turn', status: 'completed' } })
  await pending
  assert.equal((await server.request('item/tool/call', read)).success, false)
})

test('early Codex deltas and completion wait for the matching turn ID', async t => {
  const { session, server, stream } = await conversation(t, { agent: 'codex' }, {
    initialize: {}, 'thread/start': { thread: { id: 'thread' } },
  })
  const pending = session.ask('hello')
  for (const turnId of ['old', 'turn']) {
    server.notify('item/agentMessage/delta', { ...active, turnId, itemId: 'm', delta: turnId })
    server.notify('turn/completed', { threadId: 'thread', turn: { id: turnId, status: 'completed' } })
  }
  await pending
  assert.deepEqual(stream, ['turn'])
})

test('Codex cancellation names the current turn and closes the transport', async t => {
  const { session, calls } = await conversation(t, { agent: 'codex' }, {
    initialize: {}, 'thread/start': { thread: { id: 'thread' } }, 'turn/interrupt': {},
  })
  const abort = new AbortController()
  const pending = session.ask('hello', abort.signal)
  await Promise.resolve()
  abort.abort()
  await assert.rejects(pending)
  assert.deepEqual(calls.at(-1), ['turn/interrupt', active])
  assert.ok(session.closed && session.canResume)
})

test('resumed Codex filters stale events, avoids duplicate text, and rejects on disconnect', async t => {
  const { session, server, calls, approvals, stream, peer } = await conversation(t, { agent: 'codex', resume: 'thread' }, {
    initialize: {}, 'thread/resume': { thread: { id: 'thread' } },
  })
  assert.equal(calls.find(([method]) => method === 'thread/resume')[1].threadId, 'thread')
  const pending = session.ask('inspect')
  await Promise.resolve()
  const delta = { ...active, itemId: 'a', delta: 'hello' }
  server.notify('item/agentMessage/delta', { ...delta, turnId: 'old' })
  server.notify('item/agentMessage/delta', delta)
  for (const id of ['a', 'b']) server.notify('item/completed', { ...active, item: { id, type: 'agentMessage', text: id } })
  server.notify('item/started', { ...active, item: { id: 'c', type: 'commandExecution', command: 'pwd' } })
  assert.equal((await server.request(command, { ...active, itemId: 'c', turnId: 'old' })).decision, 'decline')
  assert.equal((await server.request(command, { ...active, itemId: 'c' })).decision, 'accept')
  assert.equal(approvals.length, 1)
  assert.match(approvals[0], /pwd/)
  assert.deepEqual(stream, ['hello', 'b'])
  peer.close(new Error('disconnected'))
  await assert.rejects(pending, /disconnected/)
})

test('Codex reports model, token usage, account and quota through session info', async t => {
  const { session, server, calls } = await conversation(t, { agent: 'codex' }, {
    initialize: {},
    'thread/start': { thread: { id: 'thread' }, model: 'gpt-5' },
    'account/rateLimits/read': {
      rateLimitsByLimitId: {
        codex: { limitId: 'codex', primary: { usedPercent: 25, windowDurationMins: 300, resetsAt: 2000000000 } },
      },
    },
    'account/read': { account: { type: 'chatgpt', email: 'dev@example.com', planType: 'plus' } },
  })
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(session.info.model, 'gpt-5')
  assert.equal(session.info.rateLimits.primary.usedPercent, 25)
  assert.equal(session.info.account.planType, 'plus')
  assert.ok(calls.some(([method]) => method === 'account/rateLimits/read'))
  assert.ok(calls.some(([method]) => method === 'account/read'))

  const pending = session.ask('hello')
  await Promise.resolve()
  server.notify('thread/tokenUsage/updated', {
    threadId: 'thread',
    tokenUsage: {
      last: { totalTokens: 1234 },
      total: { totalTokens: 9000 },
      modelContextWindow: 10000,
    },
  })
  assert.equal(session.info.usage.last.totalTokens, 1234)
  assert.equal(session.info.usage.contextWindow, 10000)
  server.notify('turn/completed', { threadId: 'thread', turn: { id: 'turn', status: 'completed' } })
  await pending
})

test('prompts bind the session without keeping local history in the index', async t => {
  const { session, server } = await conversation(t, { agent: 'codex' }, {
    initialize: {}, 'thread/start': { thread: { id: 'thread' } },
  })
  const target = { agent: 'codex', cwd: '/project' }
  let records = await listProjectSessions(target)
  assert.deepEqual(records, [])
  const pending = session.ask('remember this prompt')
  await Promise.resolve()
  server.notify('turn/completed', { threadId: 'thread', turn: { id: 'turn', status: 'completed' } })
  await pending
  records = await listProjectSessions(target)
  assert.deepEqual(records.map(record => record.id), ['thread'])
  assert.deepEqual(Object.keys(records[0]).sort(), [
    'agent', 'createdAt', 'host', 'id', 'mode', 'project', 'projectKey', 'updatedAt',
  ])
})

test('cross-project resume is rejected before the engine is dialed', async t => {
  await recordSession({
    target: { agent: 'codex', host: 'dev', cwd: '/project-a' }, id: 'shared-thread',
  })
  let dialed = false
  await assert.rejects(openSession(
    { agent: 'codex', host: 'dev', cwd: '/project-b', resume: 'shared-thread' },
    { delta() {}, approve: async () => true },
    undefined,
    () => { dialed = true; throw new Error('must not dial') },
  ), /属于另一个项目/u)
  assert.equal(dialed, false)
})

test('ACP sessions switch model in place without replacing the session', async t => {
  const configOptions = [{
    category: 'model', id: 'model', currentValue: 'm1',
    options: [{ group: 'mock', options: [
      { value: 'm1', name: 'M1' }, { value: 'm2', name: 'M2' },
    ] }],
  }]
  const { session, calls } = await conversation(t, { agent: 'dsh' }, {
    initialize: { protocolVersion: 1 },
    'session/new': { sessionId: 's', configOptions },
    'session/set_config_option': {
      configOptions: [{ ...configOptions[0], currentValue: 'm2' }],
    },
  })
  assert.equal(session.info.model, 'M1')
  const model = await session.setModel('m2')
  assert.equal(model, 'M2')
  assert.equal(session.info.model, 'M2')
  assert.deepEqual(calls.at(-1), ['session/set_config_option', {
    sessionId: 's', configId: 'model', value: 'm2',
  }])
})

test('Codex sessions carry a model switch into the next turn without a new thread', async t => {
  const { session, calls, server } = await conversation(t, { agent: 'codex' }, {
    initialize: {}, 'thread/start': { thread: { id: 'thread' }, model: 'gpt-5' },
  })
  await session.setModel('gpt-6')
  assert.equal(session.info.model, 'gpt-6')
  const pending = session.ask('hello')
  await Promise.resolve()
  const turnStart = calls.find(([method]) => method === 'turn/start')
  assert.equal(turnStart[1].threadId, 'thread')
  assert.equal(turnStart[1].model, 'gpt-6')
  server.notify('turn/completed', { threadId: 'thread', turn: { id: 'turn', status: 'completed' } })
  await pending
})

test('Codex steering sends turn/steer for the active turn', async t => {
  const { session, server, calls } = await conversation(t, { agent: 'codex' }, {
    initialize: {}, 'thread/start': { thread: { id: 'thread' } }, 'turn/steer': {},
  })
  await assert.rejects(session.steer('too early'), error => error.code === 'no_turn')
  const pending = session.ask('first')
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.deepEqual(await session.steer('follow up'), { steered: true })
  assert.deepEqual(calls.find(([method]) => method === 'turn/steer')[1], {
    threadId: 'thread',
    expectedTurnId: 'turn',
    input: [{ type: 'text', text: 'follow up', text_elements: [] }],
  })
  server.notify('turn/completed', { threadId: 'thread', turn: { id: 'turn', status: 'completed' } })
  await pending
})

test('Codex steering classifies unsupported and ambiguous failures', async t => {
  const unsupported = await conversation(t, { agent: 'codex' }, {
    initialize: {}, 'thread/start': { thread: { id: 'thread' } },
    'turn/steer': Object.assign(new Error('Unsupported method'), { rpcCode: -32601 }),
  })
  const first = unsupported.session.ask('first')
  await new Promise(resolve => setTimeout(resolve, 0))
  await assert.rejects(unsupported.session.steer('later'), error => error.code === 'steer_unsupported')
  unsupported.server.notify('turn/completed', { threadId: 'thread', turn: { id: 'turn', status: 'completed' } })
  await first

  const ambiguous = await conversation(t, { agent: 'codex' }, {
    initialize: {}, 'thread/start': { thread: { id: 'thread' } },
    'turn/steer': new Error('socket blip'),
  })
  const second = ambiguous.session.ask('first')
  await new Promise(resolve => setTimeout(resolve, 0))
  await assert.rejects(ambiguous.session.steer('later'), error => error.code === 'steer_ambiguous')
  ambiguous.server.notify('turn/completed', { threadId: 'thread', turn: { id: 'turn', status: 'completed' } })
  await second
})

test('ACP sessions report steering as unsupported', async t => {
  const { session } = await conversation(t, { agent: 'dsh' }, {
    initialize: { protocolVersion: 1 }, 'session/new': { sessionId: 's' },
  })
  await assert.rejects(session.steer('later'), error => error.code === 'steer_unsupported')
})

test('ACP exposes the selected model and context usage updates', async t => {
  const configOptions = [{
    category: 'model', id: 'model', currentValue: '["deepseek","deepseek-v4"]',
    options: [{ group: 'deepseek', options: [{ value: '["deepseek","deepseek-v4"]', name: 'DeepSeek V4' }] }],
  }]
  const { session, server, prompt } = await conversation(t, { agent: 'dsh' }, {
    initialize: { protocolVersion: 1, agentCapabilities: {} },
    'session/new': { sessionId: 's', configOptions },
  })
  assert.equal(session.info.model, 'DeepSeek V4')
  const pending = session.ask('hello')
  server.notify('session/update', {
    sessionId: 's',
    update: { sessionUpdate: 'usage_update', used: 2500, size: 8000 },
  })
  assert.equal(session.info.usage.last.totalTokens, 2500)
  assert.equal(session.info.usage.contextWindow, 8000)
  server.notify('session/update', {
    sessionId: 's',
    update: {
      sessionUpdate: 'config_option_update',
      configOptions: [{ ...configOptions[0], currentValue: '["deepseek","deepseek-v5"]',
        options: [{ group: 'deepseek', options: [{ value: '["deepseek","deepseek-v5"]', name: 'DeepSeek V5' }] }] }],
    },
  })
  assert.equal(session.info.model, 'DeepSeek V5')
  prompt.resolve({ stopReason: 'end_turn' })
  await pending
})

test('Codex review uses the native review target and displays the returned report once', async t => {
  const { session, server, calls, stream } = await conversation(t, { agent: 'codex' }, {
    initialize: {},
    'thread/start': { thread: { id: 'thread' } },
    'review/start': { reviewThreadId: 'thread', turn: { id: 'review-turn' } },
  })
  const pending = session.review({ branch: 'main' })
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.deepEqual(calls.find(([method]) => method === 'review/start')[1], {
    threadId: 'thread', target: { type: 'baseBranch', branch: 'main' },
  })
  server.notify('item/started', {
    threadId: 'thread', turnId: 'review-turn',
    item: { id: 'review-enter', type: 'enteredReviewMode', review: 'uncommittedChanges' },
  })
  server.notify('item/completed', {
    threadId: 'thread', turnId: 'review-turn',
    item: { id: 'review-exit', type: 'exitedReviewMode', review: '## Review\n\nLooks good.' },
  })
  server.notify('turn/completed', {
    threadId: 'thread', turn: { id: 'review-turn', status: 'completed' },
  })
  await pending
  assert.deepEqual(stream, ['## Review\n\nLooks good.\n'])
})

test('local Codex review summarizes untracked coverage and enforces read-only local tools', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-review-session-'))
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }))
  try {
  await execFileAsync('git', ['init', '-q'], { cwd: root })
  } catch {
    t.skip('git is unavailable')
    return
  }
  await mkdir(join(root, 'src'), { recursive: true })
  await writeFile(join(root, 'base.txt'), 'old\n')
  await execFileAsync('git', ['-C', root, 'add', 'base.txt'])
  await execFileAsync('git', [
    '-C', root, '-c', 'user.name=Review Test', '-c', 'user.email=review@example.invalid',
    'commit', '-qm', 'init',
  ])
  await writeFile(join(root, 'src', 'new.js'), 'export const untracked = true\n')
  await writeFile(join(root, '.env'), 'SECRET=1\n')
  const { session, server, calls, reviewSummaries } = await conversation(t, {
    agent: 'codex', host: 'dev', local: root, cwd: undefined,
  }, {
    initialize: {}, 'thread/start': { thread: { id: 'thread' } },
    'review/start': { reviewThreadId: 'thread', turn: { id: 'turn' } },
  })
  const pending = session.review({})
  for (let attempt = 0; attempt < 100 && !calls.some(([method]) => method === 'review/start'); attempt += 1) {
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  assert.equal(reviewSummaries.length, 1)
  assert.match(reviewSummaries[0], /纳入 1/u)
  assert.match(reviewSummaries[0], /跳过 1/u)
  const read = await server.request('item/tool/call', {
    ...active, tool: 'mac_read', arguments: { path: 'src/new.js' },
  })
  assert.equal(read.success, true)
  assert.match(read.contentItems[0].text, /untracked = true/u)
  const edit = await server.request('item/tool/call', {
    ...active, tool: 'mac_edit', arguments: { path: 'src/new.js', before: 'true', after: 'false' },
  })
  assert.equal(edit.success, false)
  assert.match(edit.contentItems[0].text, /Review is read-only/u)
  const exec = await server.request('item/tool/call', {
    ...active, tool: 'mac_exec', arguments: { command: 'rm base.txt' },
  })
  assert.equal(exec.success, false)
  assert.match(exec.contentItems[0].text, /Review is read-only/u)
  assert.equal(await readFile(join(root, 'src', 'new.js'), 'utf8'), 'export const untracked = true\n')
  server.notify('turn/completed', { threadId: 'thread', turn: { id: 'turn', status: 'completed' } })
  await pending
})

test('local turns return a change summary, test result and undoable diff', async t => {
  const root = await mkdtemp(join(tmpdir(), 'vps-turn-summary-'))
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }))
  try {
    await execFileAsync('git', ['init', '-q'], { cwd: root })
  } catch {
    t.skip('git is unavailable')
    return
  }
  await mkdir(join(root, 'src'), { recursive: true })
  await writeFile(join(root, 'src', 'app.js'), 'old\n')
  await writeFile(join(root, 'fake-test.mjs'), [
    "console.log('ℹ tests 1')",
    "console.log('ℹ pass 1')",
    "console.log('ℹ fail 0')",
    '',
  ].join('\n'))
  await writeFile(join(root, 'package.json'), JSON.stringify({
    private: true, scripts: { test: 'node fake-test.mjs' },
  }))
  await execFileAsync('git', ['-C', root, 'add', 'src/app.js', 'fake-test.mjs', 'package.json'])
  await execFileAsync('git', [
    '-C', root, '-c', 'user.name=Turn Test', '-c', 'user.email=turn@example.invalid',
    'commit', '-qm', 'init',
  ])
  await writeFile(join(root, 'notes.txt'), 'pre-existing note\n')
  const { session, server, calls } = await conversation(t, {
    agent: 'codex', host: 'dev', local: root, cwd: undefined,
  }, {
    initialize: {}, 'thread/start': { thread: { id: 'thread' } },
  })
  const pending = session.ask('change and test')
  for (let attempt = 0; attempt < 100 && !calls.some(([method]) => method === 'turn/start'); attempt += 1) {
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  const edit = await server.request('item/tool/call', {
    ...active, tool: 'mac_edit', arguments: { path: 'src/app.js', before: 'old\n', after: 'new\n' },
  })
  assert.equal(edit.success, true)
  const testRun = await server.request('item/tool/call', {
    ...active, tool: 'mac_exec', arguments: { command: 'npm test', path: '.', timeoutSeconds: 60 },
  })
  assert.equal(testRun.success, true)
  const testResult = JSON.parse(testRun.contentItems[0].text)
  server.notify('turn/completed', { threadId: 'thread', turn: { id: 'turn', status: 'completed' } })
  const outcome = await pending
  assert.equal(testResult.exitCode, 0)
  assert.match(testResult.stdout, /ℹ tests 1/u)
  const summary = outcome.turnSummary
  assert.equal(summary.hasChanges, true)
  assert.equal(summary.preExistingCount, 1)
  assert.deepEqual(summary.files.map(file => file.path), ['src/app.js'])
  assert.equal(summary.files[0].status, 'M')
  assert.equal(summary.files[0].preExisting, false)
  assert.match(summary.diff, /-old/u)
  assert.match(summary.diff, /\+new/u)
  const testCommand = summary.commands.find(command => command.kind === 'test')
  assert.ok(testCommand)
  assert.equal(testCommand.status, 'passed')
  assert.equal(testCommand.summary, '1/1')
  assert.equal(session.diff().hasChanges, true)
  const undone = await session.undo()
  assert.deepEqual(undone.files, ['src/app.js'])
  assert.equal(await readFile(join(root, 'src', 'app.js'), 'utf8'), 'old\n')
  assert.equal(session.diff(), null)
  await assert.rejects(session.undo(), /没有可撤销/u)
})

test('ACP review falls back to a prompt, and invalid targets never start a turn', async t => {
  const { session, server, calls, prompt, stream } = await conversation(t, { agent: 'dsh' }, {
    initialize: { protocolVersion: 1 },
    'session/new': { sessionId: 's' },
  })
  await assert.rejects(session.review({ branch: 'a b' }), /基线分支/)
  assert.equal(calls.some(([method]) => method === 'review/start' || method === 'session/prompt'), false)
  const pending = session.review({})
  await new Promise(resolve => setTimeout(resolve, 0))
  const call = calls.find(([method]) => method === 'session/prompt')
  assert.match(call[1].prompt[0].text, /Perform a focused code review/u)
  assert.match(call[1].prompt[0].text, /Do not modify files/u)
  server.notify('session/update', {
    sessionId: 's', update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'No issues found' } },
  })
  prompt.resolve({ stopReason: 'end_turn' })
  await pending
  assert.deepEqual(stream, ['No issues found'])
})

test('Codex tool events show the command and its bounded output', async t => {
  const { session, server, tools, outputs } = await conversation(t, { agent: 'codex' }, {
    initialize: {},
    'thread/start': { thread: { id: 'thread' } },
  })
  const pending = session.ask('run')
  await new Promise(resolve => setTimeout(resolve, 0))
  server.notify('item/started', {
    ...active, item: { id: 'cmd', type: 'commandExecution', command: 'echo hi', cwd: '/project' },
  })
  server.notify('item/completed', {
    ...active,
    item: { id: 'cmd', type: 'commandExecution', command: 'echo hi', status: 'completed', exitCode: 0,
      aggregatedOutput: 'hi\n' },
  })
  server.notify('turn/completed', { threadId: 'thread', turn: { id: 'turn', status: 'completed' } })
  await pending
  assert.deepEqual(tools, ['$ echo hi'])
  assert.deepEqual(outputs, [{ label: '$ echo hi', output: 'hi\n', status: 'completed · exit 0' }])
})

test('Codex dynamic tool events summarize contentItems and failure exit codes', async t => {
  const { session, server, tools, outputs } = await conversation(t, { agent: 'codex' }, {
    initialize: {}, 'thread/start': { thread: { id: 'thread' } },
  })
  const pending = session.ask('run tools')
  await new Promise(resolve => setTimeout(resolve, 0))
  server.notify('item/started', {
    ...active, item: { id: 'read', type: 'dynamicToolCall', tool: 'mac_read', arguments: { path: 'notes.md' } },
  })
  server.notify('item/completed', {
    ...active,
    item: {
      id: 'read', type: 'dynamicToolCall', tool: 'mac_read', arguments: { path: 'notes.md' },
      status: 'completed', success: true,
      contentItems: [{ type: 'inputText', text: 'a\nb\n' }],
    },
  })
  server.notify('item/started', {
    ...active, item: { id: 'exec', type: 'dynamicToolCall', tool: 'mac_exec', arguments: { command: 'npm test' } },
  })
  server.notify('item/completed', {
    ...active,
    item: {
      id: 'exec', type: 'dynamicToolCall', tool: 'mac_exec', arguments: { command: 'npm test' },
      status: 'completed', success: true,
      contentItems: [{ type: 'inputText', text: JSON.stringify({ exitCode: 7, stdout: '', stderr: '', timedOut: false }) }],
    },
  })
  server.notify('turn/completed', { threadId: 'thread', turn: { id: 'turn', status: 'completed' } })
  await pending
  assert.deepEqual(tools, ['mac_read · notes.md', 'mac_exec · $ npm test'])
  assert.deepEqual(outputs, [
    { label: 'mac_read · notes.md', output: 'notes.md · 2 行 · 4 字符', status: 'completed' },
    { label: 'mac_exec · $ npm test', output: 'exit 7 (no output)', status: 'completed · exit 7' },
  ])
})

test('ACP tool updates show command labels and streamed result content', async t => {
  const { session, server, tools, outputs, prompt } = await conversation(t, { agent: 'dsh' }, {
    initialize: { protocolVersion: 1 },
    'session/new': { sessionId: 's' },
  })
  const pending = session.ask('run')
  await new Promise(resolve => setTimeout(resolve, 0))
  server.notify('session/update', {
    sessionId: 's',
    update: { sessionUpdate: 'tool_call', toolCallId: 'c', title: 'bash', rawInput: { command: 'ls' } },
  })
  server.notify('session/update', {
    sessionId: 's',
    update: {
      sessionUpdate: 'tool_call_update', toolCallId: 'c', status: 'completed',
      content: [{ type: 'content', content: { type: 'text', text: 'a\nb' } }],
    },
  })
  prompt.resolve({ stopReason: 'end_turn' })
  await pending
  assert.deepEqual(tools, ['bash · $ ls'])
  assert.deepEqual(outputs, [{ label: 'bash · $ ls', output: 'a\nb', status: 'completed' }])
})

test('cloud ACP sessions expose the local workspace through MCP with one approval boundary', async t => {
  const local = await mkdtemp(join(tmpdir(), 'vps-session-'))
  t.after(() => rm(local, { recursive: true, force: true }))
  const { session, server, calls, approvals, prompt } = await conversation(
    t, { agent: 'dsh', local, cwd: undefined },
    { initialize: { protocolVersion: 1 }, 'session/new': { sessionId: 's' } },
  )
  const opened = calls.find(([method]) => method === 'session/new')[1]
  assert.equal(opened.cwd, localWorkspaceCwd(local))
  assert.equal(opened.mcpServers.length, 1)
  assert.equal(opened.mcpServers[0].name, 'local')
  assert.equal(opened.mcpServers[0].type, 'http')
  assert.match(opened.mcpServers[0].url, /^http:\/\/127\.0\.0\.1:\d+\/mcp$/u)
  assert.equal(opened.mcpServers[0].headers[0].name, 'Authorization')
  assert.match(opened.mcpServers[0].headers[0].value, /^Bearer [0-9a-f]{48}$/u)

  const pending = session.ask('run')
  await new Promise(resolve => setTimeout(resolve, 0))
  server.notify('session/update', {
    sessionId: 's',
    update: {
      sessionUpdate: 'tool_call', toolCallId: 'c',
      title: 'mcp__local__exec', rawInput: { command: 'ls' },
    },
  })
  const allowed = await server.request('session/request_permission', {
    sessionId: 's',
    options: [{ optionId: 'a', kind: 'allow_once' }],
    toolCall: { toolCallId: 'c' },
  })
  assert.deepEqual(allowed.outcome, { outcome: 'selected', optionId: 'a' })
  assert.equal(approvals.length, 0)
  prompt.resolve({ stopReason: 'end_turn' })
  await pending
})

test('a closed local MCP tunnel closes the session instead of leaving it half-connected', async t => {
  const local = await mkdtemp(join(tmpdir(), 'vps-session-'))
  t.after(() => rm(local, { recursive: true, force: true }))
  const tunnelClosed = Promise.withResolvers()
  let tunnelCloses = 0
  const { session, peer } = await conversation(
    t, { agent: 'dsh', host: 'dev', local, cwd: undefined },
    { initialize: { protocolVersion: 1 }, 'session/new': { sessionId: 's' } },
    async () => ({
      remotePort: 34567,
      closed: tunnelClosed.promise,
      close: async () => { tunnelCloses++ },
    }),
  )
  assert.ok(!session.closed)
  tunnelClosed.resolve()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(session.closed, true)
  assert.equal(peer.closed, true)
  assert.ok(tunnelCloses >= 1)
})

test('Codex reasoning summaries and ACP thoughts reach the UI without becoming answers', async t => {
  const codex = await conversation(t, { agent: 'codex' }, {
    initialize: {},
    'thread/start': { thread: { id: 'thread' } },
  })
  const codexPending = codex.session.ask('think')
  await new Promise(resolve => setTimeout(resolve, 0))
  codex.server.notify('item/reasoning/summaryTextDelta', {
    ...active, itemId: 'reasoning-1', delta: 'checking files',
  })
  assert.deepEqual(codex.thoughts, ['checking files'])
  assert.deepEqual(codex.stream, [])
  codex.server.notify('turn/completed', {
    threadId: 'thread', turn: { id: 'turn', status: 'completed' },
  })
  await codexPending

  const acp = await conversation(t, { agent: 'dsh' }, {
    initialize: { protocolVersion: 1 },
    'session/new': { sessionId: 's' },
  })
  const acpPending = acp.session.ask('think')
  await new Promise(resolve => setTimeout(resolve, 0))
  acp.server.notify('session/update', {
    sessionId: 's',
    update: { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'checking locally' } },
  })
  assert.deepEqual(acp.thoughts, ['checking locally'])
  assert.deepEqual(acp.stream, [])
  acp.prompt.resolve({ stopReason: 'end_turn' })
  await acpPending
})

function listingPeer(calls, replies) {
  return {
    closed: false,
    async request(method, params) {
      calls.push([method, params])
      if (!Object.hasOwn(replies, method)) throw new Error('Unexpected request ' + method)
      return replies[method]
    },
    notify() {},
    close() { this.closed = true },
  }
}

test('session listing reads Codex threads and ACP sessions without creating a session', async () => {
  const codexCalls = []
  const codexPeer = listingPeer(codexCalls, {
    initialize: {},
    'thread/list': {
      data: [
        { id: 'thread-1', name: 'Fix build', model: 'gpt-5', cwd: '/remote', updatedAt: 100 },
        { id: 'thread-2', preview: 'Preview text' },
        { id: 'thread-3', title: 'ignored' },
        { name: 'missing id' },
      ],
    },
  })
  const codex = await listSessionsForTarget({ agent: 'codex' }, undefined, () => codexPeer)
  assert.equal(codexPeer.closed, true)
  assert.deepEqual(codexCalls.map(([method]) => method), ['initialize', 'thread/list'])
  assert.deepEqual(codexCalls[1][1], { limit: 50, sortKey: 'updated_at', sortDirection: 'desc' })
  assert.deepEqual(codex, [
    { id: 'thread-1', title: 'Fix build', model: 'gpt-5', cwd: '/remote', updatedAt: 100 },
    { id: 'thread-2', title: 'Preview text', model: null, cwd: null, updatedAt: null },
    { id: 'thread-3', title: '', model: null, cwd: null, updatedAt: null },
  ])
  const filteredCalls = []
  const filteredPeer = listingPeer(filteredCalls, { initialize: {}, 'thread/list': { data: [] } })
  await listSessionsForTarget({ agent: 'codex', cwd: '/srv/app' }, undefined, () => filteredPeer)
  assert.deepEqual(filteredCalls[1][1], {
    limit: 50, sortKey: 'updated_at', sortDirection: 'desc', cwd: '/srv/app',
  })

  const acpCwd = localWorkspaceCwd('/projects/app')
  const acpCalls = []
  const acpPeer = listingPeer(acpCalls, {
    initialize: { protocolVersion: 1 },
    'session/list': {
      sessions: [
        { sessionId: 's1', cwd: acpCwd },
        { sessionId: 's2', cwd: acpCwd, title: 'Named' },
        { cwd: acpCwd },
      ],
    },
  })
  const acp = await listSessionsForTarget(
    { agent: 'dsh', host: 'dev', local: '/projects/app' }, undefined, () => acpPeer,
  )
  assert.deepEqual(acpCalls[1], ['session/list', { cwd: acpCwd }])
  assert.deepEqual(acp, [
    { id: 's1', title: '', model: null, cwd: acpCwd, updatedAt: null },
    { id: 's2', title: 'Named', model: null, cwd: acpCwd, updatedAt: null },
  ])
})
