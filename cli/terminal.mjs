import { emitKeypressEvents } from 'node:readline'
import { stdin, stdout, stderr } from 'node:process'
import { target } from './transport.mjs'
import { listSessionsForTarget, openSession } from './session.mjs'
import {
  allSessionRecords, bindingFor, findSessionRecord, latestSessionForTarget,
  mergeSessionListings, sameBinding,
} from './sessions.mjs'
import { parseReviewCommand } from './review.mjs'
import { infoLines, promptStatus } from './status.mjs'
import { applyEditorKey, clearEditor, createEditorState, pushHistory } from './editor.mjs'
import { completeInput } from './completion.mjs'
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
    ['/model [ID]', '选择模型；会话中切换会保留线程'],
  ]],
  ['会话', [
    ['/new', '为当前目标新开会话'],
    ['/resume ID', '在当前目标恢复指定会话'],
    ['/sessions [数量] [--all]', '列出当前项目会话；--all 显示其他项目和未绑定'],
    ['/status', '查看目标、会话、模型、额度与上下文'],
    ['/context', '查看当前会话注入的本地项目上下文'],
    ['/jobs', '列出本地工作区后台任务'],
    ['/logs [ID] [--tail N]', '查看后台任务日志尾部'],
    ['/stop ID', '停止本地后台任务'],
    ['/queue [操作]', '查看、编辑、撤销或发送排队消息'],
  ]],
  ['审查与帮助', [
    ['/review [分支|commit SHA]', '代码审查，默认审查未提交改动'],
    ['/diff', '查看最近一轮本地改动'],
    ['/undo', '撤销最近一轮本地改动'],
    ['/help', '显示这份帮助'],
    ['/exit', '退出'],
  ]],
  ['提示', [
    ['//消息', '发送以 / 开头的消息'],
    ['Enter', '发送；运行中优先引导否则排队'],
    ['Shift+Enter / Ctrl+J', '输入换行'],
    ['↑ / ↓', '历史输入'],
    ['Tab', '命令和本地文件补全'],
    ['Esc', '中断当前回合'],
    ['Ctrl+C', '中断回合；空闲时退出'],
    ['草稿 + /命令', '在草稿后换行输入 /命令，命令执行后草稿仍保留'],
    ['自动审批', '所有已接入的审批请求默认自动批准'],
    ['长任务', '前台等待 40 秒后自动转后台，任务默认无超时'],
  ]],
]

