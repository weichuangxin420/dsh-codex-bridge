import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const ALLOCATION_TIMEOUT_MS = 20_000

function sshOptions(localPort) {
  return [
    '-T',
    '-o', 'BatchMode=yes',
    '-o', 'StrictHostKeyChecking=yes',
    '-o', 'ForwardAgent=no',
    '-o', 'ForwardX11=no',
    '-o', 'ConnectTimeout=12',
    '-o', 'ServerAliveInterval=20',
    '-o', 'ServerAliveCountMax=3',
    '-o', 'ClearAllForwardings=no',
    '-o', 'ExitOnForwardFailure=yes',
    '-o', 'ControlMaster=no',
    '-o', 'ControlPath=none',
    '-o', 'ControlPersist=no',
    '-o', 'PermitLocalCommand=no',
    '-o', 'Tunnel=no',
    '-o', 'ForkAfterAuthentication=no',
    '-o', 'LogLevel=INFO',
    '-R', `127.0.0.1:0:127.0.0.1:${localPort}`,
  ]
}

export function checkEffectiveForwards(output, localPort) {
  const options = String(output).split(/\r?\n/u).map(line => line.trim().replace(/\s+/gu, ' ')).filter(Boolean)
  const forwards = options.filter(line => /^(localforward|remoteforward|dynamicforward) /u.test(line))
  const expected = `remoteforward 127.0.0.1:0 127.0.0.1:${localPort}`
  if (forwards.length !== 1 || forwards[0].replaceAll('[127.0.0.1]', '127.0.0.1') !== expected) {
    throw new Error('SSH 主机别名必须允许转发，并且不能预置 LocalForward、RemoteForward 或 DynamicForward')
  }
  if (options.includes('clearallforwardings yes')) {
    throw new Error('SSH 配置不能启用 ClearAllForwardings')
  }
}

export function parseAllocatedPort(text, localPort) {
  const pattern = new RegExp(`^Allocated port (\\d{1,5}) for remote forward to 127\\.0\\.0\\.1:${localPort}\\r?$`, 'mu')
  const match = pattern.exec(String(text))
  if (!match) return null
  const port = Number(match[1])
  return port >= 1 && port <= 65535 ? port : null
}

/**
 * Open a temporary SSH reverse tunnel from the SSH host loopback to the local
 * MCP endpoint. `ssh -G` is inspected first so a user's existing forwards cannot
 * silently mix with the temporary tunnel.
 */
export async function openReverseTunnel({ host, localPort, signal, executable = 'ssh' }) {
  const options = sshOptions(localPort)
  signal?.throwIfAborted()
  let config
  try {
    config = await execFileAsync(executable, ['-G', ...options, host], {
      encoding: 'utf8', timeout: 10_000, maxBuffer: 256 * 1024, signal, windowsHide: true,
    })
  } catch (error) {
    if (signal?.aborted) throw signal.reason ?? error
    throw new Error('OpenSSH 无法检查所选主机配置')
  }
  signal?.throwIfAborted()
  checkEffectiveForwards(config.stdout, localPort)
  const child = spawn(executable, ['-N', ...options, host], {
    stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true,
  })
  let stderr = ''
  let failure
  const closed = new Promise(resolve => {
    child.once('close', (code, exitSignal) => {
      failure ??= new Error('SSH 反向隧道已关闭 (' + (exitSignal || code) + ') ' + stderr.trim())
      resolve()
    })
  })
  child.on('error', error => { failure = new Error(executable + ' 启动失败 (' + error.code + ')') })
  child.stderr.setEncoding('utf8').on('data', data => { stderr = (stderr + data).slice(-4096) })

  const remotePort = await new Promise((resolve, reject) => {
    let settled = false
    const finish = (callback, value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', abort)
      callback(value)
    }
    const abort = () => finish(reject, signal.reason ?? new Error('已取消'))
    const timer = setTimeout(() => finish(reject,
      new Error('SSH 未确认临时反向隧道' + (stderr ? '：' + stderr.trim() : ''))), ALLOCATION_TIMEOUT_MS)
    timer.unref?.()
    signal?.addEventListener('abort', abort, { once: true })
    child.once('error', error => finish(reject, new Error(executable + ' 启动失败 (' + error.code + ')')))
    child.stderr.on('data', () => {
      const port = parseAllocatedPort(stderr, localPort)
      if (port !== null) finish(resolve, port)
      else if (stderr.includes('remote port forwarding failed') || stderr.includes('administratively prohibited')) {
        finish(reject, new Error('SSH 服务端拒绝了反向端口转发'))
      }
    })
    closed.then(() => finish(reject, failure ?? new Error('SSH 反向隧道已关闭')))
    if (child.exitCode !== null) finish(reject, failure ?? new Error('SSH 反向隧道已关闭'))
  }).catch(error => {
    child.kill()
    throw error
  })

  return {
    remotePort,
    get closed() { return closed },
    close() {
      if (child.exitCode === null && !child.signalCode) child.kill()
      return closed
    },
  }
}
