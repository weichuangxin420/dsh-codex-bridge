import { randomUUID } from 'node:crypto';
import { BridgeError, describe, isRecord } from './errors.js';
import { resolveWorkspace, toolDefinitions } from './local-tools.js';
import { sshArguments } from './rpc.js';

const MAX_ITEMS = 120;
const MAX_SAVED_CALLS = 96;
const MAX_CALLS_PER_TURN = 32;
const MAX_MESSAGE = 36_000;
const MAX_LIVE_OUTPUT = 12 * 1024;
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
      if (item.kind === 'tool' && ['approval', 'running', 'queued'].includes(item.status)) {
        return { ...item, status: 'stopped' };
      }
      return item;
    });
    this.#calls = new Map(saved.calls.slice(-MAX_SAVED_CALLS));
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
    };
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  async connect({ alias, workspace, fresh = false, native = false }) {
    if (this.#disposed) throw new BridgeError('unavailable', 'The plugin is stopping.');
    if (this.#connection) throw new BridgeError('already_connected', 'Disconnect before changing the host or workspace.');
    sshArguments('ssh', alias);
    if (typeof fresh !== 'boolean' || typeof native !== 'boolean') throw new BridgeError('invalid_request', 'Connection modes must be boolean.');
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
        clientInfo: { name: 'dsh_codex_bridge', title: 'DSH Codex Bridge', version: '0.3.0' },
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
      const binding = resume ? previous : { alias, workspace: root, threadId, scope, commandToolEnabled: !native, ...(native ? { native } : {}) };
      const items = resume ? this.items : [];
      connection.saving = this.#persist(binding, items).then(() => {
        this.binding = binding;
        this.items = items;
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
    const turn = this.#turn;
    if (turn?.connection !== connection || params?.threadId !== this.binding?.threadId) return;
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
    }
    if (method === 'item/completed' && params.item?.type === 'agentMessage'
      && validId(params.item.id) && typeof params.item.text === 'string') {
      this.#assistant(params.item.id, params.item.text, true);
    }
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

  #persist(binding = this.binding, items = this.items) {
    while (this.#calls.size > MAX_SAVED_CALLS) this.#calls.delete(this.#calls.keys().next().value);
    return this.store.save({ version: 2, binding, items: items.map(({ liveOutput, change, ...item }) => item), calls: [...this.#calls] });
  }

  #storageError(error) {
    this.error = describe(error, 'storage_failed');
    this.#emit();
  }
}
