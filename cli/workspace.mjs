import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { link, lstat, open, opendir, realpath, rename, unlink } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { maxTimeoutMs, runLocalCommand } from './exec.mjs'
import { createOutputBuffer } from './output.mjs'

const maxBytes = 128 * 1024
const maxJobLogBytes = 64 * 1024
const maxEntries = 200
const maxCommandBytes = 8 * 1024
const foregroundWaitSeconds = 40
const maxWaitSeconds = 45
const commandControls = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\p{Cf}\u2028\u2029]|\r(?!\n)/u

function tool(name, description, fields = ['path']) {
  const properties = Object.fromEntries(fields.map(key => [key, { type: 'string' }]))
  return {
    name, description,
    inputSchema: { type: 'object', properties, required: fields, additionalProperties: false },
  }
}

const tools = [
  tool('mac_list', 'List up to 200 visible entries in the local project directory. Use "." for the root.'),
  tool('mac_read', 'Read a local UTF-8 file up to 128 KiB. Use a project-relative path.'),
  tool('mac_edit', 'In a project-relative UTF-8 file, replace the one exact occurrence of before with after. Use an empty before only to create a new file in an existing directory.', ['path', 'before', 'after']),
  {
    name: 'mac_exec',
    description: 'Run a non-interactive shell command in a local project directory. Use syntax for the computer running this CLI (bash on macOS/Linux, PowerShell on Windows). Operations are auto-approved. Interactive commands are unsupported. Commands run until completion by default; if a foreground command is still running after waitSeconds it continues as a background job and returns a job ID. Poll with mac_job_status and stop with mac_job_cancel. Set background=true to return a job ID immediately.',
    inputSchema: {
      type: 'object',
      properties: {
        command: { type: 'string', description: 'The exact command to run locally.' },
        path: { type: 'string', description: 'A project-relative working directory. Defaults to ".".' },
        timeoutSeconds: {
          type: 'integer', minimum: 1, maximum: 7 * 24 * 60 * 60,
          description: 'Optional timeout from 1 to 604800 seconds. Omit for no timeout.',
        },
        background: {
          type: 'boolean',
          description: 'Return a job ID immediately instead of waiting for the foreground window. Poll with mac_job_status or stop with mac_job_cancel.',
        },
        waitSeconds: {
          type: 'integer', minimum: 1, maximum: 45,
          description: 'How long a foreground command waits before continuing as a background job. Defaults to 40.',
        },
      },
      required: ['command'],
      additionalProperties: false,
    },
  },
  {
    name: 'mac_job_status',
    description: 'Check a background command from mac_exec, including one that continued after its wait window. Waits up to 45 seconds for completion and returns its status, output and exit code.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'The job ID returned by mac_exec.' },
        waitSeconds: {
          type: 'integer', minimum: 0, maximum: 45,
          description: 'Wait up to 45 seconds for completion. Defaults to 0.',
        },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
  {
    name: 'mac_job_cancel',
    description: 'Cancel a background command from mac_exec and return its final status.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'The job ID returned by mac_exec.' },
      },
      required: ['id'],
      additionalProperties: false,
    },
  },
]

const readOnlyToolNames = new Set(['mac_list', 'mac_read', 'mac_job_status'])

export function isReadOnlyLocalTool(name) {
  return readOnlyToolNames.has(name)
}

function allowed(part) {
  return part && !/^[.]|[. ]$|[\\:\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(part)
    && !/^(id_(rsa|dsa|ecdsa|ed25519)|secrets?|credentials?|kubeconfig|netrc)(\.|$)/i.test(part)
    && !/\.(pem|key|p12|pfx|jks|keystore|env|keychain-db)$/i.test(part)
}

export function isVisiblePathPart(part) {
  return Boolean(allowed(part))
}

// Keep terminal controls and line breaks from changing the approval preview.
function quote(value) {
  return JSON.stringify(value).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, c =>
    '\\u{' + c.codePointAt(0).toString(16) + '}')
}

async function checkDirectory(root, parts) {
  let dir = root
  for (const part of ['', ...parts]) {
    dir = join(dir, part)
    if (!(await lstat(dir)).isDirectory()) throw new Error('Expected a directory without links')
  }
  if (await realpath(dir) !== dir) throw new Error('Unexpected directory alias')
  return dir
}

