import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { lstat, mkdir, mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { promisify } from 'node:util'
import { isVisiblePathPart } from './workspace.mjs'

const execFileAsync = promisify(execFile)
const gitTimeoutMs = 30_000
const maxSnapshotBytes = 2 * 1024 * 1024
const maxDiffChars = 60_000

function normalizeGitPath(value) {
  return String(value).replace(/\\/gu, '/').replace(/^\.\//u, '')
}

function fromGitPath(prefix, value) {
  const path = normalizeGitPath(value)
  if (!prefix) return path
  return path.startsWith(prefix) ? path.slice(prefix.length) : null
}

function pathInfo(root, path) {
  const parts = normalizeGitPath(path).split('/').filter(Boolean)
  if (!parts.length || parts.some(part => !isVisiblePathPart(part))) return null
  const base = resolve(root)
  const full = resolve(base, ...parts)
  const rel = relative(base, full)
  if (!rel || rel === '..' || /^\.\.[\\/]/u.test(rel) || isAbsolute(rel)) return null
  return { path: parts.join('/'), full }
}

function hashBuffer(buffer) {
  return createHash('sha256').update(buffer).digest('hex')
}

function decodeText(buffer) {
  if (buffer.includes(0)) return null
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return null
  }
}

function stateFromBuffer(buffer) {
  const text = decodeText(buffer)
  return {
    present: true, content: buffer, hash: hashBuffer(buffer), size: buffer.length,
    binary: text === null, text,
  }
}

async function readWorkingState(root, path) {
  const info = pathInfo(root, path)
  if (!info) return { present: false }
  let stat
  try {
    stat = await lstat(info.full)
  } catch (error) {
    if (error.code === 'ENOENT') return { present: false }
    return { present: true, unsupported: true, reason: '无法读取', size: null, mtimeMs: null }
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    return { present: true, unsupported: true, reason: '链接或非常规文件', size: stat.size, mtimeMs: stat.mtimeMs }
  }
  if (stat.size > maxSnapshotBytes) {
    return { present: true, unsupported: true, reason: '超过 2 MiB', size: stat.size, mtimeMs: stat.mtimeMs }
  }
  try {
    const content = await readFile(info.full)
    return { ...stateFromBuffer(content), mtimeMs: stat.mtimeMs }
  } catch {
    return { present: true, unsupported: true, reason: '无法读取', size: stat.size, mtimeMs: stat.mtimeMs }
  }
}

function statesEqual(left, right) {
  if (!left.present || !right.present) return left.present === right.present
  if (left.unsupported || right.unsupported) {
    return Boolean(left.unsupported && right.unsupported
      && left.size === right.size && left.mtimeMs === right.mtimeMs)
  }
  return left.hash === right.hash
}

async function runGit(root, args, { signal, encoding = 'utf8', maxBuffer = 8 * 1024 * 1024 } = {}) {
  try {
    const result = await execFileAsync('git', ['-C', root, ...args], {
      cwd: root, encoding, timeout: gitTimeoutMs, maxBuffer, signal, windowsHide: true,
    })
    return { exitCode: 0, stdout: result.stdout, stderr: result.stderr }
  } catch (error) {
    if (signal?.aborted) throw signal.reason ?? error
    return {
      exitCode: typeof error.code === 'number' ? error.code : 1,
      stdout: error.stdout ?? (encoding === 'buffer' ? Buffer.alloc(0) : ''),
      stderr: typeof error.stderr === 'string' ? error.stderr : String(error.stderr ?? error.message ?? ''),
    }
  }
}

async function readStatus(root, prefix, signal) {
  const result = await runGit(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all'], { signal })
  if (result.exitCode !== 0) return null
  const tokens = result.stdout.split('\0')
  if (tokens[tokens.length - 1] === '') tokens.pop()
  const paths = new Set()
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (!token) continue
    const code = token.slice(0, 2)
    const path = fromGitPath(prefix, token.slice(3))
    if (path && pathInfo(root, path)) paths.add(path)
    if (code[0] === 'R' || code[0] === 'C' || code[1] === 'R' || code[1] === 'C') {
      const original = tokens[++index]
      if (original !== undefined) {
        const originalPath = fromGitPath(prefix, original)
        if (originalPath && pathInfo(root, originalPath)) paths.add(originalPath)
      }
    }
  }
  return [...paths]
}

async function headState(root, repoPath, signal) {
  const result = await runGit(root, ['show', 'HEAD:' + repoPath], { signal, encoding: 'buffer' })
  if (result.exitCode !== 0) {
    return { present: true, unsupported: true, reason: '无法读取 HEAD 内容', size: null, mtimeMs: null }
  }
  const buffer = Buffer.isBuffer(result.stdout) ? result.stdout : Buffer.from(result.stdout)
  return stateFromBuffer(buffer)
}

function classifyCommand(command) {
  const value = String(command ?? '')
  const test = /(?:^|[\s;&|])(?:npm|pnpm|yarn|bun)(?:\s+run)?\s+test\b|\bnode\s+--test\b|\b(?:pytest|jest|vitest|mocha)\b|\bcargo\s+test\b|\bgo\s+test\b|\bdotnet\s+test\b|\bmvn\s+test\b|\bgradle\s+test\b|\bctest\b/iu
  const build = /(?:^|[\s;&|])(?:npm|pnpm|yarn|bun)(?:\s+run)?\s+build\b|\btsc\b|\bwebpack\b|\bvite\s+build\b|\bnext\s+build\b|\bcargo\s+build\b|\bgo\s+build\b|\bdotnet\s+build\b|\bmvn\s+package\b|\bgradle\s+build\b/iu
  if (test.test(value)) return 'test'
  if (build.test(value)) return 'build'
  return 'command'
}

function extractTestSummary(output) {
  const value = String(output ?? '').replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/gu, '')
  const tests = value.match(/(?:ℹ|#)\s*tests\s+(\d+)/u)
  const pass = value.match(/(?:ℹ|#)\s*pass\s+(\d+)/u)
  const fail = value.match(/(?:ℹ|#)\s*fail\s+(\d+)/u)
  if (tests && pass) return pass[1] + '/' + tests[1] + (fail && fail[1] !== '0' ? '（失败 ' + fail[1] + '）' : '')
  const cargo = value.match(/test result:\s*(?:ok|FAILED)\.\s*(\d+)\s+passed;\s*(\d+)\s+failed/u)
  if (cargo) return cargo[1] + ' 通过' + (cargo[2] !== '0' ? '，' + cargo[2] + ' 失败' : '')
  const jest = value.match(/Tests:\s*(?:(\d+)\s+failed,\s*)?(?:(\d+)\s+passed,\s*)?(\d+)\s+total/u)
  if (jest) return (jest[2] ?? '0') + '/' + jest[3]
  const passed = value.match(/(\d+)\s+(?:passed|passing)/iu)
  const failed = value.match(/(\d+)\s+failed/iu)
  if (passed) return passed[1] + ' 通过' + (failed && failed[1] !== '0' ? '，' + failed[1] + ' 失败' : '')
  if (failed) return failed[1] + ' 失败'
  return ''
}

function failureDetail(value) {
  const lines = String(value ?? '').replace(/\r\n/gu, '\n').split('\n')
    .map(line => line.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/gu, '').trim()).filter(Boolean)
  const interesting = lines.filter(line => /(?:^|\s)(?:✖|✗|×|●|not ok|AssertionError|Error:|Expected|Actual|error TS\d+)/u.test(line))
  if (interesting.length) {
    const chosen = interesting.length > 2 ? [...interesting.slice(0, 1), interesting[interesting.length - 1]] : interesting
    const text = chosen.map(line => line.length > 180 ? line.slice(0, 180) + '…' : line).join(' · ')
    return text.length > 360 ? text.slice(0, 360) + '…' : text
  }
  const line = lines[lines.length - 1] ?? ''
  return line.length > 200 ? line.slice(0, 200) + '…' : line
}

function summarizeCommands(executions = []) {
  const commands = []
  for (const execution of executions) {
    const kind = classifyCommand(execution.command)
    const running = execution.running === true
    const failed = !running && (execution.timedOut === true || execution.exitCode !== 0)
    const status = running ? 'running' : failed ? 'failed' : 'passed'
    if (kind === 'command' && status === 'passed') continue
    const output = [execution.stdout, execution.stderr].filter(Boolean).join('\n')
    commands.push({
      kind,
      command: String(execution.command ?? '').slice(0, 400),
      status,
      exitCode: Number.isInteger(execution.exitCode) ? execution.exitCode : null,
      running,
      summary: kind === 'test' && !running ? extractTestSummary(output) : '',
      detail: status === 'failed' ? failureDetail(output) : '',
    })
    if (commands.length >= 16) break
  }
  return commands
}

async function makeDiff(root, path, before, after, status, signal) {
  const oldContent = before?.present ? before.content : Buffer.alloc(0)
  const newContent = after?.present ? after.content : Buffer.alloc(0)
  const directory = await mkdtemp(join(tmpdir(), 'vps-turn-diff-'))
  try {
    const oldFile = join(directory, 'old')
    const newFile = join(directory, 'new')
    await writeFile(oldFile, oldContent)
    await writeFile(newFile, newContent)
    let stdout = ''
    try {
      const result = await execFileAsync('git', [
        '--no-pager', 'diff', '--no-index', '--no-color', '--no-ext-diff', '-U3', '--', oldFile, newFile,
      ], { cwd: directory, encoding: 'utf8', timeout: gitTimeoutMs, maxBuffer: 16 * 1024 * 1024, signal, windowsHide: true })
      stdout = result.stdout
    } catch (error) {
      if (signal?.aborted) throw signal.reason ?? error
      if (error.code === 1) stdout = error.stdout ?? ''
      else throw error
    }
    const lines = String(stdout).replace(/\r\n/gu, '\n').split('\n')
    const firstHunk = lines.findIndex(line => line.startsWith('@@'))
    if (firstHunk === -1) {
      if (lines.some(line => line.startsWith('Binary files '))) {
        return { binary: true, text: '', additions: 0, deletions: 0 }
      }
      if (oldContent.equals(newContent)) return { text: '', additions: 0, deletions: 0 }
      const header = [
        'diff --git a/' + path + ' b/' + path,
        status === 'A' ? '--- /dev/null' : '--- a/' + path,
        status === 'D' ? '+++ /dev/null' : '+++ b/' + path,
      ]
      return { text: header.join('\n'), additions: 0, deletions: 0 }
    }
    const hunks = lines.slice(firstHunk)
    let additions = 0
    let deletions = 0
    for (const line of hunks) {
      if (line.startsWith('+') && !line.startsWith('+++')) additions += 1
      else if (line.startsWith('-') && !line.startsWith('---')) deletions += 1
    }
    const header = [
      'diff --git a/' + path + ' b/' + path,
      status === 'A' ? '--- /dev/null' : '--- a/' + path,
      status === 'D' ? '+++ /dev/null' : '+++ b/' + path,
    ]
    return { text: [...header, ...hunks].join('\n').replace(/\n+$/u, '\n'), additions, deletions }
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => {})
  }
}

export async function beginTurn(root, { signal } = {}) {
  const base = resolve(root)
  const prefixResult = await runGit(base, ['rev-parse', '--show-prefix'], { signal })
  if (prefixResult.exitCode !== 0) return null
  const prefix = normalizeGitPath(prefixResult.stdout.trim())
  const statusPaths = await readStatus(base, prefix, signal)
  if (!statusPaths) return null
  const trackedResult = await runGit(base, ['ls-files', '--full-name', '-z'], { signal })
  if (trackedResult.exitCode !== 0) return null
  const tracked = new Set()
  for (const raw of trackedResult.stdout.split('\0')) {
    if (!raw) continue
    const path = fromGitPath(prefix, raw)
    if (path && pathInfo(base, path)) tracked.add(path)
  }
  const dirty = new Map()
  for (const path of statusPaths) {
    if (!pathInfo(base, path)) continue
    dirty.set(path, await readWorkingState(base, path))
  }
  return {
    root: base, prefix, createdAt: Date.now(), tracked, dirty,
  }
}

export async function finishTurn(baseline, { executions = [], signal } = {}) {
  if (!baseline?.root) throw new Error('缺少本地回合基线')
  const { root, prefix } = baseline
  const finalPaths = await readStatus(root, prefix, signal)
  if (!finalPaths) throw new Error('无法读取本地 Git 状态')
  const candidates = new Set([...baseline.dirty.keys(), ...finalPaths.filter(path => pathInfo(root, path))])
  const files = []
  const undoFiles = []
  const diffs = []
  let additions = 0
  let deletions = 0
  for (const path of [...candidates].sort()) {
    let before
    if (baseline.dirty.has(path)) before = baseline.dirty.get(path)
    else if (baseline.tracked.has(path)) before = await headState(root, prefix + path, signal)
    else before = { present: false }
    const after = await readWorkingState(root, path)
    if (statesEqual(before, after)) continue
    const status = !before.present ? 'A' : !after.present ? 'D' : 'M'
    const preExisting = baseline.dirty.has(path)
    const unsupported = before.unsupported === true || after.unsupported === true
    let binary = before.binary === true || after.binary === true
    let fileAdditions = 0
    let fileDeletions = 0
    let diffText = ''
    if (!unsupported && !binary) {
      try {
        const diff = await makeDiff(root, path, before, after, status, signal)
        binary = diff.binary === true
        fileAdditions = diff.additions ?? 0
        fileDeletions = diff.deletions ?? 0
        diffText = diff.text ?? ''
      } catch {
        if (signal?.aborted) throw signal.reason
      }
    } else if (binary && before.present && after.present) {
      diffText = 'Binary files a/' + path + ' and b/' + path + ' differ'
    }
    const undoable = !unsupported
      && (!before.present || Buffer.isBuffer(before.content))
      && (!after.present || Buffer.isBuffer(after.content))
    additions += fileAdditions
    deletions += fileDeletions
    files.push({
      path, status, additions: fileAdditions, deletions: fileDeletions,
      preExisting, binary, unsupported, undoable,
      ...(unsupported ? { reason: before.reason ?? after.reason ?? '无法读取' } : {}),
    })
    undoFiles.push({ path, before, after, undoable })
    if (diffText) diffs.push(diffText)
  }
  let diff = diffs.join('\n')
  let diffTruncated = false
  if (diff.length > maxDiffChars) {
    diff = diff.slice(0, maxDiffChars) + '\n… (diff truncated) …'
    diffTruncated = true
  }
  const commands = summarizeCommands(executions)
  const summary = {
    durationMs: Date.now() - baseline.createdAt,
    files,
    additions,
    deletions,
    hasChanges: files.length > 0,
    preExistingCount: baseline.dirty.size,
    commands,
    diff,
    diffTruncated,
    undoable: files.every(file => file.undoable !== false),
  }
  return {
    summary,
    undo: { root, files: undoFiles, createdAt: baseline.createdAt },
  }
}

export async function undoTurn(undo, { signal } = {}) {
  if (!undo?.root || !Array.isArray(undo.files) || !undo.files.length) {
    throw new Error('没有可撤销的本轮改动')
  }
  for (const file of undo.files) {
    if (file.undoable === false || file.before?.unsupported || file.after?.unsupported) {
      throw new Error('无法安全撤销 ' + file.path + '：文件过大或状态不受支持')
    }
    const current = await readWorkingState(undo.root, file.path)
    if (!statesEqual(current, file.after)) {
      throw new Error('文件在本轮结束后又被修改：' + file.path + '；请先查看 /diff')
    }
  }
  const restored = []
  for (const file of undo.files) {
    const info = pathInfo(undo.root, file.path)
    if (!info) throw new Error('无法撤销非法路径：' + file.path)
    if (file.before.present) {
      await mkdir(dirname(info.full), { recursive: true })
      try {
        const stat = await lstat(info.full)
        if (stat.isSymbolicLink() || !stat.isFile()) throw new Error('目标已变成链接或非普通文件：' + file.path)
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
      await writeFile(info.full, file.before.content)
    } else {
      try {
        const stat = await lstat(info.full)
        if (stat.isSymbolicLink() || !stat.isFile()) throw new Error('目标已变成链接或非普通文件：' + file.path)
        await unlink(info.full)
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
    }
    restored.push(file.path)
    signal?.throwIfAborted()
  }
  return { files: restored }
}
