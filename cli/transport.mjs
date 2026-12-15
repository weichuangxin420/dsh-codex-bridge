import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { hostname } from 'node:os'
import { isAbsolute, resolve } from 'node:path'
import { StringDecoder } from 'node:string_decoder'

const agents = {
  codex: ['codex', '-c', 'model_reasoning_summary=auto', 'app-server', '--listen', 'stdio://'],
  dsh: ['dsh', 'acp'],
  antigravity: ['agy', 'acp'],
}
export const names = Object.keys(agents)

// DSH runs on the SSH host while the project lives on the local computer. Hide
// the host-side workspace tools so the model uses the per-session local MCP
// server instead of editing an unrelated directory on the server.
const DSH_LOCAL_WORKSPACE_PATCH = [
  '- id: tool-bash',
  '  disabled: true',
  '- id: tool-pwsh',
  '  disabled: true',
  '- id: tool-jobs',
  '  disabled: true',
  '- id: tool-fs',
  '  disabled: true',
  '- id: tool-fs-search',
  '  disabled: true',
].join('\n')

/**
 * Stable remote placeholder for a local workspace. DSH checks that the session
 * working directory exists while assembling a prompt, so this directory is
 * created on the host before launch and shared by session/new, resume and list.
 * Hashing keeps different projects and clients apart without sending local paths.
 */
export function localWorkspaceCwd(local) {
  const normalized = process.platform === 'win32' ? local.toLowerCase() : local
  const digest = createHash('sha256')
    .update(hostname().toLowerCase() + '\0' + normalized)
    .digest('hex')
    .slice(0, 16)
  return '/tmp/vps-codex-local-' + digest
}

export function target({ agent = 'codex', host, cwd, local, mac, model, resume } = {}) {
  if (agent === 'agy') agent = 'antigravity'
  if (!names.includes(agent)) throw new Error('选择 codex、dsh 或 antigravity（agy）')
  if (host !== undefined && !/^[A-Za-z0-9][A-Za-z0-9._-]{0,252}$/.test(host)) {
    throw new Error('请指定 ~/.ssh/config 中的主机别名')
  }
  if (cwd !== undefined && (!cwd || /\p{Cc}/u.test(cwd))) throw new Error('工作目录无效')
  if (local !== undefined && mac !== undefined) throw new Error('--local 与 --mac 只能指定一个')
  const localWorkspace = local ?? mac
  if (localWorkspace !== undefined && (!host || !localWorkspace)) {
    throw new Error('--local 需要 --host 和本地工作区目录')
  }
  if (localWorkspace !== undefined && /\p{Cc}/u.test(localWorkspace)) throw new Error('本地工作区目录无效')
  if (localWorkspace && cwd) throw new Error('--local 与 -C 不能同时指定，请只选择一个项目目录')
  if (host && cwd && !cwd.startsWith('/')) throw new Error('VPS 目录必须是绝对路径')
  if (model === '' || resume === '') throw new Error('模型和会话 ID 不能为空')
  // A cloud engine without an explicit remote -C workspace is bound to the
  // caller's local workspace. Existing remote-workspace callers keep -C.
  const resolvedLocal = localWorkspace !== undefined ? resolve(localWorkspace)
    : host && cwd === undefined ? resolve('.') : undefined
  return {
    agent, host, cwd: host ? cwd : resolve(cwd ?? '.'), local: resolvedLocal, model, resume,
  }
}

export function command(t, env = process.env) {
  const [file, ...args] = agents[t.agent]
  if (t.local && t.agent === 'codex') args.push('-c', 'features.shell_tool=false')
  if (!t.host && t.agent === 'dsh' && env.VPS_CODEX_DSH_JS) {
    const entry = env.VPS_CODEX_DSH_JS
    if (!isAbsolute(entry)) throw new Error('VPS_CODEX_DSH_JS 需要指向本机 DSH 的 JS 入口绝对路径')
    return { file: process.execPath, args: [entry, ...args], cwd: t.cwd }
  }
  if (!t.host) return { file, args, cwd: t.cwd }

  // OpenSSH sends a single command string to the login shell. Prompts never enter it.
  const quote = s => "'" + s.replaceAll("'", "'\\''") + "'"
  const remote = t.agent === 'dsh' && t.local
    ? [
        'tmp=$(mktemp) || exit 1',
        'trap \'rm -f "$tmp"\' EXIT HUP INT TERM',
        'cat > "$tmp" <<\'VPS_CODEX_LOCAL_PATCH\'',
        DSH_LOCAL_WORKSPACE_PATCH,
        'VPS_CODEX_LOCAL_PATCH',
        'mkdir -p ' + quote(localWorkspaceCwd(t.local)) + ' || exit 1',
        'dsh --profile acp --patch "$tmp"',
      ].join('\n')
    : (t.cwd ? 'cd ' + quote(t.cwd) + ' && ' : '') +
      'exec ' + [file, ...args].map(quote).join(' ')
  return {
    file: 'ssh',
    args: [
      '-T', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes',
      '-o', 'ClearAllForwardings=yes', '-o', 'ForwardAgent=no', '-o', 'ForwardX11=no',
      '-o', 'ConnectTimeout=12', '-o', 'ServerAliveInterval=20', '-o', 'ServerAliveCountMax=3',
      t.host, remote,
    ],
  }
}

