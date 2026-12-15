import { execFile } from 'node:child_process'
import { lstat, open, opendir } from 'node:fs/promises'
import { arch, release } from 'node:os'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const maxContextBytes = 22_000
const maxRuleBytes = 16 * 1024
const maxRules = 20
const maxAncestorDepth = 8
const maxNestedDepth = 4
const maxDirs = 250
const maxGitFiles = 24
const maxScripts = 8
const skipDirs = new Set([
  'node_modules', 'dist', 'build', 'out', 'coverage', 'target', 'vendor',
  '__pycache__', '.git', '.next', '.turbo', '.cache', '.venv', 'venv', 'env',
])

function clean(value) {
  return String(value).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, c => c === '\n' || c === '\t' ? c : '')
}

function oneLine(value, max = 240) {
  const flat = clean(value).replace(/\s+/gu, ' ').trim()
  return flat.length > max ? flat.slice(0, max) + '…' : flat
}

function truncateBytes(value, maxBytes) {
  if (maxBytes <= 0) return ''
  if (Buffer.byteLength(value) <= maxBytes) return value
  const suffix = '\n…'
  let low = 0
  let high = value.length
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (Buffer.byteLength(value.slice(0, middle)) + Buffer.byteLength(suffix) <= maxBytes) low = middle
    else high = middle - 1
  }
  let cut = value.slice(0, low)
  if (/[\uD800-\uDBFF]$/u.test(cut)) cut = cut.slice(0, -1)
  return cut + suffix
}

async function readBounded(path, maxBytes) {
  try {
    const stat = await lstat(path)
    if (!stat.isFile() || stat.nlink !== 1) return null
    if (stat.size === 0) return ''
    const file = await open(path, 'r')
    try {
      const size = Math.min(stat.size, maxBytes)
      const buffer = Buffer.alloc(size)
      const { bytesRead } = await file.read(buffer, 0, size, 0)
      return {
        text: clean(new TextDecoder('utf-8', { fatal: false }).decode(buffer.subarray(0, bytesRead))),
        truncated: stat.size > maxBytes,
      }
    } finally {
      await file.close()
    }
  } catch {
    return null
  }
}

async function readRuleFile(path) {
  const result = await readBounded(path, maxRuleBytes)
  if (!result) return null
  const content = result.text.replace(/\0/gu, '').trim()
  if (!content) return null
  return { content, truncated: result.truncated }
}

async function readDir(path) {
  try {
    const entries = []
    for await (const entry of await opendir(path)) entries.push(entry)
    return entries.sort((left, right) => left.name.localeCompare(right.name))
  } catch {
    return []
  }
}

function ruleScope(root, dir) {
  if (dir === root) return 'workspace root'
  const rel = relative(root, dir)
  return rel ? rel.split('\\').join('/') + '/' : 'workspace root'
}

async function discoverRules(root, signal) {
  const rules = []
  const ancestors = []
  let current = root
  for (let depth = 0; depth < maxAncestorDepth; depth += 1) {
    ancestors.push(current)
    const parent = dirname(current)
    if (parent === current) break
    current = parent
  }
  ancestors.reverse()
  for (const dir of ancestors) {
    signal?.throwIfAborted()
    const file = join(dir, 'AGENTS.md')
    const found = await readRuleFile(file)
    if (!found) continue
    rules.push({
      source: file,
      scope: dir === root ? 'workspace root' : 'ancestor ' + oneLine(dir, 200),
      content: found.content,
      truncated: found.truncated,
    })
  }
  const state = { dirs: 0, omitted: false }
  async function scan(dir, depth) {
    if (rules.length >= maxRules || state.dirs >= maxDirs) {
      state.omitted = true
      return
    }
    state.dirs += 1
    for (const entry of await readDir(dir)) {
      signal?.throwIfAborted()
      if (rules.length >= maxRules || state.dirs >= maxDirs) {
        state.omitted = true
        return
      }
      if (entry.isSymbolicLink()) continue
      const path = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (depth >= maxNestedDepth || entry.name.startsWith('.') || skipDirs.has(entry.name)) continue
        await scan(path, depth + 1)
        continue
      }
      if (entry.name !== 'AGENTS.md' || dir === root || !entry.isFile()) continue
      const found = await readRuleFile(path)
      if (!found) continue
      rules.push({ source: path, scope: ruleScope(root, dir), content: found.content, truncated: found.truncated })
    }
  }
  await scan(root, 0)
  return { rules, omitted: state.omitted, truncated: rules.some(rule => rule.truncated) }
}

