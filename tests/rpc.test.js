import assert from 'node:assert/strict';
import { PassThrough, Writable } from 'node:stream';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { connectNativeSsh, JsonlRpc, sshArguments } from '../host/rpc.js';

function pipe() {
  const closed = Promise.withResolvers();
  const handle = {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    done: closed.promise,
    terminate() {
      this.stdin.end();
      this.stdout.end();
      closed.resolve({ exitCode: 0 });
    },
    waitForExit: async () => true,
  };
  const received = createInterface({ input: handle.stdin })[Symbol.asyncIterator]();
  return { handle, received };
}

test('SSH options bind identity to the configured host and reject option injection', () => {
  assert.throws(() => sshArguments('ssh', '-oProxyCommand=bad'), { code: 'invalid_ssh_alias' });
  assert.throws(() => sshArguments('ssh', 'user@somewhere'), { code: 'invalid_ssh_alias' });
  const args = sshArguments('ssh', 'codex-vps');
  assert.ok(args.includes('BatchMode=yes'));
  assert.ok(args.includes('StrictHostKeyChecking=yes'));
  assert.deepEqual(args.slice(-9), ['codex-vps', 'env', 'CODEX_EXEC_SERVER_URL=none', 'codex',
    '-c', 'model_reasoning_summary=auto', 'app-server', '--listen', 'stdio://']);
});

test('decodes split UTF-8 and replies to a server tool request on the same connection', async t => {
  const { handle, received } = pipe();
  const seen = [];
  const rpc = new JsonlRpc(handle, {
    close() {},
    notification: (method, params) => seen.push({ method, params }),
    request: (method, params) => ({ method, result: params.text }),
  });
  t.after(() => rpc.close());
  const initialize = rpc.request('initialize', { supports: true }, 2000);
  const outgoing = JSON.parse((await received.next()).value);
  assert.equal(outgoing.method, 'initialize');
  const wire = Buffer.from(JSON.stringify({ id: outgoing.id, result: { hello: '中文🦆' } }) + '\n');
  const boundary = wire.indexOf(Buffer.from('🦆')) + 2;
  handle.stdout.write(wire.subarray(0, boundary));
  handle.stdout.write(wire.subarray(boundary));
  assert.deepEqual(await initialize, { hello: '中文🦆' });
  handle.stdout.write('{"method":"turn/started","params":{"id":"t"}}\n');
  handle.stdout.write('{"id":"tool-1","method":"item/tool/call","params":{"text":"desktop"}}\n');
  assert.deepEqual(JSON.parse((await received.next()).value), {
    id: 'tool-1', result: { method: 'item/tool/call', result: 'desktop' },
  });
  assert.deepEqual(seen, [{ method: 'turn/started', params: { id: 't' } }]);
});

test('a blocked SSH writer cannot accumulate an unbounded queue', async () => {
  const { handle } = pipe();
  handle.stdin.end();
  handle.stdin = new Writable({
    write() {
      // Simulate an SSH peer that has stopped draining input.
    },
  });
  let error;
  const rpc = new JsonlRpc(handle, { close: closed => { error = closed; } });
  const params = { data: 'x'.repeat(12_000_000) };
  const first = rpc.request('first', params);
  const second = rpc.request('second', params);
  const third = rpc.request('third', params);
  await Promise.all([
    assert.rejects(first, { code: 'rpc_backpressure' }),
    assert.rejects(second, { code: 'rpc_backpressure' }),
    assert.rejects(third, { code: 'rpc_backpressure' }),
  ]);
  assert.equal(error.code, 'rpc_backpressure');
});

test('a single oversized message is rejected instead of filling the queue', async () => {
  const { handle } = pipe();
  handle.stdin.end();
  handle.stdin = new Writable({ write() {} });
  let error;
  const rpc = new JsonlRpc(handle, { close: closed => { error = closed; } });
  await assert.rejects(rpc.request('huge', { data: 'x'.repeat(17_000_000) }), { code: 'rpc_backpressure' });
  assert.equal(error.code, 'rpc_backpressure');
});

test('a malformed stream rejects outstanding requests and ends the transport', async () => {
  const { handle } = pipe();
  let closed;
  const rpc = new JsonlRpc(handle, { close: error => { closed = error; } });
  const pending = rpc.request('thread/start', {});
  handle.stdout.write('a shell banner on stdout\n');
  await assert.rejects(pending, { code: 'invalid_rpc' });
  assert.equal(closed.code, 'invalid_rpc');
  assert.equal(rpc.closed, true);
});

