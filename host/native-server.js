import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { BridgeError, isRecord } from './errors.js';
import { createNativeFileSystem, resolveNativePath } from './native-fs.js';

const MAX_FRAME = 2 * 1024 * 1024;
const MAX_STREAM = 32 * 1024;
const TIMEOUT_SECONDS = 180;
const MAX_RETAINED_PROCESSES = 32;
const MAX_IN_FLIGHT = 40;
const shell = process.platform === 'win32'
  ? { name: 'powershell', path: 'powershell.exe' }
  : { name: 'bash', path: '/bin/bash' };

function rpcError(rpcCode, message) {
  return Object.assign(new Error(message), { rpcCode });
}

function commandOf({ argv, tty, enforceManagedNetwork, managedNetwork, networkProxy }) {
  if (tty || enforceManagedNetwork || managedNetwork || networkProxy) {
    throw rpcError(-32602, 'This DSH shell supports non-interactive commands without an executor-managed network proxy.');
  }
  if (!Array.isArray(argv) || argv.length < 3 || argv.length > 7 || argv.some(word => typeof word !== 'string')) {
    throw rpcError(-32602, 'Expected a command for the reported desktop shell.');
  }
  const [executable, ...options] = argv.slice(0, -1);
  const switches = options.map(option => option.toLowerCase());
  const name = path.basename(executable).toLowerCase();
  const supported = process.platform === 'win32'
    ? (name === 'powershell.exe' || name === 'powershell') && switches.at(-1) === '-command'
      && switches.slice(0, -1).every(option => ['-nologo', '-noprofile', '-noninteractive'].includes(option))
    : name === 'bash' && switches.length === 1 && ['-c', '-lc', '-cl'].includes(switches[0]);
  if (!supported) throw rpcError(-32602, 'Use the reported desktop shell with a command string.');
  return argv.at(-1);
}

function readProcess(process, params) {
  const afterSeq = params.afterSeq ?? 0;
  const maxBytes = params.maxBytes ?? MAX_STREAM;
  if (!Number.isSafeInteger(afterSeq) || afterSeq < 0 || afterSeq > process.seq
    || !Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw rpcError(-32602, 'Invalid process output cursor.');
  }
  const chunks = [];
  let bytes = 0;
  let lastSeq = afterSeq;
  for (const entry of process.chunks) {
    if (entry.seq <= afterSeq) continue;
    if (chunks.length && bytes + entry.bytes > maxBytes) break;
    const { seq, stream, chunk } = entry;
    chunks.push({ seq, stream, chunk });
    bytes += entry.bytes;
    lastSeq = seq;
  }
  const closed = process.closed && lastSeq >= process.lastOutputSeq;
  return { chunks, nextSeq: (closed ? process.seq : lastSeq) + 1, exited: closed, exitCode: closed ? process.exitCode : null,
    closed, failure: null, sandboxDenied: closed && process.sandboxDenied === true };
}

