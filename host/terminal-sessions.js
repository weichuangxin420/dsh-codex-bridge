import { BridgeError } from './errors.js';

const MAX_OUTPUT_CHARS = 12 * 1024;
const MAX_RETAINED = 48;
const MAX_ACTIVE = 16;
const MAX_ACTIVE_PER_WORKSPACE = 8;
const MAX_INPUT_BYTES = 8 * 1024;
const MAX_QUEUED_INPUT = 4 * MAX_INPUT_BYTES;
const OUTPUT_REFRESH_MS = 90;

function inScope(record, scope) {
  return record.scope.alias === scope?.alias && record.scope.workspace === scope?.workspace;
}

function inputValid(text) {
  return typeof text === 'string' && text.length > 0 && text.isWellFormed() && Buffer.byteLength(text) <= MAX_INPUT_BYTES;
}

export function createTerminalSessions({ start, onChange = () => {} }) {
  const records = new Map();
  let disposed = false;

  function find(scope, id) {
    const record = records.get(id);
    if (!record || !inScope(record, scope)) {
      throw new BridgeError('terminal_not_found', 'The terminal session is not available in this workspace.');
    }
    return record;
  }

  function trimRecords() {
    while (records.size >= MAX_RETAINED) {
      const previous = [...records.values()].find(entry => entry.state.finishedAt !== null);
      if (!previous) break;
      records.delete(previous.state.id);
    }
  }

  function requestStop(record) {
    if (record.state.finishedAt !== null || record.controller.signal.aborted) return false;
    record.state.status = 'stopping';
    record.state.inputOpen = false;
    record.controller.abort();
    onChange();
    return true;
  }

  async function launch(record, options, approvalSignal, { onChunk, onOutput }) {
    const { state, controller } = record;
    const channels = new Set();
    let outputTimer;
    function flushOutput() {
      clearTimeout(outputTimer);
      outputTimer = undefined;
      onOutput?.({ text: state.output, truncated: state.truncated });
      onChange();
    }
    function append(stream, text) {
      if (state.finishedAt !== null || !['stdout', 'stderr', 'pty'].includes(stream) || typeof text !== 'string' || !text) return;
      channels.add(stream);
      const combined = state.output + text;
      state.truncated ||= combined.length > MAX_OUTPUT_CHARS;
      state.output = combined.slice(-MAX_OUTPUT_CHARS).replace(/^[\udc00-\udfff]/u, '');
      onChunk?.(stream, text);
      outputTimer ??= setTimeout(flushOutput, OUTPUT_REFRESH_MS);
    }
    const cancelStartup = () => requestStop(record);
    approvalSignal.addEventListener('abort', cancelStartup, { once: true });
    try {
      approvalSignal.throwIfAborted();
      record.handle = await start({
        command: state.command, workdir: state.workdir, root: record.scope.workspace, tty: state.tty,
        pipeStdin: options.pipeStdin, timeoutMs: options.timeoutMs, signal: controller.signal, onChunk: append,
      });
      // The active process now belongs to DSH, independent of the SSH peer and its turn.
      approvalSignal.removeEventListener('abort', cancelStartup);
      if (controller.signal.aborted) {
        await record.handle.stop();
      } else {
        state.status = 'running';
        state.inputOpen = state.interactive;
        state.startedAt = Date.now();
        onChange();
      }
      const result = await record.handle.result();
      if (!channels.has('pty') && !channels.has('stdout')) append(state.tty ? 'pty' : 'stdout', result.stdout);
      if (!channels.has('stderr')) append('stderr', result.stderr);
      state.exitCode = Number.isInteger(result.exitCode) ? result.exitCode : null;
      state.timedOut = result.timedOut === true;
      state.aborted = !state.timedOut && result.aborted === true;
      state.truncated ||= result.truncated === true;
      state.status = state.timedOut ? 'timedOut' : state.aborted ? 'stopped'
        : state.exitCode === null ? 'unknown' : state.exitCode === 0 ? 'completed' : 'failed';
      return { ...result, exitCode: state.exitCode, timedOut: state.timedOut, aborted: state.aborted, truncated: state.truncated };
    } catch (error) {
      // A lost driver after launch cannot confirm that the process stopped.
      const stateUnknown = error?.code === 'terminal_outcome_unknown'
        || (record.handle && error?.code !== 'sandbox_unavailable');
      state.aborted = !stateUnknown && (controller.signal.aborted || approvalSignal.aborted);
      state.status = stateUnknown ? 'unknown' : state.aborted ? 'stopped' : 'failed';
      throw error;
    } finally {
      approvalSignal.removeEventListener('abort', cancelStartup);
      state.finishedAt = Date.now();
      state.inputOpen = false;
      record.handle = null;
      flushOutput();
    }
  }

  function run(scope, options, approvalSignal, callbacks = {}) {
    approvalSignal.throwIfAborted();
    if (disposed) throw new BridgeError('terminal_unavailable', 'The local terminal service is stopping.');
    const active = [...records.values()].filter(record => record.state.finishedAt === null);
    if (active.length >= MAX_ACTIVE || active.filter(record => inScope(record, scope)).length >= MAX_ACTIVE_PER_WORKSPACE) {
      throw new BridgeError('terminal_limit', 'Stop an active local session before starting another.');
    }
    if (records.has(options.id)) throw new BridgeError('terminal_unavailable', 'The local terminal ID is already in use.');
    trimRecords();
    const record = {
      scope: { alias: scope.alias, workspace: scope.workspace },
      controller: new AbortController(),
      queuedInput: 0,
      writing: Promise.resolve(),
      state: {
        id: options.id, command: options.command, workdir: options.workdir,
        interactive: options.tty || options.pipeStdin, tty: options.tty, inputOpen: false,
        status: 'starting', output: '', truncated: false, exitCode: null, timedOut: false, aborted: false,
        startedAt: null, finishedAt: null,
      },
    };
    records.set(options.id, record);
    onChange();
    record.done = launch(record, options, approvalSignal, callbacks);
    return record.done;
  }

  async function write(scope, id, text) {
    if (!inputValid(text)) throw new BridgeError('invalid_terminal_input', 'Enter between 1 byte and 8 KiB of terminal input.');
    const record = find(scope, id);
    if (!record.state.inputOpen) return false;
    const bytes = Buffer.byteLength(text);
    if (record.queuedInput + bytes > MAX_QUEUED_INPUT) {
      throw new BridgeError('terminal_input_busy', 'Wait for the local terminal to consume its queued input.');
    }
    record.queuedInput += bytes;
    const pending = record.writing.then(async () => {
      if (!record.state.inputOpen) return false;
      try {
        if ((await record.handle.write(text)) !== false) return true;
      } catch (error) {
        if (!['terminal_input_closed', 'EPIPE', 'ERR_STREAM_DESTROYED', 'ERR_STREAM_WRITE_AFTER_END'].includes(error?.code)) throw error;
      }
      record.state.inputOpen = false;
      onChange();
      return false;
    });
    record.writing = pending.catch(() => false);
    try {
      return await pending;
    } finally {
      record.queuedInput -= bytes;
    }
  }

  async function interrupt(scope, id) {
    const record = find(scope, id);
    if (record.state.status === 'running' && typeof record.handle?.interrupt === 'function') {
      return record.handle.interrupt();
    }
    return requestStop(record);
  }

  return {
    run,
    list(scope) {
      return [...records.values()].filter(record => inScope(record, scope)).reverse().map(record => ({ ...record.state }));
    },
    status(scope, id) {
      return find(scope, id).state.status;
    },
    write,
    interrupt,
    stop: (scope, id) => requestStop(find(scope, id)),
    async dispose() {
      disposed = true;
      for (const record of records.values()) requestStop(record);
      await Promise.allSettled([...records.values()].map(record => record.done));
    },
  };
}
