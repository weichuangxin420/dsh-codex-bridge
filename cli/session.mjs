import { connect } from './transport.mjs'
import { openWorkspace } from './workspace.mjs'
import { acpToolLabel, acpToolOutput, codexToolLabel, codexToolOutput } from './presentation.mjs'
import {
  codexReviewTarget, formatReview, localReviewInstructions, normalizeReview, reviewPrompt,
} from './review.mjs'
import { normalizeAccount, normalizeAcpUsageToStandard, normalizeRateLimits, normalizeUsage } from './status.mjs'
import pkg from './package.json' with { type: 'json' }

const client = { name: 'vps_codex', version: pkg.version }
const text = value => ({ type: 'text', text: value })

function initialize(peer, codex) {
  return peer.request('initialize', codex
    ? { clientInfo: client, capabilities: { experimentalApi: true } }
    : { clientInfo: client, protocolVersion: 1, clientCapabilities: {} })
}

function modelFromConfig(state) {
  const picker = state?.configOptions?.find(option => option.category === 'model' || option.id === 'model')
  if (!picker) return null
  const value = picker.currentValue ?? picker.currentOptionId
  if (value === undefined || value === null || value === '') return null
  const choices = Array.isArray(picker.options)
    ? picker.options.flatMap(option => option.options ?? [option])
    : []
  const match = choices.find(option => option.value === value)
  if (typeof match?.name === 'string' && match.name) return match.name
  try {
    const parsed = JSON.parse(String(value))
    if (Array.isArray(parsed) && parsed.length === 2 && typeof parsed[1] === 'string') return parsed[1]
  } catch {}
  return typeof value === 'string' ? value : null
}

export async function probe(target, dial = connect) {
  const peer = dial(target, { close() {}, notify() {}, request() {} })
  try {
    const codex = target.agent === 'codex'
    const info = await initialize(peer, codex)
    if (codex) return info.userAgent || 'Codex App Server'
    if (info.protocolVersion !== 1) throw new Error('需要 ACP v1')
    return (info.agentInfo?.name ?? target.agent) + ' · ACP v1'
  } finally {
    peer.close()
  }
}

async function openAcp(peer, target, info) {
  if (info.protocolVersion !== 1) throw new Error('需要 ACP v1')
  const { agentCapabilities: caps = {} } = info
  const params = { cwd: target.cwd, mcpServers: [] }
  let method = 'session/new'
  if (target.resume) {
    if (caps.sessionCapabilities?.resume) method = 'session/resume'
    else if (caps.loadSession) method = 'session/load'
    else throw new Error('当前 ACP 服务不支持恢复会话')
    params.sessionId = target.resume
  }
  let state = await peer.request(method, params)
  const sessionId = target.resume || state.sessionId
  if (!sessionId) throw new Error('ACP 未返回会话 ID')
  if (target.model) {
    const picker = state.configOptions?.find(o => o.category === 'model' || o.id === 'model')
    if (picker) {
      const list = picker.options.flatMap(o => o.options ?? [o])
      const matches = list.filter(o => o.value === target.model || o.name === target.model)
      if (matches.length !== 1) throw new Error('请指定唯一模型 ' + list.map(o => o.value).join(', '))
      const updated = await peer.request('session/set_config_option', { sessionId, configId: picker.id, value: matches[0].value })
      if (Array.isArray(updated?.configOptions)) state = updated
    } else if (state.models?.availableModels?.some(m => m.modelId === target.model)) {
      await peer.request('session/set_model', { sessionId, modelId: target.model })
    } else {
      throw new Error('此 ACP 会话未提供指定模型，请检查模型 ID 或使用默认配置')
    }
  }
  return { id: sessionId, model: modelFromConfig(state) ?? target.model ?? null }
}

async function openCodex(peer, t, mac) {
  peer.notify('initialized', {})
  const params = { cwd: t.cwd, model: t.model }
  if (mac) {
    params.approvalPolicy = 'never'
    params.sandbox = 'read-only'
    params.developerInstructions = 'The project is on the user’s Mac. Only use mac_list, mac_read, mac_edit and mac_exec for project work. Never operate on the SSH host project. Use relative paths. mac_exec runs commands on the Mac after the user approves the exact command.'
    if (!t.resume) params.dynamicTools = mac.tools.map(tool => ({ type: 'function', ...tool }))
  }
  if (t.resume) params.threadId = t.resume
  const state = await peer.request(t.resume ? 'thread/resume' : 'thread/start', params)
  if (!state.thread?.id) throw new Error('Codex 未返回线程 ID')
  const model = typeof state.model === 'string' && state.model ? state.model : t.model ?? null
  return { id: state.thread.id, model }
}

function acpDecision(options, allow) {
  const option = options?.find(o => o.kind === (allow ? 'allow_once' : 'reject_once'))
  return { outcome: option
    ? { outcome: 'selected', optionId: option.optionId }
    : { outcome: 'cancelled' } }
}

const approvalTypes = ['item/commandExecution/requestApproval', 'item/fileChange/requestApproval']

