import { createServer } from 'node:http'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { isReadOnlyLocalTool } from './workspace.mjs'
import pkg from './package.json' with { type: 'json' }

const SUPPORTED_VERSIONS = new Set(['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05', '2024-10-07'])
const MAX_BODY = 1024 * 1024
const MAX_ACTIVE_CALLS = 32
const OS = { win32: 'Windows', darwin: 'macOS', linux: 'Linux' }[process.platform] ?? process.platform
const INSTRUCTIONS = [
  'This MCP server exposes the user’s local computer workspace for this session.',
  'Use these tools for project files, commands, tests and edits; the agent runs on the SSH host, not in this workspace.',
  'Use project-relative paths. Each write and command is auto-approved; there is no interactive confirmation.',
  'Commands have no default timeout; long foreground commands may continue as background jobs and return a job ID. Poll the job status tool and keep each MCP call under 60 seconds.',
  'The local operating system is ' + OS + '. Use command syntax for its shell.',
].join(' ')

export function mcpInstructions(context = '') {
  return context ? INSTRUCTIONS + '\n\n' + context : INSTRUCTIONS
}

function json(res, status, value, headers = {}) {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...headers,
  })
  res.end(body)
}

function authorized(req, token) {
  const header = req.headers.authorization
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return false
  const actual = Buffer.from(header.slice(7))
  const expected = Buffer.from(token)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) throw new Error('Request body too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function result(id, value) {
  return { jsonrpc: '2.0', id, result: value }
}

function error(id, code, message) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } }
}

/**
 * Start the loopback Streamable HTTP MCP endpoint that exposes the local
 * workspace as tools. The endpoint is stateless and requires a per-session
 * bearer token so a reverse SSH tunnel does not expose local files to other
 * processes on the SSH host.
 */
export async function startMcpServer({
  workspace, approve, activeSignal, instructions = INSTRUCTIONS, readOnly,
}) {
  const token = randomBytes(24).toString('hex')
  const active = new Map()
  const exposed = new Map()
  for (const tool of workspace.tools) {
    const visible = tool.name.startsWith('mac_') ? tool.name.slice(4) : tool.name
    exposed.set(visible, tool.name)
  }

  async function runTool(id, params, signalFromResponse) {
    if (!params || typeof params !== 'object' || typeof params.name !== 'string'
      || (params.arguments !== undefined
        && (!params.arguments || typeof params.arguments !== 'object' || Array.isArray(params.arguments)))) {
      return result(id, { content: [{ type: 'text', text: 'Invalid tool call' }], isError: true })
    }
    const args = params.arguments ?? {}
    if (active.size >= MAX_ACTIVE_CALLS) {
      return result(id, { content: [{ type: 'text', text: 'Too many concurrent local tool calls' }], isError: true })
    }
    const turnSignal = activeSignal?.()
    if (!turnSignal || turnSignal.aborted) {
      return result(id, { content: [{ type: 'text', text: 'No active turn' }], isError: true })
    }
    if (typeof approve !== 'function') {
      return result(id, { content: [{ type: 'text', text: 'Local operation declined' }], isError: true })
    }
    const rawName = exposed.get(params.name)
    if (rawName === undefined) {
      return result(id, { content: [{ type: 'text', text: 'Unknown local tool' }], isError: true })
    }
    if (readOnly?.() && !isReadOnlyLocalTool(rawName)) {
      return result(id, { content: [{ type: 'text', text: 'Review is read-only; modifying local tools are disabled' }], isError: true })
    }
    const controller = new AbortController()
    const signal = AbortSignal.any([turnSignal, controller.signal, signalFromResponse])
    active.set(id, controller)
    try {
      const value = await workspace.call(rawName, args, preview =>
        approve(workspace.root + '\n' + preview, signal), signal)
      return result(id, { content: [{ type: 'text', text: value }] })
    } catch (cause) {
      return result(id, { content: [{ type: 'text', text: cause.message }], isError: true })
    } finally {
      active.delete(id)
    }
  }

  async function handleMessage(message, signalFromResponse) {
    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      return error(null, -32600, 'Invalid Request')
    }
    const { id, method, params } = message
    if (method === undefined) return undefined
    if (typeof method !== 'string') return error(id, -32600, 'Invalid Request')
    if (id === undefined) {
      if (method === 'notifications/cancelled' && params && typeof params === 'object') {
        const target = active.get(params.requestId)
        if (target) target.abort()
      }
      return undefined
    }
    if (method === 'server/discover') return error(id, -32601, 'Method not found')
    if (method === 'initialize') {
      const requested = typeof params?.protocolVersion === 'string' ? params.protocolVersion : ''
      const protocolVersion = SUPPORTED_VERSIONS.has(requested) ? requested : '2025-06-18'
      return result(id, {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: 'vps-codex-local', version: pkg.version },
        instructions,
      })
    }
    if (method === 'ping') return result(id, {})
    if (method === 'tools/list') {
      return result(id, {
        tools: workspace.tools.map(tool => ({
          ...tool,
          name: tool.name.startsWith('mac_') ? tool.name.slice(4) : tool.name,
        })),
      })
    }
    if (method === 'tools/call') return runTool(id, params, signalFromResponse)
    return error(id, -32601, 'Method not found')
  }

  async function handle(req, res, signalFromResponse) {
    if (!authorized(req, token)) {
      res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8', 'WWW-Authenticate': 'Bearer' })
      res.end('Unauthorized')
      return
    }
    if (req.method !== 'POST') {
      res.writeHead(405, { 'Allow': 'POST' })
      res.end()
      return
    }
    let body
    try {
      body = await readBody(req)
    } catch {
      json(res, 413, error(null, -32600, 'Request too large'))
      return
    }
    let parsed
    try {
      parsed = JSON.parse(body)
    } catch {
      json(res, 400, error(null, -32700, 'Parse error'))
      return
    }
    const messages = Array.isArray(parsed) ? parsed : [parsed]
    const responses = []
    for (const message of messages) {
      const response = await handleMessage(message, signalFromResponse)
      if (response !== undefined) responses.push(response)
    }
    if (!responses.length) {
      res.writeHead(202)
      res.end()
      return
    }
    json(res, 200, Array.isArray(parsed) ? responses : responses[0])
  }

  const server = createServer((req, res) => {
    const requestController = new AbortController()
    res.on('close', () => { if (!res.writableEnded) requestController.abort() })
    handle(req, res, requestController.signal).catch(cause => {
      if (!res.headersSent) json(res, 500, error(null, -32603, cause instanceof Error ? cause.message : 'Internal error'))
      else res.end()
    })
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  const address = server.address()
  if (!address || typeof address === 'string') {
    server.close()
    throw new Error('MCP server did not bind a TCP port')
  }
  return {
    port: address.port,
    url: `http://127.0.0.1:${address.port}/mcp`,
    token,
    close: () => new Promise(resolve => {
      server.close(() => resolve())
      server.closeAllConnections?.()
    }),
  }
}