async function defaultRunGit(root, args, signal) {
  const { stdout } = await execFileAsync('git', ['-C', root, ...args], {
    encoding: 'utf8', timeout: 5000, maxBuffer: 512 * 1024, windowsHide: true, signal,
  })
  return stdout
}

async function gitSummary(root, runGit, signal) {
  let status
  try {
    status = await runGit(root, ['status', '--porcelain=v1', '--branch'], signal)
  } catch {
    if (signal?.aborted) throw signal.reason
    return null
  }
  let gitRoot = null
  try {
    gitRoot = oneLine(await runGit(root, ['rev-parse', '--show-toplevel'], signal), 400)
  } catch {
    if (signal?.aborted) throw signal.reason
  }
  const lines = clean(status).replace(/\r\n/gu, '\n').split('\n').filter(Boolean)
  const branchLine = lines.find(line => line.startsWith('## '))
  const changes = lines.filter(line => !line.startsWith('## ')).map(line => oneLine(line, 200))
  const branch = branchLine ? oneLine(branchLine.slice(3), 160) : 'unknown'
  const summary = {
    branch,
    gitRoot: gitRoot && gitRoot !== root ? gitRoot : null,
    total: changes.length,
    files: changes.slice(0, maxGitFiles),
    omitted: Math.max(0, changes.length - maxGitFiles),
  }
  return summary
}

async function fileExists(root, name) {
  try {
    return (await lstat(join(root, name))).isFile()
  } catch {
    return false
  }
}

async function detectStack(root, signal) {
  signal?.throwIfAborted()
  const markers = []
  const packageFile = await readBounded(join(root, 'package.json'), 64 * 1024)
  if (packageFile !== null) {
    let pkg = null
    try { pkg = JSON.parse(packageFile.text) } catch {}
    const managerFromField = typeof pkg?.packageManager === 'string' ? pkg.packageManager.split('@')[0] : null
    let manager = managerFromField
    if (!manager) {
      for (const [file, name] of [
        ['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'], ['bun.lock', 'bun'],
        ['bun.lockb', 'bun'], ['package-lock.json', 'npm'],
      ]) {
        if (await fileExists(root, file)) { manager = name; break }
      }
    }
    const scripts = []
    if (pkg && typeof pkg === 'object' && !Array.isArray(pkg) && pkg.scripts && typeof pkg.scripts === 'object') {
      for (const name of ['test', 'build', 'lint', 'typecheck', 'dev', 'start', 'format', 'check']) {
        if (typeof pkg.scripts[name] === 'string') scripts.push(name + '=' + oneLine(pkg.scripts[name], 160))
        if (scripts.length >= maxScripts) break
      }
    }
    const details = []
    if (pkg && typeof pkg === 'object' && !Array.isArray(pkg)) {
      if (typeof pkg.name === 'string' && pkg.name) details.push(oneLine(pkg.name, 80))
      if (manager) details.push(manager)
      if (typeof pkg.engines?.node === 'string' && pkg.engines.node) details.push('node ' + oneLine(pkg.engines.node, 40))
    }
    markers.push('Node.js' + (details.length ? ' (' + details.join(', ') + ')' : '')
      + (scripts.length ? '; scripts: ' + scripts.join('; ') : ''))
  }
  const otherMarkers = [
    ['pyproject.toml', 'Python'], ['requirements.txt', 'Python'], ['setup.py', 'Python'],
    ['Cargo.toml', 'Rust'], ['go.mod', 'Go'], ['pom.xml', 'JVM'], ['build.gradle', 'JVM'],
    ['Gemfile', 'Ruby'], ['composer.json', 'PHP'], ['deno.json', 'Deno'], ['Makefile', 'Make'],
  ]
  for (const [file, name] of otherMarkers) {
    if (markers.some(marker => marker.startsWith(name))) continue
    if (await fileExists(root, file)) markers.push(name + ' (' + file + ')')
  }
  return markers.slice(0, 8)
}

