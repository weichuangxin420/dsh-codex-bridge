import { randomUUID } from 'node:crypto'
import { chmod, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const INDEX_VERSION = 1
const MAX_RECORDS = 400
const MAX_PROMPT = 2000
const MAX_TITLE = 120
const AGENTS = new Set(['codex', 'dsh', 'antigravity'])
const MODES = new Set(['local', 'remote', 'local-engine'])

function clean(value) {
  return String(value).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, c => c === '\n' || c === '\t' ? c : '')
}

function oneLine(value, max = 160) {
  const flat = clean(value).replace(/\s+/gu, ' ').trim()
  return flat.length > max ? flat.slice(0, max) + '…' : flat
}

function titleForPrompt(prompt) {
  const lines = clean(prompt).split(/\r?\n/u).map(line => line.trim()).filter(Boolean)
  return oneLine(lines[0] ?? '', MAX_TITLE)
}

function homeDir(env = process.env) {
  return env.VPS_CODEX_HOME || join(homedir(), '.vps-codex')
}

export function sessionIndexPath(env = process.env) {
  return join(homeDir(env), 'sessions.json')
}

function normalizeProject(project, mode) {
  if (mode === 'remote') return String(project).replace(/[\\/]+$/u, '') || '/'
  const value = resolve(String(project))
  return process.platform === 'win32' ? value.toLowerCase() : value
}

export function bindingFor(target) {
  if (!target || typeof target.agent !== 'string') throw new Error('会话目标无效')
  const mode = target.local ? 'local' : target.host ? 'remote' : 'local-engine'
  if (!MODES.has(mode)) throw new Error('会话工作区模式无效')
  const project = mode === 'remote' ? String(target.cwd ?? '')
    : mode === 'local' ? resolve(String(target.local)) : resolve(String(target.cwd ?? '.'))
  const host = target.host ?? null
  const projectKey = normalizeProject(project, mode)
  return {
    key: JSON.stringify([target.agent, host, mode, projectKey]),
    agent: target.agent, host, mode, project, projectKey,
  }
}

export function sameBinding(record, binding) {
  return Boolean(record && binding) && record.agent === binding.agent
    && (record.host ?? null) === binding.host
    && record.mode === binding.mode && record.projectKey === binding.projectKey
}

function validRecord(record) {
  return record && typeof record === 'object' && !Array.isArray(record)
    && typeof record.id === 'string' && record.id
    && AGENTS.has(record.agent) && MODES.has(record.mode)
    && (record.host === null || typeof record.host === 'string')
    && typeof record.project === 'string' && typeof record.projectKey === 'string'
}

async function loadRecords(env = process.env) {
  try {
    const raw = await readFile(sessionIndexPath(env), 'utf8')
    const parsed = JSON.parse(raw)
    if (!parsed || parsed.version !== INDEX_VERSION || !Array.isArray(parsed.sessions)) return []
    return parsed.sessions.filter(validRecord)
  } catch {
    return []
  }
}

async function saveRecords(records, env = process.env) {
  const dir = homeDir(env)
  const target = sessionIndexPath(env)
  const temp = join(dir, '.sessions-' + process.pid + '-' + randomUUID() + '.tmp')
  await mkdir(dir, { recursive: true, mode: 0o700 })
  try {
    await writeFile(temp, JSON.stringify({ version: INDEX_VERSION, sessions: records }, null, 2), { mode: 0o600 })
    await rename(temp, target)
    await chmod(target, 0o600).catch(() => {})
  } catch (error) {
    await unlink(temp).catch(() => {})
    throw error
  }
}

function sorted(records) {
  return [...records].sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0)
    || String(left.id).localeCompare(String(right.id)))
}

function findRecord(records, id, agent, host) {
  return records.filter(record => record.id === id && record.agent === agent
    && (record.host ?? null) === host).sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0))[0] ?? null
}