const COMMANDS = [
  '/use', '/local', '/ssh', '/client', '/mac', '/model', '/new', '/resume', '/sessions',
  '/status', '/context', '/jobs', '/logs', '/stop', '/queue', '/review', '/diff', '/undo', '/help', '/exit',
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

function stripAnsi(text) {
  return String(text).replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/gu, '')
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

function clipLine(s, max = 2000) {
  const line = String(s)
  if (line.length <= max) return line
  const head = Math.floor(max * 0.4)
  return line.slice(0, head) + ' … ' + line.slice(-(max - head))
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
  if (action === '/model') return target({ ...t, model: arg || undefined })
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
  const forcedColor = process.env.FORCE_COLOR === '1' || process.env.FORCE_COLOR === 'true'
  const color = interactive && (forcedColor || (!('NO_COLOR' in process.env)
    && process.env.FORCE_COLOR !== '0' && process.env.TERM !== 'dumb'))
  const paint = (styles, value) => color && styles ? styles + clean(value) + STYLE.reset : clean(value)
  const sessions = new Map()
  const queues = new Map()
  const drafts = new Map()
  const histories = new Map()
  const reportedTerminations = new Set()
  const key = t => JSON.stringify([t.agent, t.host, t.cwd, t.local])
  let t = initial
  let exiting = false
  let newline = false
  let thinking = false
  let pendingResume = null
  let editor = createEditorState()
  histories.set(key(t), editor.history)
  let inputEnabled = false
  let inputVisible = false
  let inputCursorRow = 0
  let inputTimer = null
  let inputSetup = false
  let atLineStart = true
  let activeTask = null
  let activeListing = null
  let currentController = null
  let submissionChain = Promise.resolve()
  let exitResolve
  const exitPromise = new Promise(resolve => { exitResolve = resolve })

  function terminalColumns() {
    const value = Number(stderr.columns)
    return Number.isFinite(value) && value >= 20 ? value : 80
  }

  function markWrites(text) {
    if (typeof text === 'string' && text) atLineStart = text.endsWith('\n')
  }

  function ensureLineStart() {
    if (atLineStart) return
    stderr.write('\n')
    atLineStart = true
  }

  function cancelPromptTimer() {
    if (inputTimer) {
      clearTimeout(inputTimer)
      inputTimer = null
    }
  }

  function eraseInput() {
    if (!inputVisible) return
    const up = inputCursorRow > 0 ? '\x1b[' + inputCursorRow + 'A' : ''
    stderr.write('\r' + up + '\x1b[J')
    inputVisible = false
    inputCursorRow = 0
    atLineStart = true
  }

  function writeTerminal(stream, text) {
    if (!text) return
    if (interactive && inputEnabled && !exiting) {
      cancelPromptTimer()
      if (inputVisible) eraseInput()
      stream.write(text)
      markWrites(text)
      scheduleInputRender()
      return
    }
    stream.write(text)
    markWrites(text)
  }

  const out = (...parts) => writeTerminal(stderr, parts.join('') + '\n')

  function layoutInput(plainPromptWidth, text, cursor) {
    const cols = terminalColumns()
    const lines = text.split('\n')
    const widths = lines.map((line, index) => displayWidth(line) + (index === 0 ? plainPromptWidth : 0))
    const rows = widths.map(width => Math.max(1, Math.ceil(width / cols)))
    const before = text.slice(0, cursor).split('\n')
    const cursorLine = before.length - 1
    const cursorWidth = displayWidth(before[cursorLine]) + (cursorLine === 0 ? plainPromptWidth : 0)
    let cursorRow = 0
    for (let index = 0; index < cursorLine; index += 1) cursorRow += rows[index]
    cursorRow += Math.floor(cursorWidth / cols)
    let endRow = -1
    for (const count of rows) endRow += count
    return { cursorRow, cursorCol: cursorWidth % cols, endRow }
  }

  function renderInput() {
    if (!interactive || !inputEnabled || exiting) return
    cancelPromptTimer()
    if (inputVisible) eraseInput()
    ensureLineStart()
    const promptRaw = promptText()
    const plainWidth = displayWidth(stripAnsi(promptRaw))
    const layout = layoutInput(plainWidth, editor.text, editor.cursor)
    stderr.write(promptRaw + editor.text)
    if (layout.endRow > layout.cursorRow) stderr.write('\x1b[' + (layout.endRow - layout.cursorRow) + 'A')
    stderr.write('\r')
    if (layout.cursorCol > 0) stderr.write('\x1b[' + (layout.cursorCol + 1) + 'G')
    inputVisible = true
    inputCursorRow = layout.cursorRow
    atLineStart = false
  }

  function scheduleInputRender() {
    if (!interactive || !inputEnabled || exiting) return
    cancelPromptTimer()
    inputTimer = setTimeout(() => {
      inputTimer = null
      if (!inputVisible && !exiting) renderInput()
    }, 25)
    inputTimer.unref?.()
  }

  function event(type, data) {
    stdout.write(JSON.stringify({ type, ...data }) + '\n')
  }

  function endThinking() {
    if (!thinking) return
    writeTerminal(stderr, '\n')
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
      writeTerminal(stdout, chunk)
      if (chunk) newline = !chunk.endsWith('\n')
    },
    thought(value) {
      if (json) return event('thought', { text: value })
      if (!interactive) return
      const chunk = clean(value)
      if (!chunk) return
      if (!thinking) {
        writeTerminal(stderr, '\n  ' + paint(STYLE.dim + STYLE.magenta, '✻ 思考') + paint(STYLE.dim, ' '))
        thinking = true
      }
      writeTerminal(stderr, paint(STYLE.dim, chunk))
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
      let shown
      if (lines.length > 30) {
        shown = [...lines.slice(0, 15), '…', ...lines.slice(-14)]
      } else shown = lines
      out('')
      out('  ' + paint(STYLE.cyan, '↳ ') + paint(STYLE.bold, label)
        + (status ? paint(STYLE.dim, ' · ') + paint(statusColor(status), status) : ''))
      for (const line of shown) out(paint(STYLE.dim, '    │ ') + clean(clipLine(line)))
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
    reviewSummary(value) {
      if (!interactive) return
      out('  ' + paint(STYLE.dim, padDisplay('审查材料', 8)) + '  ' + paint(STYLE.dim, clean(value)))
    },
  }

  function hasActiveWork() {
    return Boolean(activeTask || activeListing || currentController)
  }

  function abortWork(reason = new Error('已中断')) {
    if (activeTask) {
      activeTask.stop = true
      activeTask.controller?.abort(reason)
    }
    if (activeListing) activeListing.abort(reason)
    if (currentController) currentController.abort(reason)
  }

  function interrupt() {
    if (hasActiveWork()) abortWork()
  }

  function shutdown() {
    if (exiting) return
    exiting = true
    cancelPromptTimer()
    if (inputVisible) eraseInput()
    abortWork(new Error('已退出'))
    exitResolve?.()
  }

  function onSigint() {
    if (hasActiveWork()) abortWork()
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
    const currentKey = key(t)
    const session = sessions.get(currentKey)
    const id = session?.id || t.resume
    out('  ' + paint(STYLE.dim, padDisplay('目标', 8)) + '  ' + styledTarget(t))
    const resuming = !session && pendingResume?.id === t.resume ? pendingResume : null
    if (resuming) {
      out('  ' + paint(STYLE.dim, padDisplay('会话', 8)) + '  ' + paint('', id) + paint(STYLE.dim, '  （上次会话）'))
      out('  ' + paint(STYLE.dim, padDisplay('说明', 8)) + '  ' + paint(STYLE.dim, '会话历史由云端引擎维护；发送消息后恢复'))
    } else {
      out('  ' + paint(STYLE.dim, padDisplay('会话', 8)) + '  ' + paint('', id ?? '新会话')
        + (!session && t.resume ? paint(STYLE.dim, '  （待恢复）') : ''))
    }
    out('  ' + paint(STYLE.dim, padDisplay('审批', 8)) + '  ' + paint(STYLE.brightYellow, '自动批准'))
    const queueCount = queues.get(currentKey)?.length ?? 0
    if (activeTask) {
      out('  ' + paint(STYLE.dim, padDisplay('运行', 8)) + '  ' + paint(STYLE.brightYellow, '正在执行当前回合')
        + (queueCount ? paint(STYLE.dim, '；已排队 ' + queueCount + ' 条（/queue 查看）') : ''))
    } else if (queueCount) {
      out('  ' + paint(STYLE.dim, padDisplay('队列', 8)) + '  ' + paint(STYLE.brightYellow, queueCount + ' 条')
        + paint(STYLE.dim, '（/queue 查看或发送）'))
    }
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
    const currentKey = key(t)
    const session = sessions.get(currentKey)
    const extra = promptStatus(session?.info, t)
    const queueCount = queues.get(currentKey)?.length ?? 0
    const suffix = (activeTask ? paint(STYLE.dim, ' · 运行中') : '')
      + (queueCount ? paint(STYLE.dim, ' · 已排队 ' + queueCount) : '')
    return styledTarget(t) + (extra ? paint(STYLE.dim, extra) : '') + suffix
      + ' ' + paint(STYLE.bold + STYLE.brightCyan, '❯') + ' '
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

  function formatElapsed(value) {
    if (!Number.isFinite(value) || value < 0) return ''
    if (value < 1000) return Math.round(value) + 'ms'
    const seconds = Math.floor(value / 1000)
    if (seconds < 60) return seconds + 's'
    const minutes = Math.floor(seconds / 60)
    if (minutes < 60) return minutes + 'm ' + (seconds % 60) + 's'
    return Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm'
  }

  function showJobs() {
    const session = sessions.get(key(t))
    if (!session) {
      out('')
      out(paint(STYLE.dim, '  当前会话尚未启动；仅云端引擎 + 本地工作区模式由 CLI 管理本地后台任务。'))
      return
    }
    const jobs = typeof session.jobs === 'function' ? session.jobs() : null
    if (!Array.isArray(jobs)) {
      out('')
      out(paint(STYLE.dim, '  当前目标不提供本地后台任务列表（仅云端引擎 + 本地工作区模式）。'))
      return
    }
    if (!jobs.length) {
      out('')
      out(paint(STYLE.dim, '  当前项目没有本地后台任务。'))
      return
    }
    out('')
    out('  ' + paint(STYLE.bold + STYLE.brightCyan, '本地后台任务') + paint(STYLE.dim, '  ·  ') + styledTarget(t))
    for (const job of jobs) {
      const status = String(job.status ?? 'unknown')
      const bits = [
        paint(STYLE.cyan, job.id.slice(0, 8)),
        paint(statusColor(status), status),
        paint('', oneLine(job.command ?? '', 80)),
      ]
      if (Number.isInteger(job.exitCode)) bits.push(paint(STYLE.dim, 'exit ' + job.exitCode))
      const elapsed = formatElapsed(job.elapsedMs)
      if (elapsed) bits.push(paint(STYLE.dim, elapsed))
      out('  ' + bits.join(paint(STYLE.dim, '  ·  ')))
      if (job.error) out(paint(STYLE.dim, '    │ ') + paint(STYLE.brightRed, clean(job.error)))
    }
    out('  ' + paint(STYLE.dim, '/logs <ID> 查看日志 · /stop <ID> 停止任务'))
  }

  function parseLogRequest(argument) {
    const tokens = argument.trim().split(/\s+/u).filter(Boolean)
    let id = null
    let tailLines = 80
    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index]
      let value
      if (token === '--tail' || token === '-n') {
        value = Number(tokens[index + 1])
        index += 1
      } else if (token.startsWith('--tail=')) {
        value = Number(token.slice('--tail='.length))
      } else if (token.startsWith('-')) {
        throw new Error('用法：/logs [ID] [--tail 行数]')
      } else if (!id) {
        id = token
        continue
      } else throw new Error('用法：/logs [ID] [--tail 行数]')
      if (!Number.isInteger(value) || value < 1 || value > 1000) {
        throw new Error('用法：/logs [ID] [--tail 行数]')
      }
      tailLines = value
    }
    return { id, tailLines }
  }

  function showJobLog(argument) {
    const session = sessions.get(key(t))
    if (!session || typeof session.jobLog !== 'function') {
      out('')
      out(paint(STYLE.dim, '  当前会话尚未启动；仅云端引擎 + 本地工作区模式提供本地后台任务日志。'))
      return
    }
    const { id, tailLines } = parseLogRequest(argument)
    let targetId = id
    if (!targetId) {
      const jobs = typeof session.jobs === 'function' ? session.jobs() : null
      if (!Array.isArray(jobs) || !jobs.length) {
        out('')
        out(paint(STYLE.dim, '  当前项目没有本地后台任务。'))
        return
      }
      targetId = ([...jobs].reverse().find(job => job.status === 'running') ?? jobs[jobs.length - 1]).id
    }
    const log = session.jobLog(targetId)
    if (!log) {
      out('')
      out(paint(STYLE.dim, '  当前目标不提供本地后台任务日志（仅云端引擎 + 本地工作区模式）。'))
      return
    }
    out('')
    out('  ' + paint(STYLE.bold + STYLE.brightCyan, '后台任务日志')
      + paint(STYLE.dim, '  ·  ') + paint(STYLE.cyan, log.id.slice(0, 8))
      + '  ' + paint(statusColor(log.status), log.status)
      + (Number.isInteger(log.exitCode) ? paint(STYLE.dim, '  ·  exit ' + log.exitCode) : ''))
    out('  ' + paint(STYLE.dim, padDisplay('命令', 8)) + '  ' + paint('', oneLine(log.command ?? '', 160)))
    const elapsed = formatElapsed(log.elapsedMs)
    if (elapsed) out('  ' + paint(STYLE.dim, padDisplay('耗时', 8)) + '  ' + paint('', elapsed))
    if (log.error) out('  ' + paint(STYLE.dim, padDisplay('错误', 8)) + '  ' + paint(STYLE.brightRed, clean(log.error)))
    const streams = [
      ['stdout', log.stdout, log.stdoutTruncated],
      ['stderr', log.stderr, log.stderrTruncated],
    ].filter(([, text]) => typeof text === 'string' && text.trim())
    if (!streams.length) {
      out('  ' + paint(STYLE.dim, '暂无输出。'))
      return
    }
    for (const [name, text, truncated] of streams) {
      const lines = clean(text).replace(/\r\n/gu, '\n').trimEnd().split('\n')
      const shown = lines.length > tailLines ? lines.slice(-tailLines) : lines
      out('  ' + paint(STYLE.bold, name)
        + (lines.length > shown.length
          ? paint(STYLE.dim, '  ·  仅显示最后 ' + shown.length + ' / ' + lines.length + ' 行')
          : '')
        + (truncated ? paint(STYLE.dim, '  ·  日志已截断，保留开头和结尾') : ''))
      for (const line of shown) {
        out(paint(STYLE.dim, '    │ ') + clean(clipLine(line)))
      }
    }
  }

  async function stopJob(argument) {
    const id = argument.trim()
    if (!id) throw new Error('用法：/stop <任务 ID>')
    const session = sessions.get(key(t))
    if (!session || typeof session.cancelJob !== 'function') {
      throw new Error('当前会话尚未启动，或当前目标不支持停止本地后台任务')
    }
    const result = await session.cancelJob(id)
    out('')
    out('  ' + paint(STYLE.bold + STYLE.brightCyan, '已停止任务')
      + paint(STYLE.dim, '  ·  ') + paint(STYLE.cyan, result.id.slice(0, 8))
      + '  ' + paint(statusColor(result.status), result.status)
      + (Number.isInteger(result.exitCode) ? paint(STYLE.dim, '  ·  exit ' + result.exitCode) : ''))
    if (result.error) out('  ' + paint(STYLE.dim, padDisplay('原因', 8)) + '  ' + paint(STYLE.brightRed, clean(result.error)))
  }

  function reportTerminatedJobs(list) {
    const ids = new Set()
    for (const session of list) {
      try {
        for (const id of session.closedJobs ?? []) {
          if (!reportedTerminations.has(id)) ids.add(id)
        }
      } catch {}
    }
    if (!ids.size) return
    for (const id of ids) reportedTerminations.add(id)
    out('  ' + paint(STYLE.dim, '已终止本地后台任务：' + [...ids].map(id => id.slice(0, 8)).join(', ')))
  }

  function showTurnSummary(summary) {
    if (!summary || (!summary.hasChanges && !summary.commands?.length)) return
    const duration = formatElapsed(summary.durationMs)
    out('')
    out('  ' + paint(STYLE.bold + STYLE.green, '✓ 已完成')
      + (duration ? paint(STYLE.dim, '  ·  ' + duration) : ''))
    if (summary.hasChanges) {
      out('  ' + paint(STYLE.dim, padDisplay('本轮变更', 8)) + '  '
        + paint('', summary.files.length + ' 个文件')
        + paint(STYLE.green, '  +' + summary.additions)
        + paint(STYLE.red, '  -' + summary.deletions))
      for (const file of summary.files.slice(0, 20)) {
        const color = file.status === 'A' ? STYLE.green : file.status === 'D' ? STYLE.red : STYLE.brightYellow
        const notes = [
          file.binary ? '二进制' : '',
          file.unsupported ? (file.reason || '不可读取') : '',
          file.preExisting ? '此前已有改动' : '',
        ].filter(Boolean)
        out('    ' + paint(color, file.status) + ' ' + paint('', clipLine(file.path, 120))
          + paint(STYLE.dim, '  +' + file.additions + ' -' + file.deletions
            + (notes.length ? '  ·  ' + notes.join(' · ') : '')))
      }
      if (summary.files.length > 20) {
        out('    ' + paint(STYLE.dim, '… 还有 ' + (summary.files.length - 20) + ' 个文件未显示（/diff 查看）'))
      }
    }
    if (summary.preExistingCount) {
      out('  ' + paint(STYLE.dim, '本轮前已有未提交改动 ' + summary.preExistingCount + ' 个文件（未计入本轮）'))
    }
    const commands = summary.commands ?? []
    const label = command => command.kind === 'test' ? '测试' : command.kind === 'build' ? '构建' : '命令'
    for (const command of commands) {
      const running = command.status === 'running'
      const passed = command.status === 'passed'
      const icon = running ? paint(STYLE.brightYellow, '…') : passed ? paint(STYLE.green, '✓') : paint(STYLE.brightRed, '✗')
      const result = running ? '运行中'
        : command.kind === 'test' && command.summary ? command.summary
          : passed ? '通过' : '失败'
      out('  ' + paint(STYLE.dim, padDisplay(label(command), 8)) + '  ' + icon + ' '
        + paint('', oneLine(command.command, 100))
        + paint(STYLE.dim, '  ·  ')
        + paint(running ? STYLE.brightYellow : passed ? STYLE.green : STYLE.brightRed, result)
        + (!running && Number.isInteger(command.exitCode) && command.exitCode !== 0
          ? paint(STYLE.dim, '  ·  exit ' + command.exitCode) : ''))
      if (command.detail) out('      ' + paint(STYLE.dim, clipLine(command.detail, 180)))
    }
    if (summary.hasChanges) {
      out('  ' + paint(STYLE.dim, '/diff 查看本轮改动  ·  /undo 撤销本轮  ·  /review 审查'))
      if (summary.undoable === false) {
        out('  ' + paint(STYLE.dim, '含不可撤销的文件（过大、链接或不可读）；/undo 会拒绝，请手工处理'))
      }
    }
  }

  function showLastDiff() {
    const session = sessions.get(key(t))
    const summary = typeof session?.diff === 'function' ? session.diff() : null
    if (!summary) {
      out('')
      out(paint(STYLE.dim, '  当前会话还没有可查看的本地回合改动；/diff 只保留最近一次本地工作区回合。'))
      return
    }
    if (!summary.hasChanges || !summary.diff) {
      out('')
      out(paint(STYLE.dim, '  最近一轮没有可显示的文件改动。'))
      return
    }
    out('')
    out('  ' + paint(STYLE.bold + STYLE.brightCyan, '本轮改动')
      + paint(STYLE.dim, '  ·  ') + paint('', summary.files.length + ' 个文件')
      + paint(STYLE.green, '  +' + summary.additions)
      + paint(STYLE.red, '  -' + summary.deletions)
      + (summary.diffTruncated ? paint(STYLE.dim, '  ·  diff 已截断') : ''))
    out('  ' + paint(STYLE.dim, summary.undoable === false
      ? '/undo 不可用（含不可撤销文件）  ·  /review 审查'
      : '/undo 可撤销本轮  ·  /review 审查'))
    const lines = clean(summary.diff).replace(/\r\n/gu, '\n').split('\n')
    const shown = lines.slice(0, 400)
    for (const line of shown) {
      let style = ''
      if (line.startsWith('diff --git ')) style = STYLE.bold
      else if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('@@')) style = STYLE.cyan
      else if (line.startsWith('+')) style = STYLE.green
      else if (line.startsWith('-')) style = STYLE.red
      out(paint(style, '    ' + line))
    }
    if (lines.length > shown.length) {
      out(paint(STYLE.dim, '    … 还有 ' + (lines.length - shown.length) + ' 行未显示'))
    }
    if (summary.diffTruncated) out(paint(STYLE.dim, '    … diff 已截断'))
  }

  async function performUndo() {
    const session = sessions.get(key(t))
    if (!session || typeof session.undo !== 'function') throw new Error('没有可撤销的本地回合')
    const result = await session.undo()
    out('')
    out('  ' + paint(STYLE.bold + STYLE.green, '已撤销本轮改动')
      + paint(STYLE.dim, '  ·  ') + paint('', result.files.length + ' 个文件'))
    for (const path of result.files) out('    ' + paint(STYLE.dim, '↩ ') + paint('', oneLine(path, 120)))
    out('  ' + paint(STYLE.dim, '本轮开始前的未提交改动保持不变；再次 /undo 需要有新的本地回合。'))
  }

  function echoUser(value, command = false) {
    const lines = clean(value).split('\n')
    let text = '\n  ' + paint(STYLE.bold + STYLE.cyan, '› ')
      + (command ? paint(STYLE.dim, lines[0]) : paint(STYLE.bold, lines[0])) + '\n'
    for (const line of lines.slice(1)) text += '    ' + (command ? paint(STYLE.dim, line) : line) + '\n'
    writeTerminal(stderr, text)
  }

  function showCandidates(candidates) {
    writeTerminal(stderr, '\n  ' + paint(STYLE.dim, '补全  ')
      + paint(STYLE.dim, candidates.map(item => clean(item)).join('  ')) + '\n')
  }

  async function withSession(task, state = null) {
    const k = key(t)
    let session = sessions.get(k)
    const controller = state?.controller ?? new AbortController()
    if (!state) currentController = controller
    try {
      if (session?.closed && !session.canResume) {
        sessions.delete(k)
        session = undefined
        if (interactive) out('  ' + paint(STYLE.brightYellow, '提示') + '  ' + paint(STYLE.dim, '此引擎无法恢复已关闭的会话，将创建新会话'))
      }
      if (!session || session.closed) {
        session = await openSession({ ...t, resume: session?.id || t.resume }, ui, controller.signal)
        sessions.set(k, session)
        t.resume = undefined
        pendingResume = null
        if (interactive) out('  ' + paint(STYLE.dim, padDisplay('会话', 8)) + '  ' + paint('', session.id))
      }
      if (state) state.session = session
      if (json) event('session', { agent: t.agent, host: t.host ?? null, id: session.id })
      const result = await task(session, controller.signal)
      if (json) event('done', { id: session.id })
      return result
    } finally {
      endThinking()
      if (newline) {
        writeTerminal(stdout, '\n')
        newline = false
      }
      if (!state) currentController = null
    }
  }

  async function send(message) {
    await withSession((session, signal) => session.ask(message, signal))
  }

  async function prepareResume() {
    if (t.resume) {
      let record = null
      try {
        record = await findSessionRecord(t.resume, { agent: t.agent, host: t.host ?? null })
      } catch {
        return
      }
      if (record && !sameBinding(record, bindingFor(t))) {
        throw new Error('会话 ' + t.resume + ' 属于另一个项目（' + record.project
          + '），不能在这里恢复；请切换到原项目或新建会话')
      }
      if (record) pendingResume = record
      return
    }
    try {
      const last = await latestSessionForTarget(t)
      if (last) {
        t.resume = last.id
        pendingResume = last
      }
    } catch {}
  }

  function startTask(first) {
    if (activeTask) throw new Error('当前回合仍在进行')
    if (exiting) return null
    const task = {
      key: key(t), kind: first.kind, controller: null, session: null,
      stop: false, steerUnsupported: false, promise: null,
    }
    activeTask = task
    let next = first
    task.promise = (async () => {
      try {
        while (next && !task.stop && !exiting) {
          task.controller = new AbortController()
          try {
            const result = await withSession(async (session, signal) => {
              if (next.kind === 'review') return session.review(next.request, signal)
              return session.ask(next.message, signal)
            }, task)
            if (!task.stop && !exiting && result?.turnSummary) showTurnSummary(result.turnSummary)
          } catch (error) {
            if (!task.stop && !exiting) {
              out('  ' + paint(STYLE.bold + STYLE.brightRed, '! ') + clean(error?.message ?? error))
            }
            break
          }
          if (task.stop || exiting) break
          const queue = queues.get(task.key)
          if (queue?.length) {
            next = { kind: 'send', message: queue.shift() }
            task.kind = 'send'
            continue
          }
          next = null
        }
      } finally {
        reportTerminatedJobs(task.session ? [task.session] : [])
        if (task.stop && !exiting) {
          out('  ' + paint(STYLE.brightYellow, '已中断当前回合'))
          const remaining = queues.get(task.key)?.length ?? 0
          if (remaining) out('  ' + paint(STYLE.dim, '当前项目还有 ' + remaining + ' 条排队消息；输入 /queue 查看'))
        }
        if (activeTask === task) activeTask = null
        task.session = null
        scheduleInputRender()
      }
    })()
    scheduleInputRender()
    return task
  }

  async function submitDuringTurn(text) {
    const task = activeTask
    if (!task) {
      startTask({ kind: 'send', message: text })
      return
    }
    let reason = null
    const canSteer = !task.stop && task.kind === 'send' && t.agent === 'codex'
      && task.session && !task.steerUnsupported && typeof task.session.steer === 'function'
    if (canSteer) {
      try {
        await task.session.steer(text)
        out('  ' + paint(STYLE.dim, padDisplay('引导', 8)) + '  ' + paint(STYLE.green, '已加入当前回合'))
        return
      } catch (error) {
        if (error?.code === 'steer_unsupported') {
          task.steerUnsupported = true
          reason = '当前 Codex 版本不支持回合内引导，已排队 '
        } else if (error?.code === 'steer_rejected') {
          reason = '引导被拒绝，已排队 '
        } else if (error?.code === 'no_turn') {
          reason = '当前回合已结束，已排队 '
        } else {
          out('  ' + paint(STYLE.bold + STYLE.brightYellow, '提示') + '  '
            + paint(STYLE.dim, '引导结果不确定，未自动排队或重发；消息已留在输入历史，可按 ↑ 取回。'
              + (error?.message ? '（' + clean(error.message) + '）' : '')))
          scheduleInputRender()
          return
        }
      }
    } else if (task.kind === 'review') {
      reason = '已排队 '
    } else if (t.agent !== 'codex') {
      reason = '当前引擎不支持回合内引导，已排队 '
    } else {
      reason = '已排队 '
    }
    const currentKey = key(t)
    let queue = queues.get(currentKey)
    if (!queue) {
      queue = []
      queues.set(currentKey, queue)
    }
    queue.push(text)
    out('  ' + paint(STYLE.dim, padDisplay('排队', 8)) + '  '
      + paint(STYLE.brightYellow, (reason ?? '已排队 ') + queue.length + ' 条'))
    if (!activeTask) {
      const next = queue.shift()
      if (next !== undefined) startTask({ kind: 'send', message: next })
    } else scheduleInputRender()
  }

  async function handleSubmission(raw) {
    if (exiting) return
    const line = raw.trim()
    if (!line) return
    const command = line.startsWith('/') && !line.startsWith('//')
    const message = line.startsWith('//') ? raw.replace(/^\s*\/\//u, '/') : raw
    echoUser(command ? line : message, command)
    if (!command) {
      if (activeTask) await submitDuringTurn(message)
      else startTask({ kind: 'send', message })
      return
    }
    await runCommand(line)
  }

  function enqueueSubmission(value) {
    submissionChain = submissionChain
      .then(() => handleSubmission(value))
      .catch(error => {
        if (exiting) return
        out('  ' + paint(STYLE.bold + STYLE.brightRed, '! ') + clean(error?.message ?? error))
        scheduleInputRender()
      })
  }

  function handleQueue(argument) {
    const parts = argument.trim().split(/\s+/u).filter(Boolean)
    const currentKey = key(t)
    let queue = queues.get(currentKey)
    if (!queue) {
      queue = []
      queues.set(currentKey, queue)
    }
    if (!parts.length) {
      if (!queue.length) {
        out('  ' + paint(STYLE.dim, '当前项目没有排队消息'))
        return
      }
      out('')
      out('  ' + paint(STYLE.bold + STYLE.brightCyan, '排队消息') + paint(STYLE.dim, '  ·  ') + styledTarget(t))
      for (const [index, message] of queue.entries()) {
        const lines = clean(message).split('\n')
        out('  ' + paint(STYLE.cyan, String(index + 1).padStart(2)) + '  '
          + paint('', oneLine(lines[0], 120))
          + (lines.length > 1 ? paint(STYLE.dim, '  ·  ' + lines.length + ' 行') : ''))
      }
      out('  ' + paint(STYLE.dim, '/queue edit N 取回编辑 · /queue drop N 撤销 · /queue clear 清空'
        + (activeTask ? '' : ' · /queue send 发送')))
      return
    }
    const action = parts[0]
    const index = Number(parts[1])
    const validIndex = Number.isInteger(index) && index >= 1 && index <= queue.length
    if (action === 'clear') {
      if (!queue.length) {
        out('  ' + paint(STYLE.dim, '当前项目没有排队消息'))
        return
      }
      queue.length = 0
      out('  ' + paint(STYLE.dim, '已清空当前项目排队消息'))
      scheduleInputRender()
      return
    }
    if (action === 'send') {
      if (activeTask) throw new Error('当前回合仍在运行；排队消息会在当前回合正常结束后自动发送')
      if (!queue.length) throw new Error('当前项目没有排队消息')
      startTask({ kind: 'send', message: queue.shift() })
      return
    }
    if (action === 'edit') {
      if (!validIndex) throw new Error('用法：/queue edit <序号>')
      if (editor.text) throw new Error('请先清空当前输入，再取回排队消息编辑')
      const [message] = queue.splice(index - 1, 1)
      editor.text = message
      editor.cursor = message.length
      editor.historyIndex = -1
      editor.historyDraft = ''
      out('  ' + paint(STYLE.dim, '已将排队消息取回输入；编辑后按 Enter 发送'))
      renderInput()
      return
    }
    if (action === 'drop' || action === 'remove') {
      if (!validIndex) throw new Error('用法：/queue drop <序号>')
      queue.splice(index - 1, 1)
      out('  ' + paint(STYLE.dim, '已撤销第 ' + index + ' 条排队消息；剩余 ' + queue.length + ' 条'))
      scheduleInputRender()
      return
    }
    throw new Error('用法：/queue [edit|drop|clear|send]')
  }

  function swapTarget(next) {
    const oldKey = key(t)
    const nextKey = key(next)
    if (oldKey !== nextKey) {
      drafts.set(oldKey, editor.text)
      histories.set(oldKey, editor.history)
      t = next
      editor = createEditorState({ history: histories.get(nextKey) ?? [] })
      histories.set(nextKey, editor.history)
      editor.text = drafts.get(nextKey) ?? ''
      editor.cursor = editor.text.length
    } else {
      t = next
    }
  }

  async function runCommand(line) {
    if (line === '/exit') {
      shutdown()
      return
    }
    if (line === '/help') {
      help()
      return
    }
    if (line === '/status') {
      status()
      return
    }
    if (line === '/context') {
      showContext()
      return
    }
    if (line === '/jobs' || line.startsWith('/jobs ')) {
      showJobs()
      return
    }
    if (line === '/logs' || line.startsWith('/logs ')) {
      showJobLog(line.slice('/logs'.length))
      return
    }
    if (line === '/stop' || line.startsWith('/stop ')) {
      await stopJob(line.slice('/stop'.length))
      return
    }
    if (line === '/queue' || line.startsWith('/queue ')) {
      handleQueue(line.slice('/queue'.length))
      return
    }
    if (line === '/sessions' || line.startsWith('/sessions ')) {
      if (activeTask) throw new Error('当前回合仍在运行；请先按 Esc 中断或等待完成')
      await showSessions(line.slice('/sessions'.length))
      return
    }
    if (line === '/review' || line.startsWith('/review ')) {
      if (activeTask) throw new Error('当前回合仍在运行；请先按 Esc 中断或等待完成')
      const request = parseReviewCommand(line.slice('/review'.length))
      out('  ' + paint(STYLE.dim, padDisplay('审查', 8)) + '  ' + paint('', request.label))
      startTask({ kind: 'review', request })
      return
    }
    if (line === '/diff' || line.startsWith('/diff ')) {
      if (line !== '/diff') throw new Error('用法：/diff')
      if (activeTask) throw new Error('当前回合仍在运行；请先按 Esc 中断或等待完成')
      showLastDiff()
      return
    }
    if (line === '/undo' || line.startsWith('/undo ')) {
      if (line !== '/undo') throw new Error('用法：/undo')
      if (activeTask) throw new Error('当前回合仍在运行；请先按 Esc 中断或等待完成')
      await performUndo()
      return
    }
    if (line === '/model' || line.startsWith('/model ')) {
      if (activeTask) throw new Error('当前回合仍在运行；请先按 Esc 中断或等待完成')
      const activeSession = sessions.get(key(t))
      const next = switchTarget(t, line)
      if (activeSession && !activeSession.closed) {
        if (!next.model) throw new Error('当前会话已建立；恢复默认模型请先 /new 新开会话')
        if (typeof activeSession.setModel !== 'function') throw new Error('当前引擎不支持在会话内切换模型')
        if (next.model !== t.model) await activeSession.setModel(next.model)
      }
      t = next
      status()
      return
    }
    if (activeTask) throw new Error('当前回合仍在运行；请先按 Esc 中断或等待完成（可用 /status、/queue 查看）')
    const next = switchTarget(t, line)
    if (line.startsWith('/resume ')) {
      const record = await findSessionRecord(next.resume, { agent: next.agent, host: next.host ?? null })
      if (record && !sameBinding(record, bindingFor(next))) {
        throw new Error('会话 ' + next.resume + ' 属于另一个项目（' + record.project
          + '），不能在这里恢复；请切换到原项目或新建会话')
      }
      pendingResume = record
      if (!record) {
        out('  ' + paint(STYLE.bold + STYLE.brightYellow, '提示') + '  '
          + paint(STYLE.dim, '该会话没有本地绑定信息（来源待确认）；将在当前项目恢复并记录绑定'))
      }
    } else if (line === '/new' || /^\/(use|local|ssh|client|mac)(\s|$)/u.test(line)) {
      pendingResume = null
    }
    if (/^\/(new|resume)(\s|$)/u.test(line)) {
      sessions.get(key(next))?.close()
      sessions.delete(key(next))
    }
    swapTarget(next)
    status()
  }

  async function showSessions(argument) {
    const tokens = argument.trim().split(/\s+/u).filter(Boolean)
    let all = false
    let limit = 20
    for (const token of tokens) {
      if (token === 'all' || token === '--all') all = true
      else if (/^\d+$/u.test(token)) limit = Number(token)
      else throw new Error('用法：/sessions [数量] [--all]')
    }
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new Error('数量需要在 1 到 50 之间')
    const controller = new AbortController()
    activeListing = controller
    try {
      let engine = []
      let engineError
      try {
        engine = await listSessionsForTarget({ ...t, resume: undefined }, controller.signal)
      } catch (error) {
        if (controller.signal.aborted) throw error
        engineError = error
      }
      const records = await allSessionRecords()
      if (engineError && !records.length) throw engineError
      const entries = mergeSessionListings({
        target: { ...t, resume: undefined }, engineSessions: engine, records, all, limit: 50,
      })
      const shown = entries.slice(0, limit)
      if (!shown.length) {
        out('')
        out(paint(STYLE.dim, all
          ? '  没有找到可恢复的会话'
          : '  当前项目没有可恢复的会话；输入 /sessions --all 查看其他项目或来源待确认的会话'))
        return
      }
      out('')
      if (engineError) {
        out('  ' + paint(STYLE.bold + STYLE.brightYellow, '提示') + '  '
          + paint(STYLE.dim, '引擎会话列表不可用，仅显示本地记录：' + clean(engineError.message)))
      }
      out('  ' + paint(STYLE.bold + STYLE.brightCyan, all ? '所有会话' : '可恢复会话')
        + paint(STYLE.dim, '  ·  ') + styledTarget(t))
      for (const entry of shown) {
        out('  ' + formatSessionEntry(entry, sessionStyles)
          + (entry.note ? paint(STYLE.dim, '  ·  ' + entry.note) : ''))
      }
      if (entries.length > shown.length) out(paint(STYLE.dim, '  … 还有更多会话，可用 /sessions --all 查看'))
    } finally {
      if (activeListing === controller) activeListing = null
      scheduleInputRender()
    }
  }

  function localRoot() {
    if (t.local) return t.local
    if (!t.host && t.cwd) return t.cwd
    return undefined
  }

  function onKeypress(str, key) {
    if (!interactive || !inputEnabled || exiting) return
    cancelPromptTimer()
    const action = applyEditorKey(editor, key, str, {
      complete: (text, cursor) => completeInput({
        text, cursor, root: localRoot(), commands: COMMANDS,
      }),
    })
    if (action.type === 'submit') {
      let value = action.value
      if (editor.cursor === value.length && value.includes('\n')) {
        const lineStart = value.lastIndexOf('\n') + 1
        const lastLine = value.slice(lineStart).trim()
        const commandName = lastLine.split(/\s+/u)[0]
        const prefix = value.slice(0, lineStart).replace(/\n+$/u, '')
        if (prefix.trim() && COMMANDS.includes(commandName) && !lastLine.startsWith('//')) {
          pushHistory(editor, lastLine)
          editor.text = prefix
          editor.cursor = prefix.length
          editor.historyIndex = -1
          editor.historyDraft = ''
          editor.pasting = false
          editor.pasteCR = false
          eraseInput()
          scheduleInputRender()
          enqueueSubmission(lastLine)
          return
        }
      }
      const line = value.trim()
      if (line) pushHistory(editor, line.startsWith('/') && !line.startsWith('//') ? line : value)
      clearEditor(editor)
      eraseInput()
      if (!line) {
        renderInput()
        return
      }
      scheduleInputRender()
      enqueueSubmission(value)
      return
    }
    if (action.type === 'interrupt') {
      if (action.source === 'ctrl-c' && !hasActiveWork()) {
        shutdown()
        return
      }
      interrupt()
      scheduleInputRender()
      return
    }
    if (action.type === 'eof') {
      shutdown()
      return
    }
    if (action.type === 'candidates') {
      showCandidates(action.candidates)
      renderInput()
      return
    }
    if (action.type === 'redraw') {
      renderInput()
      return
    }
    if (!inputVisible) scheduleInputRender()
  }

  function setupInput() {
    inputSetup = true
    stdin.setRawMode?.(true)
    stdin.resume()
    emitKeypressEvents(stdin)
    stdin.on('keypress', onKeypress)
    stderr.write('\x1b[?2004h')
  }

  function teardownInput() {
    if (!inputSetup) return
    inputEnabled = false
    stdin.off('keypress', onKeypress)
    stderr.write('\x1b[?2004l')
    try {
      stdin.setRawMode?.(false)
    } catch {}
    stdin.pause()
    inputSetup = false
  }

  process.on('SIGINT', onSigint)
  process.on('SIGTERM', shutdown)
  try {
    if (!interactive) {
      if (!prompt.trim()) throw new Error('消息不能为空')
      await send(prompt)
      return
    }
    await prepareResume()
    banner()
    status()
    setupInput()
    inputEnabled = true
    renderInput()
    await exitPromise
  } finally {
    process.off('SIGINT', onSigint)
    process.off('SIGTERM', shutdown)
    if (interactive) {
      const pending = activeTask?.promise
      shutdown()
      cancelPromptTimer()
      if (pending) {
        await Promise.race([
          pending.catch(() => {}),
          new Promise(resolve => {
            const timer = setTimeout(resolve, 2000)
            timer.unref?.()
          }),
        ])
      }
      if (inputVisible) {
        eraseInput()
        stderr.write('\n')
      }
      teardownInput()
    }
    for (const session of sessions.values()) session.close()
    reportTerminatedJobs([...sessions.values()])
  }
}
