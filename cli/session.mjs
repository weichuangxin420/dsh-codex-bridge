import { connect, localWorkspaceCwd } from './transport.mjs'
import { isReadOnlyLocalTool, openWorkspace } from './workspace.mjs'
import { buildWorkspaceContext } from './context.mjs'
import { mcpInstructions, startMcpServer } from './mcp.mjs'
import { openReverseTunnel } from './tunnel.mjs'
import { acpToolLabel, acpToolOutput, codexToolLabel, codexToolOutput } from './presentation.mjs'
import { beginTurn, finishTurn, undoTurn } from './changes.mjs'
import {
  codexReviewTarget, formatReview, localReviewMaterial, normalizeReview, reviewPrompt,
} from './review.mjs'
import { bindingFor, findSessionRecord, recordSession, sameBinding } from './sessions.mjs'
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

function remoteCwdFor(target) {
  if (target.cwd) return target.cwd
  if (target.agent === 'dsh' && target.local) return localWorkspaceCwd(target.local)
  return '/tmp'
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

async function applyAcpModel(peer, sessionId, state, model) {
  const picker = state?.configOptions?.find(option => option.category === 'model' || option.id === 'model')
  if (picker) {
    const list = picker.options.flatMap(option => option.options ?? [option])
    const matches = list.filter(option => option.value === model || option.name === model)
    if (matches.length !== 1) throw new Error('请指定唯一模型 ' + list.map(option => option.value).join(', '))
    const updated = await peer.request('session/set_config_option', {
      sessionId, configId: picker.id, value: matches[0].value,
    })
    return Array.isArray(updated?.configOptions) ? updated : state
  }
  if (state?.models?.availableModels?.some(entry => entry.modelId === model)) {
    await peer.request('session/set_model', { sessionId, modelId: model })
    return state
  }
  throw new Error('此 ACP 会话未提供指定模型，请检查模型 ID 或使用默认配置')
}

async function openAcp(peer, target, info, mcpServers = []) {
  if (info.protocolVersion !== 1) throw new Error('需要 ACP v1')
  const { agentCapabilities: caps = {} } = info
  // A cloud engine bound to a local workspace still needs a valid remote cwd
  // for the ACP session. DSH gets a stable per-local-workspace placeholder that
  // its launch command creates; other ACP engines use /tmp. Built-in remote
  // tools are not the project workspace; MCP instructions direct project work locally.
  const params = { cwd: remoteCwdFor(target), mcpServers }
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
    state = await applyAcpModel(peer, sessionId, state, target.model)
  }
  return { id: sessionId, model: modelFromConfig(state) ?? target.model ?? null, state }
}

async function openCodex(peer, t, localWorkspace, workspaceContext = '') {
  peer.notify('initialized', {})
  const params = { cwd: t.cwd, model: t.model }
  if (localWorkspace) {
    params.approvalPolicy = 'never'
    params.sandbox = 'read-only'
    const instructions = 'The project is on the user’s local computer. Only use mac_list, mac_read, mac_edit, mac_exec, mac_job_status and mac_job_cancel for project work. Never operate on the SSH host project. Use relative paths. Operations are auto-approved. Commands run until completion by default; a foreground command may return a background job ID after its wait window, so poll mac_job_status until it finishes or cancel it with mac_job_cancel.'
    params.developerInstructions = workspaceContext ? instructions + '\n\n' + workspaceContext : instructions
    if (!t.resume) params.dynamicTools = localWorkspace.tools.map(tool => ({ type: 'function', ...tool }))
  }
  if (t.resume) params.threadId = t.resume
  const state = await peer.request(t.resume ? 'thread/resume' : 'thread/start', params)
  if (!state.thread?.id) throw new Error('Codex 未返回线程 ID')
  const model = typeof state.model === 'string' && state.model ? state.model : t.model ?? null
  return { id: state.thread.id, model }
}

