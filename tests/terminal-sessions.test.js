import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { WebSocket } from 'ws';
import { openNativeExecutor } from '../host/native-server.js';
import { createTerminalSessions } from '../host/terminal-sessions.js';

function handle(result, { write = () => true, interrupt = () => {} } = {}) {
  return { result: () => result.promise, write, interrupt, stop: () => result.resolve({ exitCode: null, aborted: true }) };
}

async function fixture(t, { approve, start }) {
  const directory = await mkdtemp(path.join(tmpdir(), 'bridge-terminal-'));
  const root = await realpath(directory);
  const scope = { alias: 'codex-vps', workspace: root };
  const sessions = createTerminalSessions({ start });
  t.after(async () => {
    await sessions.dispose();
    await rm(directory, { recursive: true, force: true });
  });
  const connect = async (selected = scope) => {
    const controller = new AbortController();
    const executor = await openNativeExecutor({ root, scope: selected, sessions, approve, signal: controller.signal });
    const socket = new WebSocket('ws://127.0.0.1:' + executor.port, {
      headers: { authorization: 'Bearer ' + executor.token },
    });
    const pending = new Map();
    const notifications = [];
    socket.on('message', data => {
      const message = JSON.parse(data.toString());
      if (typeof message.method === 'string') notifications.push(message);
      if (!pending.has(message.id)) return;
      const wait = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) wait.reject(Object.assign(new Error(message.error.message), { code: message.error.code }));
      else wait.resolve(message.result);
    });
    socket.on('close', () => {
      for (const wait of pending.values()) wait.reject(new Error('Test terminal socket closed.'));
      pending.clear();
    });
    t.after(async () => { controller.abort(); await executor.close(); });
    await once(socket, 'open');
    let next = 0;
    const request = (method, params = {}) => {
      const id = ++next;
      const wait = Promise.withResolvers();
      pending.set(id, wait);
      socket.send(JSON.stringify({ id, method, params }));
      return wait.promise;
    };
    const reply = await request('initialize', { clientName: 'bridge-terminal-tests' });
    socket.send(JSON.stringify({ method: 'initialized' }));
    const argv = process.platform === 'win32'
      ? [reply.environmentInfo.shell.path, '-NoProfile', '-Command', 'Write-Output bridge-marker']
      : [reply.environmentInfo.shell.path, '-lc', 'printf bridge-marker'];
    return {
      request, argv, notifications,
      async disconnect() { controller.abort(); await executor.close(); },
    };
  };
  return { root, scope, sessions, connect };
}

async function until(predicate) {
  for (let attempts = 0; attempts < 100; attempts++) {
    const value = await predicate();
    if (value) return value;
    await delay(8);
  }
  assert.fail('The expected local terminal state did not arrive.');
}

test('PTY calls wait for local approval, stream output and deliver each write ID once', { timeout: 5000 }, async t => {
  const approved = Promise.withResolvers();
  const observed = Promise.withResolvers();
  const result = Promise.withResolvers();
  const inputs = [];
  let interrupts = 0;
  const { root, scope, sessions, connect } = await fixture(t, {
    async approve(op, signal) {
      observed.resolve(op);
      await approved.promise;
      return op.execute(signal);
    },
    async start(options) {
      assert.equal(options.tty, true);
      assert.equal(options.pipeStdin, false);
      assert.equal(options.timeoutMs, 1_800_000);
      options.signal.addEventListener('abort', () => result.resolve({ exitCode: null, aborted: true }), { once: true });
      options.onChunk('pty', 'ready\n');
      return handle(result, {
        write(text) { inputs.push(text); options.onChunk('pty', text); return true; },
        interrupt() { interrupts++; },
      });
    },
  });
  const peer = await connect();
  const processId = 'exec-pty';
  assert.deepEqual(await peer.request('process/start', { processId, argv: peer.argv, cwd: pathToFileURL(root).href, tty: true }), { processId });
  const op = await observed.promise;
  const write = { processId, writeId: 'write-local', chunk: Buffer.from('中文\r').toString('base64') };
  assert.equal(op.terminal, true);
  assert.equal(op.interactive, true);
  assert.equal(op.timeoutSeconds, 1800);
  assert.deepEqual(await peer.request('process/write', write), { status: 'starting' });
  assert.deepEqual(sessions.list(scope), []);
  approved.resolve();
  const row = await until(() => sessions.list(scope).find(item => item.inputOpen));
  assert.equal(row.id, op.terminalId);
  assert.equal(row.tty, true);
  assert.deepEqual(await peer.request('process/write', write), { status: 'accepted' });
  assert.deepEqual(await peer.request('process/write', write), { status: 'accepted' });
  assert.deepEqual(inputs, ['中文\r']);
  await assert.rejects(peer.request('process/write', { ...write, chunk: 'YQ==' }), { code: -32602 });
  await peer.request('process/signal', { processId, signal: 'interrupt' });
  assert.equal(interrupts, 1);
  result.resolve({ exitCode: 0, stdout: '', stderr: '' });
  const due = await until(async () => {
    const response = await peer.request('process/read', { processId });
    return response.closed && response;
  });
  assert.equal(due.exitCode, 0);
  assert.deepEqual(due.chunks.map(chunk => chunk.stream), ['pty', 'pty']);
  assert.equal(Buffer.concat(due.chunks.map(chunk => Buffer.from(chunk.chunk, 'base64'))).toString(), 'ready\n中文\r');
  assert.equal(sessions.list(scope)[0].status, 'completed');
  assert.equal(sessions.list(scope)[0].inputOpen, false);
});