async function list(dir, signal) {
  const names = []
  for await (const entry of await opendir(dir)) {
    signal?.throwIfAborted()
    if (!allowed(entry.name) || !(entry.isFile() || entry.isDirectory())) continue
    if (names.length === maxEntries) return names.sort().join('\n') + '\n… (truncated)'
    names.push(entry.name + (entry.isDirectory() ? '/' : ''))
  }
  return names.sort().join('\n') || '(empty)'
}

function checkFile(stat) {
  if (!stat.isFile() || stat.nlink !== 1) throw new Error('Only regular files without links are supported')
  if (stat.size > maxBytes) throw new Error('File exceeds 128 KiB')
}

async function snapshot(path) {
  checkFile(await lstat(path))
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const stat = await file.stat()
    checkFile(stat)
    const data = Buffer.alloc(stat.size + 1)
    let offset = 0
    while (offset < data.length) {
      const { bytesRead } = await file.read(data, offset, data.length - offset)
      if (!bytesRead) break
      offset += bytesRead
    }
    if (offset !== stat.size) throw new Error('File changed while reading')
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data.subarray(0, offset))
    if (text.includes('\0')) throw new Error('Binary files are unsupported')
    return { text, stat }
  } finally {
    await file.close()
  }
}

async function save(path, original, text, verifyDirectory, signal) {
  const temp = join(dirname(path), '.vps-' + randomUUID())
  const output = await open(temp, 'wx', 0o600)
  try {
    try {
      await output.writeFile(text, { signal })
      if (original) await output.chmod(original.stat.mode & 0o777)
    } finally {
      await output.close()
    }
    await verifyDirectory()
    if (original) {
      const { stat, text: current } = await snapshot(path)
      if (current !== original.text || stat.ino !== original.stat.ino ||
          stat.dev !== original.stat.dev || stat.mode !== original.stat.mode) {
        throw new Error('File changed since preview')
      }
      signal?.throwIfAborted()
      await rename(temp, path)
    } else {
      signal?.throwIfAborted()
      await link(temp, path) // Exclusive creation, even if a file appeared during review.
    }
  } finally {
    await unlink(temp).catch(() => {})
  }
}

async function confirm(approve, preview, signal) {
  signal?.throwIfAborted()
  const { promise, reject } = Promise.withResolvers()
  const abort = () => reject(signal.reason)
  signal?.addEventListener('abort', abort, { once: true })
  try {
    const answer = await Promise.race([promise, Promise.resolve().then(() => approve(preview))])
    signal?.throwIfAborted()
    if (answer !== true) throw new Error('Local operation declined')
  } finally {
    signal?.removeEventListener('abort', abort)
  }
}

