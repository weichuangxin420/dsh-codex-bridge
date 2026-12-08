import { randomUUID } from 'node:crypto';
import { BridgeError, describe, isRecord } from './errors.js';
import { resolveWorkspace, toolDefinitions } from './local-tools.js';
import { collectWorkspaceEntries, filterWorkspaceEntries } from './mentions.js';
import { listDirectories } from './workspaces.js';
import { sshArguments } from './rpc.js';
import { APPROVAL_POLICIES, MAX_CONNECTIONS, MAX_SAVED_THREADS, SANDBOXES } from './store.js';
import { readThreadHistory, reasoningText } from './thread-history.js';

const MAX_ITEMS = 120;
const MAX_SAVED_CALLS = 96;
const MAX_CALLS_PER_TURN = 32;
const MAX_MESSAGE = 36_000;
const MAX_LIVE_OUTPUT = 12 * 1024;
const MAX_THREADS = 30;
const MAX_PLAN_STEPS = 24;
const MAX_REASONING = 24_000;
const MAX_THREAD_NAME = 200;
const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_IMAGE_DATA_URL = 6 * 1024 * 1024;
const MAX_IMAGE_TOTAL = 10 * 1024 * 1024;
const MAX_NOTICES = 6;
const PROBE_TIMEOUT = 30_000;
const RECONNECT_MAX = 6;
const RECONNECT_DELAYS = [1_000, 2_000, 4_000, 8_000, 15_000, 30_000];
const NATIVE_SANDBOXES = ['workspace-write'];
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
const IMAGE_PATTERN = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/u;
const SSH_PROBE = 'printf "__CODEX__="; command -v codex || true; printf "\n__VERSION__="; '
  + 'codex --version 2>/dev/null || true; printf "\n__AUTH__="; if [ -f "$HOME/.codex/auth.json" ]; '
  + 'then echo yes; else echo no; fi; printf "\n__HOME__="; echo "$HOME"';

function threadPermissions(binding) {
  if (binding?.native === true) return { sandbox: 'workspace-write', approvalPolicy: 'never' };
  return {
    ...(binding?.approvalPolicy ? { approvalPolicy: binding.approvalPolicy } : {}),
    ...(binding?.sandbox ? { sandbox: binding.sandbox } : {}),
  };
}

function validApproval(value) {
  return value === undefined || (typeof value === 'string' && APPROVAL_POLICIES.includes(value));
}

function validSandbox(value) {
  return value === undefined || (typeof value === 'string' && SANDBOXES.includes(value));
}

function sandboxModeFromPolicy(policy) {
  if (!isRecord(policy)) return undefined;
  if (policy.type === 'readOnly') return 'read-only';
  if (policy.type === 'workspaceWrite') return 'workspace-write';
  if (policy.type === 'dangerFullAccess') return 'danger-full-access';
  return undefined;
}

function sandboxPolicyFor(sandbox) {
  if (sandbox === 'read-only') return { type: 'readOnly' };
  if (sandbox === 'danger-full-access') return { type: 'dangerFullAccess' };
  if (sandbox === 'workspace-write') return { type: 'workspaceWrite' };
  return undefined;
}

function normalizeBindingPolicies(binding) {
  if (!binding) return binding;
  if (binding.native === true) return { ...binding, approvalPolicy: 'never', sandbox: 'workspace-write' };
  const next = { ...binding };
  if (!validApproval(next.approvalPolicy)) delete next.approvalPolicy;
  if (!validSandbox(next.sandbox)) delete next.sandbox;
  return next;
}

function normalizeAttachments(images) {
  if (images === undefined) return [];
  if (!Array.isArray(images)) throw new BridgeError('image_invalid', 'Attachments must be a list of images.');
  if (images.length > MAX_IMAGES) throw new BridgeError('image_too_large', 'Attach at most ' + MAX_IMAGES + ' images.');
  let total = 0;
  return images.map((entry, index) => {
    const label = 'Image ' + (index + 1);
    if (!isRecord(entry) || typeof entry.dataUrl !== 'string') throw new BridgeError('image_invalid', label + ' is missing data.');
    const match = IMAGE_PATTERN.exec(entry.dataUrl);
    if (!match) throw new BridgeError('image_invalid', label + ' must be a PNG, JPEG, WebP, or GIF data URL.');
    if (entry.dataUrl.length > MAX_IMAGE_DATA_URL) throw new BridgeError('image_too_large', label + ' exceeds 4 MB.');
    const padding = match[2].endsWith('==') ? 2 : match[2].endsWith('=') ? 1 : 0;
    total += Math.floor((match[2].length * 3) / 4) - padding;
    if (total > MAX_IMAGE_TOTAL) throw new BridgeError('image_too_large', 'Attachments exceed 10 MB in total.');
    const extension = match[1] === 'image/jpeg' || match[1] === 'image/jpg' ? 'jpg' : match[1].slice(6);
    const name = typeof entry.name === 'string' && entry.name.trim()
      ? entry.name.trim().slice(0, 120) : 'image-' + (index + 1) + '.' + extension;
    return { name, mime: match[1], size: Math.floor((match[2].length * 3) / 4) - padding, dataUrl: entry.dataUrl };
  });
}

function normalizeMcpServers(data) {
  if (!Array.isArray(data)) return [];
  return data.filter(entry => isRecord(entry) && typeof entry.name === 'string')
    .slice(0, 60)
    .map(entry => ({
      name: entry.name.slice(0, 120),
      runtimeStatus: typeof entry.runtimeStatus === 'string' ? entry.runtimeStatus.slice(0, 40) : 'notStarted',
      authStatus: typeof entry.authStatus === 'string' ? entry.authStatus.slice(0, 40) : null,
      toolCount: Array.isArray(entry.tools) ? entry.tools.length
        : isRecord(entry.tools) ? Object.keys(entry.tools).length : 0,
    }));
}

const canceled = () => new BridgeError('canceled', 'The turn was stopped.');
function isMissingThreadError(error) {
  if (!error || typeof error !== 'object') return false;
  const detail = typeof error.detail === 'string' ? error.detail
    : (typeof error.message === 'string' ? error.message : '');
  return error.code === 'codex_error'
    && /no rollout found|not found for thread|thread\b[^\n]*not found|unknown thread/i.test(detail);
}