function openPeer(socket, { root, prepare, approve, sandboxMode }) {
  const info = { shell, cwd: pathToFileURL(root).href, platformOs: process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : 'linux',
    capabilities: {}, executorVersion: '0.0.0' };
  const filesystem = createNativeFileSystem({ root, approve });
  const lifetime = new AbortController();
  const processes = new Map();
  const requests = new Set();
  let sessionId;
  let ready = false;

  const send = message => {
    if (socket.readyState !== WebSocket.OPEN) return;
    if (socket.bufferedAmount > MAX_FRAME) { socket.terminate(); return; }
    socket.send(JSON.stringify(message), error => { if (error) socket.terminate(); });
  };
  const event = (process, method, data) => send({ method, params: { processId: process.id, seq: ++process.seq, ...data } });
  const append = (process, stream, text, limit = MAX_STREAM - 128) => {
    if (!text || process.closed) return;
    const data = Buffer.from(text);
    process.truncated ||= process.bytes + data.length > limit;
    for (let offset = 0; offset < data.length && process.bytes < limit; offset += 4096) {
      const bytes = data.subarray(offset, Math.min(offset + 4096, offset + limit - process.bytes));
      const chunk = bytes.toString('base64');
      event(process, 'process/output', { stream, chunk });
      process.chunks.push({ seq: process.seq, stream, chunk, bytes: bytes.length });
      process.bytes += bytes.length;
      process.lastOutputSeq = process.seq;
    }
    process.changed?.();
  };

  async function start(params) {
    const id = params.processId;
    if (typeof id !== 'string' || !id || id.length > 256 || processes.has(id)) {
      throw rpcError(-32602, 'Invalid or duplicate desktop process ID.');
    }
    if (processes.size === MAX_RETAINED_PROCESSES) {
      const completed = [...processes.values()].find(process => process.closed);
      if (!completed) throw rpcError(-32000, 'Too many desktop processes are active.');
      processes.delete(completed.id);
    }
    const command = commandOf(params);
    const workdir = await resolveNativePath(root, params.cwd, { directory: true, signal: lifetime.signal });
    const mode = typeof sandboxMode === 'function' ? sandboxMode() : sandboxMode;
    const op = await prepare(
      'local_run_command',
      { command, path: path.relative(root, workdir) || '.', timeoutSeconds: TIMEOUT_SECONDS },
      root,
      mode ? { sandboxMode: mode } : {},
    );
    lifetime.signal.throwIfAborted();
    if (processes.has(id)) throw rpcError(-32602, 'Duplicate desktop process ID.');
    if (processes.size >= MAX_RETAINED_PROCESSES) throw rpcError(-32000, 'Too many desktop processes are retained.');
    const controller = new AbortController();
    const signal = AbortSignal.any([lifetime.signal, controller.signal]);
    const process = { id, controller, seq: 0, lastOutputSeq: 0, chunks: [], bytes: 0, closed: false };
    processes.set(id, process);
    const channels = new Set();
    // Reply with a logical process first. Codex can poll it while the user decides.
    setImmediate(async () => {
      try {
        const result = await approve({
          ...op, name: 'native_command',
          execute: (executionSignal, onOutput) => op.execute(executionSignal, onOutput, (stream, text) => {
            channels.add(stream);
            append(process, stream, text);
          }),
        }, signal);
        if (!channels.has('stdout')) append(process, 'stdout', result.stdout);
        if (!channels.has('stderr')) append(process, 'stderr', result.stderr);
        if (result.timedOut) append(process, 'stderr', '\n[DSH command timed out]\n', MAX_STREAM);
        if (process.truncated || result.truncated) append(process, 'stderr', '\n[DSH command output truncated]\n', MAX_STREAM);
        process.exitCode = result.exitCode ?? 1;
        process.sandboxDenied = result.sandboxDenied;
      } catch (error) {
        process.exitCode = 1;
        append(process, 'stderr', (error instanceof BridgeError ? error.message : 'The desktop command was stopped or could not run.') + '\n', MAX_STREAM);
      } finally {
        process.closed = true;
        event(process, 'process/exited', { exitCode: process.exitCode, sandboxDenied: process.sandboxDenied === true });
        event(process, 'process/closed', {});
        process.changed?.();
      }
    });
    return { processId: id };
  }

  async function dispatch(method, params) {
    if (method === 'initialize') {
      if (sessionId) throw rpcError(-32600, 'The desktop executor has already initialized this connection.');
      if (params.resumeSessionId != null) throw rpcError(-32600, 'The desktop executor session has ended.');
      sessionId = randomUUID();
      return { sessionId, environmentInfo: info };
    }
    if (!ready) throw rpcError(-32600, 'Initialize the desktop executor first.');
    if (method === 'environment/info') return info;
    if (method === 'environment/status') return { status: 'ready' };
    if (method === 'process/start') return start(params);
    if (method.startsWith('fs/')) return filesystem(method, params, lifetime.signal);
    if (!['process/read', 'process/write', 'process/signal', 'process/terminate'].includes(method)) {
      throw rpcError(-32601, 'The desktop executor does not expose this method.');
    }
    const process = processes.get(params.processId);
    if (method === 'process/write') return { status: process ? 'stdinClosed' : 'unknownProcess' };
    if (method === 'process/terminate' && !process) return { running: false };
    if (!process) throw rpcError(-32004, 'The desktop process no longer exists.');
    if (method === 'process/terminate' || method === 'process/signal') {
      if (!process.closed) process.controller.abort();
      return method === 'process/signal' ? {} : { running: !process.closed };
    }
    if (!process.closed && !process.changed && !process.chunks.some(entry => entry.seq > (params.afterSeq ?? 0)) && params.waitMs > 0) {
      try {
        await Promise.race([wait(Math.min(params.waitMs, 1000), undefined, { signal: lifetime.signal }),
          new Promise(resolve => { process.changed = resolve; })]);
      } finally {
        process.changed = undefined;
      }
    }
    return readProcess(process, params);
  }

  socket.on('error', () => socket.terminate());
  socket.once('close', () => lifetime.abort());
  socket.on('message', (data, binary) => {
    let message;
    try { if (!binary) message = JSON.parse(data.toString()); } catch { /* malformed frame */ }
    if (!isRecord(message) || typeof message.method !== 'string' || (message.params != null && !isRecord(message.params))) {
      socket.close(1002); return;
    }
    const { id, method, params = {} } = message;
    if (id === undefined) {
      if (method === 'initialized' && sessionId) ready = true;
      return;
    }
    if ((!Number.isSafeInteger(id) && !(typeof id === 'string' && id.length <= 256)) || requests.has(id)
      || requests.size >= MAX_IN_FLIGHT) { socket.close(1008); return; }
    requests.add(id);
    void dispatch(method, params ?? {}).then(result => send({ id, result }), error => send({ id, error: {
      code: Number.isSafeInteger(error?.rpcCode) ? error.rpcCode : -32000,
      message: Number.isSafeInteger(error?.rpcCode) || error instanceof BridgeError
        ? String(error.message).slice(0, 500) : 'The desktop could not complete the operation.',
    } })).finally(() => requests.delete(id));
  });
}

