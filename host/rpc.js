import { StringDecoder } from 'node:string_decoder';
import { setTimeout as delay } from 'node:timers/promises';
import { BridgeError, isRecord } from './errors.js';

// One JSON-RPC message may carry image data URLs; the queue budget bounds total unflushed input.
const MAX_LINE = 16 * 1024 * 1024;
const MAX_QUEUE = 32 * 1024 * 1024;
// Reasoning summaries are opt-in for the CLI; enable them so the desktop can show "thinking".
// Ask Codex for reasoning summaries; older app-server builds still stream only encrypted reasoning.
const APP_SERVER_COMMAND = ['env', 'CODEX_EXEC_SERVER_URL=none', 'codex',
  '-c', 'model_reasoning_summary=auto', 'app-server', '--listen', 'stdio://'];

function sshTargetArguments(executable, alias, options) {
  if (typeof alias !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(alias)) {
    throw new BridgeError('invalid_ssh_alias', 'Use an OpenSSH host alias without a user name, port, or spaces.');
  }
  return [
    executable, '-T', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes',
    '-o', 'ForwardAgent=no', '-o', 'ConnectTimeout=10',
    '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=2', ...options, alias,
  ];
}

export function sshArguments(executable, alias) {
  return [...sshTargetArguments(executable, alias, ['-o', 'ClearAllForwardings=yes']), ...APP_SERVER_COMMAND];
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

  request(method, params, timeout = 25_000, { fatalTimeout = true } = {}) {
    if (this.#closed) return Promise.reject(new BridgeError('ssh_disconnected', 'The connection is closed.'));
    const id = ++this.#id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const error = new BridgeError('rpc_timeout', method + ' timed out.');
        if (fatalTimeout) {
          this.close(error);
        } else if (this.#pending.delete(id)) {
          reject(error);
        }
      }, timeout);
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
      if (Buffer.byteLength(line) > MAX_LINE) {
        this.close(new BridgeError('rpc_backpressure', 'The SSH message exceeded the size limit.'));
        return;
      }
      if (this.handle.stdin.writableLength + Buffer.byteLength(line) > MAX_QUEUE) {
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
    if (message.error) {
      const error = new BridgeError('codex_error', String(message.error.message || 'Codex rejected the request.'));
      if (Number.isSafeInteger(message.error.code)) error.rpcCode = message.error.code;
      request.reject(error);
    } else {
      request.resolve(message.result);
    }
  }
}

export async function connectSsh(subprocess, alias, cwd, signal, callbacks) {
  const executable = await subprocess.resolveExecutable('ssh');
  signal.throwIfAborted();
  return spawnSshRpc(subprocess, sshArguments(executable, alias), cwd, signal, callbacks);
}

async function spawnSshRpc(subprocess, argv, cwd, signal, callbacks) {
  const handle = subprocess.spawn({
    argv,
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

async function checkNativeSshConfiguration(subprocess, argv, cwd, signal, localPort) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(10_000)]);
  const probe = subprocess.spawn({
    argv: [argv[0], '-G', ...argv.slice(1)],
    cwd,
    stdio: { stdin: 'ignore', stdout: { maxBytes: 64 * 1024 }, stderr: { maxBytes: 4096 } },
    graceMs: 1000,
    signal: deadline,
  });
  let result;
  try {
    result = await probe.done;
  } catch {
    signal.throwIfAborted();
    throw new BridgeError('native_ssh_config_failed', 'OpenSSH could not inspect the selected host configuration.');
  }
  signal.throwIfAborted();
  const config = probe.collected?.stdout?.readFrom(0);
  if (result.exitCode !== 0 || deadline.aborted || !config || config.lossy) {
    throw new BridgeError('native_ssh_config_failed', 'OpenSSH could not inspect the selected host configuration.');
  }
  const options = config.text.split(/\r?\n/u).map(line => line.trim().replace(/\s+/gu, ' '));
  const forwards = options.filter(line => /^(localforward|remoteforward|dynamicforward) /u.test(line));
  const expected = 'remoteforward 127.0.0.1:0 127.0.0.1:' + localPort;
  if (forwards.length !== 1 || forwards[0].replaceAll('[127.0.0.1]', '127.0.0.1') !== expected) {
    throw new BridgeError('native_ssh_forward_conflict',
      'Choose an SSH host alias that allows forwarding and has no preconfigured local or remote forwards.');
  }
}

async function waitForRemotePort(rpc, signal, localPort) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(15_000)]);
  const read = rpc.handle.collected?.stderr;
  const announcement = new RegExp('^Allocated port (\\d{1,5}) for remote forward to 127\\.0\\.0\\.1:'
    + localPort + '\\r?(?=\\n)', 'mu');
  try {
    while (!rpc.closed) {
      deadline.throwIfAborted();
      const diagnostic = read?.readFrom(0);
      const match = announcement.exec(diagnostic?.text ?? '');
      if (match && !diagnostic.lossy) {
        const remotePort = Number(match[1]);
        if (remotePort >= 1 && remotePort <= 65535) return remotePort;
        break;
      }
      await delay(25, undefined, { signal: deadline });
    }
  } catch (error) {
    signal.throwIfAborted();
    if (!deadline.aborted) throw error;
  }
  signal.throwIfAborted();
  throw new BridgeError('native_ssh_forward_failed', 'SSH did not confirm the temporary loopback reverse tunnel.');
}

export async function connectNativeSsh(subprocess, alias, cwd, signal, callbacks, localPort) {
  if (!Number.isInteger(localPort) || localPort < 1 || localPort > 65535) {
    throw new BridgeError('invalid_native_port', 'The local executor did not return a valid listening port.');
  }
  const executable = await subprocess.resolveExecutable('ssh');
  signal.throwIfAborted();
  const target = sshTargetArguments(executable, alias, [
    '-o', 'ExitOnForwardFailure=yes', '-o', 'ControlMaster=no', '-o', 'ControlPath=none',
    '-o', 'ControlPersist=no', '-o', 'ForwardX11=no', '-o', 'PermitLocalCommand=no',
    '-o', 'Tunnel=no', '-o', 'ForkAfterAuthentication=no', '-o', 'LogLevel=INFO',
    '-R', '127.0.0.1:0:127.0.0.1:' + localPort,
  ]);
  await checkNativeSshConfiguration(subprocess, target, cwd, signal, localPort);
  signal.throwIfAborted();
  const rpc = await spawnSshRpc(subprocess, [...target, ...APP_SERVER_COMMAND], cwd, signal, callbacks);
  try {
    const remotePort = await waitForRemotePort(rpc, signal, localPort);
    return { rpc, remotePort };
  } catch (error) {
    rpc.close(error);
    await rpc.waitForExit();
    throw error;
  }
}