test('an optional RPC timeout rejects just that request and preserves the connection', async t => {
  const { handle, received } = pipe();
  const rpc = new JsonlRpc(handle, { close() {} });
  t.after(() => rpc.close());
  const timedOut = assert.rejects(rpc.request('account/read', {}, 10, { fatalTimeout: false }), { code: 'rpc_timeout' });
  const late = JSON.parse((await received.next()).value);
  await timedOut;
  assert.equal(rpc.closed, false);

  const next = rpc.request('turn/start', {});
  const outgoing = JSON.parse((await received.next()).value);
  handle.stdout.write(JSON.stringify({ id: late.id, result: { account: null } }) + '\n');
  handle.stdout.write(JSON.stringify({ id: outgoing.id, result: { turn: { id: 'new-turn' } } }) + '\n');
  assert.deepEqual(await next, { turn: { id: 'new-turn' } });
});

test('native execution opens only one loopback reverse forward and requires its port announcement', async t => {
  const signal = new AbortController().signal;
  const { handle, received } = pipe();
  let diagnostics = 'Allocated port 45454 for remote forward to 127.0.0.1:30123\r\n';
  let nativeSpawned;
  const spawned = Promise.withResolvers();
  handle.collected = { stderr: { readFrom: () => ({ text: diagnostics, lossy: false }) } };
  const calls = [];
  const provider = {
    resolveExecutable: async () => '/bin/ssh',
    spawn(spec) {
      calls.push(spec);
      if (spec.argv.includes('-G')) {
        return {
          done: Promise.resolve({ exitCode: 0 }),
          collected: { stdout: { readFrom: () => ({
            text: 'clearallforwardings no\r\nremoteforward [127.0.0.1]:0 [127.0.0.1]:30124\r\n', lossy: false,
          }) } },
        };
      }
      nativeSpawned = spec;
      spawned.resolve();
      return handle;
    },
  };
  const opening = connectNativeSsh(provider, 'codex-vps', '/workspace', signal, { close() {} }, 30124);
  await spawned.promise;
  diagnostics += 'Allocated port 45455 for remote forward to 127.0.0.1:30124\r\n';
  const { rpc, remotePort } = await opening;
  t.after(() => rpc.close());
  assert.equal(remotePort, 45455);
  assert.equal(nativeSpawned.signal, signal);
  assert.ok(nativeSpawned.argv.includes('ExitOnForwardFailure=yes'));
  assert.ok(nativeSpawned.argv.includes('ControlPath=none'));
  assert.ok(nativeSpawned.argv.includes('127.0.0.1:0:127.0.0.1:30124'));
  assert.deepEqual(nativeSpawned.argv.slice(-9),
    ['codex-vps', 'env', 'CODEX_EXEC_SERVER_URL=none', 'codex',
      '-c', 'model_reasoning_summary=auto', 'app-server', '--listen', 'stdio://']);
  assert.deepEqual(calls[0].argv, [nativeSpawned.argv[0], '-G', ...nativeSpawned.argv.slice(1, -8)]);
  const request = rpc.request('initialize', {});
  const outgoing = JSON.parse((await received.next()).value);
  handle.stdout.write(JSON.stringify({ id: outgoing.id, result: {} }) + '\n');
  assert.deepEqual(await request, {});
});

test('native execution refuses aliases with inherited or disabled forwards', async () => {
  const expected = 'remoteforward [127.0.0.1]:0 [127.0.0.1]:30124\n';
  for (const text of ['clearallforwardings yes\n', expected + 'localforward /tmp/other /tmp/dest\n']) {
    const calls = [];
    const provider = {
      resolveExecutable: async () => 'ssh',
      spawn(spec) {
        calls.push(spec);
        assert.ok(spec.argv.includes('-G'));
        return {
          done: Promise.resolve({ exitCode: 0 }),
          collected: { stdout: { readFrom: () => ({ text, lossy: false }) } },
        };
      },
    };
    await assert.rejects(
      connectNativeSsh(provider, 'codex-vps', '/workspace', new AbortController().signal, {}, 30124),
      { code: 'native_ssh_forward_conflict' },
    );
    assert.equal(calls.length, 1);
  }
});
