import { readdirSync } from 'node:fs'
import { isAbsolute, relative, resolve } from 'node:path'
import { isVisiblePathPart } from './workspace.mjs'

function commonPrefix(values) {
  if (!values.length) return ''
  let prefix = values[0]
  for (const value of values.slice(1)) {
    let index = 0
    while (index < prefix.length && index < value.length && prefix[index] === value[index]) index += 1
    prefix = prefix.slice(0, index)
  }
  return prefix
}

function replaceToken(text, cursor, start, replacement) {
  return {
    text: text.slice(0, start) + replacement + text.slice(cursor),
    cursor: start + replacement.length,
  }
}

/**
 * Complete slash commands or visible local project paths at the cursor.
 * Remote workspaces have no local root and therefore offer no file completion.
 */
export function completeInput({ text, cursor, root, commands = [] }) {
  const before = text.slice(0, cursor)
  const separator = Math.max(before.lastIndexOf(' '), before.lastIndexOf('\t'), before.lastIndexOf('\n'))
  const start = separator + 1
  const token = before.slice(start)

  if (start === 0 && token.startsWith('/') && !token.startsWith('//')) {
    const matches = commands.filter(command => command.startsWith(token)).sort()
    if (!matches.length) return null
    if (matches.length === 1) {
      const result = replaceToken(text, cursor, start, matches[0] + ' ')
      return result
    }
    return { text, cursor, candidates: matches }
  }

  if (!root || !token || token.startsWith('/') || token.startsWith('~') || token.includes('\\')) return null
  const slash = token.lastIndexOf('/')
  const dirPart = slash >= 0 ? token.slice(0, slash + 1) : ''
  const namePrefix = token.slice(slash + 1)
  if (dirPart.split('/').filter(Boolean).some(part => !isVisiblePathPart(part))) return null
  const projectRoot = resolve(root)
  const base = resolve(projectRoot, dirPart || '.')
  const rel = relative(projectRoot, base)
  if (rel === '..' || rel.startsWith('..' + (process.platform === 'win32' ? '\\' : '/')) || isAbsolute(rel)) return null
  let entries
  try {
    entries = readdirSync(base, { withFileTypes: true })
  } catch {
    return null
  }
  const candidates = []
  for (const entry of entries) {
    if (entry.isSymbolicLink() || !isVisiblePathPart(entry.name)) continue
    if (!entry.name.startsWith(namePrefix)) continue
    if (!entry.isFile() && !entry.isDirectory()) continue
    candidates.push(dirPart + entry.name + (entry.isDirectory() ? '/' : ''))
  }
  candidates.sort()
  if (!candidates.length) return null
  if (candidates.length === 1) return replaceToken(text, cursor, start, candidates[0])
  const prefix = commonPrefix(candidates)
  if (prefix.length > token.length) {
    return { ...replaceToken(text, cursor, start, prefix), candidates }
  }
  return { text, cursor, candidates }
}
