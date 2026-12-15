import { createInterface } from 'node:readline/promises'
import { stdin, stdout, stderr } from 'node:process'
import { target } from './transport.mjs'
import { listSessionsForTarget, openSession } from './session.mjs'
import { parseReviewCommand } from './review.mjs'
import { infoLines, promptStatus } from './status.mjs'
import pkg from './package.json' with { type: 'json' }

const STYLE = {
  reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m',
  red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m', magenta: '\x1b[35m', cyan: '\x1b[36m',
  brightRed: '\x1b[91m', brightGreen: '\x1b[92m', brightYellow: '\x1b[93m',
  brightMagenta: '\x1b[95m', brightCyan: '\x1b[96m',
}
const engineColors = {
  codex: STYLE.brightGreen,
  dsh: STYLE.brightCyan,
  antigravity: STYLE.brightMagenta,
}

const helpSections = [
  ['工作区与引擎', [
    ['/use codex|dsh|agy', '切换引擎'],
    ['/local [目录]', '在本机运行，默认当前目录'],
    ['/ssh 别名 /绝对路径', '在 VPS 上的远程工作区运行'],
    ['/client 别名 本地目录', '云端引擎使用本地工作区（/mac 旧名）'],
    ['/model [ID]', '选择模型，不带 ID 恢复默认'],
  ]],
  ['会话', [
    ['/new', '为当前目标新开会话'],
    ['/resume ID', '在当前目标恢复指定会话'],
    ['/sessions [数量]', '列出当前目标可恢复的会话'],
    ['/status', '查看目标、会话、模型、额度与上下文'],
    ['/context', '查看当前会话注入的本地项目上下文'],
  ]],
  ['审查与帮助', [
    ['/review [分支|commit SHA]', '代码审查，默认审查未提交改动'],
    ['/help', '显示这份帮助'],
    ['/exit', '退出'],
  ]],
  ['提示', [
    ['//消息', '发送以 / 开头的消息'],
    ['Ctrl+C', '取消本轮；空闲时退出'],
    ['自动审批', '所有已接入的审批请求默认自动批准'],
    ['长任务', '前台等待 40 秒后自动转后台，任务默认无超时'],
  ]],
]

function displayWidth(text) {
  let width = 0
  for (const char of String(text)) {
    const code = char.codePointAt(0)
    const wide = code >= 0x1100 && (
      code <= 0x115f || (code >= 0x2e80 && code <= 0xa4cf) || (code >= 0xac00 && code <= 0xd7a3)
      || (code >= 0xf900 && code <= 0xfaff) || (code >= 0xfe30 && code <= 0xfe6f)
      || (code >= 0xff00 && code <= 0xff60) || (code >= 0xffe0 && code <= 0xffe6)
    )
    width += wide ? 2 : 1
  }
  return width
}

function padDisplay(text, width) {
  return text + ' '.repeat(Math.max(0, width - displayWidth(text)))
}

const helpWidth = Math.max(...helpSections.flatMap(([, rows]) => rows.map(([command]) => displayWidth(command))))

export function clean(s) {
  return String(s).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, c => c === '\n' || c === '\t' ? c : '')
}

function oneLine(s, max = Infinity) {
  const line = clean(s).replace(/[\r\n]+/g, ' ')
  return line.length > max ? line.slice(0, max) + '…' : line
}

function approvalPreview(detail) {
  const text = clean(detail).trim()
  return text.length > 4000 ? text.slice(0, 4000) + '\n…（预览已截断）' : text
}

export function describe(t) {
  const location = t.local ? t.host + ' → 本地 ' + t.local : (t.host || 'local') + ' ' + t.cwd
  return clean(t.agent + (t.model ? ' · ' + t.model : '') + ' @ ' + location)
}

function formatWhen(value) {
  if (!Number.isFinite(value)) return ''
  const date = new Date(value > 1e12 ? value : value * 1000)
  if (Number.isNaN(date.getTime())) return ''
  const pad = number => String(number).padStart(2, '0')
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
    + ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
}

export function formatSessionEntry(entry, styles = {}) {
  const style = name => styles[name] ?? (value => value)
  const separator = style('separator')
  const bits = [style('id')(oneLine(entry.id, 100))]
  if (entry.title) bits.push(style('title')(oneLine(entry.title, 120)))
  else if (entry.cwd) bits.push(style('cwd')(oneLine(entry.cwd, 200)))
  if (entry.model) bits.push(style('model')(oneLine(entry.model, 80)))
  if (entry.updatedAt) {
    const when = formatWhen(entry.updatedAt)
    if (when) bits.push(style('time')(when))
  }
  return bits.join(separator(' · '))
}

export function switchTarget(t, line) {
  const [action, ...rest] = line.split(/\s+/)
  const arg = line.slice(action.length).trim()
  const same = { ...t, resume: undefined }
  if (action === '/use' && arg) return target({ ...same, agent: arg, model: undefined })
  if (action === '/local') return target({ agent: t.agent, cwd: arg || undefined, model: t.model })
  if (action === '/model') return target({ ...same, model: arg || undefined })
  if (action === '/new' && !arg) return target(same)
  if (action === '/resume' && arg) return target({ ...t, resume: arg })
  if (action === '/ssh' || action === '/client' || action === '/mac') {
    const host = rest[0]
    const path = host && arg.slice(host.length).trim()
    if (path) return target(action === '/ssh'
      ? { agent: t.agent, model: t.model, host, cwd: path }
      : { agent: t.agent, model: t.model, host, local: path })
  }
  throw new Error('命令格式无效，输入 /help 查看示例')
}

export async function terminal(initial, prompt, json) {
  const interactive = prompt === undefined
  if (interactive && (!stdin.isTTY || !stderr.isTTY)) throw new Error('交互模式需要终端，管道输入请用 -p -')
  if (interactive && json) throw new Error('--json 需要 -p')
  const rl = interactive ? createInterface({ input: stdin, output: stderr, historySize: 0 }) : null
  const forcedColor = process.env.FORCE_COLOR === '1' || process.env.FORCE_COLOR === 'true'
  const color = interactive && (forcedColor || (!('NO_COLOR' in process.env)
    && process.env.FORCE_COLOR !== '0' && process.env.TERM !== 'dumb'))
  const paint = (styles, value) => color && styles ? styles + clean(value) + STYLE.reset : clean(value)
  const out = (...parts) => stderr.write(parts.join('') + '\n')
  const sessions = new Map()
  const exit = new AbortController()
  const key = t => JSON.stringify([t.agent, t.host, t.cwd, t.local, t.model])
  let t = initial, running, exiting = false, newline = false, thinking = false
  function event(type, data) {
    stdout.write(JSON.stringify({ type, ...data }) + '\n')
  }
  function endThinking() {
    if (!thinking) return
    stderr.write('\n')
    thinking = false
  }
  function styledTarget(target) {
    const where = target.local
      ? paint(STYLE.cyan, target.host ?? 'local') + paint(STYLE.dim, ' → 本地 ') + paint('', target.local)
      : paint(STYLE.cyan, target.host || 'local') + ' ' + paint('', target.cwd ?? '')
    return paint(STYLE.bold + (engineColors[target.agent] ?? STYLE.brightCyan), target.agent)
      + (target.model ? paint(STYLE.dim, ' · ' + target.model) : '')
      + paint(STYLE.dim, ' @ ')
      + where
  }
  function statusColor(status) {
    const text = String(status ?? '').toLowerCase()
    if (/fail|error|declin|timed|cancel|exit\s+[1-9]/u.test(text)) return STYLE.brightRed
    if (/complete|success|exit\s+0/u.test(text)) return STYLE.brightGreen
    return STYLE.brightYellow
  }
  const sessionStyles = {
    id: value => paint(STYLE.bold + STYLE.cyan, value),
    title: value => paint(STYLE.bold, value),
    cwd: value => paint(STYLE.dim, value),
    model: value => paint(STYLE.dim, value),
    time: value => paint(STYLE.dim, value),
    separator: value => paint(STYLE.dim, value),
  }

  const ui = {
    delta(value) {
      if (json) return event('delta', { text: value })
      endThinking()
      const chunk = clean(value)
      stdout.write(chunk)
      if (chunk) newline = !chunk.endsWith('\n')
    },
    thought(value) {
      if (json) return event('thought', { text: value })
      if (!interactive) return
      const chunk = clean(value)
      if (!chunk) return
      if (!thinking) {
        stderr.write('\n  ' + paint(STYLE.dim + STYLE.magenta, '✻ 思考') + paint(STYLE.dim, ' '))
        thinking = true
      }
      stderr.write(paint(STYLE.dim, chunk))
    },
    tool(label) {
      if (json) return event('tool', { name: label })
      if (!interactive) return
      endThinking()
      out('')
      out('  ' + paint(STYLE.bold + STYLE.cyan, '› ') + paint(STYLE.bold, label))
    },
    toolOutput(label, output, status) {
      if (json) return event('toolOutput', { name: label, status: status ?? null, text: output })
      if (!interactive) return
      endThinking()
      const text = clean(output).trimEnd()
      if (!text) return
      const lines = text.split('\n')
      out('')
      out('  ' + paint(STYLE.cyan, '↳ ') + paint(STYLE.bold, label)
        + (status ? paint(STYLE.dim, ' · ') + paint(statusColor(status), status) : ''))
      for (const line of lines.slice(0, 30)) out(paint(STYLE.dim, '    │ ') + clean(line))
      if (lines.length > 30) out(paint(STYLE.dim, '    │ …'))
    },
    approve(detail) {
      if (interactive) {
        endThinking()
        const preview = approvalPreview(detail)
        out('')
        out('  ' + paint(STYLE.bold + STYLE.brightYellow, '自动批准') + paint(STYLE.dim, '  ·  ') + styledTarget(t))
        if (preview) {
          for (const line of preview.split('\n')) out(paint(STYLE.dim, '    │ ') + clean(line))
        }
      }
      return true
    },
  }

  function shutdown() {
    exiting = true
    running?.abort()
    rl?.close()
  }
  function interrupt() {
    if (running && interactive) running.abort()
    else shutdown()
  }

  function banner() {
    out('')
    out('  ' + paint(STYLE.bold + STYLE.brightCyan, '✦ VPS Codex') + paint(STYLE.dim, '  v' + pkg.version))
    out('  ' + paint(STYLE.dim, '云端只跑模型，项目留在本地  ·  /help 查看命令  ·  /review 审查'))
    out('')
  }

  function help() {
    out('')
    for (const [title, rows] of helpSections) {
      out('  ' + paint(STYLE.bold + STYLE.brightCyan, title))
      for (const [command, description] of rows) {
        out('    ' + paint(STYLE.cyan, padDisplay(command, helpWidth)) + '  ' + paint(STYLE.dim, description))
      }
      out('')
    }
  }

  function status() {
    const session = sessions.get(key(t))
    const id = session?.id || t.resume
    out('  ' + paint(STYLE.dim, padDisplay('目标', 8)) + '  ' + styledTarget(t))
    out('  ' + paint(STYLE.dim, padDisplay('会话', 8)) + '  ' + paint('', id ?? '新会话'))
    out('  ' + paint(STYLE.dim, padDisplay('审批', 8)) + '  ' + paint(STYLE.brightYellow, '自动批准'))
    for (const line of infoLines(session?.info)) {
      const index = line.indexOf('：')
      if (index <= 0) {
        out('  ' + paint(STYLE.dim, line))
        continue
      }
      out('  ' + paint(STYLE.dim, padDisplay(line.slice(0, index), 8)) + '  ' + paint('', line.slice(index + 1)))
    }
  }

  function promptText() {
    const extra = promptStatus(sessions.get(key(t))?.info, t)
    return styledTarget(t) + (extra ? paint(STYLE.dim, extra) : '') + ' ' + paint(STYLE.bold + STYLE.brightCyan, '❯') + ' '
  }

  function showContext() {
    const session = sessions.get(key(t))
    if (!session) {
      out('')
      out(paint(STYLE.dim, '  当前会话尚未启动；发送一条消息后可用 /context 查看已发送的项目上下文。'))
      return
    }
    if (!session.context) {
      out('')
      out(paint(STYLE.dim, '  当前模式没有注入本地项目上下文（仅云端引擎 + 本地工作区模式会注入）。'))
      return
    }
    out('')
    out('  ' + paint(STYLE.bold + STYLE.brightCyan, '本地项目上下文') + paint(STYLE.dim, '  ·  ') + styledTarget(t))
    const lines = clean(session.context).trimEnd().split('\n')
    const text = lines.length > 180 ? lines.slice(0, 180).join('\n') + '\n…' : lines.join('\n')
    for (const line of text.split('\n')) out(paint(STYLE.dim, '    │ ') + clean(line))
  }

  async function withSession(task) {
    const k = key(t)
    let session = sessions.get(k)
    running = new AbortController()
    try {
      if (session?.closed && !session.canResume) {
        sessions.delete(k)
        session = undefined
        out('  ' + paint(STYLE.brightYellow, '提示') + '  ' + paint(STYLE.dim, '此引擎无法恢复已关闭的会话，将创建新会话'))
      }
      if (!session || session.closed) {
        session = await openSession({ ...t, resume: session?.id || t.resume }, ui, running.signal)
        sessions.set(k, session)
        t.resume = undefined
        if (interactive) out('  ' + paint(STYLE.dim, padDisplay('会话', 8)) + '  ' + paint('', session.id))
      }
      if (json) event('session', { agent: t.agent, host: t.host ?? null, id: session.id })
      await task(session, running.signal)
      if (json) event('done', { id: session.id })
    } finally {
      endThinking()
      if (newline) stdout.write('\n')
      newline = false
      running = undefined
    }
  }

  async function send(message) {
    await withSession((session, signal) => session.ask(message, signal))
  }

  async function review(argument) {
    const request = parseReviewCommand(argument)
    await withSession(async (session, signal) => {
      if (interactive) out('  ' + paint(STYLE.dim, padDisplay('审查', 8)) + '  ' + paint('', request.label))
      await session.review(request, signal)
    })
  }

  async function showSessions(argument) {
    const text = argument.trim()
    if (text && !/^\d+$/u.test(text)) throw new Error('用法：/sessions [数量]')
    const limit = text ? Number(text) : 20
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new Error('数量需要在 1 到 50 之间')
    running = new AbortController()
    try {
      const list = await listSessionsForTarget({ ...t, resume: undefined }, running.signal)
      const shown = list.slice(0, limit)
      if (!shown.length) {
        out('')
        out(paint(STYLE.dim, '  没有找到可恢复的会话'))
        return
      }
      out('')
      out('  ' + paint(STYLE.bold + STYLE.brightCyan, '可恢复会话') + paint(STYLE.dim, '  ·  ') + styledTarget(t))
      for (const entry of shown) out('  ' + formatSessionEntry(entry, sessionStyles))
      if (list.length > shown.length) out(paint(STYLE.dim, '  … 共 ' + list.length + ' 个会话'))
    } finally {
      running = undefined
    }
  }

  process.on('SIGINT', interrupt)
  process.on('SIGTERM', shutdown)
  if (rl) {
    rl.on('SIGINT', interrupt)
    rl.on('close', () => {
      exiting = true
      exit.abort()
      running?.abort()
    })
  }
  try {
    if (!interactive) {
      if (!prompt.trim()) throw new Error('消息不能为空')
      await send(prompt)
      return
    }
    banner()
    status()
    while (!exiting) {
      const line = (await rl.question('\n' + promptText(), { signal: exit.signal })
        .catch(error => {
          if (exiting) return ''
          throw error
        })).trim()
      if (!line) continue
      try {
        if (!line.startsWith('/') || line.startsWith('//')) await send(line.startsWith('//') ? line.slice(1) : line)
        else if (line === '/exit') break
        else if (line === '/help') help()
        else if (line === '/status') status()
        else if (line === '/context') showContext()
        else if (line === '/sessions' || line.startsWith('/sessions ')) {
          await showSessions(line.slice('/sessions'.length))
        }
        else if (line === '/review' || line.startsWith('/review ')) {
          await review(line.slice('/review'.length))
        }
        else {
          t = switchTarget(t, line)
          if (/^\/(new|resume)(\s|$)/.test(line)) {
            sessions.get(key(t))?.close()
            sessions.delete(key(t))
          }
          status()
        }
      } catch (e) {
        if (!exiting) out('  ' + paint(STYLE.bold + STYLE.brightRed, '! ') + clean(e.message))
      }
    }
  } finally {
    process.off('SIGINT', interrupt)
    process.off('SIGTERM', shutdown)
    for (const session of sessions.values()) session.close()
    rl?.close()
  }
}