export async function openWorkspace(dir) {
  if (!(await lstat(resolve(dir))).isDirectory()) throw new Error('Select a project directory without links')
  const root = await realpath(dir)
  const jobs = new Map()
  let closed = false
  const maxJobs = 64

  function pruneJobs() {
    while (jobs.size >= maxJobs) {
      const settled = [...jobs.entries()].find(([, job]) => job.settled)
      if (!settled) break
      jobs.delete(settled[0])
    }
  }

  function jobSnapshot(job) {
    if (!job.settled) return { id: job.id, status: 'running', elapsedMs: Date.now() - job.startedAt }
    if (job.error) {
      return {
        id: job.id, status: job.cancelled ? 'cancelled' : 'failed',
        error: job.error.message ?? String(job.error),
      }
    }
    return { id: job.id, status: job.result.timedOut ? 'timedOut' : 'completed', ...job.result }
  }

  function waitForJob(job, seconds, signal, { abortOnCancel = false } = {}) {
    return new Promise((resolve, reject) => {
      let done = false
      let timer
      const finish = (callback, value) => {
        if (done) return
        done = true
        clearTimeout(timer)
        signal?.removeEventListener('abort', onAbort)
        callback(value)
      }
      const onAbort = () => {
        if (abortOnCancel && !job.settled) {
          job.cancelled = true
          job.controller.abort()
        }
        finish(reject, signal.reason ?? new Error('已取消'))
      }
      timer = setTimeout(() => finish(resolve, false), seconds * 1000)
      timer.unref?.()
      job.promise.then(() => finish(resolve, true))
      if (signal?.aborted) onAbort()
      else signal?.addEventListener('abort', onAbort, { once: true })
    })
  }

  function resolveJob(id) {
    if (typeof id !== 'string' || !id) throw new Error('Unknown background command')
    if (jobs.has(id)) return jobs.get(id)
    const matches = [...jobs.entries()].filter(([jobId]) => jobId.startsWith(id))
    if (matches.length === 1) return matches[0][1]
    if (matches.length > 1) throw new Error('Ambiguous background command')
    throw new Error('Unknown background command')
  }

  async function jobStatus(id, waitSeconds, signal) {
    if (!Number.isInteger(waitSeconds) || waitSeconds < 0 || waitSeconds > 45) {
      throw new Error('waitSeconds must be a whole number from 0 to 45')
    }
    const job = resolveJob(id)
    if (!job.settled && waitSeconds > 0) await waitForJob(job, waitSeconds, signal)
    return JSON.stringify(jobSnapshot(job))
  }

  async function jobCancel(id) {
    const job = resolveJob(id)
    if (!job.settled) {
      job.cancelled = true
      job.controller.abort()
      await job.promise
    }
    return JSON.stringify(jobSnapshot(job))
  }

  function jobLog(id) {
    const job = resolveJob(id)
    const snapshot = jobSnapshot(job)
    return {
      id: job.id,
      status: snapshot.status,
      command: job.command,
      path: job.path,
      elapsedMs: snapshot.elapsedMs ?? job.result?.durationMs ?? Math.max(0, Date.now() - job.startedAt),
      ...(Number.isInteger(snapshot.exitCode) ? { exitCode: snapshot.exitCode } : {}),
      ...(snapshot.error ? { error: snapshot.error } : {}),
      stdout: job.stdoutLog.text(),
      stderr: job.stderrLog.text(),
      stdoutTruncated: job.stdoutLog.truncated,
      stderrTruncated: job.stderrLog.truncated,
    }
  }

  function listJobs() {
    return [...jobs.values()]
      .sort((left, right) => left.startedAt - right.startedAt)
      .map(job => {
        const snapshot = jobSnapshot(job)
        return {
          id: job.id,
          status: snapshot.status,
          command: job.command,
          path: job.path,
          elapsedMs: snapshot.elapsedMs ?? job.result?.durationMs ?? Math.max(0, Date.now() - job.startedAt),
          ...(Number.isInteger(snapshot.exitCode) ? { exitCode: snapshot.exitCode } : {}),
          ...(snapshot.error ? { error: snapshot.error } : {}),
        }
      })
  }

  async function run(name, args, approve, signal) {
    const schema = tools.find(t => t.name === name)?.inputSchema
    if (!schema || !args || typeof args !== 'object' || Array.isArray(args)
      || Object.keys(args).some(key => !Object.hasOwn(schema.properties, key))
      || !schema.required.every(key => Object.hasOwn(args, key))) {
      throw new Error('Invalid local tool or arguments')
    }
    for (const [key, value] of Object.entries(args)) {
      const kind = schema.properties[key].type
      if (kind === 'string' && (typeof value !== 'string' || !value.isWellFormed())) {
        throw new Error('Invalid local tool or arguments')
      }
      if (kind === 'integer' && !Number.isSafeInteger(value)) throw new Error('Invalid local tool or arguments')
      if (kind === 'boolean' && typeof value !== 'boolean') throw new Error('Invalid local tool or arguments')
    }
    signal?.throwIfAborted()
    if (name === 'mac_job_status') return jobStatus(args.id, args.waitSeconds ?? 0, signal)
    if (name === 'mac_job_cancel') return jobCancel(args.id)
    if (closed) throw new Error('Local workspace is closed')
    const { before, after } = args
    const path = name === 'mac_exec' ? (args.path ?? '.') : args.path
    if (Buffer.byteLength(path) > 4096) throw new Error('Path too long')
    const parts = (name === 'mac_list' || name === 'mac_exec') && path === '.' ? [] : path.split('/')
    if (!parts.every(allowed)) throw new Error('Use a visible, non-sensitive project-relative path')
    if (typeof approve !== 'function') throw new Error('Local operation declined')

    if (name === 'mac_list') {
      await confirm(approve, 'Share directory listing for ' + quote(path) + '?', signal)
      const names = await list(await checkDirectory(root, parts), signal)
      signal?.throwIfAborted()
      return names
    }
    if (name === 'mac_exec') {
      const command = args.command
      if (!command.trim() || Buffer.byteLength(command) > maxCommandBytes || commandControls.test(command)) {
        throw new Error('Use a visible shell command of at most 8 KiB')
      }
      const timeoutSeconds = args.timeoutSeconds
      if (timeoutSeconds !== undefined
        && (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > maxTimeoutMs / 1000)) {
        throw new Error('Use a whole-number timeout from 1 to 604800 seconds, or omit it')
      }
      const background = args.background === true
      const waitSeconds = args.waitSeconds ?? foregroundWaitSeconds
      if (!Number.isInteger(waitSeconds) || waitSeconds < 1 || waitSeconds > maxWaitSeconds) {
        throw new Error('Use a whole-number wait from 1 to 45 seconds')
      }
      const directory = () => checkDirectory(root, parts)
      const workdir = await directory()
      const timeoutLabel = timeoutSeconds === undefined ? 'no timeout' : 'timeout ' + timeoutSeconds + 's'
      const preview = 'Run command in ' + quote(path) + ' (' + timeoutLabel + ', '
        + (background ? 'in background' : 'background after ' + waitSeconds + 's') + ')\n$ ' + quote(command)
      await confirm(approve, preview, signal)
      await directory()
      signal?.throwIfAborted()
      const job = {
        id: randomUUID(), controller: new AbortController(), startedAt: Date.now(),
        settled: false, result: null, error: null, cancelled: false,
        command, path,
        stdoutLog: createOutputBuffer(maxJobLogBytes),
        stderrLog: createOutputBuffer(maxJobLogBytes),
      }
      job.promise = (async () => {
        try {
          job.result = await runLocalCommand({
            command, cwd: workdir,
            timeoutMs: timeoutSeconds === undefined ? 0 : timeoutSeconds * 1000,
            signal: job.controller.signal,
            onOutput: (name, text) => {
              if (name === 'stdout') job.stdoutLog.write(text)
              else job.stderrLog.write(text)
            },
          })
        } catch (error) {
          job.error = error
        } finally {
          job.settled = true
        }
      })()
      jobs.set(job.id, job)
      pruneJobs()
      if (background) return JSON.stringify({ id: job.id, status: 'running' })
      await waitForJob(job, waitSeconds, signal, { abortOnCancel: true })
      if (job.settled) {
        if (job.error) throw job.error
        return JSON.stringify(job.result)
      }
      return JSON.stringify({
        id: job.id, status: 'running',
        message: 'Command is still running. Poll the job status tool with this ID and waitSeconds until it finishes, or cancel it with the job cancel tool.',
      })
    }
    const filename = parts.pop()
    const directory = () => checkDirectory(root, parts)
    if (name === 'mac_read') {
      await confirm(approve, 'Share the contents of ' + quote(path) + '?', signal)
      const { text } = await snapshot(join(await directory(), filename))
      signal?.throwIfAborted()
      return text
    }

    if (Buffer.byteLength(before) > maxBytes || Buffer.byteLength(after) > maxBytes) throw new Error('Edit exceeds 128 KiB')
    const target = join(await directory(), filename)
    const original = before ? await snapshot(target) : null
    let next = after
    let preview = 'Create ' + quote(path)
    if (original) {
      const index = original.text.indexOf(before)
      if (index < 0 || index !== original.text.lastIndexOf(before)) throw new Error('Expected exactly one match')
      const line = original.text.slice(0, index).split('\n').length
      next = original.text.slice(0, index) + after + original.text.slice(index + before.length)
      preview = 'Edit ' + quote(path) + ' at line ' + line + '\n- ' + quote(before)
    }
    if (next.includes('\0') || Buffer.byteLength(next) > maxBytes) throw new Error('Expected text up to 128 KiB')
    await confirm(approve, preview + '\n+ ' + quote(after), signal)
    await directory()
    await save(target, original, next, directory, signal)
    return original ? 'Updated ' + path : 'Created ' + path
  }
  // File-system errors can include full local paths. Keep them off the wire.
  async function call(...args) {
    try {
      return await run(...args)
    } catch (error) {
      if (!error?.syscall) throw error
      throw Object.assign(new Error('Local file operation failed (' + error.code + ')'), { code: error.code })
    }
  }
  async function close() {
    if (closed) return
    closed = true
    const active = []
    for (const job of jobs.values()) {
      if (!job.settled) {
        job.cancelled = true
        job.controller.abort()
        active.push(job.promise)
      }
    }
    await Promise.allSettled(active)
    jobs.clear()
  }
  return { root, tools, call, close, listJobs, jobLog, cancelJob: jobCancel }
}
