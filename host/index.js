import path from 'node:path';
import { CodexBridge } from './bridge.js';
import { BridgeError, describe, isRecord } from './errors.js';
import { createLocalTools } from './local-tools.js';
import { connectSsh } from './rpc.js';
import { BridgeStore } from './store.js';

const BASE = '/api/dsh-codex-bridge';
export const name = 'dsh-codex-bridge';
export const inject = ['connection', 'profileContext', 'shell', 'subprocess'];

function stateEvents(bridge, signal) {
  const encoder = new TextEncoder();
  let cleanup;
  let flush;
  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      let dirty = true;
      flush = () => {
        if (closed || !dirty || controller.desiredSize <= 0) return;
        dirty = false;
        controller.enqueue(encoder.encode('data: ' + JSON.stringify(bridge.snapshot()) + '\n\n'));
      };
      const unsubscribe = bridge.subscribe(() => {
        dirty = true;
        flush();
      });
      cleanup = () => {
        if (closed) return;
        closed = true;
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
    if (raw.length > 22_000) throw new BridgeError('invalid_request', 'The request is too large.');
    const body = JSON.parse(raw);
    if (!isRecord(body)) throw new BridgeError('invalid_request', 'Expected an object.');
    switch (actionName) {
      case 'connect': await bridge.connect(body); break;
      case 'disconnect': await bridge.disconnect(); break;
      case 'send': await bridge.send(body.text); break;
      case 'stop': await bridge.stop(); break;
      case 'approve': bridge.decide(body.id, body.allow); break;
    }
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const failure = error instanceof SyntaxError ? new BridgeError('invalid_request', 'The request body is not valid JSON.') : error;
    return Response.json(describe(failure), {
      status: failure.code === 'turn_busy' || failure.code === 'already_connected' ? 409 : 400,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}

export async function apply(ctx) {
  const store = new BridgeStore(path.join(ctx.profileContext.dir, 'dsh-codex-bridge'));
  const bridge = new CodexBridge({
    store,
    saved: await store.load(),
    connect: (alias, root, signal, callbacks) => connectSsh(ctx.subprocess, alias, root, signal, callbacks),
    prepare: createLocalTools({ run: async ({ command, workdir, root, write, signal }) => {
      if (!ctx.shell.sandboxMode) {
        throw new BridgeError('sandbox_unavailable', 'Enable a sandbox-capable shell in this DSH profile.');
      }
      const spec = ctx.shell.resolve({
        command, workdir, signal,
        timeoutMs: write ? 180_000 : 15_000,
        stdoutMaxBytes: 24 * 1024,
        // DSH drops ambient GIT_CONFIG_KEY_n values during credential scrubbing.
        env: {
          GIT_CONFIG_COUNT: write ? '0' : '1',
          GIT_TERMINAL_PROMPT: '0',
          // A restricted Windows token can see the selected workspace as owned by another group.
          ...write ? {} : {
            GIT_CONFIG_KEY_0: 'safe.directory',
            GIT_CONFIG_VALUE_0: process.platform === 'win32' ? root.replaceAll('\\', '/') : root,
          },
        },
        sandboxPolicy: { mode: write ? 'workspace-write' : 'read-only', workspaceRoot: root },
      });
      return (await ctx.shell.execute(spec)).result();
    } }),
  });
  const lifetime = new AbortController();
  ctx.effect(() => () => {
    lifetime.abort();
    return bridge.dispose();
  });
  ctx.effect(() => ctx.connection.fetch.register({
    path: BASE + '/events', methods: ['GET'], requestBody: 'buffered',
    fetch: request => Promise.resolve(stateEvents(bridge, AbortSignal.any([request.signal, lifetime.signal]))),
  }));
  for (const key of ['connect', 'disconnect', 'send', 'stop', 'approve']) {
    ctx.effect(() => ctx.connection.fetch.register({
      path: BASE + '/' + key, methods: ['POST'], requestBody: 'buffered',
      fetch: request => action(bridge, key, request),
    }));
  }
}