async function requestWithTimeout(peer, method, params, timeoutMs = 10_000) {
  let timer
  try {
    return await Promise.race([
      peer.request(method, params, 0),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(method + ' 超时')), timeoutMs)
        timer.unref?.()
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/** List resumable sessions for one target without creating a new session. */
export async function listSessionsForTarget(target, signal, dial = connect) {
  signal?.throwIfAborted()
  const codex = target.agent === 'codex'
  const peer = dial(target, { notify() {}, request() {}, close() {} })
  const abort = () => peer.close(signal.reason ?? new Error('已取消'))
  signal?.addEventListener('abort', abort, { once: true })
  try {
    const info = await initialize(peer, codex)
    if (!codex && info.protocolVersion !== 1) throw new Error('需要 ACP v1')
    if (codex) {
      const response = await requestWithTimeout(peer, 'thread/list', {
        limit: 50, sortKey: 'updated_at', sortDirection: 'desc',
        ...(target.cwd ? { cwd: target.cwd } : {}),
      })
      const sessions = []
      for (const thread of Array.isArray(response?.data) ? response.data : []) {
        if (!thread || typeof thread.id !== 'string' || !thread.id) continue
        sessions.push({
          id: thread.id,
          title: typeof thread.name === 'string' && thread.name
            ? thread.name
            : typeof thread.preview === 'string' ? thread.preview : '',
          model: typeof thread.model === 'string' ? thread.model : null,
          cwd: typeof thread.cwd === 'string' ? thread.cwd : null,
          updatedAt: Number.isFinite(thread.updatedAt) ? thread.updatedAt : null,
        })
        if (sessions.length >= 50) break
      }
      return sessions
    }
    const response = await requestWithTimeout(peer, 'session/list', { cwd: remoteCwdFor(target) })
    const sessions = []
    for (const session of Array.isArray(response?.sessions) ? response.sessions : []) {
      if (!session || typeof session.sessionId !== 'string' || !session.sessionId) continue
      sessions.push({
        id: session.sessionId,
        title: typeof session.title === 'string' ? session.title : '',
        model: null,
        cwd: typeof session.cwd === 'string' ? session.cwd : null,
        updatedAt: null,
      })
      if (sessions.length >= 50) break
    }
    return sessions
  } finally {
    signal?.removeEventListener('abort', abort)
    peer.close()
  }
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
export async function openSession(target, ui, signal, dial = connect, openTunnel = openReverseTunnel) {
  signal?.throwIfAborted()
  const binding = bindingFor(target)
  if (target.resume) {
    const record = await findSessionRecord(target.resume, { agent: target.agent, host: target.host ?? null })
    if (record && !sameBinding(record, binding)) {
      throw new Error('会话 ' + target.resume + ' 属于另一个项目（' + record.project + '），不能在 '
        + binding.project + ' 恢复；请切换到原项目或新建会话')
    }
  }
  const codex = target.agent === 'codex'
  const localWorkspace = target.local ? await openWorkspace(target.local) : null
  const operationLog = []
  let pendingBaseline = null
  if (localWorkspace?.call) {
    const call = localWorkspace.call
    localWorkspace.call = async (name, args, approve, approvalSignal) => {
      if (pendingBaseline) await pendingBaseline
      const value = await call(name, args, approve, approvalSignal)
      if (name === 'mac_exec') {
        try {
          const result = JSON.parse(value)
          if (result && typeof result === 'object') {
            operationLog.push({
              command: typeof args?.command === 'string' ? args.command : '',
              path: typeof args?.path === 'string' ? args.path : '.',
              exitCode: Number.isInteger(result.exitCode) ? result.exitCode : null,
              timedOut: result.timedOut === true,
              running: result.status === 'running' || (result.id !== undefined && !Number.isInteger(result.exitCode)),
              stdout: typeof result.stdout === 'string' ? result.stdout : '',
              stderr: typeof result.stderr === 'string' ? result.stderr : '',
            })
          }
        } catch {}
      }
      return value
    }
  }
  const workspaceContext = localWorkspace
    ? await buildWorkspaceContext({ root: localWorkspace.root, target, tools: localWorkspace.tools, signal })
    : ''
  signal?.throwIfAborted()
  const status = { model: null, usage: null, rateLimits: null, account: null }
  let id, turn, canResume, acpState
  let codexModel = target.model ?? null
  let peer
  let mcpServer, tunnel
  let mcpServers = []
  let mcpPrefix
  let closedJobs = []
  let lastTurn = null

  function closeSidecars() {
    if (localWorkspace?.listJobs) {
      try {
        const running = localWorkspace.listJobs()
          .filter(job => job.status === 'running').map(job => job.id)
        if (running.length) closedJobs = [...new Set([...closedJobs, ...running])]
      } catch {}
    }
    if (tunnel) {
      const closing = tunnel.close()
      closing?.catch?.(() => {})
      tunnel = undefined
    }
    if (mcpServer) {
      const closing = mcpServer.close()
      closing?.catch?.(() => {})
      mcpServer = undefined
    }
    if (localWorkspace?.close) {
      const closing = localWorkspace.close()
      closing?.catch?.(() => {})
    }
    mcpServers = []
    mcpPrefix = undefined
  }

  try {
    if (!codex && localWorkspace) {
      mcpServer = await startMcpServer({
        workspace: localWorkspace,
        approve: (preview, approvalSignal) => ui.approve(preview, approvalSignal),
        activeSignal: () => turn?.signal,
        instructions: mcpInstructions(workspaceContext),
        readOnly: () => turn?.reviewOnly === true,
      })
      let url = mcpServer.url
      if (target.host) {
        tunnel = await openTunnel({ host: target.host, localPort: mcpServer.port, signal })
        url = `http://127.0.0.1:${tunnel.remotePort}/mcp`
      }
      mcpServers = [{
        name: 'local',
        type: 'http',
        url,
        headers: [{ name: 'Authorization', value: 'Bearer ' + mcpServer.token }],
      }]
      // DSH asks the ACP client for permission before invoking an MCP tool. The
      // local MCP server already asks for each operation, so do not prompt twice.
      mcpPrefix = 'mcp__local__'
    }
    peer = dial(target, {
      notify,
      request,
      close(error) {
        turn?.done.reject(error)
        closeSidecars()
      },
    })
    if (tunnel) {
      const currentTunnel = tunnel
      currentTunnel.closed?.then(() => {
        if (tunnel === currentTunnel && !peer.closed) peer.close(new Error('本地工作区隧道已断开'))
      }, () => {})
    }
  } catch (error) {
    closeSidecars()
    throw error
  }
  if (signal?.aborted) {
    peer.close()
    closeSidecars()
    throw signal.reason ?? new Error('已取消')
  }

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
      if (u.sessionUpdate === 'agent_thought_chunk' && u.content?.type === 'text') ui.thought?.(u.content.text)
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
    } else if (codex && method === 'item/reasoning/summaryTextDelta') {
      if (typeof p.delta === 'string') ui.thought?.(p.delta)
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
      const localMcp = Boolean(mcpPrefix) && typeof details.title === 'string'
        && details.title.startsWith(mcpPrefix)
      const canAllow = active && p.options?.some(o => o.kind === 'allow_once')
        && (details.title || details.rawInput)
      const allow = canAllow
        && (localMcp || await ui.approve(JSON.stringify(details, null, 2), turn.signal))
      return acpDecision(p.options, allow && pending === turn && current(p))
    }
    if (!codex) return
    if (approvalTypes.includes(method)) {
      const item = active && turn.items.get(p.itemId)
      const details = method === approvalTypes[0]
        ? { ...p, cwd: p.cwd ?? item?.cwd, command: p.command ?? item?.command }
        : { changes: item?.changes, grantRoot: p.grantRoot, reason: p.reason }
      const allow = active && !localWorkspace && (details.command || details.changes?.length) &&
        await ui.approve(JSON.stringify(details, null, 2), turn.signal)
      return { decision: allow && pending === turn && current(p) ? 'accept' : 'decline' }
    }
    if (method === 'item/tool/call') {
      try {
        if (!active || !localWorkspace) throw new Error('No active local workspace')
        if (turn.reviewOnly && !isReadOnlyLocalTool(p.tool)) {
          throw new Error('Review is read-only; modifying local tools are disabled')
        }
        const { signal } = turn
        const value = await localWorkspace.call(p.tool, p.arguments, preview =>
          ui.approve(localWorkspace.root + '\n' + preview, signal), signal)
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
    closeSidecars()
  }

  signal?.addEventListener('abort', stop, { once: true })
  try {
    const initialized = await initialize(peer, codex)
    canResume = Boolean(codex || initialized.agentCapabilities?.loadSession
      || initialized.agentCapabilities?.sessionCapabilities?.resume)
    const opened = codex ? await openCodex(peer, target, localWorkspace, workspaceContext)
      : await openAcp(peer, target, initialized, mcpServers)
    id = opened.id
    acpState = opened.state
    status.model = opened.model
    if (codex) void refreshCodexMeta()
  } catch (e) {
    peer.close()
    closeSidecars()
    throw e
  } finally {
    signal?.removeEventListener('abort', stop)
  }

  async function runCodexTurn(method, params, signal = new AbortController().signal, options = {}) {
    if (turn) throw new Error('上一轮仍在进行中')
    signal.throwIfAborted()
    const controller = new AbortController()
    const done = Promise.withResolvers()
    const thisTurn = {
      signal: controller.signal, done, items: new Map(), streamed: new Set(), early: [],
      reviewOnly: options.reviewOnly === true,
    }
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

  async function runAcpTurn(prompt, signal = new AbortController().signal, options = {}) {
    if (turn) throw new Error('上一轮仍在进行中')
    signal.throwIfAborted()
    const controller = new AbortController()
    const done = Promise.withResolvers()
    const thisTurn = {
      signal: controller.signal, done, items: new Map(), streamed: new Set(),
      reviewOnly: options.reviewOnly === true,
    }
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
    signal?.throwIfAborted()
    const recording = recordSession({ target, id }).catch(() => {})
    let baselinePromise = null
    let operationStart = operationLog.length
    let turnSummary = null
    try {
      if (localWorkspace) {
        baselinePromise = beginTurn(localWorkspace.root, { signal }).catch(() => null)
        pendingBaseline = baselinePromise
      }
      if (codex) {
        await runCodexTurn('turn/start', {
          threadId: id, input: [text(prompt)], ...(codexModel ? { model: codexModel } : {}),
        }, signal)
      } else await runAcpTurn(prompt, signal)
    } finally {
      await recording
      const baseline = baselinePromise ? await baselinePromise : null
      if (pendingBaseline === baselinePromise) pendingBaseline = null
      if (baseline && !signal?.aborted) {
        try {
          const result = await finishTurn(baseline, {
            executions: operationLog.slice(operationStart), signal,
          })
          lastTurn = result
          turnSummary = result.summary
        } catch {}
      }
    }
    return { turnSummary }
  }

  async function setModel(model, signal) {
    signal?.throwIfAborted()
    if (turn) throw new Error('当前回合仍在进行，结束后再切换模型')
    if (peer.closed) throw new Error('会话已关闭')
    if (typeof model !== 'string' || !model.trim()) throw new Error('需要指定模型 ID')
    const next = model.trim()
    if (codex) {
      codexModel = next
      status.model = next
    } else {
      if (!acpState) throw new Error('ACP 会话尚未就绪')
      acpState = await applyAcpModel(peer, id, acpState, next)
      status.model = modelFromConfig(acpState) ?? next
    }
    return status.model
  }

  async function steer(message, signal) {
    signal?.throwIfAborted?.()
    if (!codex) {
      const error = new Error('当前引擎不支持回合内引导')
      error.code = 'steer_unsupported'
      throw error
    }
    const thisTurn = turn
    if (!thisTurn) {
      const error = new Error('当前没有运行中的 Codex 回合')
      error.code = 'no_turn'
      throw error
    }
    if (!thisTurn.id) {
      try {
        await thisTurn.started
      } catch {
        const error = new Error('Codex 回合尚未就绪')
        error.code = 'no_turn'
        throw error
      }
    }
    if (turn !== thisTurn || !thisTurn.id) {
      const error = new Error('Codex 回合已经结束')
      error.code = 'no_turn'
      throw error
    }
    try {
      await peer.request('turn/steer', {
        threadId: id,
        expectedTurnId: thisTurn.id,
        input: [{ type: 'text', text: message, text_elements: [] }],
      }, 30_000)
      return { steered: true }
    } catch (error) {
      if (peer.closed) {
        const ambiguous = new Error('引导回执不确定：连接已关闭')
        ambiguous.code = 'steer_ambiguous'
        throw ambiguous
      }
      const messageText = String(error?.message ?? '')
      if (error?.rpcCode === -32601
        || /does not support|not supported|unsupported|method not found|unknown method|no such method/iu.test(messageText)) {
        const unsupported = new Error('当前 Codex 版本不支持回合内引导')
        unsupported.code = 'steer_unsupported'
        throw unsupported
      }
      if (/no active turn|not running|turn.*(?:not found|completed|inactive)|no such turn/iu.test(messageText)) {
        const ended = new Error('Codex 回合已不再接受引导')
        ended.code = 'no_turn'
        throw ended
      }
      if (typeof error?.rpcCode === 'number') {
        const rejected = new Error('引导被拒绝：' + (messageText || '未知原因'))
        rejected.code = 'steer_rejected'
        throw rejected
      }
      const ambiguous = new Error('引导回执不确定：' + (messageText || '连接异常'))
      ambiguous.code = 'steer_ambiguous'
      throw ambiguous
    }
  }

  async function review(options, signal = new AbortController().signal) {
    const selected = normalizeReview(options)
    const recording = recordSession({ target, id }).catch(() => {})
    try {
      const material = localWorkspace
        ? await localReviewMaterial(localWorkspace.root, selected, { signal })
        : null
      if (material) {
        ui.reviewSummary?.(material.hasContent
          ? material.summaryText
          : '没有可审查内容；' + material.summaryText)
        if (!material.hasContent) return
      }
      if (!codex) {
        await runAcpTurn(material ? material.instructions : reviewPrompt(selected), signal, { reviewOnly: true })
        return
      }
      let reviewTargetOptions = codexReviewTarget(selected)
      if (material) reviewTargetOptions = { type: 'custom', instructions: material.instructions }
      const completed = await runCodexTurn(
        'review/start', { threadId: id, target: reviewTargetOptions }, signal, { reviewOnly: true },
      )
      if (completed.review !== undefined) {
        const report = formatReview(completed.review)
        if (report) ui.delta(report + (report.endsWith('\n') ? '' : '\n'))
      }
    } finally {
      await recording
    }
  }

  function diffLastTurn() {
    return lastTurn?.summary ?? null
  }

  async function undoLastTurn() {
    if (turn) throw new Error('当前回合仍在运行，结束后再撤销')
    if (!lastTurn) throw new Error('没有可撤销的本地回合')
    const result = await undoTurn(lastTurn.undo)
    lastTurn = null
    return result
  }

  return {
    id, canResume,
    context: workspaceContext,
    jobs: () => localWorkspace?.listJobs?.() ?? null,
    jobLog: id => localWorkspace?.jobLog?.(id) ?? null,
    cancelJob: async id => {
      if (!localWorkspace?.cancelJob) throw new Error('当前目标不支持停止本地后台任务')
      return JSON.parse(await localWorkspace.cancelJob(id))
    },
    get closedJobs() { return closedJobs },
    get info() { return status },
    get closed() { return peer.closed },
    close: () => {
      peer.close()
      closeSidecars()
    },
    ask, review, setModel, steer, diff: diffLastTurn, undo: undoLastTurn,
  }
}