export async function recordSession({ target, id, model, title, lastPrompt, env = process.env }) {
  if (!target || typeof id !== 'string' || !id) return null
  const binding = bindingFor(target)
  const records = await loadRecords(env)
  const existing = findRecord(records, id, binding.agent, binding.host)
  const now = Date.now()
  const next = existing ? { ...existing } : {
    id, agent: binding.agent, host: binding.host, mode: binding.mode,
    project: binding.project, projectKey: binding.projectKey,
    model: null, title: '', lastPrompt: '', createdAt: now,
  }
  next.agent = binding.agent
  next.host = binding.host
  next.mode = binding.mode
  next.project = binding.project
  next.projectKey = binding.projectKey
  if (model !== undefined) next.model = model ?? null
  if (title !== undefined) next.title = oneLine(title, MAX_TITLE) || existing?.title || ''
  if (lastPrompt !== undefined) {
    const prompt = clean(lastPrompt).trim().slice(0, MAX_PROMPT)
    next.lastPrompt = prompt
    if (!next.title) next.title = titleForPrompt(prompt)
  }
  next.updatedAt = now
  const merged = existing
    ? records.map(record => record === existing ? next : record)
    : [...records, next]
  const pruned = sorted(merged).slice(0, MAX_RECORDS)
  await saveRecords(pruned, env)
  return next
}

export async function recordPrompt({ target, id, prompt, model, env = process.env }) {
  if (typeof prompt !== 'string') return null
  return recordSession({
    target, id, lastPrompt: prompt, title: titleForPrompt(prompt),
    ...(model !== undefined ? { model } : {}), env,
  })
}

export async function findSessionRecord(id, { agent, host, env = process.env } = {}) {
  if (typeof id !== 'string' || !id) return null
  const records = await loadRecords(env)
  if (!agent) return sorted(records.filter(record => record.id === id))[0] ?? null
  return findRecord(records, id, agent, host ?? null)
}

export async function listProjectSessions(target, { env = process.env } = {}) {
  if (!target) return []
  const binding = bindingFor(target)
  const records = await loadRecords(env)
  return sorted(records.filter(record => sameBinding(record, binding)))
}

export async function latestSessionForTarget(target, { env = process.env } = {}) {
  return (await listProjectSessions(target, { env }))[0] ?? null
}

export async function allSessionRecords({ env = process.env } = {}) {
  return sorted(await loadRecords(env))
}

function toMs(value) {
  return Number.isFinite(value) ? (value > 1e12 ? value : value * 1000) : 0
}

function noteFor(record, binding, all, engineScoped) {
  if (record) {
    const current = sameBinding(record, binding)
    if (!current) return '其他项目 · ' + oneLine(record.project, 120)
    return all ? '本项目' : ''
  }
  return engineScoped ? '来源待确认' : '来源待确认'
}

/**
 * Merge engine-listed sessions with the local project index. Codex local
 * workspaces have no engine-side project filter, so only bound sessions are
 * shown by default; DSH/remote workspaces are already engine-scoped.
 */
export function mergeSessionListings({ target, engineSessions = [], records = [], all = false, limit = 20 }) {
  const binding = bindingFor(target)
  const engineScoped = Boolean(target.cwd) || target.agent !== 'codex'
  const seen = new Set()
  const items = []
  for (const session of engineSessions) {
    if (!session || typeof session.id !== 'string') continue
    const record = findRecord(records, session.id, binding.agent, binding.host)
    if (!all && record && !sameBinding(record, binding)) continue
    if (!all && !record && !engineScoped) continue
    const title = session.title
      || (record?.title || (record?.lastPrompt ? titleForPrompt(record.lastPrompt) : ''))
    items.push({
      id: session.id,
      title,
      cwd: session.cwd ?? record?.project ?? null,
      model: record?.model ?? session.model ?? null,
      updatedAt: session.updatedAt ?? record?.updatedAt ?? null,
      note: noteFor(record, binding, all, engineScoped),
    })
    seen.add(session.id)
  }
  for (const record of records) {
    if (seen.has(record.id)) continue
    if (record.agent !== binding.agent || (record.host ?? null) !== binding.host) continue
    if (!all && !sameBinding(record, binding)) continue
    items.push({
      id: record.id,
      title: record.title || titleForPrompt(record.lastPrompt ?? ''),
      cwd: record.project,
      model: record.model ?? null,
      updatedAt: record.updatedAt,
      note: all
        ? (sameBinding(record, binding) ? '本项目 · 本地记录' : '其他项目 · ' + oneLine(record.project, 120))
        : '本地记录',
    })
    seen.add(record.id)
  }
  items.sort((left, right) => toMs(right.updatedAt) - toMs(left.updatedAt)
    || left.id.localeCompare(right.id))
  return items.slice(0, limit)
}
