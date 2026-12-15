import assert from 'node:assert/strict'
import test from 'node:test'
import { mcpInstructions, startMcpServer } from './mcp.mjs'

const tool = {
  name: 'echo',
  description: 'Echo text',
  inputSchema: {
    type: 'object', properties: { text: { type: 'string' } }, required: ['text'], additionalProperties: false,
  },
}

async function fixture(t, { active = true, approve = async () => true, instructions, readOnly } = {}) {
  const calls = []
  const controller = new AbortController()
  const workspace = {
    root: '/local/project',
    tools: [tool],
    call: async (name, args, allow, signal) => {
      calls.push({ name, args })
      signal.throwIfAborted()
      const approved = await allow('Run ' + args.text + '?', signal)
      if (!approved) throw new Error('Local operation declined')
      return 'result:' + args.text
    },
  }
  const server = await startMcpServer({
    workspace,
    approve,
    activeSignal: () => active ? controller.signal : undefined,
    instructions,
    readOnly,
  })
  t.after(() => server.close())
  const request = async (body, { token = server.token, method = 'POST' } = {}) => {
    const headers = { 'Content-Type': 'application/json' }
    if (token !== null) headers.Authorization = 'Bearer ' + token
    return fetch(server.url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  }
  return { server, request, calls, controller }
}

test('MCP endpoint requires the bearer token and rejects non-POST methods', async t => {
  const { request } = await fixture(t)
  assert.equal((await request({ method: 'initialize' }, { token: 'wrong' })).status, 401)
  assert.equal((await request(undefined, { method: 'GET' })).status, 405)
})

test('MCP legacy handshake, tool listing and isolated tool calls work', async t => {
  const { request, calls } = await fixture(t)
  const discover = await (await request({ jsonrpc: '2.0', id: 1, method: 'server/discover', params: {} })).json()
  assert.equal(discover.error.code, -32601)
  const initialized = await (await request({
    jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '2025-06-18' },
  })).json()
  assert.equal(initialized.result.protocolVersion, '2025-06-18')
  assert.match(initialized.result.instructions, /local computer workspace/u)
  const notification = await request({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} })
  assert.equal(notification.status, 202)
  const listed = await (await request({ jsonrpc: '2.0', id: 3, method: 'tools/list', params: {} })).json()
  assert.deepEqual(listed.result.tools, [tool])
  const called = await (await request({
    jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'echo', arguments: { text: 'hello' } },
  })).json()
  assert.deepEqual(called.result, { content: [{ type: 'text', text: 'result:hello' }] })
  assert.deepEqual(calls, [{ name: 'echo', args: { text: 'hello' } }])
})

test('MCP initialize returns the supplied local project context', async t => {
  const context = '## Local project context (provided by the client)\nProject rule: keep tests green.'
  const { request } = await fixture(t, { instructions: mcpInstructions(context) })
  const initialized = await (await request({
    jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' },
  })).json()
  assert.match(initialized.result.instructions, /local computer workspace/u)
  assert.match(initialized.result.instructions, /Local project context/u)
  assert.match(initialized.result.instructions, /Project rule: keep tests green\./u)
})

test('MCP read-only mode rejects modifying local tools', async t => {
  const { request } = await fixture(t, { readOnly: () => true })
  const refused = await (await request({
    jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'echo', arguments: { text: 'x' } },
  })).json()
  assert.equal(refused.result.isError, true)
  assert.match(refused.result.content[0].text, /Review is read-only/u)
})

test('MCP tools report declined calls as tool errors and reject calls without a turn', async t => {
  const { request } = await fixture(t, { approve: async () => false })
  const declined = await (await request({
    jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'echo', arguments: { text: 'x' } },
  })).json()
  assert.equal(declined.result.isError, true)
  assert.match(declined.result.content[0].text, /declined/u)
  const inactive = await fixture(t, { active: false })
  const result = await (await inactive.request({
    jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'echo', arguments: { text: 'x' } },
  })).json()
  assert.equal(result.result.isError, true)
  assert.match(result.result.content[0].text, /No active turn/u)
})

test('MCP cancellation aborts a running local tool call', async t => {
  const controller = new AbortController()
  let observed
  const server = await startMcpServer({
    workspace: {
      root: '/local/project',
      tools: [tool],
      call: async (_name, _args, _approve, signal) => {
        observed = signal
        await new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        })
      },
    },
    approve: async () => true,
    activeSignal: () => controller.signal,
  })
  t.after(() => server.close())
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + server.token }
  const pending = fetch(server.url, {
    method: 'POST', headers,
    body: JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'echo', arguments: { text: 'x' } } }),
  }).then(response => response.json())
  await new Promise(resolve => setTimeout(resolve, 50))
  assert.ok(observed)
  await fetch(server.url, {
    method: 'POST', headers,
    body: JSON.stringify({
      jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 9, reason: 'test' },
    }),
  })
  const response = await pending
  assert.equal(response.result.isError, true)
  assert.equal(observed.aborted, true)
})

test('MCP exposes neutral tool names and maps calls back to the workspace tool', async t => {
  const calls = []
  const server = await startMcpServer({
    workspace: {
      root: '/local/project',
      tools: [{
        name: 'mac_exec', description: 'Run a command',
        inputSchema: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'] },
      }],
      call: async (name, args) => {
        calls.push([name, args])
        return 'ok'
      },
    },
    approve: async () => true,
    activeSignal: () => new AbortController().signal,
  })
  t.after(() => server.close())
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + server.token }
  const post = async body => (await fetch(server.url, { method: 'POST', headers, body: JSON.stringify(body) })).json()
  const listed = await post({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} })
  assert.equal(listed.result.tools[0].name, 'exec')
  const called = await post({
    jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'exec', arguments: { command: 'ls' } },
  })
  assert.equal(called.result.content[0].text, 'ok')
  assert.deepEqual(calls, [['mac_exec', { command: 'ls' }]])
  const unknown = await post({
    jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'mac_exec', arguments: {} },
  })
  assert.equal(unknown.result.isError, true)
})