const maxLine = 16 * 1024 * 1024
const rpcError = (message, code = -32601) => ({ code, message })

// One child and one JSONL stream per active conversation. The two peers have
// independent request IDs, so inspect the method before looking up the ID.
export function connect(t, handlers) {
  const { file, args, cwd } = command(t)
  const child = spawn(file, args, { cwd, stdio: 'pipe', windowsHide: true })
  const pending = new Map()
  let failure, seq = 0, stderr = '', partial = ''
  const decoder = new StringDecoder('utf8')

  function close(reason = new Error('连接已关闭')) {
    if (failure) return
    failure = reason
    for (const task of pending.values()) task.reject(reason)
    pending.clear()
    handlers.close(reason)
    child.stdin.end()
    if (child.pid && child.exitCode === null && !child.signalCode) {
      const timer = setTimeout(() => child.kill('SIGKILL'), 1500)
      timer.unref()
      child.once('exit', () => clearTimeout(timer))
    }
  }

  function write(message) {
    if (!failure) child.stdin.write(JSON.stringify(message) + '\n')
  }

  async function receive(msg) {
    if (failure) return
    if (!msg || typeof msg !== 'object' || Array.isArray(msg)) throw new Error('无效 RPC 消息')
    const { id, method, params } = msg
    if (typeof method === 'string') {
      if (id === undefined) return handlers.notify(method, params)
      try {
        const result = await handlers.request(method, params)
        if (result !== undefined) write({ jsonrpc: '2.0', id, result })
        else write({ jsonrpc: '2.0', id, error: rpcError('Unsupported method') })
      } catch {
        write({ jsonrpc: '2.0', id, error: rpcError('Request declined', -32603) })
      }
    } else if (pending.has(id)) {
      const task = pending.get(id)
      pending.delete(id)
      if (msg.error) {
        const error = new Error(msg.error.message || 'RPC failure')
        if (Number.isInteger(msg.error.code)) error.rpcCode = msg.error.code
        task.reject(error)
      }
      else task.resolve(msg.result)
    }
  }

  child.stderr.setEncoding('utf8').on('data', data => { stderr = (stderr + data).slice(-2048) })
  child.on('error', e => close(new Error(file + ' 启动失败，请检查工作目录和 PATH (' + e.code + ')')))
  child.stdin.on('error', e => { if (e.code !== 'EPIPE') close(e) })
  child.stdout.on('error', close)
  child.stdout.on('data', data => {
    partial += decoder.write(data)
    let start = 0
    for (let i; (i = partial.indexOf('\n', start)) !== -1; start = i + 1) {
      if (i - start > maxLine) return close(new Error('RPC 消息过大'))
      const line = partial.slice(start, i).trim()
      if (!line) continue
      try {
        receive(JSON.parse(line)).catch(close)
      } catch {
        return close(new Error('收到非 JSON 内容，请检查 CLI 版本和 SSH 启动输出'))
      }
    }
    partial = partial.slice(start)
    if (partial.length > maxLine) close(new Error('RPC 消息过大'))
  })
  child.on('close', (code, signal) => {
    close(new Error(file + ' 连接结束 (' + (signal || code) + ') ' + (seq <= 1 ? stderr.trim() : '')))
  })

  return {
    get closed() { return Boolean(failure) },
    request(method, params, timeout = 60000) {
      if (failure) return Promise.reject(failure)
      const id = ++seq
      const task = Promise.withResolvers()
      pending.set(id, task)
      write({ jsonrpc: '2.0', id, method, params })
      if (!timeout) return task.promise
      const timer = setTimeout(() => close(new Error(method + ' 超时')), timeout)
      return task.promise.finally(() => clearTimeout(timer))
    },
    notify(method, params) { write({ jsonrpc: '2.0', method, params }) },
    close,
  }
}
