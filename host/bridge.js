import { randomUUID } from 'node:crypto';
import { BridgeError, describe, isRecord } from './errors.js';
import { resolveWorkspace, toolDefinitions } from './local-tools.js';
import { sshArguments } from './rpc.js';
import { MAX_CONNECTIONS } from './store.js';

const MAX_ITEMS = 120;
const MAX_SAVED_CALLS = 96;
const MAX_CALLS_PER_TURN = 32;
const MAX_MESSAGE = 36_000;
const MAX_LIVE_OUTPUT = 12 * 1024;
const MAX_HISTORY_ITEMS = 80;
const MAX_THREADS = 30;
const MAX_PLAN_STEPS = 24;
const MAX_REASONING = 24_000;
const MAX_THREAD_NAME = 200;
const APPROVAL_MS = 120_000;
const DESKTOP_OS = { win32: 'Windows', darwin: 'macOS', linux: 'Linux' }[process.platform] ?? process.platform;
const SERVER_INSTRUCTIONS = [
  'You are connected to a DeepSeek Harness desktop workspace.',
  'Use local_list_files, local_read_file, local_git_status, local_run_tests, and local_run_command for this project.',
  'The desktop chooses the workspace and executes these tools. Use relative paths in tool arguments.',
  'The desktop operating system is ' + DESKTOP_OS + '. Use command syntax suited to its configured shell.',
  'The desktop user approves each command and its working directory before execution.',
  'A rejected command requires a new explicit user request before asking to run it again.',
].join(' ');
const NATIVE_INSTRUCTIONS = [
  'Your selected Codex execution environment is the project on the user’s DeepSeek Harness desktop.',
  'Use native exec_command for commands and native apply_patch for edits. The local shell runs non-interactively.',
  'The desktop operating system is ' + DESKTOP_OS + '. Use its shell syntax.',
  'The desktop user approves commands and file mutations. If an action is rejected, ask the user before retrying or using another tool for it.',
].join(' ');
const NATIVE_PERMISSIONS = { sandbox: 'workspace-write', approvalPolicy: 'never' };

const canceled = () => new BridgeError('canceled', 'The turn was stopped.');
const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 256;

const emptyMeta = () => ({ models: [], account: null, rateLimits: null, usage: null, thread: null, plan: null });

function normalizeModels(data) {
  if (!Array.isArray(data)) return [];
  return data.filter(model => isRecord(model) && validId(model.id))
    .slice(0, 48)
    .map(model => ({
      id: model.id,
      displayName: typeof model.displayName === 'string' ? model.displayName.slice(0, 120) : model.id,
      description: typeof model.description === 'string' ? model.description.slice(0, 400) : '',
      isDefault: model.isDefault === true,
      hidden: model.hidden === true,
      defaultEffort: typeof model.defaultReasoningEffort === 'string' ? model.defaultReasoningEffort.slice(0, 40) : null,
      efforts: Array.isArray(model.supportedReasoningEfforts)
        ? model.supportedReasoningEfforts
          .filter(entry => isRecord(entry) && typeof entry.reasoningEffort === 'string')
          .slice(0, 12)
          .map(entry => ({
            id: entry.reasoningEffort.slice(0, 40),
            description: typeof entry.description === 'string' ? entry.description.slice(0, 200) : '',
          }))
        : [],
    }));
}

function normalizeAccount(response) {
  const account = response?.account;
  if (!isRecord(account) || typeof account.type !== 'string') return null;
  return {
    type: account.type.slice(0, 40),
    email: typeof account.email === 'string' ? account.email.slice(0, 200) : null,
    planType: typeof account.planType === 'string' ? account.planType.slice(0, 40) : null,
    workspaceName: typeof account.workspaceName === 'string' ? account.workspaceName.slice(0, 120) : null,
    requiresOpenaiAuth: response?.requiresOpenaiAuth === true,
  };
}

function normalizeRateWindow(entry) {
  if (!isRecord(entry)) return null;
  return {
    usedPercent: Number.isFinite(entry.usedPercent) ? Math.min(100, Math.max(0, entry.usedPercent)) : null,
    windowDurationMins: Number.isFinite(entry.windowDurationMins) ? entry.windowDurationMins : null,
    resetsAt: Number.isFinite(entry.resetsAt) ? entry.resetsAt : null,
  };
}

function normalizeRateLimits(response) {
  const limits = response?.rateLimits;
  if (!isRecord(limits)) return null;
  return {
    limitId: typeof limits.limitId === 'string' ? limits.limitId.slice(0, 60) : null,
    planType: typeof limits.planType === 'string' ? limits.planType.slice(0, 40) : null,
    primary: normalizeRateWindow(limits.primary),
    secondary: normalizeRateWindow(limits.secondary),
    credits: isRecord(limits.credits) ? {
      hasCredits: limits.credits.hasCredits === true,
      unlimited: limits.credits.unlimited === true,
      balance: typeof limits.credits.balance === 'string' ? limits.credits.balance.slice(0, 40) : null,
    } : null,
  };
}

function normalizeBreakdown(entry) {
  if (!isRecord(entry)) return null;
  const fields = ['inputTokens', 'cachedInputTokens', 'outputTokens', 'reasoningOutputTokens', 'totalTokens'];
  const breakdown = {};
  for (const field of fields) breakdown[field] = Number.isFinite(entry[field]) ? entry[field] : 0;
  return breakdown;
}

function normalizeUsage(tokenUsage) {
  if (!isRecord(tokenUsage)) return null;
  return {
    last: normalizeBreakdown(tokenUsage.last),
    total: normalizeBreakdown(tokenUsage.total),
    contextWindow: Number.isFinite(tokenUsage.modelContextWindow) ? tokenUsage.modelContextWindow : null,
  };
}