test('a launched session retains its ID and local result across SSH peers', { timeout: 5000 }, async t => {
  const result = Promise.withResolvers();
  const seen = [];
  let driver;
  const { root, scope, sessions, connect } = await fixture(t, {
    approve: (op, signal) => op.execute(signal),
    async start(options) {
      driver = options;
      assert.equal(options.tty, false);
      assert.equal(options.pipeStdin, true);
      options.signal.addEventListener('abort', () => result.resolve({ exitCode: null, aborted: true }), { once: true });
      return handle(result, {
        write(text) { seen.push(text); return true; },
      });
    },
  });
  const peer = await connect();
  const processId = 'original-process';
  await peer.request('process/start', { processId, argv: peer.argv, cwd: pathToFileURL(root).href, pipeStdin: true });
  const terminal = await until(() => sessions.list(scope).find(item => item.status === 'running'));
  await peer.disconnect();
  assert.equal(driver.signal.aborted, false);
  driver.onChunk('stdout', 'kept running\n');

  const later = await connect();
  assert.deepEqual(await later.request('process/write', { processId }), { status: 'unknownProcess' });
  await assert.rejects(later.request('process/read', { processId }), { code: -32004 });
  assert.equal(sessions.list(scope)[0].output, 'kept running\n');
  const unrelated = { ...scope, alias: 'other-vps' };
  assert.deepEqual(sessions.list(unrelated), []);
  await assert.rejects(sessions.write(unrelated, terminal.id, 'input\n'), { code: 'terminal_not_found' });
  assert.equal(await sessions.write(scope, terminal.id, 'local input\n'), true);
  assert.deepEqual(seen, ['local input\n']);
  assert.equal(sessions.stop(scope, terminal.id), true);
  await until(() => sessions.list(scope)[0].status === 'stopped');
  assert.equal(sessions.stop(scope, terminal.id), false);
});

test('a lost SSH peer cannot launch a command that was awaiting approval', { timeout: 5000 }, async t => {
  const waiting = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const { root, scope, sessions, connect } = await fixture(t, {
    async approve(op, signal) {
      waiting.resolve();
      await finish.promise;
      return op.execute(signal);
    },
    start: assert.fail,
  });
  const peer = await connect();
  const processId = 'pending-process';
  await peer.request('process/start', { processId, argv: peer.argv, cwd: pathToFileURL(root).href });
  await waiting.promise;
  await peer.disconnect();
  finish.resolve();
  await delay(20);
  assert.deepEqual(sessions.list(scope), []);
});

test('a long output stream remains live after its retained replay fills', { timeout: 5000 }, async t => {
  const result = Promise.withResolvers();
  let driver;
  const { root, scope, sessions, connect } = await fixture(t, {
    approve: (op, signal) => op.execute(signal),
    async start(options) {
      driver = options;
      options.signal.addEventListener('abort', () => result.resolve({ exitCode: null, aborted: true }), { once: true });
      return handle(result);
    },
  });
  const peer = await connect();
  const processId = 'long-stream';
  await peer.request('process/start', { processId, argv: peer.argv, cwd: pathToFileURL(root).href });
  await until(() => sessions.list(scope)[0]?.status === 'running');
  driver.onChunk('stdout', 'x'.repeat(200 * 1024));
  driver.onChunk('stdout', 'LAST_LINE\n');
  result.resolve({ exitCode: 0 });
  const output = await until(async () => {
    const response = await peer.request('process/read', { processId });
    return response.closed && response;
  });
  const streamed = peer.notifications.filter(message => message.method === 'process/output');
  assert.ok(streamed.length > output.chunks.length);
  assert.equal(Buffer.from(streamed.at(-1).params.chunk, 'base64').toString(), 'LAST_LINE\n');
  assert.ok(output.chunks[0].seq > 1);
  assert.ok(sessions.list(scope)[0].output.endsWith('LAST_LINE\n'));
  assert.equal(sessions.list(scope)[0].truncated, true);
});

test('driver failure after a disconnect reports an unknown outcome', { timeout: 5000 }, async t => {
  const result = Promise.withResolvers();
  const { root, scope, sessions, connect } = await fixture(t, {
    approve: (op, signal) => op.execute(signal),
    async start(options) {
      options.signal.addEventListener('abort', () => result.resolve({ exitCode: null, aborted: true }), { once: true });
      return handle(result);
    },
  });
  const peer = await connect();
  await peer.request('process/start', { processId: 'outcome', argv: peer.argv, cwd: pathToFileURL(root).href });
  await until(() => sessions.list(scope)[0]?.status === 'running');
  await peer.disconnect();
  result.reject(new Error('The terminal provider was no longer available.'));
  const unknown = await until(() => sessions.list(scope).find(item => item.status === 'unknown'));
  assert.equal(unknown.exitCode, null);
  assert.equal(unknown.aborted, false);
  assert.equal(unknown.inputOpen, false);
});
