import { createInterface } from 'node:readline/promises'
import { stdin, stdout, stderr } from 'node:process'
import { target } from './transport.mjs'
import { listSessionsForTarget, openSession } from './session.mjs'
import { parseReviewCommand } from './review.mjs'
import { infoLines, promptStatus } from './status.mjs'

const commands = [
  '/use codex|dsh|agy     在当前目录切换引擎',
  '/local [目录]          在本机工作，默认当前目录',
  '/ssh 别名 /绝对路径    在 VPS 工作区中工作',
  '/client 别名 本地目录  云端引擎使用本地工作区，逐次审批（/mac 旧名）',
  '/model [ID]            选择模型，不带 ID 恢复默认',
  '/new                   为当前目标新开会话',
  '/resume ID             在当前目标恢复指定会话',
  '/sessions [数量]       列出当前目标可恢复的会话',
  '/review [分支|commit SHA] 代码审查，默认审查未提交改动',
  '/status                显示目标、会话、模型、额度与上下文',
  '/help   /exit          显示帮助、退出',
  '以 // 开头可发送带 / 的消息。Ctrl+C 取消本轮，空闲时退出。',
].join('\n')

export function clean(s) {
  return String(s).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, c => c === '\n' || c === '\t' ? c : '')
}

function oneLine(s) {
  return clean(s).replace(/[\r\n]+/g, ' ')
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

export function formatSessionEntry(entry) {
  const bits = [oneLine(entry.id, 100)]
  if (entry.title) bits.push(oneLine(entry.title, 120))
  else if (entry.cwd) bits.push(oneLine(entry.cwd, 200))
  if (entry.model) bits.push(oneLine(entry.model, 80))
  if (entry.updatedAt) {
    const when = formatWhen(entry.updatedAt)
    if (when) bits.push(when)
  }
  return bits.join(' · ')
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
  const log = message => stderr.write(clean(message) + '\n')
  const sessions = new Map()
  const exit = new AbortController()
  const key = t => JSON.stringify([t.agent, t.host, t.cwd, t.local, t.model])
  let t = initial, running, exiting = false, approving = false, newline = false, thinking = false
  function event(type, data) {
    stdout.write(JSON.stringify({ type, ...data }) + '\n')
  }
  function endThinking() {
    if (!thinking) return
    stderr.write('\n')
    thinking = false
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
        stderr.write('\n思考：')
        thinking = true
      }
      stderr.write(chunk)
    },
    tool(label) {
      if (json) return event('tool', { name: label })
      if (interactive) {
        endThinking()
        log('\n› ' + label)
      }
    },
    toolOutput(label, output, status) {
      if (json) return event('toolOutput', { name: label, status: status ?? null, text: output })
      if (!interactive) return
      endThinking()
      const text = clean(output).trimEnd()
      if (!text) return
      const lines = text.split('\n')
      log('\n↳ ' + label + (status ? ' · ' + status : '') + '\n' + lines.slice(0, 30).join('\n')
        + (lines.length > 30 ? '\n…' : ''))
    },
    async approve(detail, signal) {
      if (!interactive || signal.aborted || approving || exiting) {
        if (!interactive) log('已拒绝审批请求，请在交互模式下重试')
        return false
      }
      approving = true
      try {
        endThinking()
        log('\n── 审批 · ' + describe(t) + ' ──\n' + detail)
        const input = await rl.question('输入 yes 同意本次操作，其他输入拒绝 › ', { signal })
        return !signal.aborted && input.trim() === 'yes'
      } catch {
        return false
      } finally {
        approving = false
      }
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

  function status() {
    const session = sessions.get(key(t))
    const id = session?.id || t.resume
    log(describe(t))
    log(id ? '会话 ' + id : '新会话')
    if (t.local) log('本地工作区：' + t.local + '（每次操作需审批）')
    for (const line of infoLines(session?.info)) log(line)
  }

  function promptText() {
    return oneLine(describe(t) + promptStatus(sessions.get(key(t))?.info, t)) + ' › '
  }

  async function withSession(task) {
    const k = key(t)
    let session = sessions.get(k)
    running = new AbortController()
    try {
      if (session?.closed && !session.canResume) {
        sessions.delete(k)
        session = undefined
        log('此引擎无法恢复已关闭的会话，将创建新会话')
      }
      if (!session || session.closed) {
        session = await openSession({ ...t, resume: session?.id || t.resume }, ui, running.signal)
        sessions.set(k, session)
        t.resume = undefined
        if (interactive) log('会话 ' + session.id)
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
      if (interactive) log('审查：' + request.label)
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
        log('没有找到可恢复的会话')
        return
      }
      for (const entry of shown) log(formatSessionEntry(entry))
      if (list.length > shown.length) log('… 共 ' + list.length + ' 个会话')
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
    log('VPS Codex   /use 切换引擎   /ssh 连接主机   /review 代码审查   /help 帮助')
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
        else if (line === '/help') log(commands)
        else if (line === '/status') status()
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
        if (!exiting) log('! ' + e.message)
      }
    }
  } finally {
    process.off('SIGINT', interrupt)
    process.off('SIGTERM', shutdown)
    for (const session of sessions.values()) session.close()
    rl?.close()
  }
}
