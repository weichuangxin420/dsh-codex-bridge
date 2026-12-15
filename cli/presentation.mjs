import { createOutputBuffer } from './output.mjs'

const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const MAX_LABEL = 240
const MAX_OUTPUT = 4000
const FILE_CHANGE_LABELS = { add: 'A', delete: 'D', update: 'M' }

function text(value) {
  return typeof value === 'string' ? value : ''
}

function oneLine(value, max = MAX_LABEL) {
  const flat = text(value).replace(/\s+/gu, ' ').trim()
  return flat.length > max ? flat.slice(0, max) + '…' : flat
}

export function clipOutput(value, max = MAX_OUTPUT) {
  const output = text(value).replace(/\r\n/gu, '\n')
  const buffer = createOutputBuffer(max)
  buffer.write(output)
  return buffer.text()
}

function payload(value) {
  if (typeof value === 'string') return value
  if (value === undefined || value === null) return ''
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

function fileChangeSummary(changes) {
  if (!Array.isArray(changes)) return ''
  const lines = []
  for (const change of changes) {
    if (!isRecord(change) || typeof change.path !== 'string' || !change.path) continue
    const kind = isRecord(change.kind) && typeof change.kind.type === 'string'
      ? change.kind.type
      : typeof change.kind === 'string' ? change.kind : ''
    const label = FILE_CHANGE_LABELS[kind] ?? kind
    lines.push((label ? label + ' ' : '') + change.path)
    if (lines.length >= 8) break
  }
  return lines.join(', ')
}

export function codexToolLabel(item) {
  if (!isRecord(item)) return null
  if (item.type === 'commandExecution') {
    const command = oneLine(item.command)
    return command ? '$ ' + command : 'command'
  }
  if (item.type === 'fileChange') {
    const summary = fileChangeSummary(item.changes)
    return 'apply_patch' + (summary ? ' · ' + summary : '')
  }
  if (item.type === 'mcpToolCall') {
    const server = oneLine(item.server, 80)
    const tool = oneLine(item.tool, 120)
    return 'mcp' + (server || tool ? ' · ' + [server, tool].filter(Boolean).join('.') : '')
  }
  if (item.type === 'webSearch') {
    const query = oneLine(item.query, 160)
    return 'web_search' + (query ? ' · ' + query : '')
  }
  if (item.type === 'dynamicToolCall' || item.type === 'toolCall') {
    const name = oneLine(item.tool ?? item.name ?? item.type, 80) || 'tool'
    const args = isRecord(item.arguments) ? item.arguments : isRecord(item.input) ? item.input : null
    if (args && typeof args.command === 'string' && args.command.trim()) {
      return name + ' · $ ' + oneLine(args.command, 200)
    }
    if (args && typeof args.path === 'string' && args.path.trim()) {
      return name + ' · ' + oneLine(args.path, 200)
    }
    return name
  }
  return null
}

export function codexToolOutput(item) {
  if (!isRecord(item)) return null
  const label = codexToolLabel(item)
  if (!label) return null
  let output = ''
  let exitCode = Number.isInteger(item.exitCode) ? item.exitCode : null
  if (item.type === 'commandExecution') output = text(item.aggregatedOutput)
  else if (item.type === 'mcpToolCall') output = payload(item.error ?? item.result)
  else if (item.type === 'dynamicToolCall' || item.type === 'toolCall') {
    const tool = text(item.tool ?? item.name).toLowerCase()
    const chunks = []
    const contentItems = item.contentItems
      ?? (isRecord(item.result) && Array.isArray(item.result.contentItems) ? item.result.contentItems : undefined)
    collectText(contentItems, chunks)
    const content = chunks.join('\n')
    const raw = content || payload(item.error ?? item.result ?? item.output)
    if (/(?:^|[_:])read$/u.test(tool) && !item.error) {
      const args = isRecord(item.arguments) ? item.arguments : isRecord(item.input) ? item.input : null
      const path = args && typeof args.path === 'string' ? args.path : ''
      const lines = content ? content.replace(/\n$/u, '').split('\n').length : 0
      output = (path ? path + ' · ' : '') + lines + ' 行 · ' + content.length + ' 字符'
    } else if (/(?:^|[_:])exec$/u.test(tool)) {
      let parsed = null
      try {
        const value = JSON.parse(content)
        if (isRecord(value)) parsed = value
      } catch {}
      if (parsed) {
        if (Number.isInteger(parsed.exitCode)) exitCode = parsed.exitCode
        const stdout = text(parsed.stdout)
        const stderr = text(parsed.stderr)
        const combined = [stdout, stderr].filter(Boolean).join(stdout && stderr ? '\n' : '')
        if (parsed.timedOut) output = 'timedOut' + (combined ? '\n' + combined : '')
        else if (combined.trim()) output = combined
        else if (exitCode !== null) output = 'exit ' + exitCode + ' (no output)'
        else output = raw
      } else {
        output = raw
        if (exitCode !== null && output.trim()) output = 'exit ' + exitCode + '\n' + output
      }
    } else output = raw
  }
  else if (item.type === 'fileChange' && (item.status === 'failed' || item.error)) output = payload(item.error ?? '')
  if (!output.trim() && exitCode === null) return null
  if (!output.trim() && exitCode !== null) output = 'exit ' + exitCode + ' (no output)'
  const status = [item.status ?? (typeof item.success === 'boolean' ? (item.success ? 'completed' : 'failed') : null),
    exitCode !== null ? 'exit ' + exitCode : null]
    .filter(Boolean).join(' · ')
  return { label, output: clipOutput(output), status: status || null }
}

function collectText(value, out, depth = 0) {
  if (depth > 6 || value === undefined || value === null) return
  if (typeof value === 'string') {
    out.push(value)
    return
  }
  if (Array.isArray(value)) {
    for (const entry of value) collectText(entry, out, depth + 1)
    return
  }
  if (!isRecord(value)) return
  if ((value.type === 'text' || value.type === 'inputText' || value.type === undefined)
    && typeof value.text === 'string') {
    out.push(value.text)
    return
  }
  if (value.type === 'content') {
    collectText(value.content, out, depth + 1)
    return
  }
  if (value.content !== undefined) collectText(value.content, out, depth + 1)
}

export function acpToolLabel(update) {
  if (!isRecord(update)) return null
  const title = oneLine(update.title || 'tool', 120)
  const input = update.rawInput
  if (isRecord(input) && typeof input.command === 'string' && input.command.trim()) {
    return title + ' · $ ' + oneLine(input.command, 200)
  }
  if (isRecord(input) && typeof input.path === 'string' && input.path.trim()) {
    return title + ' · ' + oneLine(input.path, 200)
  }
  return title || null
}

export function acpToolOutput(update) {
  if (!isRecord(update)) return null
  const chunks = []
  collectText(update.content, chunks)
  const output = chunks.join('\n').trim()
  if (!output) return null
  return { label: acpToolLabel(update), output: clipOutput(output), status: update.status ?? null }
}