// A session keeps the agent process alive between prompts. No transcript is
// re-sent to another agent, including when switching targets in the terminal.
export async function openSession(target, ui, signal, dial = connect) {
  const codex = target.agent === 'codex'
  const mac = target.mac && await openWorkspace(target.mac)
  signal?.throwIfAborted()
  const status = { model: null, usage: null, rateLimits: null, account: null }
  let id, turn, canResume
  const peer = dial(target, { notify, request, close(error) { turn?.done.reject(error) } })

  // Account metadata is optional. Older Codex servers return a JSON-RPC error,
  // and a slow metadata read must not delay or close the conversation.
  async function optionalRequest(method, params) {
    if (peer.closed) return undefined
    let timer
    const timeout = new Promise(resolve => {
      timer = setTimeout(() => resolve(undefined), 8000)
      timer.unref?.()
    })
    try {
      return await Promise.race([peer.request(method, params, 0), timeout])
    } catch {
      return undefined
    } finally {
      clearTimeout(timer)
    }
  }

  let refreshing
  function refreshCodexMeta() {
    if (!codex || !id || peer.closed) return
    if (refreshing) return refreshing
    refreshing = (async () => {
      const [limits, account] = await Promise.all([
        optionalRequest('account/rateLimits/read', {}),
        optionalRequest('account/read', {}),
      ])
      if (limits !== undefined) status.rateLimits = normalizeRateLimits(limits)
      if (account !== undefined) status.account = normalizeAccount(account)
    })().finally(() => { refreshing = undefined })
    return refreshing
  }

  function current(p) {
    if (!turn || turn.signal.aborted) return false
    if (!codex) return p.sessionId === id
    return p.threadId === id && turn.id && (p.turnId ?? p.turn?.id) === turn.id
  }

  function notify(method, p) {
    if (!codex && method === 'session/update' && p.sessionId === id) {
      const u = p.update
      if (u?.sessionUpdate === 'usage_update') {
        const usage = normalizeAcpUsageToStandard(u)
        if (usage) status.usage = usage
      } else if (u?.sessionUpdate === 'config_option_update' && Array.isArray(u.configOptions)) {
        const model = modelFromConfig({ configOptions: u.configOptions })
        if (model) status.model = model
      }
    } else if (codex && method === 'thread/tokenUsage/updated' && p.threadId === id) {
      const usage = normalizeUsage(p.tokenUsage)
      if (usage) status.usage = usage
      return
    } else if (codex && method === 'thread/settings/updated' && p.threadId === id) {
      if (typeof p.threadSettings?.model === 'string' && p.threadSettings.model) status.model = p.threadSettings.model
      return
    } else if (codex && method === 'account/rateLimits/updated') {
      void refreshCodexMeta()
      return
    }
    // stdout can carry turn/start's reply and the first deltas in one chunk.
    if (codex && turn && !turn.id && p.threadId === id) {
      turn.early.push([method, p])
      return
    }
    if (!current(p)) return
    if (!codex && method === 'session/update') {
      const u = p.update
      if (u.sessionUpdate === 'agent_message_chunk' && u.content?.type === 'text') ui.delta(u.content.text)
      if (u.sessionUpdate === 'tool_call') {
        turn.items.set(u.toolCallId, { ...turn.items.get(u.toolCallId), ...u })
        const label = acpToolLabel(u)
        if (label) ui.tool(label)
      } else if (u.sessionUpdate === 'tool_call_update') {
        const previous = turn.items.get(u.toolCallId)
        const merged = { ...previous, ...u }
        turn.items.set(u.toolCallId, merged)
        if (!previous) {
          const label = acpToolLabel(merged)
          if (label) ui.tool(label)
        }
        const output = acpToolOutput(merged)
        if (output) ui.toolOutput?.(output.label, output.output, output.status)
      }
    } else if (codex && method === 'item/agentMessage/delta') {
      turn.streamed.add(p.itemId)
      ui.delta(p.delta)
    } else if (codex && method === 'item/started') {
      if (p.item.type === 'enteredReviewMode' || p.item.type === 'exitedReviewMode') {
        if (p.item.type === 'exitedReviewMode') turn.review = p.item.review
        return
      }
      turn.items.set(p.item.id, p.item)
      const label = codexToolLabel(p.item)
      if (label) ui.tool(label)
    } else if (codex && method === 'item/completed') {
      if (p.item.type === 'enteredReviewMode') return
      if (p.item.type === 'exitedReviewMode') {
        turn.review = p.item.review
        return
      }
      const output = codexToolOutput(p.item)
      if (output) ui.toolOutput?.(output.label, output.output, output.status)
      if (p.item.type === 'agentMessage' && !turn.streamed.has(p.item.id)) ui.delta(p.item.text)
    } else if (codex && method === 'turn/completed') {
      if (p.turn.status === 'completed') turn.done.resolve()
      else turn.done.reject(new Error(p.turn.error?.message || 'Codex ' + p.turn.status))
    }
  }

  async function request(method, p) {
    const pending = turn
    if (codex && pending && !pending.id) await pending.started
    const active = pending === turn && current(p)
    if (!codex && method === 'session/request_permission') {
      const call = p.toolCall
      const saved = active && turn.items.get(call.toolCallId)
      const details = { ...saved, ...call }
      const allow = active && p.options?.some(o => o.kind === 'allow_once') &&
        (details.title || details.rawInput) && await ui.approve(JSON.stringify(details, null, 2), turn.signal)
      return acpDecision(p.options, allow && pending === turn && current(p))
    }
    if (!codex) return
    if (approvalTypes.includes(method)) {
      const item = active && turn.items.get(p.itemId)
      const details = method === approvalTypes[0]
        ? { ...p, cwd: p.cwd ?? item?.cwd, command: p.command ?? item?.command }
        : { changes: item?.changes, grantRoot: p.grantRoot, reason: p.reason }
      const allow = active && !mac && (details.command || details.changes?.length) &&
        await ui.approve(JSON.stringify(details, null, 2), turn.signal)
      return { decision: allow && pending === turn && current(p) ? 'accept' : 'decline' }
    }
    if (method === 'item/tool/call') {
      try {
        if (!active || !mac) throw new Error('No active Mac workspace')
        const { signal } = turn
        const value = await mac.call(p.tool, p.arguments, preview =>
          ui.approve(mac.root + '\n' + preview, signal), signal)
        return { success: true, contentItems: [{ type: 'inputText', text: value }] }
      } catch (e) {
        return { success: false, contentItems: [{ type: 'inputText', text: e.message }] }
      }
    }
  }

  function stop() {
    const error = new Error('已取消')
    if (turn) {
      if (codex && turn.id) peer.request('turn/interrupt', { threadId: id, turnId: turn.id }).catch(() => {})
      if (!codex) peer.notify('session/cancel', { sessionId: id })
    }
    peer.close(error)
  }

  signal?.addEventListener('abort', stop, { once: true })
  try {
    const initialized = await initialize(peer, codex)
    canResume = Boolean(codex || initialized.agentCapabilities?.loadSession
      || initialized.agentCapabilities?.sessionCapabilities?.resume)
    const opened = codex ? await openCodex(peer, target, mac) : await openAcp(peer, target, initialized)
    id = opened.id
    status.model = opened.model
    if (codex) void refreshCodexMeta()
  } catch (e) {
    peer.close()
    throw e
  } finally {
    signal?.removeEventListener('abort', stop)
  }

  async function runCodexTurn(method, params, signal = new AbortController().signal) {
    if (turn) throw new Error('上一轮仍在进行中')
    signal.throwIfAborted()
    const controller = new AbortController()
    const done = Promise.withResolvers()
    const thisTurn = { signal: controller.signal, done, items: new Map(), streamed: new Set(), early: [] }
    turn = thisTurn
    signal.addEventListener('abort', stop, { once: true })
    try {
      thisTurn.started = peer.request(method, params).then(result => {
        if (turn !== thisTurn) return
        if (!result?.turn?.id) throw new Error('Codex 未返回回合 ID')
        thisTurn.id = result.turn.id
        for (const event of thisTurn.early) notify(...event)
        thisTurn.early = []
      })
      await Promise.all([thisTurn.started, done.promise])
    } finally {
      controller.abort()
      signal.removeEventListener('abort', stop)
      if (turn === thisTurn) turn = undefined
    }
    return thisTurn
  }

  async function runAcpTurn(prompt, signal = new AbortController().signal) {
    if (turn) throw new Error('上一轮仍在进行中')
    signal.throwIfAborted()
    const controller = new AbortController()
    const done = Promise.withResolvers()
    const thisTurn = { signal: controller.signal, done, items: new Map(), streamed: new Set() }
    turn = thisTurn
    signal.addEventListener('abort', stop, { once: true })
    try {
      const result = await Promise.race([
        peer.request('session/prompt', { sessionId: id, prompt: [text(prompt)] }, 0), done.promise,
      ])
      if (result.stopReason !== 'end_turn') throw new Error('ACP ' + result.stopReason)
    } finally {
      controller.abort()
      signal.removeEventListener('abort', stop)
      if (turn === thisTurn) turn = undefined
    }
    return thisTurn
  }

  async function ask(prompt, signal) {
    if (codex) await runCodexTurn('turn/start', { threadId: id, input: [text(prompt)] }, signal)
    else await runAcpTurn(prompt, signal)
  }

  async function review(options, signal = new AbortController().signal) {
    const selected = normalizeReview(options)
    if (!codex) {
      await runAcpTurn(reviewPrompt(selected), signal)
      return
    }
    let reviewTargetOptions = codexReviewTarget(selected)
    if (mac) {
      const instructions = await localReviewInstructions(mac.root, selected, { signal })
      reviewTargetOptions = { type: 'custom', instructions }
    }
    const completed = await runCodexTurn('review/start', { threadId: id, target: reviewTargetOptions }, signal)
    if (completed.review !== undefined) {
      const report = formatReview(completed.review)
      if (report) ui.delta(report + (report.endsWith('\n') ? '' : '\n'))
    }
  }

  return {
    id, canResume,
    get info() { return status },
    get closed() { return peer.closed },
    close: () => peer.close(),
    ask, review,
  }
}