function normalizePlan(params) {
  if (!Array.isArray(params.plan)) return null;
  const steps = params.plan
    .filter(entry => isRecord(entry) && typeof entry.step === 'string')
    .slice(0, MAX_PLAN_STEPS)
    .map(entry => ({ step: entry.step.slice(0, 400), status: typeof entry.status === 'string' ? entry.status.slice(0, 40) : 'pending' }));
  if (!steps.length) return null;
  return { steps, explanation: typeof params.explanation === 'string' ? params.explanation.slice(0, 1200) : null };
}

function reasoningText(parts) {
  if (!Array.isArray(parts)) return '';
  return parts
    .map(part => isRecord(part) ? (typeof part.text === 'string' ? part.text : typeof part.content === 'string' ? part.content : '') : '')
    .join('')
    .trim();
}

function historyItem(item) {
  if (!isRecord(item) || !validId(item.id)) return null;
  if (item.type === 'userMessage') {
    const text = Array.isArray(item.content)
      ? item.content.map(part => isRecord(part) && typeof part.text === 'string' ? part.text : '').join('')
      : '';
    return text ? { id: item.id, kind: 'user', text: text.slice(0, MAX_MESSAGE) } : null;
  }
  if (item.type === 'agentMessage' && typeof item.text === 'string' && item.text) {
    return { id: item.id, kind: 'assistant', text: item.text.slice(0, MAX_MESSAGE) };
  }
  if (item.type === 'reasoning') {
    const text = reasoningText(item.content) || reasoningText(item.summary);
    return text ? { id: item.id, kind: 'reasoning', status: 'completed', text: text.slice(0, MAX_REASONING) } : null;
  }
  if (item.type === 'commandExecution') {
    return {
      id: item.id, kind: 'tool', name: 'native_command', status: item.status === 'failed' ? 'failed' : 'completed',
      command: typeof item.command === 'string' ? item.command.slice(0, 4096) : '',
      output: typeof item.aggregatedOutput === 'string' ? item.aggregatedOutput.slice(0, MAX_MESSAGE) : '',
    };
  }
  if (item.type === 'fileChange') {
    return { id: item.id, kind: 'tool', name: 'apply_patch', status: item.status === 'failed' ? 'failed' : 'completed' };
  }
  if (item.type === 'mcpToolCall') {
    return { id: item.id, kind: 'tool', name: ('mcp:' + String(item.server ?? '') + '.' + String(item.tool ?? '')).slice(0, 120), status: 'completed' };
  }
  if (item.type === 'webSearch') {
    return {
      id: item.id, kind: 'tool', name: 'web_search', status: 'completed',
      command: typeof item.query === 'string' ? item.query.slice(0, 2000) : '',
    };
  }
  return null;
}

function historyItems(thread) {
  const items = [];
  const turns = Array.isArray(thread?.turns) ? thread.turns : [];
  for (const turn of turns) {
    if (!isRecord(turn) || !Array.isArray(turn.items)) continue;
    for (const item of turn.items) {
      const mapped = historyItem(item);
      if (mapped) items.push(mapped);
    }
  }
  return items.slice(-MAX_HISTORY_ITEMS);
}

function toolResult(success, value) {
  return { success, contentItems: [{ type: 'inputText', text: JSON.stringify(value) }] };
}

function toolFailure(error) {
  if (error instanceof BridgeError) return toolResult(false, describe(error));
  const code = typeof error?.code === 'string' && /^[A-Z][A-Z0-9_]+$/.test(error.code) ? error.code : 'operation_failed';
  return toolResult(false, { code, detail: 'The desktop operation could not complete.' });
}

export class CodexBridge {
  #listeners = new Set();
  #connection;
  #turn;
  #running = new Map();
  #approvals = new Map();
  #calls;
  #shellTail = Promise.resolve();
  #retiring = new Set();
  #disposed = false;
  #shutdown;

  constructor({ connect, connectNative, prepare, store, saved }) {
    this.openTransport = connect;
    this.openNativeTransport = connectNative;
    this.prepare = prepare;
    this.store = store;
    this.binding = saved.binding;
    this.items = saved.items.slice(-MAX_ITEMS).map(({ liveOutput, change, ...item }) => {
      if (['tool', 'reasoning'].includes(item.kind) && ['approval', 'running', 'queued'].includes(item.status)) {
        return { ...item, status: 'stopped' };
      }
      return item;
    });
    this.#calls = new Map(saved.calls.slice(-MAX_SAVED_CALLS));
    this.settings = Array.isArray(saved.settings?.connections) ? saved.settings.connections.slice(0, MAX_CONNECTIONS) : [];
    this.meta = { ...emptyMeta(), ...(isRecord(saved.meta) ? saved.meta : {}) };
    this.meta.models = normalizeModels(this.meta.models);
    this.meta.thread ??= null;
    this.error = null;
  }

