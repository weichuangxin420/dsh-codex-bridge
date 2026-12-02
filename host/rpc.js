import { StringDecoder } from 'node:string_decoder';
import { BridgeError, isRecord } from './errors.js';

const MAX_LINE = 2 * 1024 * 1024;

export function sshArguments(executable, alias) {
  if (typeof alias !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(alias)) {
    throw new BridgeError('invalid_ssh_alias', 'Use an OpenSSH host alias without a user name, port, or spaces.');
  }
  return [
    executable, '-T', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes',
    '-o', 'ForwardAgent=no', '-o', 'ClearAllForwardings=yes', '-o', 'ConnectTimeout=10',
    '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=2', alias,
    'env', 'CODEX_EXEC_SERVER_URL=none', 'codex', 'app-server', '--listen', 'stdio://',
  ];
}

/** Bidirectional App Server JSON-RPC over one newline-delimited transport. */
export class JsonlRpc {
  #id = 0;
  #pending = new Map();
  #buffer = '';
  #decoder = new StringDecoder('utf8');
  #closed = false;

  constructor(handle, callbacks) {
    this.handle = handle;
    this.callbacks = callbacks;
    if (!handle.stdin || !handle.stdout) throw new BridgeError('invalid_transport', 'SSH pipes are unavailable.');
    handle.stdout.on('data', chunk => this.#receive(chunk));
    handle.stdout.on('error', error => this.close(error));
    handle.stdin.on('error', error => this.close(error));
    void handle.done.then(
      ({ exitCode, signal }) => {
        const detail = handle.collected?.stderr?.readFrom(0)?.text.trim();
        this.close(new BridgeError('ssh_disconnected', detail || 'SSH closed (' + (exitCode ?? signal ?? 'unknown') + ').'));
      },
      error => this.close(new BridgeError('ssh_failed', error.message)),
    );
  }

  request(method, params, timeout = 25_000) {
    if (this.#closed) return Promise.reject(new BridgeError('ssh_disconnected', 'The connection is closed.'));
    const id = ++this.#id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.close(new BridgeError('rpc_timeout', method + ' timed out.')), timeout);
      this.#pending.set(id, { resolve, reject, timer });
      this.#send({ id, method, params });
    });
  }

  notify(method, params) {
    this.#send({ method, params });
  }

  close(error = new BridgeError('ssh_disconnected', 'The connection was closed.')) {
    if (this.#closed) return;
    this.#closed = true;
    for (const { reject, timer } of this.#pending.values()) {
      clearTimeout(timer);
      reject(error);
    }
    this.#pending.clear();
    this.handle.terminate();
    this.callbacks.close(error);
  }

  async waitForExit() {
    if (!(await this.handle.waitForExit(AbortSignal.timeout(3500)))) {
      throw new BridgeError('shutdown_failed', 'The SSH subprocess did not stop before the deadline.');
    }
  }

  get closed() {
    return this.#closed;
  }

  #send(message) {
    if (this.#closed) return;
    try {
      const line = JSON.stringify(message) + '\n';
      if (this.handle.stdin.writableLength + Buffer.byteLength(line) > MAX_LINE) {
        this.close(new BridgeError('rpc_backpressure', 'The SSH input queue exceeded the size limit.'));
        return;
      }
      this.handle.stdin.write(line);
    } catch (error) {
      this.close(error);
    }
  }

  #receive(chunk) {
    if (this.#closed) return;
    this.#buffer += this.#decoder.write(chunk);
    let newline;
    while (!this.#closed && (newline = this.#buffer.indexOf('\n')) >= 0) {
      const line = this.#buffer.slice(0, newline);
      this.#buffer = this.#buffer.slice(newline + 1);
      if (!line.trim()) continue;
      if (Buffer.byteLength(line) > MAX_LINE) {
        this.close(new BridgeError('rpc_frame_too_large', 'The Codex message exceeded the size limit.'));
        return;
      }
      try {
        const message = JSON.parse(line);
        if (!isRecord(message)) throw new TypeError('Expected a JSON-RPC object.');
        this.#dispatch(message);
      } catch (error) {
        this.close(new BridgeError('invalid_rpc', 'Unexpected App Server output: ' + error.message));
      }
    }
    if (!this.#closed && Buffer.byteLength(this.#buffer) > MAX_LINE) {
      this.close(new BridgeError('rpc_frame_too_large', 'The Codex message exceeded the size limit.'));
    }
  }

  #dispatch(message) {
    if (typeof message.method === 'string') {
      if (message.id === undefined) {
        this.callbacks.notification(message.method, message.params);
        return;
      }
      if (typeof message.id !== 'string' && !Number.isSafeInteger(message.id)) {
        throw new TypeError('Unsupported JSON-RPC request ID.');
      }
      void Promise.resolve().then(() => this.callbacks.request(message.method, message.params)).then(
        result => this.#send({ id: message.id, result }),
        error => this.#send({ id: message.id, error: { code: -32603, message: String(error.message || error).slice(0, 600) } }),
      );
      return;
    }
    const request = this.#pending.get(message.id);
    if (!request) return;
    this.#pending.delete(message.id);
    clearTimeout(request.timer);
    if (message.error) request.reject(new BridgeError('codex_error', String(message.error.message || 'Codex rejected the request.')));
    else request.resolve(message.result);
  }
}

export async function connectSsh(subprocess, alias, cwd, signal, callbacks) {
  const executable = await subprocess.resolveExecutable('ssh');
  signal.throwIfAborted();
  const handle = subprocess.spawn({
    argv: sshArguments(executable, alias),
    cwd,
    stdio: { stdin: 'pipe', stdout: 'pipe', stderr: { maxBytes: 4096 } },
    graceMs: 1000,
    signal,
  });
  try {
    return new JsonlRpc(handle, callbacks);
  } catch (error) {
    void handle.done.catch(() => {
      // The missing transport pipes are the error reported to the caller.
    });
    handle.terminate();
    await handle.waitForExit(AbortSignal.timeout(3500));
    throw error;
  }
}