function osName() {
  if (process.platform === 'win32') return 'Windows'
  if (process.platform === 'darwin') return 'macOS'
  if (process.platform === 'linux') return 'Linux'
  return process.platform
}

function makeBuilder(maxBytes) {
  const parts = []
  let used = 0
  return {
    add(value) {
      const text = String(value).trimEnd()
      if (!text) return true
      const chunk = (parts.length ? '\n\n' : '') + text
      const cost = Buffer.byteLength(chunk)
      if (used + cost > maxBytes) return false
      parts.push(chunk)
      used += cost
      return true
    },
    get remaining() { return maxBytes - used },
    text() { return parts.join('') },
  }
}

/**
 * Build the local project context injected into a cloud agent at session
 * creation. Rules come from the client workspace and its ancestors/nested
 * scopes; Git and stack detection are best-effort and bounded.
 */
export async function buildWorkspaceContext({ root, target = {}, tools = [], runGit = defaultRunGit, signal } = {}) {
  signal?.throwIfAborted()
  const workspaceRoot = resolve(root)
  const [rulesResult, git, stack] = await Promise.all([
    discoverRules(workspaceRoot, signal),
    gitSummary(workspaceRoot, runGit, signal),
    detectStack(workspaceRoot, signal),
  ])
  const builder = makeBuilder(maxContextBytes)
  const localShell = process.platform === 'win32' ? 'PowerShell' : 'bash'
  const runtime = target.host
    ? 'The model/agent runs on SSH host ' + oneLine(target.host, 120)
      + '; the project and local tools run on the local computer. Its remote working directory is not the project.'
    : 'The model/agent and local tools run on this local computer.'
  builder.add('## Local project context (provided by the client)')
  builder.add([
    '- Runtime: ' + runtime,
    '- Local OS: ' + osName() + ' ' + oneLine(release(), 80) + ' (' + arch + ')',
    '- Local shell used by mac_exec: ' + localShell,
    '- Local workspace root: `' + oneLine(workspaceRoot, 400) + '`',
    '- Local tools: ' + (tools.length ? tools.map(tool => tool.name).join(', ') : 'none') + ' (all execute on this local computer)',
  ].join('\n'))
  if (git) {
    const lines = ['- Git branch: ' + git.branch]
    if (git.gitRoot) lines.push('- Git root: `' + git.gitRoot + '`')
    lines.push('- Pending changes: ' + (git.total === 0 ? 'working tree clean' : git.total + ' entries'))
    if (git.files.length) lines.push('  ' + git.files.join('\n  '))
    if (git.omitted) lines.push('  … ' + git.omitted + ' more entries omitted')
    builder.add(lines.join('\n'))
  } else {
    builder.add('- Git: not a repository or git is unavailable')
  }
  if (stack.length) builder.add('- Detected stack / build & test entry points:\n  ' + stack.map(item => '- ' + item).join('\n  '))
  if (!rulesResult.rules.length) {
    builder.add('### Project rules (AGENTS.md)\nNo AGENTS.md was found in the workspace or its ancestors.')
  } else {
    builder.add('### Project rules (AGENTS.md)\nRules are ordered from broader to more specific; rules in a deeper directory apply within that directory and override broader guidance.')
    let omitted = 0
    for (const [index, rule] of rulesResult.rules.entries()) {
      const block = [
        'Source: `' + oneLine(rule.source, 400) + '`',
        'Scope: ' + rule.scope,
        rule.content,
        ...(rule.truncated ? ['[file content truncated at 16 KiB]'] : []),
      ].join('\n')
      if (!builder.add(block)) {
        const remaining = builder.remaining
        if (remaining > 240) builder.add(truncateBytes(block, remaining))
        omitted = rulesResult.rules.length - index
        break
      }
    }
    if (rulesResult.omitted || omitted) {
      builder.add('[Some AGENTS.md sources were omitted or truncated to fit the context budget.]')
    }
  }
  return builder.text()
}
