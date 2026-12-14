import path from 'node:path';
import { CodexBridge } from './bridge.js';
import { BridgeError, describe, isRecord } from './errors.js';
import { createLocalTools } from './local-tools.js';
import { openNativeExecutor } from './native-server.js';
import { createSessionService } from './sessions.js';
import { connectSsh, connectNativeSsh } from './rpc.js';
import { BridgeStore } from './store.js';

const BASE = '/api/dsh-codex-bridge';
const LIVE_OUTPUT_CHARS = 12 * 1024;
const LIVE_POLL_MS = 250;
const SSE_THROTTLE_MS = 40;
export const name = 'dsh-codex-bridge';
export const inject = ['connection', 'profileContext', 'shell', 'subprocess'];

function criticalStateKey(snap) {
  let approvals = 0;
  for (const item of snap.items) {
    if (item.kind === 'tool' && item.status === 'approval') approvals += 1;
  }
  return [
    snap.status,
    snap.connectionId ?? '',
    snap.busy ? 1 : 0,
    snap.switching ? 1 : 0,
    snap.error?.code ?? '',
    snap.inputRequest?.id ?? '',
    approvals,
  ].join('|');
}

function stateEvents(bridge, signal) {
  const encoder = new TextEncoder();
  let cleanup;
  let flush;
  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      let dirty = true;
      let timer = null;
      let lastSentAt = 0;
      let lastCriticalKey = '';
      flush = () => {
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        if (closed || !dirty || controller.desiredSize <= 0) return;
        dirty = false;
        const snap = bridge.snapshot();
        lastSentAt = Date.now();
        lastCriticalKey = criticalStateKey(snap);
        controller.enqueue(encoder.encode('data: ' + JSON.stringify(snap) + '\n\n'));
      };
      const unsubscribe = bridge.subscribe(() => {
        if (closed) return;
        dirty = true;
        const elapsed = Date.now() - lastSentAt;
        if (lastSentAt === 0 || elapsed >= SSE_THROTTLE_MS) {
          flush();
          return;
        }
        if (criticalStateKey(bridge.snapshot()) !== lastCriticalKey) {
          flush();
          return;
        }
        if (timer === null) {
          timer = setTimeout(() => {
            timer = null;
            flush();
          }, Math.max(1, SSE_THROTTLE_MS - elapsed));
          timer.unref?.();
        }
      });
      cleanup = () => {
        if (closed) return;
        closed = true;
        if (timer !== null) {
          clearTimeout(timer);
          timer = null;
        }
        unsubscribe();
        signal.removeEventListener('abort', abort);
      };
      const abort = () => {
        cleanup();
        controller.close();
      };
      signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) abort();
      else flush();
    },
    pull() { flush?.(); },
    cancel() { cleanup?.(); },
  });
  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function action(bridge, actionName, request) {
  try {
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
      throw new BridgeError('invalid_request', 'Expected an application/json request.');
    }
    const raw = await request.text();
    const limit = actionName === 'send' ? 16 * 1024 * 1024 : 22_000;
    if (raw.length > limit) throw new BridgeError('invalid_request', 'The request is too large.');
    const body = JSON.parse(raw);
    if (!isRecord(body)) throw new BridgeError('invalid_request', 'Expected an object.');
    let result = null;
    switch (actionName) {
      case 'connect': await bridge.connect(body); break;
      case 'disconnect': await bridge.disconnect(); break;
      case 'probe': result = await bridge.probe(body); break;
      case 'prefs': result = bridge.prefs(body); break;
      case 'compact': result = await bridge.compact(); break;
      case 'fork': result = await bridge.fork(body); break;
      case 'thread': result = await bridge.threadAction(body); break;
      case 'archive': result = await bridge.threadAction({ ...body, action: 'archive' }); break;
      case 'unarchive': result = await bridge.threadAction({ ...body, action: 'unarchive' }); break;
      case 'rename': result = await bridge.threadAction({ ...body, action: 'rename' }); break;
      case 'delete': result = await bridge.threadAction({ ...body, action: 'delete' }); break;
      case 'mcp': result = { servers: await bridge.mcpServers() }; break;
      case 'mentions': result = await bridge.mentionEntries(body, request.signal); break;
      case 'project': result = await bridge.projectEntry(body, request.signal); break;
      case 'directories': result = await bridge.listDirectories(body); break;
      case 'send': result = await bridge.send(body.text, body.images, body.files, body.mode, body.expected); break;
      case 'steer': result = await bridge.steer(body.text, body.expected); break;
      case 'review': result = await bridge.review(body); break;
      case 'goal': result = await bridge.goal(body); break;
      case 'answer': result = bridge.answer(body); break;
      case 'changes': result = await bridge.changes(body); break;
      case 'worktrees': result = await bridge.worktrees(body); break;
      case 'branches': result = await bridge.branches(); break;
      case 'stop': await bridge.stop(); break;
      case 'approve': bridge.decide(body.id, body.allow); break;
      case 'refresh': result = await bridge.refreshMeta(); break;
      case 'threads': result = { threads: await bridge.listThreads(body) }; break;
      case 'resume': result = await bridge.resumeThread(body.threadId); break;
      case 'new': result = await bridge.newThread(); break;
      case 'model': result = bridge.setModel(body); break;
      case 'forget': result = { removed: bridge.forgetConnection(body) }; break;
    }
    return Response.json(isRecord(result) ? { ok: true, ...result } : { ok: true }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    const failure = error instanceof SyntaxError ? new BridgeError('invalid_request', 'The request body is not valid JSON.') : error;
    return Response.json(describe(failure), {
      status: failure.code === 'turn_busy' || failure.code === 'already_connected' ? 409 : 400,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}

export async function runLocalShell(shell, { command, workdir, root, write, signal, timeoutMs, stdoutMaxBytes, trustWorkspaceGit = !write, onOutput, onChunk, sandboxMode }) {
  if (!shell.sandboxMode) {
    throw new BridgeError('sandbox_unavailable', 'Enable a sandbox-capable shell in this DSH profile.');
  }
  signal.throwIfAborted();
  const spec = shell.resolve({
    command, workdir, signal,
    timeoutMs: timeoutMs ?? (write ? 180_000 : 15_000),
    stdoutMaxBytes: stdoutMaxBytes ?? 24 * 1024,
    // A restricted Windows token can see the selected workspace as owned by another group.
    env: {
      GIT_CONFIG_COUNT: trustWorkspaceGit ? '1' : '0',
      GIT_TERMINAL_PROMPT: '0',
      ...trustWorkspaceGit ? {
        GIT_CONFIG_KEY_0: 'safe.directory',
        GIT_CONFIG_VALUE_0: process.platform === 'win32' ? root.replaceAll('\\', '/') : root,
      } : {},
    },
    sandboxPolicy: {
      mode: sandboxMode === 'danger-full-access' ? 'danger-full-access'
        : write ? 'workspace-write' : 'read-only',
      workspaceRoot: root,
    },
  });
  const execution = await shell.execute(spec);
  if (!onOutput && !onChunk) return execution.result();

  let text = '';
  let truncated = false;
  let polling = true;
  const offsets = { stdout: 0, stderr: 0 };
  const poll = () => {
    if (!polling || signal.aborted) return;
    try {
      if (onChunk && execution.observed) {
        for (const stream of ['stdout', 'stderr']) {
          const output = execution.observed[stream].readFrom(offsets[stream]);
          offsets[stream] = output.nextOffset;
          if (output.text) onChunk(stream, output.text);
        }
      }
      if (!onOutput || typeof execution.readOutput !== 'function') return;
      const { delta, lossy } = execution.readOutput();
      if (!delta && (!lossy || truncated)) return;
      text += delta;
      truncated ||= lossy || text.length > LIVE_OUTPUT_CHARS;
      text = text.slice(-LIVE_OUTPUT_CHARS).replace(/^[\udc00-\udfff]/u, '');
      onOutput({ text, truncated });
    } catch {
      // A failed preview must not change the outcome of the approved command.
      polling = false;
    }
  };
  const timer = setInterval(poll, LIVE_POLL_MS);
  try {
    poll();
    const result = await execution.result();
    poll();
    return result;
  } finally {
    clearInterval(timer);
  }
}

export async function apply(ctx) {
  const store = new BridgeStore(path.join(ctx.profileContext.dir, 'dsh-codex-bridge'));
  const prepare = createLocalTools({ run: options => runLocalShell(ctx.shell, options) });
  const createBridge = options => new CodexBridge({
    ...options,
    subprocess: ctx.subprocess,
    runShell: options => runLocalShell(ctx.shell, options),
    connect: (alias, root, signal, callbacks) => connectSsh(ctx.subprocess, alias, root, signal, callbacks),
    connectNative: async (alias, root, signal, callbacks) => {
      const executor = await openNativeExecutor({
        root, prepare, approve: callbacks.approve, sandboxMode: callbacks.sandboxMode, signal,
      });
      try {
        const { rpc, remotePort } = await connectNativeSsh(ctx.subprocess, alias, root, signal, callbacks, executor.port);
        return { rpc, register: async environmentId => {
          await rpc.request('environment/add', {
            environmentId, execServerUrl: 'ws://127.0.0.1:' + remotePort, authBearerToken: executor.token,
          });
          await rpc.request('environment/info', { environmentId }, 40_000);
        }, close: executor.close };
      } catch (error) {
        await executor.close();
        throw error;
      }
    },
    prepare,
  });
  const bridge = createBridge({ store, saved: await store.load() });
  const sessions = createSessionService({
    directory: path.join(store.directory, 'orac'),
    snapshot: () => bridge.snapshot(),
    subscribe: fn => bridge.subscribe(fn),
    refreshPanelLimits: () => bridge.refreshRateLimits(),
    createBridge,
  });
  ctx.provide('codexBridgeSessions', sessions);
  const lifetime = new AbortController();
  ctx.effect(() => () => {
    lifetime.abort();
    return Promise.all([bridge.dispose(), sessions.dispose()]);
  });
  ctx.effect(() => ctx.connection.fetch.register({
    path: BASE + '/events', methods: ['GET'], requestBody: 'buffered',
    fetch: request => Promise.resolve(stateEvents(bridge, AbortSignal.any([request.signal, lifetime.signal]))),
  }));
  for (const key of ['connect', 'disconnect', 'send', 'steer', 'review', 'goal', 'answer', 'changes', 'worktrees', 'branches',
    'stop', 'approve', 'refresh', 'threads', 'resume', 'new', 'model', 'forget',
    'probe', 'prefs', 'compact', 'fork', 'thread', 'archive', 'unarchive', 'rename', 'delete', 'mcp', 'mentions', 'project', 'directories']) {
    ctx.effect(() => ctx.connection.fetch.register({
      path: BASE + '/' + key, methods: ['POST'], requestBody: 'buffered',
      fetch: request => action(bridge, key, request),
    }));
  }
}