  snapshot() {
    const connection = this.#connection;
    return {
      status: connection ? (connection.ready ? 'connected' : 'connecting') : 'disconnected',
      busy: !!this.#turn,
      binding: this.binding,
      error: this.error,
      items: this.items,
      settings: {
        connections: this.settings,
        current: this.binding ? { alias: this.binding.alias, workspace: this.binding.workspace, native: this.binding.native === true } : null,
      },
      models: this.meta.models,
      account: this.meta.account,
      rateLimits: this.meta.rateLimits,
      usage: this.meta.usage,
      thread: this.meta.thread ?? (this.binding ? { id: this.binding.threadId, name: null, preview: '', model: this.binding.model ?? null } : null),
      plan: this.meta.plan,
    };
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  async connect({ alias, workspace, fresh = false, native = false, model, effort }) {
    if (this.#disposed) throw new BridgeError('unavailable', 'The plugin is stopping.');
    if (this.#connection) throw new BridgeError('already_connected', 'Disconnect before changing the host or workspace.');
    sshArguments('ssh', alias);
    if (typeof fresh !== 'boolean' || typeof native !== 'boolean') throw new BridgeError('invalid_request', 'Connection modes must be boolean.');
    if (model !== undefined && (typeof model !== 'string' || !model.trim() || model.length > 200)) {
      throw new BridgeError('invalid_model', 'Choose a Codex model.');
    }
    if (effort !== undefined && (typeof effort !== 'string' || !effort.trim() || effort.length > 40)) {
      throw new BridgeError('invalid_effort', 'Choose a reasoning effort.');
    }
    if (native && !this.openNativeTransport) throw new BridgeError('native_unavailable', 'Native desktop execution is unavailable.');
    const connection = { controller: new AbortController(), ready: false, nativeActions: new Set() };
    this.#connection = connection;
    this.error = null;
    this.#emit();
    try {
      await Promise.allSettled([...this.#retiring]);
      connection.controller.signal.throwIfAborted();
      const root = await resolveWorkspace(workspace);
      connection.controller.signal.throwIfAborted();
      const previous = this.binding;
      const resume = !fresh && previous?.alias === alias && previous.workspace === root;
      if (resume && (previous.native === true) !== native) {
        throw new BridgeError('native_new_conversation', 'Choose New conversation to change the execution mode.');
      }
      const scope = resume ? previous.scope : randomUUID();
      const callbacks = {
        notification: (method, params) => this.#notification(connection, method, params),
        request: (method, params) => this.#serverRequest(connection, method, params),
        close: error => this.#detach(connection, error),
        approve: (op, signal) => {
          const pending = this.#nativeOperation(connection, op, signal);
          connection.nativeActions.add(pending);
          const done = () => connection.nativeActions.delete(pending);
          void pending.then(done, done);
          return pending;
        },
      };
      connection.opening = native
        ? this.openNativeTransport(alias, root, connection.controller.signal, callbacks).then(transport => {
          connection.nativeTransport = transport;
          return transport.rpc;
        })
        : this.openTransport(alias, root, connection.controller.signal, callbacks);
      const rpc = await connection.opening;
      connection.rpc = rpc;
      connection.controller.signal.throwIfAborted();
      await rpc.request('initialize', {
        clientInfo: { name: 'dsh_codex_bridge', title: 'DSH Codex Bridge', version: '0.4.0' },
        capabilities: { experimentalApi: true },
      });
      rpc.notify('initialized', {});
      if (native) {
        const environmentId = 'dsh-' + scope;
        await connection.nativeTransport.register(environmentId);
        connection.environment = { environmentId, cwd: root };
      }
      const response = resume
        ? await rpc.request('thread/resume', {
          threadId: previous.threadId, excludeTurns: true, ...(native ? NATIVE_PERMISSIONS : {}),
        })
        : await rpc.request('thread/start', native
          ? { developerInstructions: NATIVE_INSTRUCTIONS, environments: [connection.environment],
            ...NATIVE_PERMISSIONS }
          : { developerInstructions: SERVER_INSTRUCTIONS, dynamicTools: toolDefinitions });
      const threadId = response?.thread?.id;
      if (!validId(threadId) || (resume && threadId !== previous.threadId)) {
        throw new BridgeError('invalid_thread', 'Codex returned an unexpected thread ID.');
      }
      connection.controller.signal.throwIfAborted();
      const selectedModel = typeof model === 'string' && model.trim() ? model.trim() : resume ? previous.model : undefined;
      const selectedEffort = typeof effort === 'string' && effort.trim() ? effort.trim() : resume ? previous.effort : undefined;
      const thread = response?.thread;
      const threadName = typeof thread?.name === 'string' && thread.name ? thread.name.slice(0, MAX_THREAD_NAME) : null;
      const binding = {
        ...(resume ? previous : { alias, workspace: root, threadId, scope, commandToolEnabled: !native, ...(native ? { native } : {}) }),
        ...(selectedModel ? { model: selectedModel } : {}),
        ...(selectedEffort ? { effort: selectedEffort } : {}),
      };
      const items = resume ? this.items : [];
      const meta = {
        ...emptyMeta(),
        models: this.meta.models,
        thread: { id: threadId, name: threadName ?? (resume ? this.meta.thread?.name ?? null : null), preview: '', model: selectedModel ?? null },
      };
      const settings = this.#remember(binding);
      connection.saving = this.#persist(binding, items, { settings, meta }).then(() => {
        this.binding = binding;
        this.items = items;
        this.meta = meta;
        this.settings = settings;
        if (connection.controller.signal.aborted) this.#emit();
      });
      await connection.saving;
      connection.controller.signal.throwIfAborted();
      connection.ready = true;
      this.#emit();
    } catch (error) {
      const surfaced = error instanceof BridgeError ? error : new BridgeError('connect_failed', describe(error).detail);
      this.#detach(connection, surfaced);
      throw surfaced;
    }
  }

  async send(text) {
    if (typeof text !== 'string' || !text.trim() || text.length > 12_000) {
      throw new BridgeError('invalid_message', 'Enter a message of 1 to 12,000 characters.');
    }
    const connection = this.#connection;
    if (!connection?.ready) throw new BridgeError('not_connected', 'Connect to Codex first.');
    if (this.#turn) throw new BridgeError('turn_busy', 'Wait for the current turn or stop it first.');
    const turn = { connection, id: null, controller: new AbortController(), count: 0, interruptSent: false };
    this.#turn = turn;
    this.error = null;
    this.#add({ id: randomUUID(), kind: 'user', text: text.trim() });
    try {
      await this.#persist();
      if (this.#connection !== connection) throw canceled();
      turn.controller.signal.throwIfAborted();
      const result = await connection.rpc.request('turn/start', {
        threadId: this.binding.threadId,
        input: [{ type: 'text', text: text.trim(), text_elements: [] }],
        ...(this.binding.model ? { model: this.binding.model } : {}),
        ...(this.binding.effort ? { effort: this.binding.effort } : {}),
        ...(connection.environment ? { environments: [connection.environment] } : {}),
      });
      if (!validId(result?.turn?.id)) throw new BridgeError('invalid_turn', 'Codex did not return a turn ID.');
      if (this.#turn === turn) {
        turn.id ??= result.turn.id;
        if (turn.controller.signal.aborted) await this.#interrupt(turn);
      }
    } catch (error) {
      if (this.#turn === turn) {
        this.#endTurn(turn, { status: turn.controller.signal.aborted ? 'interrupted' : 'failed', error: error.message });
      }
      throw error;
    }
  }

  decide(id, allow) {
    if (!validId(id) || typeof allow !== 'boolean') throw new BridgeError('invalid_request', 'Choose an approval decision.');
    const finish = this.#approvals.get(id);
    if (!finish) throw new BridgeError('approval_expired', 'This tool approval has already been resolved.');
    finish(allow ? 'approved' : 'denied');
  }

  async stop() {
    const turn = this.#turn;
    if (!turn) return;
    turn.controller.abort(canceled());
    await this.#interrupt(turn);
  }

  async disconnect() {
    const connection = this.#connection;
    if (connection) await this.#detach(connection);
    await Promise.allSettled([...this.#retiring]);
  }

  dispose() {
    this.#disposed = true;
    this.#shutdown ??= this.#dispose();
    return this.#shutdown;
  }

  async refreshMeta() {
    const connection = this.#connection;
    if (!connection?.ready) throw new BridgeError('not_connected', 'Connect to Codex first.');
    const rpc = connection.rpc;
    const [models, account, limits] = await Promise.allSettled([
      rpc.request('model/list', { limit: 100 }, 30_000),
      rpc.request('account/read', {}, 30_000),
      rpc.request('account/rateLimits/read', {}, 30_000),
    ]);
    if (this.#connection !== connection) throw new BridgeError('not_connected', 'The connection closed while reading the account.');
    if (models.status === 'fulfilled') this.meta.models = normalizeModels(models.value?.data);
    if (account.status === 'fulfilled') this.meta.account = normalizeAccount(account.value);
    else if (account.reason?.code === 'method_not_found') this.meta.account = null;
    if (limits.status === 'fulfilled') this.meta.rateLimits = normalizeRateLimits(limits.value);
    if (this.binding && this.meta.models.length) {
      const selected = this.meta.models.find(model => model.id === this.binding.model);
      if (!selected) {
        const fallback = this.meta.models.find(model => model.isDefault) ?? this.meta.models[0];
        this.binding = { ...this.binding, model: fallback.id, ...(fallback.defaultEffort ? { effort: fallback.defaultEffort } : {}) };
        this.meta.thread = { ...(this.meta.thread ?? { id: this.binding.threadId }), model: fallback.id };
      } else if (this.binding.effort && selected.efforts.length
        && !selected.efforts.some(entry => entry.id === this.binding.effort)) {
        this.binding = { ...this.binding, effort: selected.defaultEffort ?? selected.efforts[0].id };
      }
    }
    this.#emit();
    await this.#persist().catch(error => this.#storageError(error));
    return this.snapshot();
  }

  setModel({ model, effort } = {}) {
    if (!this.binding) throw new BridgeError('not_connected', 'Connect to Codex first.');
    if (typeof model !== 'string' || !model.trim() || model.length > 200) {
      throw new BridgeError('invalid_model', 'Choose a Codex model.');
    }
    const selected = this.meta.models.find(entry => entry.id === model.trim());
    if (this.meta.models.length && !selected) throw new BridgeError('invalid_model', 'Choose a model from the current Codex catalog.');
    if (effort !== undefined && (typeof effort !== 'string' || !effort.trim() || effort.length > 40)) {
      throw new BridgeError('invalid_effort', 'Choose a reasoning effort.');
    }
    if (selected && typeof effort === 'string' && selected.efforts.length
      && !selected.efforts.some(entry => entry.id === effort)) {
      throw new BridgeError('invalid_effort', 'Choose an effort level this model supports.');
    }
    this.binding = {
      ...this.binding,
      model: model.trim(),
      ...(typeof effort === 'string' && effort.trim() ? { effort: effort.trim() } : {}),
    };
    this.meta.thread = { ...(this.meta.thread ?? { id: this.binding.threadId }), model: this.binding.model };
    this.settings = this.#remember(this.binding);
    this.#emit();
    void this.#persist().catch(error => this.#storageError(error));
    return this.snapshot();
  }

  async listThreads({ limit = 20, search } = {}) {
    const connection = this.#connection;
    if (!connection?.ready) throw new BridgeError('not_connected', 'Connect to Codex first.');
    const count = Number.isInteger(limit) ? Math.min(MAX_THREADS, Math.max(1, limit)) : 20;
    const term = typeof search === 'string' && search.trim() ? search.trim().slice(0, 200) : undefined;
    const response = await connection.rpc.request('thread/list', {
      limit: count,
      sortKey: 'updated_at',
      sortDirection: 'desc',
      ...(term ? { searchTerm: term } : {}),
    }, 30_000);
    const data = Array.isArray(response?.data) ? response.data : [];
    return data
      .filter(thread => isRecord(thread) && validId(thread.id))
      .slice(0, count)
      .map(thread => ({
        id: thread.id,
        name: typeof thread.name === 'string' && thread.name ? thread.name.slice(0, MAX_THREAD_NAME) : null,
        preview: typeof thread.preview === 'string' ? thread.preview.slice(0, 240) : '',
        model: typeof thread.model === 'string' ? thread.model.slice(0, 200) : null,
        updatedAt: Number.isFinite(thread.updatedAt) ? thread.updatedAt : null,
        createdAt: Number.isFinite(thread.createdAt) ? thread.createdAt : null,
        cwd: typeof thread.cwd === 'string' ? thread.cwd.slice(0, 500) : null,
      }));
  }

  async resumeThread(threadId) {
    if (!validId(threadId)) throw new BridgeError('invalid_request', 'Choose a conversation from the list.');
    const connection = this.#connection;
    if (!connection?.ready) throw new BridgeError('not_connected', 'Connect to Codex first.');
    if (this.#turn) throw new BridgeError('turn_busy', 'Wait for the current turn or stop it first.');
    if (this.binding?.threadId === threadId) return this.snapshot();
    const native = this.binding?.native === true;
    const response = await connection.rpc.request('thread/resume', {
      threadId, excludeTurns: true, ...(native ? NATIVE_PERMISSIONS : {}),
    }, 60_000);
    if (this.#connection !== connection) throw new BridgeError('not_connected', 'The connection closed while switching conversations.');
    let items = [];
    try {
      const read = await connection.rpc.request('thread/read', { threadId, includeTurns: true }, 90_000);
      items = historyItems(read?.thread);
    } catch {
      items = [];
    }
    const thread = response?.thread;
    const effort = typeof response?.reasoningEffort === 'string' && /^[\w.-]{1,40}$/u.test(response.reasoningEffort)
      ? response.reasoningEffort : null;
    const binding = {
      ...this.binding,
      threadId,
      commandToolEnabled: native ? false : true,
      ...(typeof response?.model === 'string' && response.model ? { model: response.model } : {}),
      ...(effort ? { effort } : {}),
    };
    this.items = items;
    this.meta = {
      ...emptyMeta(),
      models: this.meta.models,
      account: this.meta.account,
      rateLimits: this.meta.rateLimits,
      thread: { id: threadId, name: typeof thread?.name === 'string' && thread.name ? thread.name.slice(0, MAX_THREAD_NAME) : null, preview: '', model: binding.model ?? null },
    };
    this.error = null;
    this.binding = binding;
    this.settings = this.#remember(binding);
    this.#emit();
    await this.#persist().catch(error => this.#storageError(error));
    return this.snapshot();
  }

  async newThread() {
    const connection = this.#connection;
    if (!connection?.ready) throw new BridgeError('not_connected', 'Connect to Codex first.');
    if (this.#turn) throw new BridgeError('turn_busy', 'Wait for the current turn or stop it first.');
    const native = this.binding?.native === true;
    const params = native
      ? { developerInstructions: NATIVE_INSTRUCTIONS, environments: [connection.environment], ...NATIVE_PERMISSIONS }
      : { developerInstructions: SERVER_INSTRUCTIONS, dynamicTools: toolDefinitions };
    if (this.binding?.model) params.model = this.binding.model;
    const response = await connection.rpc.request('thread/start', params, 60_000);
    if (this.#connection !== connection) throw new BridgeError('not_connected', 'The connection closed while starting a conversation.');
    const threadId = response?.thread?.id;
    if (!validId(threadId)) throw new BridgeError('invalid_thread', 'Codex returned an unexpected thread ID.');
    const effort = typeof response?.reasoningEffort === 'string' && /^[\w.-]{1,40}$/u.test(response.reasoningEffort)
      ? response.reasoningEffort : null;
    const binding = {
      ...this.binding,
      threadId,
      commandToolEnabled: !native,
      ...(!this.binding?.model && typeof response?.model === 'string' && response.model ? { model: response.model } : {}),
      ...(!this.binding?.effort && effort ? { effort } : {}),
    };
    this.items = [];
    this.meta = {
      ...emptyMeta(),
      models: this.meta.models,
      account: this.meta.account,
      rateLimits: this.meta.rateLimits,
      thread: { id: threadId, name: null, preview: '', model: binding.model ?? null },
    };
    this.error = null;
    this.binding = binding;
    this.settings = this.#remember(binding);
    this.#emit();
    await this.#persist().catch(error => this.#storageError(error));
    return this.snapshot();
  }

  forgetConnection({ alias, workspace } = {}) {
    if (typeof alias !== 'string' || typeof workspace !== 'string' || !alias || !workspace) {
      throw new BridgeError('invalid_request', 'Choose a saved connection.');
    }
    const settings = this.settings.filter(entry => !(entry.alias === alias && entry.workspace === workspace));
    if (settings.length === this.settings.length) return false;
    this.settings = settings;
    this.#emit();
    void this.#persist().catch(error => this.#storageError(error));
    return true;
  }

  async #dispose() {
    await this.disconnect();
    await Promise.allSettled([...this.#running.values()]);
    this.#listeners.clear();
    await this.store.settled();
  }

  async #interrupt(turn) {
    if (this.#turn !== turn || !turn.id || turn.interruptSent) return;
    turn.interruptSent = true;
    try {
      await turn.connection.rpc.request('turn/interrupt', { threadId: this.binding.threadId, turnId: turn.id });
    } catch (error) {
      if (this.#turn === turn) {
        this.#detach(turn.connection, error);
        throw error;
      }
    }
  }

  #detach(connection, error) {
    if (this.#connection !== connection) return;
    this.#connection = undefined;
    connection.controller.abort(canceled());
    if (this.#turn?.connection === connection) {
      this.#turn.controller.abort(canceled());
      this.#turn = undefined;
      void this.#persist().catch(failure => this.#storageError(failure));
    }
    this.error = error ? describe(error) : null;
    connection.rpc?.close(error);
    const closing = (async () => {
      try {
        const rpc = connection.rpc ?? await connection.opening;
        rpc?.close();
        await rpc?.waitForExit();
      } catch (failure) {
        if (!connection.rpc) return;
        if (!this.#connection) {
          this.error = describe(failure, 'shutdown_failed');
          this.#emit();
        }
      } finally {
        await connection.nativeTransport?.close();
        await Promise.allSettled([...connection.nativeActions]);
        if (connection.saving) await Promise.allSettled([connection.saving]);
      }
    })();
    this.#retiring.add(closing);
    void closing.then(() => this.#retiring.delete(closing));
    this.#emit();
    return closing;
  }

  #notification(connection, method, params) {
    if (!isRecord(params)) return;
    const binding = this.binding;
    if (method === 'account/updated') {
      void this.#refreshDetails(connection);
      return;
    }
    if (typeof params.threadId === 'string' && binding && params.threadId !== binding.threadId) return;
    if (method === 'thread/name/updated') {
      if (typeof params.name === 'string' && params.name) {
        this.meta.thread = {
          id: binding?.threadId ?? params.threadId ?? null,
          name: params.name.slice(0, MAX_THREAD_NAME),
          preview: this.meta.thread?.preview ?? '',
          model: this.meta.thread?.model ?? binding?.model ?? null,
        };
        this.#emit();
        void this.#persist().catch(error => this.#storageError(error));
      }
      return;
    }
    if (method === 'thread/settings/updated') {
      const threadSettings = params.threadSettings;
      if (!isRecord(threadSettings) || !binding) return;
      const next = { ...binding };
      if (typeof threadSettings.model === 'string' && threadSettings.model) next.model = threadSettings.model;
      if (typeof threadSettings.effort === 'string' && threadSettings.effort) next.effort = threadSettings.effort;
      if (next.model === binding.model && next.effort === binding.effort) return;
      this.binding = next;
      this.meta.thread = { ...(this.meta.thread ?? { id: binding.threadId }), model: next.model ?? null };
      this.settings = this.#remember(next);
      this.#emit();
      void this.#persist().catch(error => this.#storageError(error));
      return;
    }
    if (method === 'thread/tokenUsage/updated') {
      const usage = normalizeUsage(params.tokenUsage);
      if (usage) {
        this.meta.usage = usage;
        this.#emit();
      }
      return;
    }
    if (method === 'turn/plan/updated') {
      this.meta.plan = normalizePlan(params);
      this.#emit();
      return;
    }
    if (method === 'error' || method === 'warning') {
      const detail = typeof params.message === 'string' ? params.message : 'Codex reported a problem.';
      this.error = { code: method === 'error' ? 'codex_error' : 'codex_warning', detail: detail.slice(0, 1600) };
      this.#emit();
      return;
    }
    const turn = this.#turn;
    if (turn?.connection !== connection) return;
    if (method === 'turn/started' && validId(params.turn?.id)) {
      turn.id ??= params.turn.id;
      return;
    }
    if (method === 'turn/completed' && params.turn?.id === turn.id) {
      this.#endTurn(turn, params.turn);
      return;
    }
    if (params.turnId !== turn.id) return;
    if (method === 'item/agentMessage/delta' && validId(params.itemId) && typeof params.delta === 'string') {
      this.#assistant(params.itemId, params.delta, false);
      return;
    }
    if (method === 'item/completed' && params.item?.type === 'agentMessage'
      && validId(params.item.id) && typeof params.item.text === 'string') {
      this.#assistant(params.item.id, params.item.text, true);
      return;
    }
    if (method === 'item/started' && isRecord(params.item)) {
      this.#itemStarted(params.item);
      return;
    }
    if (method === 'item/reasoning/textDelta') {
      this.#reasoningDelta(params, 'text');
      return;
    }
    if (method === 'item/reasoning/summaryTextDelta') {
      this.#reasoningDelta(params, 'summary');
      return;
    }
    if (method === 'item/completed' && isRecord(params.item)) {
      this.#itemCompleted(params.item);
      return;
    }
    if (method === 'item/mcpToolCall/progress') {
      this.#toolProgress(params.itemId, params.message);
    }
  }

  async #refreshDetails(connection) {
    try {
      const [account, limits] = await Promise.allSettled([
        connection.rpc.request('account/read', {}, 20_000),
        connection.rpc.request('account/rateLimits/read', {}, 20_000),
      ]);
      if (this.#connection !== connection) return;
      if (account.status === 'fulfilled') this.meta.account = normalizeAccount(account.value);
      if (limits.status === 'fulfilled') this.meta.rateLimits = normalizeRateLimits(limits.value);
      this.#emit();
    } catch {
      // Account details are optional; the conversation keeps working without them.
    }
  }

  #itemStarted(item) {
    if (!validId(item.id)) return;
    if (item.type === 'reasoning') {
      if (!this.items.some(entry => entry.kind === 'reasoning' && entry.id === item.id)) {
        this.#add({ id: item.id, kind: 'reasoning', status: 'running', text: '', summary: '' });
      }
      return;
    }
    if (item.type === 'mcpToolCall') {
      this.#add({ id: item.id, kind: 'tool', name: ('mcp:' + String(item.server ?? '') + '.' + String(item.tool ?? '')).slice(0, 120), status: 'running' });
      return;
    }
    if (item.type === 'webSearch') {
      this.#add({ id: item.id, kind: 'tool', name: 'web_search', command: typeof item.query === 'string' ? item.query.slice(0, 2000) : '', status: 'running' });
    }
  }

  #reasoningDelta(params, field) {
    if (!validId(params.itemId) || typeof params.delta !== 'string') return;
    let item = this.items.find(entry => entry.kind === 'reasoning' && entry.id === params.itemId);
    if (!item) {
      item = { id: params.itemId, kind: 'reasoning', status: 'running', text: '', summary: '' };
      this.#add(item);
    }
    item[field] = ((item[field] ?? '') + params.delta).slice(-MAX_REASONING);
    item.status = 'running';
    this.#emit();
  }

  #itemCompleted(item) {
    if (!validId(item.id)) return;
    if (item.type === 'reasoning') {
      let entry = this.items.find(candidate => candidate.kind === 'reasoning' && candidate.id === item.id);
      const text = reasoningText(item.content) || reasoningText(item.summary);
      if (!entry) {
        entry = { id: item.id, kind: 'reasoning', text: '', summary: '' };
        this.#add(entry);
      }
      if (text) entry.text = text.slice(0, MAX_REASONING);
      entry.status = 'completed';
      this.#emit();
      return;
    }
    if (item.type === 'mcpToolCall' || item.type === 'webSearch') {
      const entry = this.items.find(candidate => candidate.kind === 'tool' && candidate.id === item.id);
      if (!entry) return;
      entry.status = item.status === 'failed' ? 'failed' : 'completed';
      const payload = item.result ?? item.error ?? item.results ?? item.action ?? null;
      if (payload !== null && payload !== undefined) entry.output = JSON.stringify(payload).slice(0, MAX_MESSAGE);
      this.#emit();
    }
  }

  #toolProgress(itemId, message) {
    if (!validId(itemId) || typeof message !== 'string') return;
    const entry = this.items.find(item => item.kind === 'tool' && item.id === itemId);
    if (!entry) return;
    entry.progress = message.slice(-4000);
    this.#emit();
  }

  #assistant(id, text, complete) {
    const item = this.items.find(entry => entry.kind === 'assistant' && entry.id === id);
    if (item) {
      item.text = (complete ? text : item.text + text).slice(0, MAX_MESSAGE);
      this.#emit();
    } else {
      this.#add({ id, kind: 'assistant', text: text.slice(0, MAX_MESSAGE) });
    }
  }

  #endTurn(turn, result) {
    this.#turn = undefined;
    turn.controller.abort(canceled());
    if (result.status === 'failed') {
      const detail = typeof result.error === 'string' ? result.error : result.error?.message;
      this.error = { code: 'turn_failed', detail: String(detail || 'Codex could not finish the turn.').slice(0, 1600) };
    }
    for (const item of this.items) {
      if (item.kind === 'reasoning' && item.status === 'running') item.status = 'completed';
      if (item.kind === 'tool' && item.status === 'running' && item.name.startsWith('mcp:')) item.status = 'completed';
    }
    this.#emit();
    void this.#persist().catch(error => this.#storageError(error));
  }

  #serverRequest(connection, method, params) {
    if (connection.environment && ['item/commandExecution/requestApproval', 'item/fileChange/requestApproval'].includes(method)) {
      return { decision: 'decline' };
    }
    if (method !== 'item/tool/call') throw new BridgeError('unsupported_request', 'This client handles registered desktop tools.');
    const turn = this.#turn;
    if (turn?.connection !== connection || !isRecord(params) || params.threadId !== this.binding?.threadId
      || !validId(params.turnId) || params.turnId !== turn.id || !validId(params.callId)) {
      return toolResult(false, { code: 'inactive_turn', detail: 'The desktop has no matching active turn.' });
    }
    if (params.tool === 'local_run_command' && this.binding.commandToolEnabled !== true) {
      return toolResult(false, { code: 'new_conversation_required', detail: 'Start a new conversation to use the desktop command tool.' });
    }
    const { alias, workspace: root, scope } = this.binding;
    const key = JSON.stringify([alias, root, scope, params.threadId, params.turnId, params.callId]);
    const current = this.#running.get(key);
    if (current) return current;
    const record = this.#calls.get(key);
    if (record?.status === 'done') return record.result;
    if (record?.status === 'started') {
      return toolResult(false, { code: 'outcome_unknown', detail: 'This call began in a previous connection. Check its outcome before starting a new call.' });
    }
    if (turn.count >= MAX_CALLS_PER_TURN) return toolResult(false, { code: 'tool_limit', detail: 'This turn reached the desktop tool limit.' });
    turn.count++;
    const running = this.#runTool(key, params, root, turn.controller.signal);
    this.#running.set(key, running);
    void running.then(() => this.#running.delete(key), () => this.#running.delete(key));
    return running;
  }

  async #runTool(key, params, root, signal) {
    const item = { id: randomUUID(), kind: 'tool', name: String(params.tool).slice(0, 80), status: 'queued' };
    this.#add(item);
    let result;
    try {
      signal.throwIfAborted();
      const op = await this.prepare(params.tool, params.arguments, root);
      Object.assign(item, { command: op.command, workdir: op.workdir, path: op.path, timeoutSeconds: op.timeoutSeconds });
      const output = await this.#executeLocal(item, op, signal, async () => {
        this.#calls.set(key, { status: 'started' });
        await this.#persist();
      });
      result = toolResult(true, output);
    } catch (error) {
      const code = error instanceof BridgeError ? error.code : '';
      item.status = signal.aborted ? 'stopped' : code === 'denied' || code === 'expired' ? 'declined' : 'failed';
      result = toolFailure(error);
    }
    item.output = result.contentItems[0].text;
    this.#calls.set(key, { status: 'done', result });
    this.#emit();
    try {
      await this.#persist();
    } catch (error) {
      this.#storageError(error);
      return toolResult(false, { code: 'storage_failed', detail: 'The desktop could not save the result. Check the local action before retrying.' });
    }
    return result;
  }

  async #nativeOperation(connection, op, peerSignal) {
    const turn = this.#turn;
    if (!connection.ready || turn?.connection !== connection || turn.controller.signal.aborted) {
      throw new BridgeError('inactive_turn', 'The desktop has no active Codex turn.');
    }
    if (turn.count >= MAX_CALLS_PER_TURN) throw new BridgeError('tool_limit', 'This turn reached the desktop tool limit.');
    turn.count++;
    const { name, path, command, workdir, timeoutSeconds, change } = op;
    const item = { id: randomUUID(), kind: 'tool', status: 'queued', name, path, command, workdir, timeoutSeconds,
      change, changeAction: change?.action };
    this.#add(item);
    const signal = AbortSignal.any([peerSignal, turn.controller.signal]);
    try {
      const output = await this.#executeLocal(item, { ...op, approval: true }, signal);
      if (command) item.output = JSON.stringify(output);
      return output;
    } catch (error) {
      item.output = toolFailure(error).contentItems[0].text;
      throw error;
    } finally {
      delete item.change;
      this.#emit();
      void this.#persist().catch(error => this.#storageError(error));
    }
  }

  async #executeLocal(item, op, signal, beforeStart) {
    try {
      signal.throwIfAborted();
      if (op.approval) {
        item.status = 'approval';
        const approval = this.#approval(item.id, signal);
        this.#emit();
        const decision = await approval;
        if (decision !== 'approved') throw new BridgeError(decision, 'The desktop operation did not receive approval.');
      }
      const execute = async () => {
        signal.throwIfAborted();
        item.status = 'running';
        this.#emit();
        if (beforeStart) await beforeStart();
        signal.throwIfAborted();
        if (!op.command) return op.execute(signal);
        const onOutput = ({ text, truncated } = {}) => {
          if (signal.aborted || item.status !== 'running' || typeof text !== 'string') return;
          const clipped = text.slice(-MAX_LIVE_OUTPUT);
          const limited = truncated === true || clipped.length < text.length;
          if (clipped === item.liveOutput?.text && limited === item.liveOutput?.truncated) return;
          item.liveOutput = { text: clipped, truncated: limited };
          this.#emit();
        };
        const clearOutput = () => {
          if (!item.liveOutput) return;
          delete item.liveOutput;
          this.#emit();
        };
        signal.addEventListener('abort', clearOutput, { once: true });
        try {
          return await op.execute(signal, onOutput);
        } finally {
          signal.removeEventListener('abort', clearOutput);
          delete item.liveOutput;
        }
      };
      const output = op.command || op.change ? await this.#serialProcess(execute) : await execute();
      const successful = !output.timedOut && (output.exitCode === undefined || output.exitCode === 0);
      item.status = signal.aborted || output.aborted ? 'stopped' : successful ? 'completed' : 'failed';
      return output;
    } catch (error) {
      item.status = signal.aborted ? 'stopped' : ['denied', 'expired'].includes(error?.code) ? 'declined' : 'failed';
      throw error;
    }
  }

  #serialProcess(run) {
    const result = this.#shellTail.then(run);
    this.#shellTail = result.catch(() => {
      // The owning tool handles the failure. It does not block the next command.
    });
    return result;
  }

  #approval(id, signal) {
    return new Promise(resolve => {
      const abort = () => finish('canceled');
      const timer = setTimeout(() => finish('expired'), APPROVAL_MS);
      const finish = decision => {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
        this.#approvals.delete(id);
        resolve(decision);
      };
      this.#approvals.set(id, finish);
      signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) abort();
    });
  }

  #add(item) {
    this.items.push(item);
    if (this.items.length > MAX_ITEMS) {
      const removable = this.items.findIndex(entry => entry.kind !== 'tool' || !['queued', 'running', 'approval'].includes(entry.status));
      if (removable !== -1) this.items.splice(removable, 1);
    }
    this.#emit();
  }

  #emit() {
    for (const listener of this.#listeners) listener();
  }

  #remember(binding) {
    if (!binding) return this.settings;
    const entry = {
      alias: binding.alias,
      workspace: binding.workspace,
      native: binding.native === true,
      ...(binding.model ? { model: binding.model } : {}),
      ...(binding.effort ? { effort: binding.effort } : {}),
      lastUsedAt: Date.now(),
    };
    return [entry, ...this.settings.filter(item => !(item.alias === entry.alias && item.workspace === entry.workspace))]
      .slice(0, MAX_CONNECTIONS);
  }

  #persist(binding = this.binding, items = this.items, { settings = this.settings, meta = this.meta } = {}) {
    while (this.#calls.size > MAX_SAVED_CALLS) this.#calls.delete(this.#calls.keys().next().value);
    return this.store.save({
      version: 3,
      binding,
      items: items.map(({ liveOutput, change, ...item }) => item),
      calls: [...this.#calls],
      settings: { connections: settings },
      meta,
    });
  }

  #storageError(error) {
    this.error = describe(error, 'storage_failed');
    this.#emit();
  }
}
