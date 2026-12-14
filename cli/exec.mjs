import { spawn } from 'node:child_process'
import { join } from 'node:path'

export const defaultTimeoutMs = 180 * 1000
export const maxTimeoutMs = 600 * 1000
export const maxOutputBytes = 12 * 1024

const ENCODING_PREAMBLE =
  '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); $OutputEncoding = [System.Text.UTF8Encoding]::new($false); '
// PowerShell maps a nonzero native exit code to 1 unless the script exits with
// it explicitly. Preserve the exact code and the final PowerShell command status.
const POWERSHELL_EXIT =
  '\n$__vps_ok = $?; $__vps_code = $LASTEXITCODE; if ($__vps_ok) { exit 0 } elseif ($__vps_code) { exit $__vps_code } else { exit 1 }'

function candidates(platform, env) {
  if (platform === 'win32') {
    const root = env.SystemRoot || env.windir || 'C:\\Windows'
    const powershell = ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command']
    return [
      { file: 'pwsh', args: powershell, prefix: ENCODING_PREAMBLE, suffix: POWERSHELL_EXIT },
      { file: join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), args: powershell, prefix: ENCODING_PREAMBLE, suffix: POWERSHELL_EXIT },
      { file: 'powershell.exe', args: powershell, prefix: ENCODING_PREAMBLE, suffix: POWERSHELL_EXIT },
    ]
  }
  return [
    { file: 'bash', args: ['-c'], prefix: '', suffix: '' },
    { file: '/bin/bash', args: ['-c'], prefix: '', suffix: '' },
    { file: '/bin/sh', args: ['-c'], prefix: '', suffix: '' },
  ]
}

async function spawnShell(command, { cwd, platform, env }) {
  let lastError
  for (const candidate of candidates(platform, env)) {
    const child = spawn(candidate.file, [...candidate.args, candidate.prefix + command + candidate.suffix], {
      cwd, env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
      detached: platform !== 'win32',
    })
    try {
      await new Promise((resolve, reject) => {
        child.once('spawn', resolve)
        child.once('error', reject)
      })
      child.removeAllListeners('error')
      child.on('error', () => {})
      return child
    } catch (error) {
      lastError = error
      if (error?.code !== 'ENOENT') throw error
    }
  }
  throw new Error('找不到可用的本地 shell：' + lastError?.code)
}

function killTree(pid, platform, force) {
  if (!pid) return
  if (platform === 'win32') {
    const killer = spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
    killer.on('error', () => {})
    return
  }
  const signalName = force ? 'SIGKILL' : 'SIGTERM'
  try {
    process.kill(-pid, signalName)
  } catch {
    try { process.kill(pid, signalName) } catch {}
  }
}

// A Windows shell can finish spawning its command after taskkill already killed
// the shell and removed it from the snapshot. The command is then orphaned but
// keeps its ParentProcessId, so a short delayed sweep can still terminate it.
function sweepWindowsChildren(parentPid) {
  const root = process.env.SystemRoot || process.env.windir || 'C:\\Windows'
  const script = `Get-CimInstance Win32_Process -Filter "ParentProcessId=${parentPid}" | ForEach-Object { taskkill /pid $_.ProcessId /T /F }`
  const killer = spawn(join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], { stdio: 'ignore', windowsHide: true })
  killer.on('error', () => {})
}

function decode(chunks) {
  if (!chunks.length) return ''
  return new TextDecoder('utf-8', { fatal: false }).decode(Buffer.concat(chunks))
}

export async function runLocalCommand({
  command, cwd, timeoutMs = defaultTimeoutMs, signal, platform = process.platform, env = process.env,
  maxBytes = maxOutputBytes,
}) {
  signal?.throwIfAborted()
  const child = await spawnShell(command, { cwd, platform, env })
  if (signal?.aborted) {
    killTree(child.pid, platform, true)
    throw signal.reason ?? new Error('已取消')
  }

  const startedAt = Date.now()
  const out = { stdout: [], stderr: [] }
  const captured = { stdout: 0, stderr: 0 }
  let truncated = false
  const collect = name => chunk => {
    const remaining = maxBytes - captured[name]
    if (remaining <= 0) {
      truncated = true
      return
    }
    if (chunk.length > remaining) {
      truncated = true
      out[name].push(chunk.subarray(0, remaining))
      captured[name] = maxBytes
    } else {
      out[name].push(chunk)
      captured[name] += chunk.length
    }
  }
  child.stdout.on('data', collect('stdout'))
  child.stderr.on('data', collect('stderr'))

  let timedOut = false
  let aborted = false
  let forceTimer, sweepTimer, secondSweepTimer
  let settled = false
  function terminate() {
    if (settled) return
    killTree(child.pid, platform, false)
    if (platform === 'win32') {
      sweepTimer ??= setTimeout(() => {
        if (!settled) sweepWindowsChildren(child.pid)
      }, 300)
      sweepTimer.unref?.()
      secondSweepTimer ??= setTimeout(() => {
        if (!settled) sweepWindowsChildren(child.pid)
      }, 1000)
      secondSweepTimer.unref?.()
    }
    if (!forceTimer) {
      forceTimer = setTimeout(() => killTree(child.pid, platform, true), 1500)
      forceTimer.unref?.()
    }
  }
  const timeoutTimer = setTimeout(() => {
    timedOut = true
    terminate()
  }, timeoutMs)
  timeoutTimer.unref?.()
  const onAbort = () => {
    aborted = true
    terminate()
  }
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    const { code, signal: exitSignal } = await new Promise(resolve => {
      child.once('close', (code, exitSignal) => {
        settled = true
        resolve({ code, signal: exitSignal })
      })
    })
    if (aborted || signal?.aborted) throw signal.reason ?? new Error('已取消')
    return {
      exitCode: code,
      signal: exitSignal ?? null,
      timedOut,
      stdout: decode(out.stdout),
      stderr: decode(out.stderr),
      truncated,
      durationMs: Date.now() - startedAt,
    }
  } finally {
    settled = true
    clearTimeout(timeoutTimer)
    if (forceTimer) clearTimeout(forceTimer)
    if (sweepTimer) clearTimeout(sweepTimer)
    if (secondSweepTimer) clearTimeout(secondSweepTimer)
    signal?.removeEventListener('abort', onAbort)
    child.stdout.removeAllListeners('data')
    child.stderr.removeAllListeners('data')
  }
}