const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 256;

function sameWorkspace(left, right) {
  return left?.alias === right.alias && left.workspace === right.workspace
    && (left.native === true) === (right.native === true);
}

function threadBinding({ lastUsedAt, name, preview, ...binding }) {
  return binding;
}

const emptyMeta = () => ({ usage: null, thread: null, plan: null });
const optionalRequest = { fatalTimeout: false };

function selectionFromResponse(response, preferred = {}) {
  const returnedModel = typeof response?.model === 'string' && response.model ? response.model : undefined;
  const model = preferred.model ?? returnedModel;
  const returnedEffort = typeof response?.reasoningEffort === 'string' && /^[\w.-]{1,40}$/u.test(response.reasoningEffort)
    ? response.reasoningEffort : undefined;
  const effort = preferred.effort ?? (model === returnedModel ? returnedEffort : undefined);
  return { model, effort };
}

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
  #switching;
  #threads;
  #reconnect;
  #reconnectDelays;
  #reconnectMax;
  #manualDisconnect = false;
  #archived = new Set();
  #running = new Map();
  #approvals = new Map();
  #autoApprove = false;
  #mentionCache;
  #calls;
  #shellTail = Promise.resolve();
  #retiring = new Set();
  #disposed = false;
  #shutdown;

  constructor({ connect, connectNative, prepare, store, saved, subprocess,
    reconnectDelays = RECONNECT_DELAYS, reconnectMax = RECONNECT_MAX }) {
    this.#reconnectDelays = Array.isArray(reconnectDelays) && reconnectDelays.length
      ? reconnectDelays.filter(delay => Number.isFinite(delay) && delay >= 0) : [...RECONNECT_DELAYS];
    this.#reconnectMax = Number.isInteger(reconnectMax) && reconnectMax > 0 ? reconnectMax : RECONNECT_MAX;
    this.openTransport = connect;
    this.subprocess = subprocess ?? null;
    this.openNativeTransport = connectNative;
    this.prepare = prepare;
    this.store = store;
    this.binding = normalizeBindingPolicies(saved.binding);
    this.items = saved.items.slice(-MAX_ITEMS).map(({ liveOutput, change, ...item }) => {
      if (['tool', 'reasoning'].includes(item.kind) && ['approval', 'running', 'queued'].includes(item.status)) {
        return { ...item, status: 'stopped' };
      }
      return item;
    });
    this.#calls = new Map(saved.calls.slice(-MAX_SAVED_CALLS));
    this.settings = Array.isArray(saved.settings?.connections) ? saved.settings.connections.slice(0, MAX_CONNECTIONS) : [];
    this.#threads = Array.isArray(saved.settings?.threads) ? saved.settings.threads.slice(0, MAX_SAVED_THREADS) : [];
    this.#autoApprove = saved.settings?.autoApprove === true;
    if (this.binding && !this.#threads.some(thread => sameWorkspace(thread, this.binding) && thread.threadId === this.binding.threadId)) {
      this.#threads = this.#rememberThread(this.binding, this.items, saved.meta);
    }
    this.meta = {
      ...emptyMeta(),
      usage: saved.meta?.usage ?? null,
      thread: saved.meta?.thread ?? null,
      plan: saved.meta?.plan ?? null,
      mcp: Array.isArray(saved.meta?.mcp) ? saved.meta.mcp : null,
    };
    this.#archived = new Set(Array.isArray(saved.meta?.archived)
      ? saved.meta.archived.filter(threadId => validId(threadId)) : []);
    this.error = null;
  }

  snapshot() {
    const connection = this.#connection;
    const status = connection
      ? (connection.ready ? 'connected' : 'connecting')
      : this.#reconnect ? 'reconnecting' : 'disconnected';
    const binding = this.binding ? normalizeBindingPolicies(this.binding) : null;
    return {
      status,
      connectionId: connection?.ready ? connection.id : null,
      busy: !!this.#turn,
      switching: !!this.#switching,
      reconnect: this.#reconnect
        ? { attempt: this.#reconnect.attempt, maxAttempts: this.#reconnectMax, delayMs: this.#reconnect.delayMs ?? 0 }
        : null,
      binding,
      error: this.error,
      items: this.items,
      settings: {
        connections: this.settings,
        current: binding ? { alias: binding.alias, workspace: binding.workspace, native: binding.native === true } : null,
        autoApprove: this.#autoApprove,
      },
      models: connection?.details.models ?? [],
      account: connection?.details.account ?? null,
      rateLimits: connection?.details.rateLimits ?? null,
      usage: this.meta.usage,
      thread: this.meta.thread
        ? { ...this.meta.thread, approvalPolicy: binding?.approvalPolicy ?? null, sandbox: binding?.sandbox ?? null }
        : (binding ? { id: binding.threadId, name: null, preview: '', model: binding.model ?? null,
          approvalPolicy: binding.approvalPolicy ?? null, sandbox: binding.sandbox ?? null } : null),
      plan: this.meta.plan,
      mcp: connection?.details.mcp ?? this.meta.mcp ?? null,
      capabilities: this.#capabilities(),
    };
  }

  #capabilities() {
    const native = this.binding?.native === true;
    return {
      native,
      approvalPolicies: native ? ['never'] : [...APPROVAL_POLICIES],
      sandboxes: native ? [...NATIVE_SANDBOXES] : [...SANDBOXES],
      slash: this.binding ? ['compact', 'status', 'help', 'new'] : [],
    };
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  async connect({ alias, workspace, fresh = false, native = false, model, effort, approvalPolicy, sandbox }) {
    if (this.#disposed) throw new BridgeError('unavailable', 'The plugin is stopping.');
    if (this.#connection) throw new BridgeError('already_connected', 'Disconnect before changing the host or workspace.');
    this.#clearReconnect();
    this.#manualDisconnect = false;
    sshArguments('ssh', alias);
    if (typeof fresh !== 'boolean' || typeof native !== 'boolean') throw new BridgeError('invalid_request', 'Connection modes must be boolean.');
    if (model !== undefined && (typeof model !== 'string' || !model.trim() || model.length > 200)) {
      throw new BridgeError('invalid_model', 'Choose a Codex model.');
    }
    if (effort !== undefined && (typeof effort !== 'string' || !effort.trim() || effort.length > 40)) {
      throw new BridgeError('invalid_effort', 'Choose a reasoning effort.');
    }
    if (!validApproval(approvalPolicy)) throw new BridgeError('invalid_policy', 'Choose a valid approval policy.');
    if (!validSandbox(sandbox)) throw new BridgeError('invalid_sandbox', 'Choose a valid sandbox policy.');
    if (native && approvalPolicy !== undefined && approvalPolicy !== 'never') {
      throw new BridgeError('approval_unsupported', 'Native mode always uses the desktop approval flow.');
    }
    if (native && sandbox !== undefined && !NATIVE_SANDBOXES.includes(sandbox)) {
      throw new BridgeError('invalid_sandbox', 'Native mode supports workspace-write only.');
    }
    if (native && !this.openNativeTransport) throw new BridgeError('native_unavailable', 'Native desktop execution is unavailable.');
    const connection = {
      id: randomUUID(), controller: new AbortController(), ready: false, nativeActions: new Set(),
      details: { models: [], account: null, rateLimits: null, mcp: null },
    };
    this.#connection = connection;
    this.error = null;
    this.#emit();
    try {
      await Promise.allSettled([...this.#retiring]);
      connection.controller.signal.throwIfAborted();
      const root = await resolveWorkspace(workspace);
      connection.controller.signal.throwIfAborted();
      const prior = this.binding;
      const saved = this.#threads.find(thread => sameWorkspace(thread, { alias, workspace: root, native }));
      const previous = saved ? threadBinding(saved) : null;
      const policy = native
        ? { approvalPolicy: 'never', sandbox: 'workspace-write' }
        : { approvalPolicy: approvalPolicy ?? previous?.approvalPolicy, sandbox: sandbox ?? previous?.sandbox };
      const resume = !fresh && previous !== null;
      if (!fresh && !resume && prior?.alias === alias && prior.workspace === root && (prior.native === true) !== native) {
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
        clientInfo: { name: 'dsh_codex_bridge', title: 'DSH Codex Bridge', version: '0.8.0' },
        capabilities: { experimentalApi: true },
      });
      rpc.notify('initialized', {});
      if (native) {
        const environmentId = 'dsh-' + scope;
        await connection.nativeTransport.register(environmentId);
        connection.environment = { environmentId, cwd: root };
      }
      const permissions = threadPermissions({ native, ...policy });
      const started = native
        ? { developerInstructions: NATIVE_INSTRUCTIONS, environments: [connection.environment], ...permissions }
        : { developerInstructions: SERVER_INSTRUCTIONS, dynamicTools: toolDefinitions, ...permissions };
      let response;
      let resumed = resume;
      if (resume) {
        try {
          response = await rpc.request('thread/resume', {
            threadId: previous.threadId, excludeTurns: true, ...permissions,
          });
        } catch (error) {
          if (!isMissingThreadError(error)) throw error;
          // The saved rollout may be gone (cleaned sessions, a different Codex home, or a
          // replaced host): start a fresh conversation instead of failing the whole connect.
          resumed = false;
          this.#threads = this.#threads.filter(thread => thread.threadId !== previous.threadId);
          response = await rpc.request('thread/start', started);
        }
      } else {
        response = await rpc.request('thread/start', started);
      }
      const threadId = response?.thread?.id;
      if (!validId(threadId) || (resumed && threadId !== previous.threadId)) {
        throw new BridgeError('invalid_thread', 'Codex returned an unexpected thread ID.');
      }
      connection.controller.signal.throwIfAborted();
      const carried = resumed ? previous
        : (prior?.alias === alias && prior.workspace === root ? prior : null);
      const selected = selectionFromResponse(response, {
        model: model?.trim() ?? carried?.model,
        effort: effort?.trim() ?? ((!model || carried?.model === model.trim()) ? carried?.effort : undefined),
      });
      const thread = response?.thread;
      const threadName = typeof thread?.name === 'string' && thread.name ? thread.name.slice(0, MAX_THREAD_NAME) : null;
      const binding = {
        ...(resumed ? previous : { alias, workspace: root, threadId, scope, commandToolEnabled: !native, ...(native ? { native } : {}) }),
        ...selected,
        ...(policy.approvalPolicy ? { approvalPolicy: policy.approvalPolicy } : {}),
        ...(policy.sandbox ? { sandbox: policy.sandbox } : {}),
      };
      const sameThread = resumed && prior?.threadId === threadId && prior.scope === scope
        && sameWorkspace(prior, binding);
      const items = sameThread ? this.items : resumed ? await readThreadHistory(rpc, threadId) : [];
      connection.controller.signal.throwIfAborted();
      const meta = {
        ...emptyMeta(),
        thread: { id: threadId, name: threadName ?? (resumed ? saved.name ?? null : null), preview: '', model: selected.model ?? null,
          approvalPolicy: policy.approvalPolicy ?? null, sandbox: policy.sandbox ?? null },
      };
      await this.#storeThread(connection, binding, items, meta);
      connection.controller.signal.throwIfAborted();
      connection.ready = true;
      this.#emit();
    } catch (error) {
      const surfaced = error instanceof BridgeError ? error : new BridgeError('connect_failed', describe(error).detail);
      this.#detach(connection, surfaced);
      throw surfaced;
    }
  }

  async send(text, images) {
    const attachments = normalizeAttachments(images);
    const message = typeof text === 'string' ? text.trim() : '';
    if (!message && !attachments.length) throw new BridgeError('invalid_message', 'Enter a message or attach an image.');
    if (message.length > 12_000) throw new BridgeError('invalid_message', 'Enter a message of up to 12,000 characters.');
    const connection = this.#connection;
    if (!connection?.ready) throw new BridgeError('not_connected', 'Connect to Codex first.');
    if (this.#turn || this.#switching) throw new BridgeError('turn_busy', 'Wait for the current turn or conversation switch.');
    const turn = { connection, id: null, controller: new AbortController(), count: 0, interruptSent: false };
    this.#turn = turn;
    this.error = null;
    const imageItems = attachments.map(attachment => {
      const item = { id: randomUUID(), kind: 'image', name: attachment.name, mime: attachment.mime, size: attachment.size };
      this.#add(item);
      return item;
    });
    this.#add({ id: randomUUID(), kind: 'user', text: message });
    this.#threads = this.#rememberThread(this.binding, this.items, this.meta);
    try {
      await this.#persist();
      if (this.#connection !== connection) throw canceled();
      turn.controller.signal.throwIfAborted();
      const input = [];
      if (message) input.push({ type: 'text', text: message, text_elements: [] });
      for (const attachment of attachments) input.push({ type: 'image', url: attachment.dataUrl, detail: 'auto' });
      const native = this.binding.native === true;
      const result = await connection.rpc.request('turn/start', {
        threadId: this.binding.threadId,
        input,
        ...(this.binding.model ? { model: this.binding.model } : {}),
        ...(this.binding.effort ? { effort: this.binding.effort } : {}),
        ...(!native && this.binding.approvalPolicy ? { approvalPolicy: this.binding.approvalPolicy } : {}),
        ...(!native && this.binding.sandbox ? { sandboxPolicy: sandboxPolicyFor(this.binding.sandbox) } : {}),
        ...(connection.environment ? { environments: [connection.environment] } : {}),
      });
      if (!validId(result?.turn?.id)) throw new BridgeError('invalid_turn', 'Codex did not return a turn ID.');
      if (this.#turn === turn) {
        turn.id ??= result.turn.id;
        if (turn.controller.signal.aborted) await this.#interrupt(turn);
      }
      return {
        images: imageItems.map((item, index) => ({
          id: item.id, name: item.name, mime: item.mime, size: item.size, preview: attachments[index].dataUrl,
        })),
      };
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
    this.#manualDisconnect = true;
    this.#clearReconnect();
    const connection = this.#connection;
    if (connection) await this.#detach(connection);
    await Promise.allSettled([...this.#retiring]);
    this.#manualDisconnect = false;
  }

  dispose() {
    this.#disposed = true;
    this.#clearReconnect();
    this.#shutdown ??= this.#dispose();
    return this.#shutdown;
  }

  async refreshMeta() {
    const connection = this.#connection;
    if (!connection?.ready) throw new BridgeError('not_connected', 'Connect to Codex first.');
    const rpc = connection.rpc;
    const [models, account, limits, mcp] = await Promise.allSettled([
      rpc.request('model/list', { limit: 100 }, 30_000, optionalRequest),
      rpc.request('account/read', {}, 30_000, optionalRequest),
      rpc.request('account/rateLimits/read', {}, 30_000, optionalRequest),
      rpc.request('mcpServerStatus/list', { limit: 60 }, 30_000, optionalRequest),
    ]);
    if (this.#connection !== connection) throw new BridgeError('not_connected', 'The connection closed while reading the account.');
    if (models.status === 'fulfilled') connection.details.models = normalizeModels(models.value?.data);
    if (account.status === 'fulfilled') connection.details.account = normalizeAccount(account.value);
    else if (account.reason?.rpcCode === -32601) connection.details.account = null;
    if (limits.status === 'fulfilled') connection.details.rateLimits = normalizeRateLimits(limits.value);
    if (mcp.status === 'fulfilled') connection.details.mcp = normalizeMcpServers(mcp.value?.data);
    this.#emit();
    return this.snapshot();
  }

  setModel({ model, effort } = {}) {
    const connection = this.#connection;
    if (!connection?.ready || !this.binding) throw new BridgeError('not_connected', 'Connect to Codex first.');
    if (this.#switching) throw new BridgeError('turn_busy', 'Wait for the current conversation switch.');
    if (typeof model !== 'string' || !model.trim() || model.length > 200) {
      throw new BridgeError('invalid_model', 'Choose a Codex model.');
    }
    const { models } = connection.details;
    const selected = models.find(entry => entry.id === model.trim());
    if (models.length && !selected) throw new BridgeError('invalid_model', 'Choose a model from the current Codex catalog.');
    if (effort !== undefined && (typeof effort !== 'string' || !effort.trim() || effort.length > 40)) {
      throw new BridgeError('invalid_effort', 'Choose a reasoning effort.');
    }
    if (selected && typeof effort === 'string' && selected.efforts.length
      && !selected.efforts.some(entry => entry.id === effort)) {
      throw new BridgeError('invalid_effort', 'Choose an effort level this model supports.');
    }
    const modelId = model.trim();
    const selectedEffort = effort?.trim() ?? (this.binding.model === modelId ? this.binding.effort : selected?.defaultEffort ?? undefined);
    this.binding = { ...this.binding, model: modelId, effort: selectedEffort };
    this.meta.thread = { ...(this.meta.thread ?? { id: this.binding.threadId }), model: this.binding.model };
    this.#rememberBinding(this.binding);
    this.#emit();
    void this.#persist().catch(error => this.#storageError(error));
    return this.snapshot();
  }

  prefs({ approvalPolicy, sandbox, autoApprove } = {}) {
    if (autoApprove !== undefined && typeof autoApprove !== 'boolean') {
      throw new BridgeError('invalid_request', 'Auto-approve must be on or off.');
    }
    const policyChange = approvalPolicy !== undefined || sandbox !== undefined;
    if (policyChange) {
      const connection = this.#connection;
      if (!connection?.ready || !this.binding) throw new BridgeError('not_connected', 'Connect to Codex first.');
      if (this.#turn || this.#switching) throw new BridgeError('turn_busy', 'Wait for the current turn or conversation switch.');
      if (!validApproval(approvalPolicy)) throw new BridgeError('invalid_policy', 'Choose a valid approval policy.');
      if (!validSandbox(sandbox)) throw new BridgeError('invalid_sandbox', 'Choose a valid sandbox policy.');
      const native = this.binding.native === true;
      if (native && approvalPolicy !== undefined && approvalPolicy !== 'never') {
        throw new BridgeError('approval_unsupported', 'Native mode always uses the desktop approval flow.');
      }
      if (native && sandbox !== undefined && !NATIVE_SANDBOXES.includes(sandbox)) {
        throw new BridgeError('invalid_sandbox', 'Native mode supports workspace-write only.');
      }
      const next = { ...this.binding };
      if (native) {
        next.approvalPolicy = 'never';
        next.sandbox = 'workspace-write';
      } else {
        if (approvalPolicy !== undefined) next.approvalPolicy = approvalPolicy;
        if (sandbox !== undefined) next.sandbox = sandbox;
      }
      this.binding = next;
      this.#rememberBinding(next);
    }
    if (autoApprove !== undefined) this.#autoApprove = autoApprove;
    if (!policyChange && autoApprove === undefined) {
      throw new BridgeError('invalid_request', 'Choose an approval policy, sandbox policy, or auto-approve setting.');
    }
    this.#emit();
    void this.#persist().catch(error => this.#storageError(error));
    return {
      approvalPolicy: this.binding?.approvalPolicy ?? null,
      sandbox: this.binding?.sandbox ?? null,
      autoApprove: this.#autoApprove,
    };
  }

  async probe({ alias } = {}) {
    if (typeof alias !== 'string' || !alias.trim()) throw new BridgeError('invalid_ssh_alias', 'Enter the SSH host alias.');
    sshArguments('ssh', alias.trim());
    const subprocess = this.subprocess;
    if (!subprocess) throw new BridgeError('probe_unavailable', 'Connection probing is unavailable in this profile.');
    let executable;
    try {
      executable = await subprocess.resolveExecutable('ssh');
    } catch (error) {
      throw new BridgeError('probe_failed', (error?.message || 'OpenSSH is unavailable.').slice(0, 600));
    }
    let handle;
    try {
      handle = subprocess.spawn({
        argv: [executable, '-T', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ForwardAgent=no',
          '-o', 'ConnectTimeout=10', '-o', 'ClearAllForwardings=yes', alias.trim(), SSH_PROBE],
        cwd: process.cwd(),
        stdio: { stdin: 'ignore', stdout: { maxBytes: 64 * 1024 }, stderr: { maxBytes: 8 * 1024 } },
        graceMs: 1000,
        signal: AbortSignal.timeout(PROBE_TIMEOUT),
      });
    } catch (error) {
      throw new BridgeError('probe_failed', (error?.message || 'The SSH probe could not start.').slice(0, 600));
    }
    let outcome;
    try {
      outcome = await handle.done;
    } catch (error) {
      throw new BridgeError('probe_failed', (error?.message || 'The SSH probe failed.').slice(0, 600));
    }
    const stdout = handle.collected?.stdout?.readFrom(0)?.text ?? '';
    const stderr = handle.collected?.stderr?.readFrom(0)?.text ?? '';
    if (outcome.exitCode !== 0) {
      const fallback = outcome.exitCode === null || outcome.exitCode === undefined
        ? 'The SSH probe timed out or was interrupted.' : 'SSH exited with code ' + outcome.exitCode + '.';
      throw new BridgeError('probe_failed', (stderr.trim() || fallback).slice(0, 600));
    }
    const read = key => new RegExp('__(?:' + key + ')__=([^\\n]*)', 'u').exec(stdout)?.[1]?.trim() ?? '';
    const version = read('VERSION');
    if (!version) throw new BridgeError('probe_failed', 'codex CLI was not found on the remote host.');
    return { ok: true, version, loggedIn: read('AUTH') === 'yes', codexHome: read('HOME') || null, ssh: { ok: true } };
  }

  async compact() {
    const connection = this.#connection;
    if (!connection?.ready || !this.binding) throw new BridgeError('not_connected', 'Connect to Codex first.');
    if (this.#turn || this.#switching) throw new BridgeError('turn_busy', 'Wait for the current turn or conversation switch.');
    try {
      await connection.rpc.request('thread/compact/start', { threadId: this.binding.threadId }, 120_000);
      this.#notice('compacted', 'The conversation context was compacted.');
    } catch (error) {
      if (error?.rpcCode === -32601) throw new BridgeError('compact_failed', 'This Codex version does not support manual compaction.');
      throw error instanceof BridgeError ? error : new BridgeError('compact_failed', describe(error).detail);
    }
    return {};
  }

  async fork({ threadId } = {}) {
    const switching = this.#startThreadSwitch();
    const { connection, prior } = switching;
    try {
      const target = threadId ?? prior.threadId;
      if (!validId(target)) throw new BridgeError('invalid_request', 'Choose a conversation to fork.');
      const owned = this.#threads.find(thread => thread.threadId === target && sameWorkspace(thread, prior));
      if (!owned) throw new BridgeError('invalid_thread', 'Choose a conversation started by this bridge for this workspace and mode.');
      const response = await connection.rpc.request('thread/fork', { threadId: target, excludeTurns: true }, 90_000);
      this.#assertThreadSwitch(switching);
      const newId = response?.thread?.id;
      if (!validId(newId)) throw new BridgeError('invalid_thread', 'Codex returned an unexpected thread ID.');
      const { lastUsedAt, name, preview, ...binding } = threadBinding(owned);
      const next = { ...binding, threadId: newId, commandToolEnabled: owned.native === true ? false : true,
        ...selectionFromResponse(response, owned) };
      await this.#storeThread(connection, next, [], {
        ...emptyMeta(),
        thread: { id: newId, name: typeof response?.thread?.name === 'string' && response.thread.name
          ? response.thread.name.slice(0, MAX_THREAD_NAME) : owned.name ?? null,
        preview: '', model: next.model ?? null, approvalPolicy: next.approvalPolicy ?? null,
        sandbox: next.sandbox ?? null },
      });
      this.#notice('forked', 'Forked this conversation into a new thread.');
    } catch (error) {
      if (error?.rpcCode === -32601) throw new BridgeError('fork_failed', 'This Codex version does not support forking conversations.');
      if (error instanceof BridgeError) throw error;
      throw new BridgeError('fork_failed', describe(error).detail);
    } finally {
      this.#finishThreadSwitch(switching);
    }
    return this.snapshot();
  }

  async threadAction({ threadId, action, name } = {}) {
    const connection = this.#connection;
    if (!connection?.ready || !this.binding) throw new BridgeError('not_connected', 'Connect to Codex first.');
    if (!validId(threadId)) throw new BridgeError('invalid_request', 'Choose a conversation.');
    if (this.#turn || this.#switching) throw new BridgeError('turn_busy', 'Wait for the current turn or conversation switch.');
    const owned = this.#threads.find(thread => thread.threadId === threadId && sameWorkspace(thread, this.binding));
    if (!owned) throw new BridgeError('invalid_thread', 'Choose a conversation started by this bridge for this workspace and mode.');
    const wrap = code => error => {
      if (error instanceof BridgeError) throw error;
      throw new BridgeError(code, describe(error).detail);
    };
    if (action === 'rename') {
      const value = typeof name === 'string' ? name.trim() : '';
      if (!value || value.length > MAX_THREAD_NAME) throw new BridgeError('invalid_request', 'Enter a conversation name.');
      try {
        await connection.rpc.request('thread/name/set', { threadId, name: value }, 30_000);
      } catch (error) {
        wrap('rename_failed')(error);
      }
      this.#threads = this.#threads.map(thread => thread.threadId === threadId && sameWorkspace(thread, this.binding)
        ? { ...thread, name: value } : thread);
      if (this.binding.threadId === threadId) {
        this.meta.thread = { ...(this.meta.thread ?? { id: threadId }), name: value };
      }
      this.#emit();
      void this.#persist().catch(error => this.#storageError(error));
      return {};
    }
    if (action === 'archive' || action === 'unarchive') {
      if (action === 'archive' && this.binding.threadId === threadId) {
        throw new BridgeError('invalid_thread', 'Start another conversation before archiving this one.');
      }
      try {
        await connection.rpc.request(action === 'archive' ? 'thread/archive' : 'thread/unarchive', { threadId }, 30_000);
      } catch (error) {
        wrap('archive_failed')(error);
      }
      if (action === 'archive') this.#archived.add(threadId);
      else this.#archived.delete(threadId);
      this.#emit();
      void this.#persist().catch(error => this.#storageError(error));
      return {};
    }
    if (action === 'delete') {
      if (this.binding.threadId === threadId) throw new BridgeError('invalid_thread', 'Start another conversation before deleting this one.');
      try {
        await connection.rpc.request('thread/delete', { threadId }, 30_000);
      } catch (error) {
        wrap('delete_failed')(error);
      }
      this.#threads = this.#threads.filter(thread => thread.threadId !== threadId);
      this.#archived.delete(threadId);
      this.#emit();
      void this.#persist().catch(error => this.#storageError(error));
      return {};
    }
    throw new BridgeError('invalid_request', 'Unknown conversation action.');
  }

  async mentionEntries({ query = '', limit = 60 } = {}) {
    if (typeof query !== 'string' || query.length > 160) {
      throw new BridgeError('invalid_request', 'Enter a shorter mention search.');
    }
    const size = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 200) : 60;
    if (!this.binding) throw new BridgeError('not_connected', 'Connect to Codex first.');
    const root = await resolveWorkspace(this.binding.workspace);
    let cache = this.#mentionCache;
    if (!cache || cache.root !== root || Date.now() - cache.at > 60_000) {
      cache = { root, at: Date.now(), entries: await collectWorkspaceEntries(root) };
      this.#mentionCache = cache;
    }
    const trimmed = query.trim();
    // An empty query lists shallow entries first so the popup opens with useful, nearby paths.
    const pool = trimmed
      ? filterWorkspaceEntries(cache.entries, trimmed, size)
      : cache.entries
        .slice()
        .sort((left, right) => left.path.split('/').length - right.path.split('/').length
          || left.path.localeCompare(right.path))
        .slice(0, size);
    const entries = pool.map(entry => ({ path: entry.path, kind: entry.kind }));
    const mcp = this.#connection?.details?.mcp ?? this.meta.mcp ?? [];
    const plugins = (Array.isArray(mcp) ? mcp : [])
      .filter(server => server?.runtimeStatus === 'connected' && typeof server.name === 'string')
      .slice(0, 12)
      .map(server => ({ name: server.name, kind: 'plugin', detail: (server.toolCount ?? 0) + ' tools' }));
    return { entries, plugins };
  }

  async listDirectories({ path: candidate } = {}) {
    return listDirectories(candidate ?? this.binding?.workspace);
  }

  async mcpServers() {
    const connection = this.#connection;
    if (!connection?.ready) throw new BridgeError('not_connected', 'Connect to Codex first.');
    try {
      const response = await connection.rpc.request('mcpServerStatus/list', { limit: 60 }, 20_000, optionalRequest);
      if (this.#connection !== connection) throw new BridgeError('not_connected', 'The connection closed while reading MCP servers.');
      const servers = normalizeMcpServers(response?.data);
      connection.details.mcp = servers;
      this.meta.mcp = servers;
      this.#emit();
      void this.#persist().catch(error => this.#storageError(error));
      return servers;
    } catch (error) {
      if (error instanceof BridgeError) throw error;
      throw new BridgeError('mcp_failed', describe(error).detail);
    }
  }

  async listThreads({ limit = 20, search, includeArchived = false } = {}) {
    const connection = this.#connection;
    if (!connection?.ready) throw new BridgeError('not_connected', 'Connect to Codex first.');
    const binding = this.binding;
    const owned = this.#threads.filter(thread => sameWorkspace(thread, binding));
    if (!owned.length) return [];
    const count = Number.isInteger(limit) ? Math.min(MAX_THREADS, Math.max(1, limit)) : 20;
    const term = typeof search === 'string' && search.trim() ? search.trim().slice(0, 200) : undefined;
    const response = await connection.rpc.request('thread/list', {
      limit: MAX_THREADS,
      sortKey: 'updated_at',
      sortDirection: 'desc',
      ...(term ? { searchTerm: term } : {}),
    }, 30_000, optionalRequest);
    if (this.#connection !== connection) throw new BridgeError('not_connected', 'The connection closed while reading conversation history.');
    const remote = new Map((Array.isArray(response?.data) ? response.data : [])
      .filter(thread => isRecord(thread) && validId(thread.id))
      .map(thread => [thread.id, thread]));
    const needle = term?.toLowerCase();
    return owned.filter(thread => !needle || remote.has(thread.threadId)
      || [thread.name, thread.preview, thread.threadId].some(value => value?.toLowerCase().includes(needle)))
      .filter(thread => includeArchived === true || !this.#archived.has(thread.threadId))
      .slice(0, count)
      .map(thread => {
        const metadata = remote.get(thread.threadId);
        return {
          id: thread.threadId,
          name: typeof metadata?.name === 'string' && metadata.name ? metadata.name.slice(0, MAX_THREAD_NAME) : thread.name ?? null,
          preview: typeof metadata?.preview === 'string' ? metadata.preview.slice(0, 240) : thread.preview ?? '',
          model: thread.model ?? null,
          updatedAt: Number.isFinite(metadata?.updatedAt) ? metadata.updatedAt : Math.floor(thread.lastUsedAt / 1000),
          archived: this.#archived.has(thread.threadId),
        };
      });
  }

  async resumeThread(threadId) {
    if (!validId(threadId)) throw new BridgeError('invalid_request', 'Choose a conversation from the list.');
    const switching = this.#startThreadSwitch();
    const { connection, prior } = switching;
    try {
      const owned = this.#threads.find(thread => thread.threadId === threadId && sameWorkspace(thread, prior));
      if (!owned) throw new BridgeError('invalid_thread', 'Choose a conversation started by this bridge for this workspace and mode.');
      if (prior.threadId !== threadId) {
        let response;
        try {
          response = await connection.rpc.request('thread/resume', {
            threadId, excludeTurns: true, ...threadPermissions(prior),
          }, 60_000);
        } catch (error) {
          if (!isMissingThreadError(error)) throw error;
          this.#threads = this.#threads.filter(thread => thread.threadId !== threadId);
          await this.#persist();
          throw new BridgeError('invalid_thread', 'This conversation no longer exists on the Codex host. Start a new conversation.');
        }
        this.#assertThreadSwitch(switching);
        if (response?.thread?.id !== threadId) throw new BridgeError('invalid_thread', 'Codex returned an unexpected thread ID.');
        const items = await readThreadHistory(connection.rpc, threadId);
        this.#assertThreadSwitch(switching);
        const binding = { ...threadBinding(owned), ...selectionFromResponse(response, owned) };
        const sourceName = response.thread.name;
        await this.#storeThread(connection, binding, items, this.#threadMeta(binding, sourceName ?? owned.name));
      }
    } finally {
      this.#finishThreadSwitch(switching);
    }
    return this.snapshot();
  }

  async newThread() {
    const switching = this.#startThreadSwitch();
    const { connection, prior } = switching;
    try {
      const native = prior.native === true;
      const params = native
        ? { developerInstructions: NATIVE_INSTRUCTIONS, environments: [connection.environment], ...threadPermissions(prior) }
        : { developerInstructions: SERVER_INSTRUCTIONS, dynamicTools: toolDefinitions, ...threadPermissions(prior) };
      if (prior.model) params.model = prior.model;
      const response = await connection.rpc.request('thread/start', params, 60_000);
      this.#assertThreadSwitch(switching);
      const threadId = response?.thread?.id;
      if (!validId(threadId)) throw new BridgeError('invalid_thread', 'Codex returned an unexpected thread ID.');
      const binding = { ...prior, threadId, commandToolEnabled: !native, ...selectionFromResponse(response, prior) };
      await this.#storeThread(connection, binding, [], this.#threadMeta(binding, response.thread.name));
    } finally {
      this.#finishThreadSwitch(switching);
    }
    return this.snapshot();
  }

  #startThreadSwitch() {
    const connection = this.#connection;
    if (!connection?.ready) throw new BridgeError('not_connected', 'Connect to Codex first.');
    if (this.#turn || this.#switching) throw new BridgeError('turn_busy', 'Wait for the current turn or conversation switch.');
    const switching = { connection, prior: this.binding };
    this.#switching = switching;
    this.#emit();
    return switching;
  }

  #assertThreadSwitch(switching) {
    if (this.#switching !== switching || this.#connection !== switching.connection || switching.connection.controller.signal.aborted) {
      throw new BridgeError('not_connected', 'The connection closed while switching conversations.');
    }
  }

  #finishThreadSwitch(switching) {
    if (this.#switching !== switching) return;
    this.#switching = undefined;
    this.#emit();
  }

  #threadMeta(binding, sourceName) {
    return {
      ...emptyMeta(),
      thread: { id: binding.threadId, name: typeof sourceName === 'string' && sourceName ? sourceName.slice(0, MAX_THREAD_NAME) : null,
        preview: '', model: binding.model ?? null, approvalPolicy: binding.approvalPolicy ?? null,
        sandbox: binding.sandbox ?? null },
    };
  }

  forgetConnection({ alias, workspace } = {}) {
    if (typeof alias !== 'string' || typeof workspace !== 'string' || !alias || !workspace) {
      throw new BridgeError('invalid_request', 'Choose a saved connection.');
    }
    if (this.#switching || (this.#connection && !this.#connection.ready)) {
      throw new BridgeError('turn_busy', 'Wait for the current conversation switch.');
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
    const wasReady = connection.ready === true;
    this.#connection = undefined;
    if (this.#switching?.connection === connection) this.#switching = undefined;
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
    if (wasReady && this.#canReconnect()) this.#scheduleReconnect();
    return closing;
  }

  #canReconnect() {
    return !this.#disposed && !this.#manualDisconnect && !!this.binding && !this.#reconnect;
  }

  #scheduleReconnect() {
    if (!this.#canReconnect()) return;
    this.#reconnect = { attempt: 0, delayMs: 0, timer: null };
    this.#emit();
    this.#reconnectStep();
  }

  #reconnectStep() {
    const state = this.#reconnect;
    if (!state) return;
    if (state.attempt >= this.#reconnectMax) {
      this.#reconnect = null;
      this.error = { code: 'reconnect_failed', detail: 'The SSH connection could not be restored.',
        hint: 'Check the host alias and the network, then connect again.' };
      this.#emit();
      return;
    }
    state.attempt += 1;
    state.delayMs = this.#reconnectDelays[Math.min(state.attempt - 1, this.#reconnectDelays.length - 1)];
    this.#emit();
    state.timer = setTimeout(() => { void this.#reconnectAttempt(state); }, state.delayMs);
    state.timer.unref?.();
  }

  async #reconnectAttempt(state) {
    if (this.#reconnect !== state || this.#connection || this.#disposed) return;
    const binding = this.binding;
    if (!binding) return;
    try {
      await this.connect({
        alias: binding.alias, workspace: binding.workspace, fresh: false, native: binding.native === true,
        model: binding.model, effort: binding.effort, approvalPolicy: binding.approvalPolicy, sandbox: binding.sandbox,
      });
      if (this.#reconnect === state) {
        this.#reconnect = null;
        this.error = null;
        this.#emit();
      }
    } catch (error) {
      if (this.#disposed || this.#manualDisconnect) return;
      // connect() cancels any scheduled retry; this attempt owns the loop, so restore it.
      if (this.#reconnect !== state) {
        if (this.#connection) return;
        this.#reconnect = state;
      }
      if (state.attempt >= this.#reconnectMax) {
        this.#reconnect = null;
        this.error = {
          code: 'reconnect_failed',
          detail: typeof error?.message === 'string' && error.message
            ? error.message.slice(0, 600) : 'The connection could not be restored.',
          hint: 'Check the SSH host and the network, then connect again.',
        };
        this.#emit();
      } else {
        this.#reconnectStep();
      }
    }
  }

  #clearReconnect() {
    if (this.#reconnect?.timer) clearTimeout(this.#reconnect.timer);
    this.#reconnect = null;
  }

  #notification(connection, method, params) {
    if (this.#connection !== connection || !connection.ready || !isRecord(params)) return;
    const binding = this.binding;
    if (method === 'account/updated') {
      void this.#refreshDetails(connection);
      return;
    }
    if (typeof params.threadId === 'string' && binding && params.threadId !== binding.threadId) return;
    if (method === 'thread/name/updated') {
      if (binding && !this.#switching) {
        this.meta.thread = {
          id: binding?.threadId ?? params.threadId ?? null,
          name: typeof params.threadName === 'string' && params.threadName ? params.threadName.slice(0, MAX_THREAD_NAME) : null,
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
      if (!isRecord(threadSettings) || !binding || this.#switching) return;
      const next = { ...binding };
      if (typeof threadSettings.model === 'string' && threadSettings.model) next.model = threadSettings.model;
      if (typeof threadSettings.effort === 'string' && threadSettings.effort) next.effort = threadSettings.effort;
      if (typeof threadSettings.approvalPolicy === 'string' && validApproval(threadSettings.approvalPolicy)) {
        next.approvalPolicy = threadSettings.approvalPolicy;
      }
      const sandboxMode = sandboxModeFromPolicy(threadSettings.sandboxPolicy);
      if (sandboxMode) next.sandbox = sandboxMode;
      if (next.model === binding.model && next.effort === binding.effort
        && next.approvalPolicy === binding.approvalPolicy && next.sandbox === binding.sandbox) return;
      this.binding = next;
      this.meta.thread = { ...(this.meta.thread ?? { id: binding.threadId }), model: next.model ?? null };
      this.#rememberBinding(next);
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
        connection.rpc.request('account/read', {}, 20_000, optionalRequest),
        connection.rpc.request('account/rateLimits/read', {}, 20_000, optionalRequest),
      ]);
      if (this.#connection !== connection) return;
      if (account.status === 'fulfilled') connection.details.account = normalizeAccount(account.value);
      if (limits.status === 'fulfilled') connection.details.rateLimits = normalizeRateLimits(limits.value);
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
        if (this.#autoApprove) {
          item.autoApproved = true;
        } else {
          item.status = 'approval';
          const approval = this.#approval(item.id, signal);
          this.#emit();
          const decision = await approval;
          if (decision !== 'approved') throw new BridgeError(decision, 'The desktop operation did not receive approval.');
        }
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

  #notice(code, text) {
    this.#add({ id: randomUUID(), kind: 'notice', code: String(code).slice(0, 40), text: String(text).slice(0, 1600) });
    const notices = this.items.filter(item => item.kind === 'notice');
    if (notices.length > MAX_NOTICES) {
      const oldest = this.items.indexOf(notices[0]);
      if (oldest !== -1) this.items.splice(oldest, 1);
    }
    this.#emit();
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
      ...(binding.approvalPolicy ? { approvalPolicy: binding.approvalPolicy } : {}),
      ...(binding.sandbox ? { sandbox: binding.sandbox } : {}),
      lastUsedAt: Date.now(),
    };
    return [entry, ...this.settings.filter(item => !(item.alias === entry.alias && item.workspace === entry.workspace))]
      .slice(0, MAX_CONNECTIONS);
  }

  #rememberThread(binding, items, meta) {
    const sameThread = thread => thread.threadId === binding.threadId && sameWorkspace(thread, binding);
    const previous = this.#threads.find(sameThread);
    const firstMessage = items.find(item => item.kind === 'user' && typeof item.text === 'string');
    const name = typeof meta?.thread?.name === 'string' ? meta.thread.name.slice(0, MAX_THREAD_NAME) : previous?.name;
    const preview = previous?.preview ?? firstMessage?.text?.slice(0, 240);
    const entry = { ...binding, lastUsedAt: Date.now(), ...(name ? { name } : {}), ...(preview ? { preview } : {}) };
    return [entry, ...this.#threads.filter(thread => !sameThread(thread))].slice(0, MAX_SAVED_THREADS);
  }

  #rememberBinding(binding) {
    this.settings = this.#remember(binding);
    this.#threads = this.#rememberThread(binding, this.items, this.meta);
  }

  async #storeThread(connection, binding, items, meta) {
    const settings = this.#remember(binding);
    const threads = this.#rememberThread(binding, items, meta);
    connection.saving = this.#persist(binding, items, { settings, threads, meta }).then(() => {
      this.binding = binding;
      this.items = items;
      this.meta = meta;
      this.settings = settings;
      this.#threads = threads;
      if (connection.controller.signal.aborted) this.#emit();
      else this.error = null;
    });
    await connection.saving;
    connection.controller.signal.throwIfAborted();
  }

  #persist(binding = this.binding, items = this.items, { settings = this.settings, threads = this.#threads, meta = this.meta } = {}) {
    while (this.#calls.size > MAX_SAVED_CALLS) this.#calls.delete(this.#calls.keys().next().value);
    return this.store.save({
      version: 4,
      binding,
      items: items.map(item => {
        const { liveOutput, change, ...rest } = item;
        if (rest.kind === 'image') delete rest.url;
        return rest;
      }),
      calls: [...this.#calls],
      settings: { connections: settings, threads, autoApprove: this.#autoApprove },
      meta: { ...meta, archived: [...this.#archived] },
    });
  }

  #storageError(error) {
    this.error = describe(error, 'storage_failed');
    this.#emit();
  }
}