export async function openNativeExecutor({ root, prepare, approve, sandboxMode, signal }) {
  signal.throwIfAborted();
  const token = randomBytes(32).toString('base64url');
  const authorization = Buffer.from('Bearer ' + token);
  const http = createServer({ requestTimeout: 5000, headersTimeout: 5000 }, (_request, response) => response.writeHead(404).end());
  const server = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME, perMessageDeflate: false });
  server.on('connection', socket => openPeer(socket, { root, prepare, approve, sandboxMode }));
  http.on('upgrade', (request, socket, head) => {
    const supplied = Buffer.from(request.headers.authorization ?? '');
    if (request.url !== '/' || request.method !== 'GET' || supplied.length !== authorization.length
      || !timingSafeEqual(supplied, authorization) || server.clients.size) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      return;
    }
    server.handleUpgrade(request, socket, head, peer => server.emit('connection', peer));
  });
  await new Promise((resolve, reject) => {
    http.once('error', reject);
    http.listen({ host: '127.0.0.1', port: 0 }, resolve);
  });
  let closing;
  const close = () => {
    closing ??= Promise.all([
      new Promise(resolve => {
        for (const peer of server.clients) peer.terminate();
        server.close(resolve);
      }),
      new Promise(resolve => {
        http.close(resolve);
        http.closeAllConnections();
      }),
    ]).finally(() => signal.removeEventListener('abort', close));
    return closing;
  };
  const port = http.address().port;
  signal.addEventListener('abort', close, { once: true });
  if (signal.aborted) {
    await close();
    signal.throwIfAborted();
  }
  return { port, token, close };
}
